import React, { Fragment, useEffect, useRef, useState } from 'react'
import { API, clipboard, errMsg, exPath, get, post } from '../lib/api'
import { usePolling } from '../lib/usePolling'
import { useConfirm } from '../lib/confirmBus'
import { cx, fmtBytes, fmtDur, isEnterSubmit, setPath, timeAgo, type ToastFn } from '../lib/format'
import type {
  KithConfig, DraftSetter, PanelState, SongAccountResponse,
  SongInstallState, SongSearchItem, SongSearchResponse, SongStatus,
} from '../types'
import { Btn, Card, Row, Select } from '../components/Primitives'
import { ErrorBlock, Skeleton } from '../components/StateViews'
import { notify, useField } from '../components/FormKit'

const SONG_PARTS: Array<[string, string]> = [
  ['python', 'Python 环境'],
  ['applio', 'Applio（RVC 推理引擎）'],
  ['separator', '人声分离'],
  ['ffmpeg', 'ffmpeg（混音）'],
  ['weights', '预训练文件（音高、音色特征）'],
  ['separatorModel', '人声分离模型'],
]

function RootPicker({ draft, setDraft, s }: { draft: KithConfig; setDraft: DraftSetter; s: SongStatus }) {
  const val = draft.song.root || ''
  const cur = val || s.defaultRoot
  const [chk, setChk] = useState<SongStatus['rootCheck'] | null>(null)
  useEffect(() => {
    const t = setTimeout(() => { void get<NonNullable<SongStatus['rootCheck']>>('/song/root/check?path=' + encodeURIComponent(cur)).then(setChk) }, 300)
    return () => clearTimeout(t)
  }, [cur])
  const pick = (root: string) => setDraft(setPath(draft, 'song.root', root === s.defaultRoot ? '' : root))
  return (
    <div className="ab-w-full">
      <div className="ab-flex ab-gap-2 ab-w-full">
        <input className="ab-input ab-grow-wide" value={val} placeholder={'留空 = 默认位置（' + s.defaultRoot + '）'} onChange={(e) => setDraft(setPath(draft, 'song.root', e.target.value))} />
        <Btn small={true} kind={val ? 'ghost' : 'primary'} onClick={() => pick(s.defaultRoot)}>{val ? '用默认位置' : '默认位置'}</Btn>
      </div>
      {chk ? (
        <div className={cx('ab-small ab-mt-1', !chk.ok || chk.warn ? 'ab-warn-text' : 'ab-sub-text')}>
          {!chk.ok ? chk.message : ['装在 ' + cur, chk.freeGB !== null && chk.freeGB !== undefined ? '这个磁盘还剩 ' + chk.freeGB + ' GB' : '', chk.warn].filter(Boolean).join('；')}
        </div>
      ) : null}
      {val && val !== s.root && s.voices.length ? <div className="ab-muted ab-small ab-mt-1">换位置后，已导入的音色要重新导入（或把原来的 models 文件夹搬过去）</div> : null}
    </div>
  )
}

function InstallProgress({ inst }: { inst: SongInstallState }) {
  const pr = inst.progress
  const now = Date.now()
  const steps: string[] = inst.steps || []
  return (
    <div className="ab-install">
      <div className="ab-install-steps">
        {steps.map((name, i) => (
          <div key={i} className={cx('st', i < inst.stepIndex && 'done', i === inst.stepIndex && 'on')} title={name}>
            <i>{i < inst.stepIndex ? '✓' : i + 1}</i>
            <span>{name.replace(/（.*?）/g, '')}</span>
          </div>
        ))}
      </div>
      <div className="ab-flex ab-mt-3">
        <i className="ab-spin" />
        <b>{'第 ' + (inst.stepIndex + 1) + ' / ' + steps.length + ' 步：' + (inst.step || '')}</b>
        <div className="ab-spacer" />
        <span className="ab-muted ab-small">{'这一步 ' + fmtDur(now - inst.stepAt) + ' · 总共 ' + fmtDur(now - inst.startedAt)}</span>
      </div>
      {inst.stepHint ? <div className="ab-muted ab-small ab-mt-1">{'预计：' + inst.stepHint}</div> : null}
      {pr && pr.kind === 'download' ? (
        <div className="ab-install-dl">
          <div><small>已下载</small><b>{fmtBytes(pr.done)}</b></div>
          <div><small>当前网速</small><b className={pr.speed < 20 * 1024 ? 'ab-warn-text' : undefined}>{fmtBytes(pr.speed) + '/s'}</b></div>
          {pr.speed < 20 * 1024 ? <div className="ab-small ab-warn-text ab-grow-wide">很慢的话：打开「用国内镜像下载」后重新点安装（已下好的不会重下），或者开着代理</div> : null}
        </div>
      ) : null}
      {pr && pr.kind === 'file' && pr.total ? (
        <div className="ab-mt-3">
          <div className="ab-flex ab-small">
            <span>{pr.name}</span>
            <div className="ab-spacer" />
            <span>{fmtBytes(pr.done) + ' / ' + fmtBytes(pr.total) + '（' + Math.round((pr.done / pr.total) * 100) + '%）'}</span>
          </div>
          <div className="ab-mood ab-mt-1"><i style={{ width: Math.round((pr.done / pr.total) * 100) + '%' }} /></div>
        </div>
      ) : null}
    </div>
  )
}

function VoiceImport({ s, toast, onChange }: { s: SongStatus; toast: ToastFn; onChange: () => void }) {
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState('')
  const [profFor, setProfFor] = useState('')
  const [profDir, setProfDir] = useState('')
  const confirm = useConfirm()
  const buildProfile = async (id: string) => {
    const folder = profDir.trim()
    if (!folder) { toast('先填数据集文件夹的完整路径', 'err'); return }
    const r = await post('/song/voice/profile', { id, folder })
    notify(toast, r)
    if (r.ok) { setProfFor(''); setProfDir('') }
    onChange()
  }
  const upload = async (files: FileList | null) => {
    if (!files) return
    for (const file of files) {
      if (!/\.(zip|pth|index|ckpt|yaml)$/i.test(file.name)) { toast('「' + file.name + '」不是 .zip / .pth / .index / .ckpt / .yaml', 'err'); continue }
      setBusy('正在导入「' + file.name + '」（' + Math.round(file.size / 1024 / 1024) + 'MB）…')
      const r = await fetch(API + '/song/import?name=' + encodeURIComponent(file.name), { method: 'POST', body: file })
        .then((x) => x.json() as Promise<{ ok?: boolean; message?: string }>).catch((e: unknown) => ({ ok: false, message: '上传失败：' + errMsg(e) }))
      notify(toast, r)
    }
    setBusy('')
    onChange()
  }
  const pick = () => {
    const inp = document.createElement('input')
    inp.type = 'file'
    inp.multiple = true
    inp.accept = '.zip,.pth,.index,.ckpt,.yaml'
    inp.onchange = () => inp.files && void upload(inp.files)
    inp.click()
  }
  return (
    <Fragment>
      <Card title="音色模型" desc="插件不自带音色。把你有权使用的 RVC 模型导进来：.pth（可以带 .index），或者装着它们的 zip。只存在本机。">
        <div
          className={'ab-drop' + (over ? ' over' : '')}
          role="button"
          tabIndex={0}
          onClick={pick}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pick()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files) }}
        >
          {busy ? <span><i className="ab-spin" />{' ' + busy}</span> : <span>把 .zip / .pth / .index 拖到这里，或者点击选择文件</span>}
        </div>
        {s.parts && !s.parts.separatorModel && (s.separatorLinks || []).length ? (
          <div className="ab-note ab-mt-3">
            <b>人声分离模型下不动？</b> 安装时会自动试好几个源（断了能接着下，太慢会换源）。实在不行，用浏览器或下载工具把下面还缺的文件下好（同一个文件名的几个地址是同一个文件，任选一个），拖进上面这个框就行，插件会核对文件对不对：
            {(s.separatorLinks || []).map((u) => (
              <div key={u} className="ab-flex ab-mt-1">
                <code className="ab-small ab-code-path">{u}</code>
                <Btn small={true} kind="ghost" onClick={() => { void clipboard(u).then(() => toast('复制了', 'ok'), () => toast('复制失败，手动选中复制吧', 'err')) }}>复制</Btn>
              </div>
            ))}
          </div>
        ) : null}
        {s.voices.length && !s.enabled ? <div className="ab-note warn ab-mt-3">音色导入好了，但翻唱开关还没开（这一页最上面），打开并保存后ta才会唱。</div> : null}
        {s.profileJob ? <div className={cx('ab-note ab-mt-3', s.profileJob.ok === false && 'err')}>{(s.profileJob.running ? '⏳ ' : '') + '音色档案「' + (s.profileJob.id || '') + '」：' + (s.profileJob.message || '')}</div> : null}
        {s.voices.length === 0 ? <div className="ab-muted ab-small ab-mt-2">还没有音色。</div> : (
          <div className="ab-list ab-mt-3">
            {s.voices.map((v) => (
              <Fragment key={v.id}>
                <div className="ab-li">
                  <div className="body">
                    <b>{v.id}</b>
                    {v.hasIndex ? <span className="ab-muted ab-small"> · 带 index</span> : null}
                    <span className={cx('ab-small', v.hasProfile ? 'ab-ok-text' : 'ab-sub-text')}>{v.hasProfile ? ' · 有音色档案' : ' · 没有音色档案（不定调、不校正音色）'}</span>
                  </div>
                  <Btn small={true} kind="ghost" disabled={Boolean(s.profileJob && s.profileJob.running)} onClick={() => { setProfFor(profFor === v.id ? '' : v.id); setProfDir('') }}>
                    {profFor === v.id ? '收起' : v.hasProfile ? '重新生成档案' : '生成音色档案'}
                  </Btn>
                  <Btn small={true} kind="ghost" onClick={async () => {
                    if (!(await confirm.ask('删掉音色「' + v.id + '」？', { hint: '连同它的 index 和音色档案一起删。', confirmLabel: '删掉' }))) return
                    const r = await post('/song/voice/delete', { id: v.id })
                    notify(toast, r)
                    onChange()
                  }}>删除</Btn>
                </div>
                {profFor === v.id ? (
                  <div className="ab-flex ab-mt-2 ab-mb-3">
                    <input
                      className="ab-input ab-flex-1"
                      value={profDir}
                      placeholder={'「' + v.id + '」的数据集文件夹完整路径（本人的干声录音，wav / flac / mp3），如 ' + exPath('Downloads/数据集')}
                      onChange={(e) => setProfDir(e.target.value)}
                      onKeyDown={(e) => { if (isEnterSubmit(e)) void buildProfile(v.id) }}
                    />
                    <Btn small={true} kind="primary" disabled={Boolean(s.profileJob && s.profileJob.running)} onClick={() => buildProfile(v.id)}>开始生成</Btn>
                  </div>
                ) : null}
              </Fragment>
            ))}
          </div>
        )}
      </Card>
      {confirm.node}
    </Fragment>
  )
}

export function Song({ st, draft, setDraft, toast }: { st: PanelState; draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  const f = useField(draft, setDraft)
  const [s, setS] = useState<SongStatus | undefined>(st.song)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<SongSearchItem[] | null>(null)
  const [pitch, setPitch] = useState(0)
  const [acct, setAcct] = useState<(SongAccountResponse & { ok?: boolean; message?: string }) | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const reqSeqRef = useRef(0)
  const mountedRef = useRef(true)
  const load = async (signal?: AbortSignal) => {
    const seq = ++reqSeqRef.current
    try {
      const r = await get<SongStatus>('/song/status', { signal })
      if (!mountedRef.current || seq !== reqSeqRef.current || signal?.aborted || r?.aborted) return
      if (r && r.ok !== false) { setS(r); setLoadErr('') } else setLoadErr(r?.message || '读不到翻唱环境')
    } catch (e: unknown) {
      if (mountedRef.current && seq === reqSeqRef.current && !signal?.aborted) setLoadErr('连不上插件：' + errMsg(e))
    }
  }
  useEffect(() => {
    mountedRef.current = true
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    void load(controller?.signal)
    return () => { mountedRef.current = false; controller?.abort() }
  }, [])
  const songBusy = Boolean(s && (s.install.running || s.profileJob?.running || s.current || s.queue.length))
  usePolling(load, 3000, [songBusy], { enabled: songBusy, immediate: false })
  if (loadErr) return <div className="ab-grid"><ErrorBlock title="读不到翻唱环境" message={loadErr} hint="翻唱环境装在本机数据目录；装没装都能在这一页查看。" onRetry={() => { void load() }} /></div>
  if (!s) return <div className="ab-grid"><Skeleton kind="card" label="正在检查翻唱环境" /><Skeleton kind="row" rows={4} label="正在检查翻唱环境" /></div>
  const search = async () => { if (!q.trim()) return; setFound(null); const r = await get<SongSearchResponse>('/song/search?q=' + encodeURIComponent(q)); setFound(r.list || []); if (!r.ok) toast(r.message, 'err') }
  const sing = async (song: SongSearchItem) => { const r = await post('/song/request', { songId: song.id, song: song.name, pitch }); notify(toast, r); void load() }
  const voices = s.voices.map((v) => ({ value: v.id, label: v.id, desc: v.hasIndex ? '带 .index' : '' }))

  return (
    <div className="ab-grid">
      <Card title="翻唱" right={f.sw('song.enabled')} desc="让ta用自己的声音唱歌：点歌 → 从网易云下载 → 分离人声和伴奏 → 用 RVC 换成ta的声音 → 混音 → 发语音条。管理员在 QQ 里说「唱首歌」，或者发 /sing 歌名 都行。">
        <div className={cx('ab-note', s.ready ? '' : 'warn')}>{s.message}</div>
        <div className="ab-checks ab-mt-3">
          {SONG_PARTS.map(([k, label]) => <div key={k} className={cx('ab-check', s.parts[k] && 'done')}><i>{s.parts[k] ? '✓' : '·'}</i>{label}</div>)}
          <div className={cx('ab-check', s.voices.length > 0 && 'done')} title={s.voices.map((v) => v.id).join('、')}>
            <i>{s.voices.length ? '✓' : '·'}</i>
            {s.voices.length ? '音色模型 ×' + s.voices.length : '音色模型（在下面导入）'}
          </div>
        </div>
        {s.install.running ? null : (
          <div className="ab-mt-3">
            <Row className="ab-block" label="装到哪里" hint="装完约 5 GB，音色模型也放这里。改了要先保存设置再点安装"><RootPicker draft={draft} setDraft={setDraft} s={s} /></Row>
            <Row label="下载源" hint="自动：安装前先测一下，官方源慢就用国内镜像（阿里云 / 南京大学 / npmmirror）">
              <Select value={draft.song.pypiMirror || 'auto'} width={220} onChange={(v) => setDraft(setPath(draft, 'song.pypiMirror', v))} options={[{ value: 'auto', label: '自动（推荐）' }, { value: 'cn', label: '一直用国内镜像' }, { value: 'off', label: '只用官方源' }]} />
            </Row>
          </div>
        )}
        <div className="ab-flex ab-mt-3">
          <Btn kind="primary" small={true} disabled={s.install.running || (draft.song.root || '') !== (st.config.song.root || '')} onClick={async () => { const r = await post('/song/install'); toast(r.message); setTimeout(load, 800) }}>
            {s.install.running ? <Fragment><i className="ab-spin" /> 正在安装…</Fragment> : Object.values(s.parts).every(Boolean) ? '重新检查 / 修复安装' : '一键安装'}
          </Btn>
          <span className="ab-muted ab-small">
            {(draft.song.root || '') !== (st.config.song.root || '') ? '安装位置改了，先保存设置' : 'Apple 芯片用 MPS 加速（Intel Mac 只能用 CPU，会很慢）' + '；装在 ' + s.root}
          </span>
        </div>
        {s.install.running ? <InstallProgress inst={s.install} /> : null}
        {s.install.ok === true && !s.install.running ? <div className="ab-note ab-mt-2">{'✓ ' + s.install.message}</div> : null}
        {s.install.log.length ? (
          <details className="ab-mt-2">
            <summary className="ab-muted ab-small ab-clickable">详细日志</summary>
            <div className="ab-logs ab-sec-logs">{s.install.log.slice(-20).join('\n')}</div>
          </details>
        ) : null}
        {s.install.ok === false && !s.install.running ? (
          <div className="ab-note err ab-mt-2">
            <div>{s.install.message}</div>
            <div className="ab-flex ab-mt-2">
              <Btn small={true} kind="primary" onClick={async () => { const r = await post('/song/install'); toast(r.message); setTimeout(load, 800) }}>再试一次</Btn>
              <Btn small={true} onClick={() => { void clipboard(['Kith ' + st.version + ' 翻唱安装失败', s.install.message, '', s.install.error || '', '', ...(s.install.log || []).slice(-30)].join('\n')).then(() => toast('报错复制好了，发给作者就行', 'ok'), () => toast('复制失败，展开「详细日志」手动复制吧', 'err')) }}>复制报错</Btn>
              <span className="ab-muted ab-small">已经下好的部分不会重下</span>
            </div>
          </div>
        ) : null}
      </Card>
      <VoiceImport s={s} toast={toast} onChange={load} />
      <Card title="声音" desc="用哪个音色唱、默认变调和语音条的长度。">
        <Row label="音色">{voices.length ? <Select value={draft.song.voice || (voices[0] && voices[0].value)} options={voices} onChange={(v) => setDraft(setPath(draft, 'song.voice', v))} /> : <span className="ab-muted">还没有模型</span>}</Row>
        <Row label="默认变调" hint="ta自己点歌时会按原唱男声 / 女声定，这里是你在面板里试唱时的默认值">{f.range('song.pitch', -12, 12, 1, (v) => (v > 0 ? '+' : '') + v + ' 半音')}</Row>
        <Row label="先找本地原唱" hint="点歌时先在本地音乐文件夹里找（文件名「歌名 - 歌手[专辑]」，网易云下载的默认格式），找到就不去网易云下；歌名对上就用">{f.sw('song.localMusic')}</Row>
        {draft.song.localMusic !== false ? <Row label="本地音乐文件夹" hint="留空 = 用户目录下的「音乐 / Music」，会往下找 3 层">{f.text('song.localMusicDir', { size: 'wide', placeholder: exPath('Music') })}</Row> : null}
        <Row label="语音条最长" hint="歌比这个长就截一段">{f.range('song.maxVoiceSec', 30, 300, 10, (v) => v + ' 秒')}</Row>
        <Row label="截哪一段">{f.choices('song.clipStart', [{ value: 'auto', label: '副歌附近', desc: '从全曲大约 30% 的地方开始' }, { value: 'head', label: '从头开始' }])}</Row>
        <Row label="人声音量">{f.range('song.vocalVolume', 0.2, 2, 0.05, (v) => Math.round(v * 100) + '%')}</Row>
        <Row label="伴奏音量">{f.range('song.instVolume', 0.1, 2, 0.05, (v) => Math.round(v * 100) + '%')}</Row>
        <Row label="只有管理员能点歌">{f.sw('song.ownerOnly')}</Row>
      </Card>
      <Card fold="song-effects" title="翻唱效果" right={f.sw('song.enhance.enabled')} desc="换声前后的处理。关掉总开关就是最简单的「整条人声换一遍」。自动定调和音色校正要这个音色有「音色档案」（上面音色列表里生成）。">
        {draft.song.enhance && draft.song.enhance.enabled !== false ? (
          <Fragment>
            <Row label="去混响" hint="分离出的人声先去掉混响、回声再换声；去完反而变噪的段落自动换回原人声">{f.sw('song.enhance.dereverb')}</Row>
            <Row label="拆主唱和伴唱" hint="两个人同时唱（和声、合唱）时各自换声再合起来，不容易破音；多花两三分钟">{f.sw('song.enhance.splitBacking')}</Row>
            <Row label="对唱时分男女声" hint="点歌说了「对唱」时，先把男声、女声分开各自换，换人处不破音（会先确认真的是男女对唱）">{f.sw('song.enhance.duetSplit')}</Row>
            <Row label="自动定调、挪八度" hint="按音色档案里的音域整首挪调（伴奏跟着挪，要装 rubberband），离音域太远的段落（比如对唱里的男声）挪整八度">{f.sw('song.enhance.autoKey')}</Row>
            <Row label="音色校正" hint="按音色档案里本人的声音逐首校正频段（换声出来常常发闷）">{f.sw('song.enhance.toneMatch')}</Row>
            <Row label="伴唱音量跟原来走" hint="0 = 完全跟原来的音量（背景和声、戏腔原本很轻，换完不会变得和主唱一样响）">{f.range('song.enhance.backEnvelope', 0, 1, 0.05, (v) => v.toFixed(2))}</Row>
          </Fragment>
        ) : null}
        <Row label="特征检索比例" hint="越高越像模型里的音色，太高可能含糊；没有 .index 时不起作用">{f.range('song.indexRate', 0, 1, 0.05, (v) => v.toFixed(2))}</Row>
        <Row label="音量包络" hint="0 = 跟原唱的音量起伏，1 = 用换声出来的">{f.range('song.volumeEnvelope', 0, 1, 0.05, (v) => v.toFixed(2))}</Row>
        <Row label="清辅音保护" hint="保护「s、sh、呼吸声」不被换得发怪；0.5 = 不保护">{f.range('song.protect', 0, 0.5, 0.01, (v) => v.toFixed(2))}</Row>
      </Card>
      <Card fold="song-netease" title="网易云音乐" desc="不登录也能唱免费歌；会员歌、版权歌要填网易云的 Cookie。">
        <Row label="Cookie（MUSIC_U）" hint="电脑浏览器登录 music.163.com → F12 → 应用 / 存储 → Cookie → 复制 MUSIC_U 的值。只存在本机，不显示">{f.secret('song.neteaseCookie', { size: 'wide' })}</Row>
        <div className="ab-flex ab-mt-2">
          <Btn small={true} onClick={async () => { const r = await get('/song/account'); setAcct(r) }}>检查登录</Btn>
          {acct ? <span className={cx('ab-small', acct.ok ? 'ab-ok-text' : 'ab-warn-text')}>{acct.ok ? '已登录：' + acct.nickname + (acct.vip ? '（会员）' : '（不是会员，只能下免费歌）') : acct.message}</span> : null}
        </div>
      </Card>
      <Card title="试唱" desc="搜一首歌让ta唱，做好会发到你的 QQ 私聊。">
        <div className="ab-flex ab-wrap">
          <input className="ab-input ab-grow-wide" placeholder="歌名，可以带歌手：小幸运 田馥甄" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (isEnterSubmit(e)) void search() }} />
          <Btn small={true} onClick={search} disabled={!q.trim()}>搜索</Btn>
          <span className="ab-muted ab-small">变调</span>
          <input className="ab-input sm" type="number" min={-24} max={24} value={pitch} onChange={(e) => setPitch(Number(e.target.value) || 0)} />
        </div>
        {found === null ? null : found.length === 0 ? <div className="ab-muted ab-mt-2">没搜到</div> : (
          <div className="ab-scroll-table ab-mt-3">
            <table className="ab-table">
              <tbody>
                {found.map((x) => (
                  <tr key={x.id}>
                    <td>{x.name}{x.vip ? <span className="ab-badge ab-ml-1">会员</span> : null}</td>
                    <td className="ab-muted">{x.artists}</td>
                    <td className="ab-muted">{Math.floor(x.durationSec / 60) + ':' + String(x.durationSec % 60).padStart(2, '0')}</td>
                    <td><Btn small={true} kind="primary" disabled={!s.ready || !draft.song.enabled} onClick={() => sing(x)}>唱给我听</Btn></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!draft.song.enabled ? <div className="ab-muted ab-small ab-mt-2">先打开上面的「翻唱」开关并保存。</div> : null}
        {s.current ? <div className="ab-note ab-mt-3"><i className="ab-spin" />{' 正在唱「' + s.current.title + '」：' + s.current.stage + (s.queue.length ? '（后面还有 ' + s.queue.length + ' 首）' : '')}</div> : null}
        {s.history.length ? (
          <div className="ab-list ab-mt-3">
            {s.history.map((x, i) => (
              <div key={i} className="ab-li">
                <div className="meta">{timeAgo(x.at)}</div>
                <div className="body">{(x.ok ? '✓ ' : '✗ ') + x.title + (x.voice ? ' · ' + x.voice + (x.pitch ? ' ' + (x.pitch > 0 ? '+' : '') + x.pitch : '') : '')}<div className="ab-muted ab-small">{x.message}</div></div>
              </div>
            ))}
          </div>
        ) : null}
      </Card>
    </div>
  )
}
