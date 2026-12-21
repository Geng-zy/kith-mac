// 翻唱：截取位置、音色列表、网易云加密和 Cookie 解析、点歌的前置检查、/sing 命令。
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createTasks } from '../src/core/tasks.js'

let studio
let py
let netease
let commands
let normalize

before(async () => {
  process.env.KITH_DATA_DIR = mkdtempSync(join(tmpdir(), 'kith-song-'))
  studio = await import('../src/song/studio.js')
  py = await import('../src/core/python.js')
  netease = await import('../src/song/netease.js')
  commands = await import('../src/chat/commands.js')
  ;({ normalize } = await import('../src/core/config.js'))
})

test('截一段：歌比上限长就从副歌附近截，短歌整首', () => {
  assert.deepEqual(studio.clipWindow(264, 120), { start: 79, length: 120 })
  assert.deepEqual(studio.clipWindow(264, 120, 'head'), { start: 0, length: 120 })
  assert.deepEqual(studio.clipWindow(90, 120), { start: 0, length: 90 })
  // 不会截到歌尾外面
  assert.deepEqual(studio.clipWindow(130, 120), { start: 10, length: 120 })
})

test('挑歌：钢琴版、伴奏这类排到最后，点歌时本来就要钢琴版就不排', () => {
  const list = [{ id: 1, name: '稻香 (钢琴版)' }, { id: 2, name: '稻香', alias: '伴奏' }, { id: 3, name: '稻香(治愈版)' }, { id: 4, name: '稻香' }]
  assert.deepEqual(studio.rankCandidates(list, '稻香').map((x) => x.id), [3, 4, 1, 2])
  assert.deepEqual(studio.rankCandidates(list, '稻香 钢琴版').map((x) => x.id), [1, 2, 3, 4])
  assert.ok(studio.VOCAL_MIN_DB < -40)
})

test('清唱：不带伴奏输入，翻唱照常混音', () => {
  const dry = studio.mixArgs({ vocals: 'v.wav', vol: 1, iv: 0.8, out: 'o.mp3' })
  assert.equal(dry.filter((a) => a === '-i').length, 1)
  assert.ok(!dry.join(' ').includes('amix'))
  const full = studio.mixArgs({ vocals: 'v.wav', inst: 'i.wav', vol: 1, iv: 0.8, out: 'o.mp3' })
  assert.equal(full.filter((a) => a === '-i').length, 2)
  assert.ok(full.join(' ').includes('amix'))
})

test('并行语音变声各用自己的输出文件，后完成的任务不会覆盖先完成的音频', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'kith-rvc-parallel-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const p = studio.pathsOf(root)
  for (const dir of [p.models, p.bin, p.applio, join(p.python, '..'), join(p.rmvpe, '..'), join(p.contentvec, '..')]) {
    mkdirSync(dir, { recursive: true })
  }
  writeFileSync(join(p.models, 'voice.pth'), '')
  writeFileSync(join(p.applio, 'core.py'), '')
  writeFileSync(p.rmvpe, '')
  writeFileSync(p.contentvec, '')
  writeFileSync(p.ffmpeg, '#!/bin/sh\nin=""\nout=""\nwhile [ "$#" -gt 0 ]; do\n  if [ "$1" = "-i" ]; then shift; in="$1"; else out="$1"; fi\n  shift\ndone\ncp "$in" "$out"\n', { mode: 0o755 })
  writeFileSync(p.python, '#!/bin/sh\nin=""\nout=""\nwhile [ "$#" -gt 0 ]; do\n  case "$1" in\n    --input-path) shift; in="$1" ;;\n    --output-path) shift; out="$1" ;;\n  esac\n  shift\ndone\ncp "$in" "$out"\n', { mode: 0o755 })
  const inputs = ['first.wav', 'second.wav'].map((name) => join(root, name))
  for (const input of inputs) writeFileSync(input, input)
  const studioUnderTest = studio.createSongStudio({
    getConfig: () => normalize({ song: { root } }),
    log: { info() {}, warn() {}, debug() {} },
    sendVoiceFile: async () => {},
  })
  const outputs = await Promise.all(inputs.map((input) => studioUnderTest.convertSpeech(input, { outDir: join(root, 'cache') })))
  assert.notEqual(outputs[0], outputs[1])
  assert.deepEqual(outputs.map((path) => readFileSync(path, 'utf8')), inputs)
})

test('翻唱报错翻译成人话（不兼容 / 显存不足 / 缺模块 / 权限）', () => {
  assert.match(studio.explainSongError('RuntimeError: Error(s) in loading state_dict for Synthesizer: size mismatch for enc_p'), /不兼容/)
  assert.doesNotMatch(studio.explainSongError('RuntimeError: size mismatch'), /本地接口/)
  assert.match(studio.explainSongError('torch.OutOfMemoryError: CUDA out of memory'), /内存不够/)
  assert.match(studio.explainSongError('RuntimeError: MPS backend out of memory (MPS allocated: 9 GB)'), /内存不够/)
  assert.match(studio.explainSongError("ModuleNotFoundError: No module named 'torch'"), /翻唱环境不完整/)
  assert.equal(studio.explainSongError('网易云上没搜到「x」'), '网易云上没搜到「x」')
  const denied = studio.explainSongError("RuntimeError: Failed to instantiate Roformer model: [Errno 13] Permission denied: '/Users/x/Kith/rvc/separator-models/bs_leap_xe_voc.ckpt'.")
  assert.match(denied, /bs_leap_xe_voc\.ckpt/)
  assert.match(denied, /权限/)
})

test('音色列表：models 目录里的 .pth，配同名 .index', () => {
  const dir = mkdtempSync(join(tmpdir(), 'voices-'))
  for (const n of ['voiceB.pth', 'voiceA.pth', 'added_IVF_voiceA.index', 'readme.txt']) writeFileSync(join(dir, n), 'x')
  const v = studio.listVoices(dir)
  assert.deepEqual(v.map((x) => x.id), ['voiceA', 'voiceB'])
  assert.ok(v[0].index.endsWith('added_IVF_voiceA.index'))
  assert.equal(v[1].index, '')
  assert.deepEqual(studio.listVoices(join(dir, 'nope')), [])
})

test('网易云：weapi 加密格式、Cookie 只取 MUSIC_U', () => {
  const f = netease.weapi({ s: '小幸运' })
  assert.match(f.params, /^[A-Za-z0-9+/=]+$/)
  assert.match(f.encSecKey, /^[0-9a-f]{256}$/)
  assert.notEqual(netease.weapi({ s: 'x' }).encSecKey, netease.weapi({ s: 'x' }).encSecKey, '每次随机密钥')
  assert.equal(netease.musicU('os=pc; MUSIC_U=abc123; __csrf=x'), 'abc123')
  assert.equal(netease.musicU('abc123'), 'abc123')
  assert.equal(netease.musicU('foo=bar'), '')
  assert.equal(netease.musicU(''), '')
})

test('点歌前置检查：没打开、没装好、没说歌名', () => {
  let cfg = normalize({ song: { enabled: false, root: mkdtempSync(join(tmpdir(), 'rvc-')) } })
  const s = studio.createSongStudio({ getConfig: () => cfg, log: { info() {}, warn() {}, debug() {} }, sendVoiceFile: async () => {} })
  assert.match(s.request({ song: '小幸运', chatId: 'private:1' }).message, /还没打开/)
  cfg = normalize({ song: { ...cfg.song, enabled: true } })
  const r = s.request({ song: '小幸运', chatId: 'private:1' })
  assert.equal(r.ok, false)
  assert.match(r.message, /还没装好/)
  const st = s.status()
  assert.equal(st.ready, false)
  assert.equal(st.parts.python, false)
  assert.match(st.message, /导入/)
})

test('取消后台翻唱会停止当前 ffmpeg 进程，排队取消也不会开始处理', { timeout: 15000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'kith-song-cancel-'))
  const active = new AbortController()
  const waiting = new AbortController()
  const tasks = createTasks({ file: join(root, 'tasks.json') })
  t.after(() => { tasks.dispose(); active.abort(); waiting.abort(); rmSync(root, { recursive: true, force: true }) })
  const p = studio.pathsOf(root)
  const marker = join(root, 'running')
  const source = join(root, 'fixture.wav')
  const cfg = normalize({ song: { root, enabled: true, separatorModel: 'fixture.onnx' } })
  for (const dir of [p.bin, p.separatorModels, p.models, p.applio, join(p.python, '..'), join(p.rmvpe, '..'), join(p.contentvec, '..')]) {
    mkdirSync(dir, { recursive: true })
  }
  for (const file of [source, p.python, p.separatorExe, join(p.separatorModels, 'fixture.onnx'), join(p.models, 'voice.pth'), join(p.applio, 'core.py'), p.rmvpe, p.contentvec]) writeFileSync(file, 'fixture')
  writeFileSync(p.ffmpeg, '#!/bin/sh\nprintf "%s" "$$" > "${0%/*}/../running"\nexec /bin/sleep 120\n', { mode: 0o755 })
  const sends = []
  const s = studio.createSongStudio({
    getConfig: () => cfg, log: { info() {}, warn() {}, debug() {} },
    sendVoiceFile: (...args) => sends.push(args),
  })
  assert.equal(s.status().ready, true)
  const chat = { kind: 'private', chatId: 'private:1' }
  const [status, cancel] = tasks.tools({ chat }, () => ['1'])
  const first = tasks.start({
    kind: '翻唱', chatId: chat.chatId, requesters: ['1'],
    run: (task) => s.requestAutonomous({ chatId: chat.chatId, file: source, signal: AbortSignal.any([active.signal, task.signal]) }),
  })
  let pid = 0
  for (let i = 0; i < 1000 && !pid; i++) {
    if (existsSync(marker)) pid = Number(readFileSync(marker, 'utf8'))
    if (!pid) await delay(10)
  }
  assert.ok(pid > 0, JSON.stringify({ task: await status.execute({ id: first.taskId }), history: s.status().history }))
  const second = s.requestAutonomous({ chatId: chat.chatId, song: '排队歌曲', file: source, signal: waiting.signal })
  assert.equal(s.status().queue.length, 1)
  waiting.abort()
  assert.equal((await second).cancelled, true)
  assert.equal(s.status().queue.length, 0)
  assert.equal((await cancel.execute({ id: first.taskId })).ok, true)
  let message
  for (let i = 0; i < 100; i++) {
    message = (await status.execute({ id: first.taskId })).message
    if (message.includes('已取消')) break
    await delay(10)
  }
  assert.match(message, /已取消/)
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
  assert.deepEqual(sends, [])
})

test('/sing：歌名和变调', async () => {
  const calls = []
  const deps = { getConfig: () => normalize({}), setConfig() {}, song: { request: (o) => { calls.push(o); return { ok: true, message: '开始准备' } } } }
  const msg = { kind: 'private', chatId: 'private:1', userId: '1' }
  assert.equal(await commands.runCommand(commands.parseCommand('/sing 小幸运 田馥甄 +12'), msg, deps), '开始准备')
  assert.deepEqual(calls[0], { song: '小幸运 田馥甄', pitch: 12, chatId: 'private:1' })
  await commands.runCommand(commands.parseCommand('/唱 晴天'), msg, deps)
  assert.deepEqual(calls[1], { song: '晴天', pitch: undefined, chatId: 'private:1' })
  assert.match(await commands.runCommand(commands.parseCommand('/sing'), msg, deps), /唱哪首/)
})

// 测试用的小 zip 打包器：deflate 压缩；name 可以传 Buffer（模拟 Windows 上 GBK 编码的中文文件名）
async function makeZip(entries) {
  const { deflateRawSync, crc32 } = await import('node:zlib')
  const locals = []
  const centrals = []
  let offset = 0
  for (const e of entries) {
    const name = Buffer.isBuffer(e.name) ? e.name : Buffer.from(e.name, 'utf8')
    const flags = Buffer.isBuffer(e.name) ? 0 : 0x800
    const data = deflateRawSync(e.data)
    const crc = crc32(e.data)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(8, 8)
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26)
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8); ch.writeUInt16LE(8, 10)
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(e.data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42)
    locals.push(lh, name, data)
    centrals.push(ch, name)
    offset += 30 + name.length + data.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}
const fakePth = (n = 2) => Buffer.concat([Buffer.from('PK'), Buffer.alloc(n * 1024 * 1024, 7)])

test('导入音色：zip 里的 .pth 和 .index 自动识别，单个音色时 index 自动配对，中文文件名不乱码', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'import-'))
  const gbkName = Buffer.from([0xd0, 0xa1, 0xd3, 0xe3, 0x2e, 0x70, 0x74, 0x68]) // 「小鱼.pth」的 GBK 编码
  const zip = await makeZip([
    { name: gbkName, data: fakePth() },
    { name: 'logs/added_IVF256_Flat_nprobe_1_v2.index', data: Buffer.from('idx') },
    { name: '__MACOSX/._x.pth', data: Buffer.from('junk') },
    { name: 'readme.txt', data: Buffer.from('hi') },
  ])
  const r = studio.importModels(dir, 'models.zip', zip)
  assert.equal(r.ok, true, r.message)
  assert.deepEqual(r.added, ['小鱼'])
  const v = studio.listVoices(dir)
  assert.equal(v.length, 1)
  assert.equal(v[0].id, '小鱼')
  assert.ok(v[0].index.endsWith('小鱼.index'), '唯一的 index 自动配上')
})

test('导入音色：单个 .pth 直接导入；不是模型、不支持的格式会拒绝；可以删除', () => {
  const dir = mkdtempSync(join(tmpdir(), 'import-'))
  assert.equal(studio.importModels(dir, 'voiceX.pth', fakePth()).ok, true)
  assert.match(studio.importModels(dir, 'fake.pth', Buffer.from('hello')).message, /不是 RVC 模型/)
  assert.match(studio.importModels(dir, 'song.mp3', Buffer.from('x')).message, /只支持/)
  assert.throws(() => studio.importModels(dir, 'broken.zip', Buffer.from('not a zip')), /不是 zip/)
  assert.deepEqual(studio.listVoices(dir).map((x) => x.id), ['voiceX'])
  // 音色档案跟着删：以后导入同名的另一个模型，不会套用旧档案
  writeFileSync(join(dir, 'voiceX.profile.json'), '{}')
  assert.equal(studio.deleteVoice(dir, 'voiceX').ok, true)
  assert.deepEqual(studio.listVoices(dir), [])
  assert.equal(existsSync(join(dir, 'voiceX.profile.json')), false)
  // 文件名里带路径也只取文件名，不会写到 models 目录外面
  assert.equal(studio.importModels(dir, '..\\..\\evil.pth', fakePth()).ok, true)
  assert.deepEqual(studio.listVoices(dir).map((x) => x.id), ['evil'])
})

test('安装：报错翻译成人话、安装位置检查、列出各个盘', async (t) => {
  assert.match(studio.explainInstallError('spawn uv ENOENT'), /找不到需要的程序（uv）/)
  assert.match(studio.explainInstallError('error sending request for url ... connection reset'), /国内镜像/)
  assert.match(studio.explainInstallError('30 秒没进度'), /超时/)
  assert.match(studio.explainInstallError('No space left on device'), /磁盘空间/)
  assert.equal(studio.checkRoot('rvc').ok, false)
  assert.equal(studio.checkRoot('').ok, true)
  assert.match(studio.checkRoot('/Users/x/我的 文件/rvc').warn, /中文或空格/)
  assert.ok(studio.checkRoot('/Users/x/Kith/rvc').freeGB > 0, '能量出所在磁盘的剩余空间')
  assert.equal(studio.INSTALL_STEPS.length, 6)
})

test('翻唱缓存只留最新的几个', async () => {
  const { utimesSync } = await import('node:fs')
  const dir = mkdtempSync(join(tmpdir(), 'cache-'))
  for (let i = 0; i < 5; i++) {
    writeFileSync(join(dir, i + '.mp3'), 'x')
    utimesSync(join(dir, i + '.mp3'), new Date(1000 * i), new Date(1000 * i))
  }
  assert.equal(studio.pruneCache(dir, 2), 3)
  const { readdirSync } = await import('node:fs')
  assert.deepEqual(readdirSync(dir).sort(), ['3.mp3', '4.mp3'])
})

test('人声分离模型：手动导入要核对校验值；下载地址先给国内能下的', async () => {
  const { createHash } = await import('node:crypto')
  const { existsSync } = await import('node:fs')
  const dir = mkdtempSync(join(tmpdir(), 'kith-sep-'))
  assert.equal(studio.importSeparator(dir, 'x.ckpt', Buffer.from('不是模型')).ok, false)
  const buf = Buffer.from('假的模型内容')
  studio.SEPARATOR_FILES['fake.ckpt'] = [['fake.ckpt', [], createHash('sha256').update(buf).digest('hex')]]
  const r = studio.importSeparator(dir, '随便叫啥.ckpt', buf)
  assert.equal(r.ok, true, r.message)
  assert.ok(existsSync(join(dir, 'fake.ckpt')), '按模型要的文件名存')
  delete studio.SEPARATOR_FILES['fake.ckpt']
  const links = studio.separatorLinks('model_bs_roformer_ep_317_sdr_12.9755.ckpt')
  assert.match(links[0], /^https:\/\/hf-mirror\.com\//)
  // Leap Xe 要模型本体和配置文件：只列还缺的；配置文件（.yaml）也能手动导入
  const leap = studio.LEAP_XE
  const all = studio.separatorLinks(leap, dir)
  assert.ok(all.some((u) => u.endsWith('/' + leap)) && all.some((u) => u.endsWith('.yaml')), all.join('\n'))
  writeFileSync(join(dir, leap), 'x')
  const rest = studio.separatorLinks(leap, dir)
  assert.ok(rest.length > 0 && rest.every((u) => u.endsWith('.yaml')), rest.join('\n'))
  assert.match(studio.importSeparator(dir, 'x.yaml', Buffer.from('不对')).message, /leap_xe_config_voc\.yaml/)
  assert.ok(py.UV_SOURCES[0].url.includes('mirrors.aliyun.com') && py.UV_SOURCES[0].sha256)
})

test('下载源：自动模式下官方源慢就用国内镜像；老配置自动迁移', async () => {
  const fast = async () => ({ status: 200 })
  const down = async (url) => { if (url.includes('huggingface')) throw new Error('timeout'); return { status: 200 } }
  assert.equal(await py.shouldUseCnMirror('auto', fast), false)
  assert.equal(await py.shouldUseCnMirror('auto', down), true)
  assert.equal(await py.shouldUseCnMirror('cn', fast), true)
  assert.equal(await py.shouldUseCnMirror('off', down), false)
  assert.equal(normalize({}).song.pypiMirror, 'auto')
  assert.equal(normalize({ song: { pypiMirror: '' } }).song.pypiMirror, 'auto')
  assert.equal(normalize({ song: { pypiMirror: 'tuna' } }).song.pypiMirror, 'cn')
})

test('翻唱失败那句话：交给她的事带上歌名和真实原因、明说别念内部信息（她说不说由她，见 her-voice）', async () => {
  const { failFacts } = await import('../src/modules/song/index.js')
  const p = failFacts('雨爱', '翻唱环境不完整，在面板里点「重新检查」')
  assert.ok(p.includes('《雨爱》'))
  assert.ok(p.includes('翻唱环境不完整'))
  assert.ok(p.includes('不要念出来'))
  assert.match(failFacts('雨爱', '网关没确认', true), /已经做好了，暂时没有确认送达/)
})

test('翻唱失败那句话：清洗只留一句口语，[沉默] 和念了内部信息的都当没说话', async () => {
  const { cleanFailLine } = await import('../src/modules/song/index.js')
  assert.equal(cleanFailLine('  「这次嗓子有点哑，等我润润再来～」\n后面还有废话'), '这次嗓子有点哑，等我润润再来～')
  assert.equal(cleanFailLine('大肥鱼：刚没唱成，回头再试试？'), '刚没唱成，回头再试试？')
  assert.equal(cleanFailLine('**好，我记下了。**'), '好，我记下了。')
  assert.equal(cleanFailLine('[沉默]'), '')
  assert.equal(cleanFailLine('（沉默）'), '')
  assert.equal(cleanFailLine('   '), '')
  // 念了报错 / 路径 / 额度就不发这句，交给兜底
  assert.equal(cleanFailLine('下载失败：Error: ENOENT /root/x.mp3，额度不够'), '')
  // 太长截到第一个句末
  assert.equal(cleanFailLine('今天嗓子不太行呀，这个调太高了，我唱不上去，等我想想办法再录一次好不好。要是还不行，我回头自己练两天，练好了再给你唱一遍试试'), '今天嗓子不太行呀，这个调太高了，我唱不上去，等我想想办法再录一次好不好。')
})

test('翻唱失败提示同一会话 10 分钟内节流（不抛 failNoticed Map 类型错）', async () => {
  const { createSession } = await import('../src/song/session.js')
  const { mkdtempSync, rmSync } = await import('node:fs')
  const tmp = mkdtempSync('/tmp/kith-song-fail-')
  const notices = []
  try {
    const s = createSession({
      getConfig: () => ({ dryRun: false, debug: false }),
      log: { info: () => {}, warn: () => {} },
      sendText: (_chatId, text) => { notices.push(text) },
      sendVoiceFile: async () => null,
      P: () => ({
        root: tmp, bin: tmp, ffmpeg: join(tmp, 'ffmpeg'), python: join(tmp, 'py'),
        applio: tmp, models: join(tmp, 'models'), separatorModels: tmp, rmvpe: tmp, contentvec: tmp,
      }),
      cfg: () => ({ enabled: true, keepWork: false }),
      status: () => ({ ready: true, message: 'ok' }),
    })
    s.request({ song: '不存在的歌1', chatId: 'qq:1001' })
    s.request({ song: '不存在的歌2', chatId: 'qq:1001' })
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(notices.length, 1, '同一会话连续失败应节流为 1 条失败提示')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
