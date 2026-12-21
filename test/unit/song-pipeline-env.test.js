// 翻唱 DSP Python 脚本环境变量与默认路径单测：验证 KITH_* > AURABOT_* > ~/Kith/rvc/Applio 优先级。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..', '..')
const PIPELINE_DIR = join(ROOT, 'src', 'song', 'pipeline')
const APPLIO_SCRIPTS = ['gender_check.py', 'key_plan.py', 'tone_match.py', 'voice_profile.py']

/** 创建轻量级 Python 第三方库桩（numpy / soundfile / scipy.signal），避免单测依赖外部 venv。 */
function createPythonStubs(baseDir) {
  const stubDir = join(baseDir, 'py-stubs')
  mkdirSync(join(stubDir, 'scipy'), { recursive: true })
  writeFileSync(join(stubDir, 'numpy.py'), '# stub for offline unit test\n', 'utf8')
  writeFileSync(join(stubDir, 'soundfile.py'), '# stub for offline unit test\n', 'utf8')
  writeFileSync(join(stubDir, 'scipy', '__init__.py'), '', 'utf8')
  writeFileSync(join(stubDir, 'scipy', 'signal.py'), 'def firwin2(*a, **kw): pass\ndef oaconvolve(*a, **kw): pass\n', 'utf8')
  return stubDir
}

/**
 * 在隔离环境中以模块方式加载单个翻唱 .py 脚本并返回检测结果。
 * @param {string} scriptName
 * @param {string} stubDir
 * @param {Record<string, string | undefined>} envOverrides
 */
function inspectScript(scriptName, stubDir, envOverrides) {
  const scriptPath = join(PIPELINE_DIR, scriptName)
  const pyCode = [
    'import importlib.util, json, sys',
    `spec = importlib.util.spec_from_file_location('mod', ${JSON.stringify(scriptPath)})`,
    'mod = importlib.util.module_from_spec(spec)',
    'spec.loader.exec_module(mod)',
    'out = {"applio": getattr(mod, "APPLIO", None), "sys_path_head": sys.path[:2]}',
    'if hasattr(mod, "DOWN_MAX"):',
    '  out["down_max"] = mod.DOWN_MAX',
    '  out["up_max"] = mod.UP_MAX',
    '  out["floor_p10"] = mod.FLOOR_P10',
    '  out["center"] = mod.CENTER',
    'if hasattr(mod, "reference"):',
    '  out["tone_ref"] = mod.reference()',
    'print(json.dumps(out))',
  ].join('\n')

  /** @type {Record<string, string>} */
  const env = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue
    if (k.startsWith('KITH_') || k.startsWith('AURABOT_')) continue
    env[k] = v
  }
  env.PYTHONPATH = stubDir
  env.PYTHONDONTWRITEBYTECODE = '1'
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined) delete env[k]
    else env[k] = v
  }
  const stdout = execFileSync('python3', ['-B', '-c', pyCode], { env, encoding: 'utf8', timeout: 15_000 })
  return JSON.parse(stdout.trim())
}

test('全部 4 个翻唱 DSP 脚本：KITH_APPLIO > AURABOT_APPLIO > ~/Kith/rvc/Applio', (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-py-env-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const stubDir = createPythonStubs(work)
  const fakeHome = join(work, 'home')
  mkdirSync(fakeHome, { recursive: true })

  for (const script of APPLIO_SCRIPTS) {
    // 1) 未设置任何环境变量 -> 默认 ~/Kith/rvc/Applio
    const def = inspectScript(script, stubDir, { HOME: fakeHome })
    assert.equal(def.applio, join(fakeHome, 'Kith', 'rvc', 'Applio'), `${script} 默认路径应为 ~/Kith/rvc/Applio`)
    assert.ok(def.sys_path_head.includes(def.applio), `${script} 应将 APPLIO 插入 sys.path 前部`)

    // 2) 仅设置旧 AURABOT_APPLIO -> 兼容回落
    const legacyPath = join(work, 'legacy-applio')
    const leg = inspectScript(script, stubDir, { HOME: fakeHome, AURABOT_APPLIO: legacyPath })
    assert.equal(leg.applio, legacyPath, `${script} 未设 KITH_APPLIO 时应回落 AURABOT_APPLIO`)

    // 3) 同时设置 KITH_APPLIO 与 AURABOT_APPLIO -> KITH_APPLIO 优先
    const kithPath = join(work, 'kith-applio')
    const pri = inspectScript(script, stubDir, { HOME: fakeHome, KITH_APPLIO: kithPath, AURABOT_APPLIO: legacyPath })
    assert.equal(pri.applio, kithPath, `${script} 应优先读取 KITH_APPLIO`)

    // 4) 显式将 KITH_APPLIO 设为空串 -> 不回落 AURABOT_APPLIO，直接走默认 ~/Kith/rvc/Applio
    const emptyKith = inspectScript(script, stubDir, { HOME: fakeHome, KITH_APPLIO: '', AURABOT_APPLIO: legacyPath })
    assert.equal(emptyKith.applio, join(fakeHome, 'Kith', 'rvc', 'Applio'), `${script} KITH_APPLIO='' 不应回落旧 AURABOT_APPLIO`)
  }
})

test('key_plan.py：KITH_VOICE_PROFILE 与 KITH_KEY_SHIFT 优先于 AURABOT_* 且支持回落', (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-keyplan-env-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const stubDir = createPythonStubs(work)
  const fakeHome = join(work, 'home')
  mkdirSync(fakeHome, { recursive: true })

  const kithProf = join(work, 'kith.profile.json')
  const legacyProf = join(work, 'legacy.profile.json')
  writeFileSync(kithProf, JSON.stringify({ range: { floorP10: 245, center: 390 } }), 'utf8')
  writeFileSync(legacyProf, JSON.stringify({ range: { floorP10: 195, center: 310 } }), 'utf8')

  // 默认值
  const def = inspectScript('key_plan.py', stubDir, { HOME: fakeHome })
  assert.equal(def.floor_p10, 220)
  assert.equal(def.center, 347)
  assert.equal(def.down_max, 6)
  assert.equal(def.up_max, 3)

  // 回落 AURABOT_VOICE_PROFILE 与 AURABOT_KEY_SHIFT='0'
  const leg = inspectScript('key_plan.py', stubDir, {
    HOME: fakeHome,
    AURABOT_VOICE_PROFILE: legacyProf,
    AURABOT_KEY_SHIFT: '0',
  })
  assert.equal(leg.floor_p10, 195)
  assert.equal(leg.center, 310)
  assert.equal(leg.down_max, 0)
  assert.equal(leg.up_max, 0)

  // KITH_VOICE_PROFILE 优先于 AURABOT_VOICE_PROFILE；KITH_KEY_SHIFT='0' 禁用整首变调
  const kithZero = inspectScript('key_plan.py', stubDir, {
    HOME: fakeHome,
    KITH_VOICE_PROFILE: kithProf,
    AURABOT_VOICE_PROFILE: legacyProf,
    KITH_KEY_SHIFT: '0',
    AURABOT_KEY_SHIFT: '1',
  })
  assert.equal(kithZero.floor_p10, 245)
  assert.equal(kithZero.center, 390)
  assert.equal(kithZero.down_max, 0)
  assert.equal(kithZero.up_max, 0)

  // KITH_KEY_SHIFT='1' 显式覆盖旧 AURABOT_KEY_SHIFT='0'
  const kithOverride = inspectScript('key_plan.py', stubDir, {
    HOME: fakeHome,
    KITH_KEY_SHIFT: '1',
    AURABOT_KEY_SHIFT: '0',
  })
  assert.equal(kithOverride.down_max, 6)
  assert.equal(kithOverride.up_max, 3)

  // 显式将 KITH_VOICE_PROFILE / KITH_KEY_SHIFT 设为空串 -> 不回落 AURABOT_*
  const kithEmpty = inspectScript('key_plan.py', stubDir, {
    HOME: fakeHome,
    KITH_VOICE_PROFILE: '',
    AURABOT_VOICE_PROFILE: legacyProf,
    KITH_KEY_SHIFT: '',
    AURABOT_KEY_SHIFT: '0',
  })
  assert.equal(kithEmpty.floor_p10, 220)
  assert.equal(kithEmpty.center, 347)
  assert.equal(kithEmpty.down_max, 6)
  assert.equal(kithEmpty.up_max, 3)
})

test('tone_match.py：KITH_VOICE_PROFILE 优先于 AURABOT_VOICE_PROFILE 且缺失时返回 None', (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-tonematch-env-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const stubDir = createPythonStubs(work)
  const fakeHome = join(work, 'home')
  mkdirSync(fakeHome, { recursive: true })

  const kithProf = join(work, 'kith.profile.json')
  const legacyProf = join(work, 'legacy.profile.json')
  writeFileSync(kithProf, JSON.stringify({ tone: { bands_db: [-10, -20], tag: 'kith' } }), 'utf8')
  writeFileSync(legacyProf, JSON.stringify({ tone: { bands_db: [-30, -40], tag: 'legacy' } }), 'utf8')

  const noneRes = inspectScript('tone_match.py', stubDir, { HOME: fakeHome })
  assert.equal(noneRes.tone_ref, null)

  const legRes = inspectScript('tone_match.py', stubDir, { HOME: fakeHome, AURABOT_VOICE_PROFILE: legacyProf })
  assert.equal(legRes.tone_ref?.tag, 'legacy')

  const kithRes = inspectScript('tone_match.py', stubDir, {
    HOME: fakeHome,
    KITH_VOICE_PROFILE: kithProf,
    AURABOT_VOICE_PROFILE: legacyProf,
  })
  assert.equal(kithRes.tone_ref?.tag, 'kith')

  const emptyRes = inspectScript('tone_match.py', stubDir, {
    HOME: fakeHome,
    KITH_VOICE_PROFILE: '',
    AURABOT_VOICE_PROFILE: legacyProf,
  })
  assert.equal(emptyRes.tone_ref, null)
})

test('src/song/pipeline/*.py 不再残留 ~/Aurabot 默认路径', () => {
  const pyFiles = readdirSync(PIPELINE_DIR).filter((f) => f.endsWith('.py'))
  assert.equal(pyFiles.length, 6)
  for (const file of pyFiles) {
    const src = readFileSync(join(PIPELINE_DIR, file), 'utf8')
    assert.equal(src.includes('~/Aurabot'), false, `${file} 不应包含旧默认路径 ~/Aurabot`)
  }
})
