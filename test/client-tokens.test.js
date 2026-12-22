// 颜色只允许出现在 client/src/styles/tokens.css 里，且正文对比度要够。
//
// 深色靠 data-ds-dark-theme 覆盖语义 token，组件与页面不出现十六进制颜色。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'client/src')
const TOKENS = readFileSync(join(SRC, 'styles/tokens.css'), 'utf8')

const HEX = /#[0-9a-fA-F]{3,8}\b/g
const ALLOW = new Set()

function walkClientSrc(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkClientSrc(full, out)
    else if (/\.(?:css|ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

test('十六进制颜色只出现在 styles/tokens.css', () => {
  const offenders = []
  for (const full of walkClientSrc(SRC)) {
    const rel = relative(SRC, full).replace(/\\/g, '/')
    if (rel === 'styles/tokens.css' || ALLOW.has(rel)) continue
    const text = readFileSync(full, 'utf8')
    const hits = text.match(HEX)
    if (hits) offenders.push(rel + ': ' + [...new Set(hits)].join(' '))
  }
  assert.deepEqual(offenders, [], '这些文件里还有颜色字面量：\n' + offenders.join('\n'))
})

/** 取某个选择器块里的 token 表。 */
function block(head) {
  const i = TOKENS.indexOf(head)
  assert.notEqual(i, -1, '找不到 token 块：' + head)
  const body = TOKENS.slice(i, TOKENS.indexOf('}', i))
  return Object.fromEntries([...body.matchAll(/(--ab-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g)].map((m) => [m[1], m[2]]))
}

const toRgb = (hex) => {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6)
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16))
}
const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

for (const [label, head] of [
  ['浅色', ':root,.ab-root{'],
  ['深色', 'body[data-ds-dark-theme] .ab-root{'],
]) {
  test(`${label}：正文/次要文字对比度 ≥ 4.5:1，强调与状态色 ≥ 3:1`, () => {
    const t = block(head)
    const pairs = [
      ['正文', t['--ab-text'], t['--ab-bg'], 4.5],
      ['正文在卡片上', t['--ab-text'], t['--ab-card'], 4.5],
      ['次要文字', t['--ab-sub'], t['--ab-card'], 4.5],
      ['弱化文字', t['--ab-dim'], t['--ab-card'], 4.5],
      ['侧栏文字', t['--ab-rail-ink'], t['--ab-rail'], 4.5],
      ['侧栏次级', t['--ab-rail-label'], t['--ab-rail'], 4.5],
      ['焦点环', t['--ab-sky'], t['--ab-bg'], 3],
      ['错误色', t['--ab-err'], t['--ab-card'], 3],
      ['成功色', t['--ab-ok'], t['--ab-card'], 3],
      ['警告色', t['--ab-warn'], t['--ab-card'], 3],
      ['强调按钮文字', t['--ab-on-accent'], t['--ab-sea'], 4.5],
    ]
    const bad = pairs
      .filter(([, fg, bg]) => fg && bg)
      .map(([name, fg, bg, min]) => ({ name, ratio: contrast(fg, bg), min }))
      .filter((x) => x.ratio < x.min)
      .map((x) => `${x.name}: ${x.ratio.toFixed(2)} < ${x.min}`)
    assert.deepEqual(bad, [], `${label}对比度不够：\n` + bad.join('\n'))
  })
}

test('深色只覆盖语义 token，不新增 token 名', () => {
  const light = Object.keys(block(':root,.ab-root{'))
  const dark = Object.keys(block('body[data-ds-dark-theme] .ab-root{'))
  const extra = dark.filter((k) => !light.includes(k))
  assert.deepEqual(extra, [], '深色块里出现了浅色没有的 token：' + extra.join(' '))
})
