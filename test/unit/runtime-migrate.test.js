// 运行时底座零软链彻底搬迁与 venv 原地重写单测（全程在 os.tmpdir() 隔离执行，绝不触碰真实 ~）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { RUNTIME_VENV_SPECS } from '../../src/core/runtime-manifest.js'
import { ensureRuntimeMigrated, migrateLegacyRuntime, resetRuntimeMigrationState } from '../../src/core/runtime-migrate.js'

/** @param {string} p @param {string} [body] */
function touch(p, body = '') {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, body, 'utf8')
}

/** 构造模拟老环境（~/Kith/mind/{bin/uv,python} + 5 套受管 venv + 模型文件）。 */
function seedLegacyFixture(fakeHome, { extraUserBinFile = false } = {}) {
  const legacyRoot = join(fakeHome, 'Kith', 'mind')
  const legacyPy = join(legacyRoot, 'python')
  const pyDistDir = join(legacyPy, 'cpython-3.13.18-macos-aarch64-none')
  const pyBinDir = join(pyDistDir, 'bin')
  const realPy313 = join(pyBinDir, 'python3.13')

  touch(realPy313, '#!/bin/sh\necho py313\n')
  chmodSync(realPy313, 0o755)
  // uv python install 会在 python/bin/ 留下绝对路径软链与相对路径软链
  mkdirSync(join(legacyPy, 'bin'), { recursive: true })
  symlinkSync(realPy313, join(legacyPy, 'bin', 'python3.13'))
  symlinkSync('python3.13', join(legacyPy, 'bin', 'python3'))

  // 旧 uv 二进制与临时下载目录
  const legacyUv = join(legacyRoot, 'bin', 'uv')
  touch(legacyUv, '#!/bin/sh\necho uv\n')
  chmodSync(legacyUv, 0o755)
  if (extraUserBinFile) touch(join(legacyRoot, 'bin', 'my-custom-tool'), 'user-tool')
  touch(join(legacyRoot, 'downloads-uv', 'uv.zip'), 'stale-zip')

  // 真实心智模型目录（搬迁必须完整保留）
  touch(join(legacyRoot, 'models', 'Qwen3.5-9B-mlx4', 'config.json'), '{"ok":true}')

  // 全部 5 套受管 venv
  const venvDirs = RUNTIME_VENV_SPECS.map((s) => s.defaultPath(fakeHome))
  for (const venvDir of venvDirs) {
    mkdirSync(join(venvDir, 'bin'), { recursive: true })
    const cfg = [
      `home = ${pyBinDir}`,
      'implementation = CPython',
      'uv = 0.13.7',
      'version_info = 3.13.18',
      'include-system-site-packages = false',
      `base-prefix = ${pyDistDir}`,
      `base-exec-prefix = ${pyDistDir}`,
      `base-executable = ${realPy313}`,
      `unrelated-prefix = ${legacyPy}2/bin`,
    ].join('\n') + '\n'
    writeFileSync(join(venvDir, 'pyvenv.cfg'), cfg, 'utf8')
    symlinkSync(realPy313, join(venvDir, 'bin', 'python'))
    symlinkSync(realPy313, join(venvDir, 'bin', 'python3'))
    symlinkSync(realPy313, join(venvDir, 'bin', 'python3.13'))
  }

  return { legacyRoot, legacyPy, venvDirs, pyDistName: 'cpython-3.13.18-macos-aarch64-none' }
}

/** 隔离 KITH_PYTHON_ROOT 环境变量，避免测试互相干扰。 */
function isolatePyRootEnv(t) {
  const prev = process.env.KITH_PYTHON_ROOT
  delete process.env.KITH_PYTHON_ROOT
  resetRuntimeMigrationState()
  t.after(() => {
    if (prev === undefined) delete process.env.KITH_PYTHON_ROOT
    else process.env.KITH_PYTHON_ROOT = prev
    resetRuntimeMigrationState()
  })
}

test('全新环境（无旧 mind/python 与 mind/bin/uv）：安全 noop，零错误', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-fresh-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const res = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(res.skipped, false)
  assert.equal(res.migratedPython, false)
  assert.equal(res.migratedUv, false)
  assert.equal(res.cleanedLegacyBin, false)
  assert.deepEqual(res.rewrittenVenvs, [])
  assert.deepEqual(res.brokenVenvs, [])
  assert.deepEqual(res.errors, [])
  assert.equal(existsSync(join(fakeHome, 'Kith', 'runtime')), false)
})

test('完整老环境彻底搬迁：零旧软链残留、5 套 venv 原地重写、幂等且保留用户数据', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-full-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const { legacyRoot, legacyPy, venvDirs, pyDistName } = seedLegacyFixture(fakeHome)
  const runtimeRoot = join(fakeHome, 'Kith', 'runtime')
  const targetPy = join(runtimeRoot, 'python')
  const expectedPy313 = join(targetPy, pyDistName, 'bin', 'python3.13')

  const res = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(res.skipped, false)
  assert.equal(res.migratedPython, true)
  assert.equal(res.migratedUv, true)
  assert.equal(res.cleanedLegacyBin, true)
  assert.equal(res.rewrittenVenvs.length, 5)
  assert.deepEqual(res.brokenVenvs, [])
  assert.deepEqual(res.errors, [])

  // 新底座完整就位
  const uvDest = join(runtimeRoot, 'bin', 'uv')
  assert.equal(existsSync(uvDest), true)
  assert.ok(statSync(uvDest).mode & 0o100, '迁移后的 uv 应保持可执行权限')
  assert.equal(existsSync(expectedPy313), true)
  assert.equal(readlinkSync(join(targetPy, 'bin', 'python3.13')), expectedPy313, 'runtime/python/bin 绝对软链已重写')
  assert.equal(readlinkSync(join(targetPy, 'bin', 'python3')), 'python3.13', '相对路径软链应保持原样')

  // 旧路径彻底消失（含 lstatSync 检查，零软链残留）
  for (const gone of [legacyPy, join(legacyRoot, 'bin', 'uv'), join(legacyRoot, 'bin'), join(legacyRoot, 'downloads-uv')]) {
    assert.equal(existsSync(gone), false, `${gone} 应彻底删除`)
    assert.equal(lstatSync(gone, { throwIfNoEntry: false }), undefined, `${gone} 不得残留软链`)
  }

  // 全部 5 套 venv 原地改写完毕且全部健康指向真实可执行文件
  for (const venvDir of venvDirs) {
    const cfg = readFileSync(join(venvDir, 'pyvenv.cfg'), 'utf8')
    assert.ok(cfg.includes(`home = ${join(targetPy, pyDistName, 'bin')}`), `${venvDir} pyvenv.cfg home 应指向 runtime/python`)
    assert.ok(cfg.includes(`base-executable = ${expectedPy313}`), `${venvDir} base-executable 应指向 runtime/python`)
    assert.equal(cfg.includes(`${legacyPy}/`), false, `${venvDir} pyvenv.cfg 不应残留旧 mind/python/ 引用`)
    assert.ok(cfg.includes(`unrelated-prefix = ${legacyPy}2/bin`), '严格路径边界匹配不得误伤相似前缀 mind/python2')
    for (const binName of ['python', 'python3', 'python3.13']) {
      const linkPath = join(venvDir, 'bin', binName)
      assert.equal(readlinkSync(linkPath), expectedPy313)
      assert.equal(statSync(linkPath).isFile(), true)
    }
  }

  // 心智 env 与 models 完整保留
  assert.equal(existsSync(join(legacyRoot, 'env', 'pyvenv.cfg')), true)
  assert.equal(existsSync(join(legacyRoot, 'models', 'Qwen3.5-9B-mlx4', 'config.json')), true)

  // 幂等性：再次执行无副作用
  const res2 = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(res2.skipped, false)
  assert.equal(res2.migratedPython, false)
  assert.equal(res2.migratedUv, false)
  assert.equal(res2.cleanedLegacyBin, false)
  assert.deepEqual(res2.rewrittenVenvs, [])
  assert.deepEqual(res2.brokenVenvs, [])
  assert.deepEqual(res2.errors, [])
  assert.equal(existsSync(uvDest), true)
  assert.equal(existsSync(expectedPy313), true)
})

test('mind/bin 含第三方用户文件时不误删目录；仅删 uv 残留', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-keepbin-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const { legacyRoot } = seedLegacyFixture(fakeHome, { extraUserBinFile: true })
  const res = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(res.migratedUv, true)
  assert.equal(res.cleanedLegacyBin, false)
  assert.equal(existsSync(join(legacyRoot, 'bin', 'uv')), false)
  assert.equal(readFileSync(join(legacyRoot, 'bin', 'my-custom-tool'), 'utf8'), 'user-tool')
})

test('新旧并存合并、旧软链清理、仅剩未改写 venv 自愈及损坏 venv 仅告警不误删', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-merge-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const legacyRoot = join(fakeHome, 'Kith', 'mind')
  const runtimeRoot = join(fakeHome, 'Kith', 'runtime')
  const legacyPy = join(legacyRoot, 'python')
  const targetPy = join(runtimeRoot, 'python')

  // 1) 新旧并存：runtime/python 已有 3.13.18，mind/python 里还有一个旧版本 3.12.9 与重复 uv
  const existingPy = join(targetPy, 'cpython-3.13.18', 'bin', 'python3.13')
  touch(existingPy, 'new')
  touch(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13'), 'old-dup')
  touch(join(legacyPy, 'cpython-3.12.9', 'bin', 'python3.12'), 'extra-from-old')
  touch(join(runtimeRoot, 'bin', 'uv'), 'new-uv')
  touch(join(legacyRoot, 'bin', 'uv'), 'old-uv')

  const r1 = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(r1.migratedPython, true)
  assert.equal(r1.migratedUv, false, '仅删除冗余旧 uv 副本时不误报 migratedUv=true')
  assert.equal(lstatSync(legacyPy, { throwIfNoEntry: false }), undefined)
  assert.equal(readFileSync(existingPy, 'utf8'), 'new', '已有目标文件不被旧副本覆盖')
  assert.equal(readFileSync(join(targetPy, 'cpython-3.12.9', 'bin', 'python3.12'), 'utf8'), 'extra-from-old', '目标缺项应合并迁入')
  assert.equal(readFileSync(join(runtimeRoot, 'bin', 'uv'), 'utf8'), 'new-uv')

  // 2) legacy/python 本身是历史软链指向 runtime/python -> 仅删除该旧软链，不动目标内容且不误报 migratedPython=true
  symlinkSync(targetPy, legacyPy)
  const r2 = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(r2.migratedPython, false, '仅清理指向目标的旧软链时不误报 migratedPython=true')
  assert.equal(lstatSync(legacyPy, { throwIfNoEntry: false }), undefined)
  assert.equal(existsSync(existingPy), true)

  // 3) 只剩未改写 venv（无旧 python 目录）-> 依然能自愈重写；坏 venv 记入 brokenVenvs 并打 warn，不误删
  const healVenv = join(fakeHome, 'Kith', 'imagegen', 'env')
  mkdirSync(join(healVenv, 'bin'), { recursive: true })
  writeFileSync(join(healVenv, 'pyvenv.cfg'), `home = ${join(legacyPy, 'cpython-3.13.18', 'bin')}\n`, 'utf8')
  symlinkSync(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13'), join(healVenv, 'bin', 'python'))

  const brokenVenv = join(fakeHome, 'Kith', 'pyenv')
  mkdirSync(join(brokenVenv, 'bin'), { recursive: true })
  touch(join(brokenVenv, 'keep-me.txt'), 'preserve')
  symlinkSync(join(legacyPy, 'missing-dist', 'bin', 'python3.13'), join(brokenVenv, 'bin', 'python'))

  const warns = []
  const r3 = migrateLegacyRuntime({ homeDir: fakeHome, log: { warn: (...a) => warns.push(a.join(' ')) } })
  assert.ok(r3.rewrittenVenvs.includes(healVenv))
  assert.equal(readlinkSync(join(healVenv, 'bin', 'python')), existingPy)
  assert.ok(r3.brokenVenvs.includes(brokenVenv))
  assert.ok(warns.some((w) => w.includes(brokenVenv) && /不删|保留|不存在/.test(w)))
  assert.equal(existsSync(join(brokenVenv, 'keep-me.txt')), true, '损坏 venv 绝不擅自删除')
})

test('EXDEV 跨设备搬迁回退：安全复制并保留软链与可执行权限后清理旧路径', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-exdev-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const { legacyRoot, legacyPy, pyDistName } = seedLegacyFixture(fakeHome)
  const runtimeRoot = join(fakeHome, 'Kith', 'runtime')
  const targetPy = join(runtimeRoot, 'python')

  const exdevRename = (src, dst) => {
    // 仅对跨根目录的搬迁模拟 EXDEV；同目录原子替换（.migrate 临时文件/软链）正常执行
    if (dirname(src) !== dirname(dst)) {
      throw Object.assign(new Error('cross-device link not permitted'), { code: 'EXDEV' })
    }
    return renameSync(src, dst)
  }

  const res = migrateLegacyRuntime({ homeDir: fakeHome, renameImpl: exdevRename })
  assert.deepEqual(res.errors, [])
  assert.equal(res.migratedPython, true)
  assert.equal(res.migratedUv, true)
  assert.deepEqual(res.brokenVenvs, [])
  assert.equal(lstatSync(legacyPy, { throwIfNoEntry: false }), undefined)
  assert.equal(lstatSync(join(legacyRoot, 'bin', 'uv'), { throwIfNoEntry: false }), undefined)
  assert.ok(statSync(join(runtimeRoot, 'bin', 'uv')).mode & 0o100)
  assert.equal(
    readlinkSync(join(targetPy, 'bin', 'python3.13')),
    join(targetPy, pyDistName, 'bin', 'python3.13'),
  )
})

test('KITH_PYTHON_ROOT 跳过保护、extraVenvDirs 自定义翻唱目录重写与 ensureRuntimeMigrated 幂等缓存', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-env-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const { legacyPy, pyDistName } = seedLegacyFixture(fakeHome)
  const customSongEnv = join(fakeHome, 'MyCustomRvc', 'env')
  mkdirSync(join(customSongEnv, 'bin'), { recursive: true })
  writeFileSync(join(customSongEnv, 'pyvenv.cfg'), `home = ${join(legacyPy, pyDistName, 'bin')}\n`, 'utf8')
  symlinkSync(join(legacyPy, pyDistName, 'bin', 'python3.13'), join(customSongEnv, 'bin', 'python'))

  // 1) 设置非默认 KITH_PYTHON_ROOT -> 跳过搬迁，不碰旧目录
  process.env.KITH_PYTHON_ROOT = join(fakeHome, 'custom-py-root')
  const skipped = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(skipped.skipped, true)
  assert.equal(skipped.reason, 'custom_python_root')
  assert.equal(existsSync(legacyPy), true, '跳过时不得移动旧目录')

  // 2) 取消 KITH_PYTHON_ROOT -> 通过 ensureRuntimeMigrated 搬迁并重写 extraVenvDirs
  delete process.env.KITH_PYTHON_ROOT
  const first = ensureRuntimeMigrated({ homeDir: fakeHome, extraVenvDirs: [customSongEnv] })
  assert.equal(first.migratedPython, true)
  assert.ok(first.rewrittenVenvs.includes(customSongEnv))
  assert.equal(
    readlinkSync(join(customSongEnv, 'bin', 'python')),
    join(fakeHome, 'Kith', 'runtime', 'python', pyDistName, 'bin', 'python3.13'),
  )

  // 3) 进程内再次调用 ensureRuntimeMigrated 直接命中缓存返回同一结果
  const second = ensureRuntimeMigrated({ homeDir: fakeHome })
  assert.equal(second, first)
})

test('legacy/python 为指向外部目录的符号链接时：搬迁真实目录、删除旧软链并重写 venv', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-extlink-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const externalPy = join(fakeHome, 'ExternalPyStore')
  const extRealBin = join(externalPy, 'cpython-3.13.18', 'bin', 'python3.13')
  touch(extRealBin, '#!/bin/sh\necho ext\n')
  chmodSync(extRealBin, 0o755)

  const legacyPy = join(fakeHome, 'Kith', 'mind', 'python')
  mkdirSync(dirname(legacyPy), { recursive: true })
  symlinkSync(externalPy, legacyPy)

  const mindVenv = join(fakeHome, 'Kith', 'mind', 'env')
  mkdirSync(join(mindVenv, 'bin'), { recursive: true })
  writeFileSync(join(mindVenv, 'pyvenv.cfg'), `home = ${join(externalPy, 'cpython-3.13.18', 'bin')}\n`, 'utf8')
  symlinkSync(extRealBin, join(mindVenv, 'bin', 'python'))

  const res = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(res.migratedPython, true)
  assert.deepEqual(res.errors, [])
  assert.deepEqual(res.brokenVenvs, [])
  assert.equal(lstatSync(legacyPy, { throwIfNoEntry: false }), undefined, '旧软链应彻底移除')
  const expectedPy = join(fakeHome, 'Kith', 'runtime', 'python', 'cpython-3.13.18', 'bin', 'python3.13')
  assert.equal(existsSync(expectedPy), true)
  assert.equal(readlinkSync(join(mindVenv, 'bin', 'python')), expectedPy)
})

test('ensureRuntimeMigrated 无旧目录极速 noop 且 local-runner 在 spawn 前触发迁移', async (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-hook-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  // 全新目录快速 noop
  const fast = ensureRuntimeMigrated({ homeDir: fakeHome })
  assert.equal(fast.skipped, false)
  assert.equal(fast.migratedPython, false)
  assert.equal(fast.migratedUv, false)
  assert.equal(ensureRuntimeMigrated({ homeDir: fakeHome }), fast)

  // createLocalModel().ensure() 必须在 spawn 之前执行迁移钩子
  const { EventEmitter } = await import('node:events')
  const { createLocalModel } = await import('../../src/mind-adapter/local-runner.js')
  const modelDir = join(fakeHome, 'model')
  const py = join(fakeHome, 'venv', 'bin', 'python')
  touch(join(modelDir, 'config.json'), '{}')
  touch(join(modelDir, 'model.safetensors'), 'w')
  const order = []
  const runner = createLocalModel({
    python: () => py,
    modelDir: () => modelDir,
    ensureMigrated: () => {
      order.push('migrate')
      // 模拟迁移修复了原本悬空的 venv python，随后 check() 才能看到它
      touch(py, '')
    },
    fetch: async () => ({ ok: order.includes('spawn'), json: async () => ({}) }),
    spawn: () => {
      order.push('spawn')
      const child = Object.assign(new EventEmitter(), { stderr: new EventEmitter(), kill() {} })
      return child
    },
  })
  const ok = await runner.ensure()
  runner.stop()
  assert.equal(ok, true)
  assert.deepEqual(order, ['migrate', 'spawn'], '必须先完成底座迁移/venv 修复再拉起 mlx_lm server')
})

test('EXDEV 合并符号链接子项保真、显式 legacyRoot/runtimeRoot/venvDirs 与 ensureRuntimeMigrated 增量补扫 extraVenvDirs', (t) => {
  isolatePyRootEnv(t)
  const work = mkdtempSync(join(tmpdir(), 'kith-mig-inc-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))

  const legacyRoot = join(work, 'old-root')
  const runtimeRoot = join(work, 'new-root')
  const legacyPy = join(legacyRoot, 'python')
  const targetPy = join(runtimeRoot, 'python')
  const realPy = join(targetPy, 'cpython-3.13.18', 'bin', 'python3.13')
  touch(realPy, '#!/bin/sh\n')
  chmodSync(realPy, 0o755)

  // legacyPy/bin 中有一个缺失的符号链接子项，在 EXDEV 合并下必须保持为符号链接而非解引用
  mkdirSync(join(legacyPy, 'bin'), { recursive: true })
  symlinkSync(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13'), join(legacyPy, 'bin', 'python3.13'))
  symlinkSync('python3.13', join(legacyPy, 'bin', 'python3'))

  const venvA = join(work, 'venv-a')
  const venvB = join(work, 'venv-b')
  for (const v of [venvA, venvB]) {
    mkdirSync(join(v, 'bin'), { recursive: true })
    writeFileSync(join(v, 'pyvenv.cfg'), `home = ${join(legacyPy, 'cpython-3.13.18', 'bin')}\n`, 'utf8')
    symlinkSync(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13'), join(v, 'bin', 'python'))
  }

  const exdevRename = (src, dst) => {
    if (dirname(src) !== dirname(dst)) throw Object.assign(new Error('EXDEV'), { code: 'EXDEV' })
    return renameSync(src, dst)
  }

  // 第一次仅迁底座与 venvA（显式传 legacyRoot/runtimeRoot/venvDirs）
  const r1 = ensureRuntimeMigrated({ legacyRoot, runtimeRoot, venvDirs: [venvA], renameImpl: exdevRename })
  assert.deepEqual(r1.errors, [])
  assert.equal(r1.migratedPython, true)
  assert.equal(lstatSync(join(targetPy, 'bin', 'python3')).isSymbolicLink(), true, 'EXDEV 合并必须保留相对软链而非解引用')
  assert.equal(readlinkSync(join(targetPy, 'bin', 'python3')), 'python3.13')
  assert.equal(readlinkSync(join(targetPy, 'bin', 'python3.13')), realPy)
  assert.equal(readlinkSync(join(venvA, 'bin', 'python')), realPy)

  // 第二次传入新增 extraVenvDirs=[venvB] -> 命中同键缓存但仍增量重写 venvB
  const r2 = ensureRuntimeMigrated({ legacyRoot, runtimeRoot, extraVenvDirs: [venvB] })
  assert.deepEqual(r2.errors, [])
  assert.ok(r2.rewrittenVenvs.includes(venvB))
  assert.equal(readlinkSync(join(venvB, 'bin', 'python')), realPy)

  // 第三次再传相同 extraVenvDirs=[venvB] -> 已记录在 seenVenvs，直接返回缓存结果
  const r3 = ensureRuntimeMigrated({ legacyRoot, runtimeRoot, extraVenvDirs: [venvB] })
  assert.equal(r3, r1)
})

test('Task 0 回归：无旧底座但 runtime/python 已存在时首次 ensureRuntimeMigrated 自愈恢复的旧 venv', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-restore-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const legacyPy = join(fakeHome, 'Kith', 'mind', 'python')
  const targetPy = join(fakeHome, 'Kith', 'runtime', 'python')
  const realPy = join(targetPy, 'cpython-3.13.18', 'bin', 'python3.13')
  touch(realPy, '#!/bin/sh\n')
  chmodSync(realPy, 0o755)

  // 模拟备份恢复：旧 mind/python 与 mind/bin/uv 均不存在，但 mind/env 与自定义 venv 仍指旧路径
  const restoredMind = join(fakeHome, 'Kith', 'mind', 'env')
  const restoredExtra = join(fakeHome, 'CustomRvc', 'env')
  for (const v of [restoredMind, restoredExtra]) {
    mkdirSync(join(v, 'bin'), { recursive: true })
    writeFileSync(join(v, 'pyvenv.cfg'), `home = ${join(legacyPy, 'cpython-3.13.18', 'bin')}\n`, 'utf8')
    symlinkSync(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13'), join(v, 'bin', 'python'))
  }

  const r1 = ensureRuntimeMigrated({ homeDir: fakeHome, extraVenvDirs: [restoredExtra] })
  assert.equal(r1.migratedPython, false)
  assert.ok(r1.rewrittenVenvs.includes(restoredMind), '默认 venv 应在首次扫描时自愈')
  assert.ok(r1.rewrittenVenvs.includes(restoredExtra), 'extraVenvDirs 应在首次扫描时自愈')
  assert.equal(readlinkSync(join(restoredMind, 'bin', 'python')), realPy)
  assert.equal(readlinkSync(join(restoredExtra, 'bin', 'python')), realPy)
  assert.equal(ensureRuntimeMigrated({ homeDir: fakeHome }), r1, '自愈完成后正常缓存')
})

test('Task 0 回归：mergeMissingChildren 目录撞目标非目录文件时保源记错，migrateUvBin 悬空软链不误报', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-conflict-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  const legacyRoot = join(fakeHome, 'Kith', 'mind')
  const runtimeRoot = join(fakeHome, 'Kith', 'runtime')
  const legacyPy = join(legacyRoot, 'python')
  const targetPy = join(runtimeRoot, 'python')

  // 源中 cpython-3.13.18 是目录，目标同名处却是常规文件 -> 冲突必须保源记错
  touch(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13'), 'keep-source')
  touch(join(targetPy, 'cpython-3.13.18'), 'blocking-file')

  // 旧 mind/bin/uv 是悬空坏软链 -> 仅清理，绝不误报 migratedUv=true
  mkdirSync(join(legacyRoot, 'bin'), { recursive: true })
  symlinkSync(join(fakeHome, 'nonexistent-uv'), join(legacyRoot, 'bin', 'uv'))

  const res = migrateLegacyRuntime({ homeDir: fakeHome })
  assert.equal(res.migratedPython, false)
  assert.equal(res.migratedUv, false, '仅清理悬空坏软链不得误报 migratedUv=true')
  assert.ok(res.errors.some((e) => /冲突|非目录/.test(e)), `应记录类型冲突错误：${res.errors.join('; ')}`)
  assert.equal(existsSync(join(legacyPy, 'cpython-3.13.18', 'bin', 'python3.13')), true, '发生冲突时绝不误删源目录')
  assert.equal(lstatSync(join(legacyRoot, 'bin', 'uv'), { throwIfNoEntry: false }), undefined, '悬空旧 uv 软链应被清理')
})

test('M3 回归：mergeMissingChildren 源文件撞目标目录保源记错，且 targetPy 非目录时拒绝合并', (t) => {
  isolatePyRootEnv(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-mig-m3-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))

  // 场景 1：源文件与目标目录同名冲突 -> 必须保留源文件并记错
  const legacyPy1 = join(fakeHome, 's1', 'mind', 'python')
  const targetPy1 = join(fakeHome, 's1', 'runtime', 'python')
  touch(join(legacyPy1, 'conflict-item'), 'source-file')
  mkdirSync(join(targetPy1, 'conflict-item'), { recursive: true })
  const r1 = migrateLegacyRuntime({ homeDir: fakeHome, legacyRoot: join(fakeHome, 's1', 'mind'), runtimeRoot: join(fakeHome, 's1', 'runtime'), venvDirs: [] })
  assert.ok(r1.errors.some((e) => /源非目录而目标为目录/.test(e)), `应记录源非目录冲突：${r1.errors.join('; ')}`)
  assert.equal(existsSync(join(legacyPy1, 'conflict-item')), true, '不得误删冲突源文件')

  // 场景 2：targetPy 是常规文件而非目录 -> 必须拒绝合并且不动 legacyPy
  const legacyPy2 = join(fakeHome, 's2', 'mind', 'python')
  const targetPy2 = join(fakeHome, 's2', 'runtime', 'python')
  touch(join(legacyPy2, 'cpython-3.13.18', 'bin', 'python3.13'), 'keep-me')
  touch(targetPy2, 'not-a-dir')
  const r2 = migrateLegacyRuntime({ homeDir: fakeHome, legacyRoot: join(fakeHome, 's2', 'mind'), runtimeRoot: join(fakeHome, 's2', 'runtime'), venvDirs: [] })
  assert.ok(r2.errors.some((e) => /已存在且非目录/.test(e)), `应记录 targetPy 非目录错误：${r2.errors.join('; ')}`)
  assert.equal(existsSync(join(legacyPy2, 'cpython-3.13.18', 'bin', 'python3.13')), true, '不得误删 legacyPy')
})
