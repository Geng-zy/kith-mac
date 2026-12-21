// 外置后的回归：旧模块路径、桌宠专用页面、STABLE_ROUTES 都不能再回到核心。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const shims = [
  'src/modules/qq-api/index.js',
  'src/modules/qq-api/actions.js',
  'src/modules/qq-tools/index.js',
  'src/modules/qzone-social/index.js',
  'src/features/qzone-social.js',
]

test('旧模块路径 shim 已删除，迁移必须改新路径', () => {
  for (const file of shims) assert.equal(existsSync(file), false, `${file} 不能再保留 re-export`)
})

test('核心客户端不再包含桌宠 / 抖音 / 小黑盒专用页面', () => {
  const src = readFileSync('client/client.js', 'utf8')
  for (const name of ['PetPanel', 'PetRemote', 'PetPage', 'function Douyin', 'function Heybox']) {
    assert.equal(src.includes(name), false, `client.js 不应再有 ${name}`)
  }
  assert.equal(src.includes('/panel/pet'), false, 'client.js 不应再调用桌宠专用面板路由')
})

test('旧模块运行时与社区库后端文件已彻底删除', () => {
  const removed = [
    'src/core/modules.js',
    'src/core/module-api.js',
    'src/core/module-code.js',
    'src/core/module-loader.js',
    'src/core/module-panel.js',
    'src/core/module-registry.js',
    'src/core/module-state.js',
    'src/core/community.js',
    'src/features/module-routes.js',
    'src/modules/API.md',
    'src/modules/kith.d.ts',
    'src/modules/_template',
  ]
  for (const file of removed) assert.equal(existsSync(file), false, `${file} 不应再存在`)
})
