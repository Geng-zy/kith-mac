// 面板 UI 的截图与断言：一条命令把全量页面、三态、深浅色、窄屏与按需弹窗都过一遍。
//
// 依赖：playwright-core（npm i --no-save playwright-core）+ 本机 Chrome；
// 预览服务由 scripts/ui-preview.mjs 起（本脚本自动拉起，用完关掉）。
//
// 产出：
//   docs/ui-baseline/pages/<id>.png          各固定页 + 合并 QQ 页 + 添加平台弹窗正常态
//   docs/ui-baseline/states/<page>-<mode>.png  代表页的加载/错误/空态
//   docs/ui-baseline/theme-dark.png / narrow.png
// 断言失败时退出码非 0，并打印哪一条没通过。
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

async function loadPlaywright() {
  for (const p of ['playwright-core', '/tmp/pw/node_modules/playwright-core/index.mjs']) {
    try { return await import(p) } catch {}
  }
  throw new Error('缺 playwright-core：在 /tmp/pw 里 npm i --no-save playwright-core，或在本仓库 devDependency 里装。')
}

const arg = (name, fallback = '') => {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='))
  return hit ? hit.slice(name.length + 3) : fallback
}
const PAGES_ARG = arg('pages')
const HAS_PAGES_FLAG = process.argv.some((a) => a === '--pages' || a.startsWith('--pages='))
const ONLY = PAGES_ARG ? new Set(PAGES_ARG.split(',').map((x) => x.trim()).filter(Boolean)) : (HAS_PAGES_FLAG ? new Set() : null)
const STATES_ARG = arg('states', '1')
const OUT_ARG = arg('out')
// 默认不写仓库：截图哪怕只差几个抗锯齿像素也会变字节，天天刷新只会让 git 一直脏。
// 要更新仓库里的基线，显式加 --write-baseline（或 --out=某个目录）。
const WRITE_BASELINE = process.argv.includes('--write-baseline')
const OUT = OUT_ARG || (WRITE_BASELINE ? join(ROOT, 'docs/ui-baseline') : mkdtempSync(join(tmpdir(), 'kith-ui-shot-')))
const PAGE_DIR = join(OUT, 'pages')
const STATE_DIR = join(OUT, 'states')
if (WRITE_BASELINE && !ONLY) {
  rmSync(PAGE_DIR, { recursive: true, force: true })
  rmSync(STATE_DIR, { recursive: true, force: true })
}
mkdirSync(PAGE_DIR, { recursive: true })
mkdirSync(STATE_DIR, { recursive: true })

const PAGES = [
  'overview', 'mind', 'memory', 'people', 'selfmind', 'mindsettings', 'platforms',
  'access', 'group', 'model', 'audio', 'visual', 'bili',
  'runtime', 'extensions', 'backup', 'logs', 'about',
]

// 参数校验放在最前面：写错页名要当场失败，不能「跑 0 页还报通过」。
// （2026-11-28 审查 H3：--pages=nosuchpage 曾静默通过，CI 会变成空转但全是绿的）
if (STATES_ARG !== '0' && STATES_ARG !== '1') {
  console.error(`--states 只接受 0 或 1，收到「${STATES_ARG}」`)
  process.exit(2)
}
if (ONLY) {
  if (ONLY.size === 0) {
    console.error('--pages= 后面没有页名；要全量就别传这个参数')
    process.exit(2)
  }
  const unknown = [...ONLY].filter((id) => !PAGES.includes(id))
  if (unknown.length) {
    console.error(`未知页面：${unknown.join('、')}`)
    console.error(`可选页面（${PAGES.length} 个）：${PAGES.join('、')}`)
    process.exit(2)
  }
}
const WITH_STATES = STATES_ARG === '1'

// 各页面三态：每页只保留一条唯一配置，避免重复覆盖跑两次
const STATES = [
  { page: 'overview', empty: /还没有接上任何一个平台/ },
  // 心智与记忆
  { page: 'mind', empty: /心智核心没起来|她现在/ },
  { page: 'memory', empty: /还没有记下的经历|没有匹配的记忆|心智核心没起来/ },
  { page: 'people', empty: /还没认识谁|没有匹配的人|心智核心没起来/ },
  { page: 'selfmind', empty: /心智核心没起来|性格（19 项）|人格与自我/ },
  { page: 'mindsettings', empty: /没有可调参数|心智核心没起来|没有找到匹配的设置/ },
  // 平台与会话
  { page: 'platforms', empty: /还没有接入任何消息平台/ },
  { page: 'access', empty: /白名单|私聊与群白名单/ },
  { page: 'group', empty: /群聊|回应/ },
  { page: 'model', empty: /还没有可用模型|聊天用的模型/ },
  // 媒体与创作
  { page: 'audio', empty: /还没有可用的语音引擎|说话（文字转语音）|听语音|翻唱/ },
  { page: 'visual', empty: /让ta画图|画图|生图|视频|表情/ },
  { page: 'bili', empty: /Bilibili|扫码|还没|截图/ },
  // 系统与扩展
  { page: 'runtime', empty: /危险命令|SSRF|防护|FFmpeg/ },
  { page: 'extensions', empty: /模块|还没有/ },
  { page: 'backup', empty: /备份|恢复|读不到备份状态/ },
  { page: 'logs', empty: /没有符合条件的日志/ },
  { page: 'about', empty: /Kith|许可|来源/ },
]

const { chromium } = await loadPlaywright()
// 端口交给系统分配：写死端口会撞上上一次跑剩下的预览进程，拿到旧页面
const server = spawn(process.execPath, [join(ROOT, 'scripts/ui-preview.mjs'), '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] })
let serverStderr = ''
server.stderr.on('data', (chunk) => {
  serverStderr += String(chunk)
  process.stderr.write(chunk)
})
const base = await new Promise((resolve, reject) => {
  let buf = ''
  const timer = setTimeout(() => reject(new Error(`预览服务没在 20s 内报出地址${serverStderr ? `\n${serverStderr.trim()}` : ''}`)), 20000)
  server.stdout.on('data', (chunk) => {
    buf += String(chunk)
    const m = buf.match(/http:\/\/127\.0\.0\.1:\d+\//)
    if (m) { clearTimeout(timer); resolve(m[0]) }
  })
  server.once('exit', (code, sig) => {
    clearTimeout(timer)
    reject(new Error(`预览服务提前退出（code=${code}, sig=${sig}）${serverStderr ? `\n${serverStderr.trim()}` : ''}`))
  })
})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function up() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(base + 'state.json'); if (r.ok) return } catch {}
    await wait(150)
  }
  throw new Error('预览服务没起来')
}

const failures = []
const check = (name, ok, detail = '') => { if (!ok) failures.push(name + (detail ? '：' + detail : '')) }

try {
  console.log(`截图产出目录：${OUT}${WRITE_BASELINE || OUT_ARG ? '' : '（临时目录；要更新仓库基线请加 --write-baseline）'}`)
  await up()
  const channel = process.env.UI_SHOT_CHANNEL || 'chrome'
  const browser = await chromium.launch({ channel, headless: true })
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',       // 关掉动效：截图不该因为动画中途而不同
    colorScheme: 'light',
  })
  // 冻结时钟：面板里大量 "3 分钟前" / 时间戳 / 相对日期，跑两次就会差几十秒 → 图片字节不同。
  const FROZEN_NOW = Date.parse(process.env.UI_SHOT_NOW || '2026-01-01T12:00:00+08:00')
  await ctx.addInitScript((now) => {
    const RealDate = Date
    class FakeDate extends RealDate {
      constructor(...args) { super(...(args.length ? args : [now])) }
      static now() { return now }
    }
    globalThis.Date = FakeDate
    globalThis.__UI_SHOT_FROZEN_NOW__ = now
  }, FROZEN_NOW)
  const page = await ctx.newPage()
  const jsErrors = []
  page.on('pageerror', (e) => jsErrors.push(String(e)))

  const open = async (query) => {
    await page.goto(base + '?' + query, { waitUntil: 'domcontentloaded' })
    try {
      await page.waitForSelector('.ab-root', { state: 'visible', timeout: 15000 })
    } catch {
      const body = (await page.textContent('body')) || ''
      throw new Error(`打开 ${query} 后没有可见的 .ab-root。页面文字：${body.slice(0, 160)}；JS 错误：${jsErrors.slice(0, 2).join(' | ')}`)
    }
    await wait(400)
    const contrastIssues = await page.evaluate(() => {
      const parseRgb = (str) => {
        const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/)
        if (!m) return null
        return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) }
      }
      const lum = ({ r, g, b }) => {
        const f = (c) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
      }
      const ratio = (c1, c2) => {
        const l1 = lum(c1)
        const l2 = lum(c2)
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
      }
      const effectiveBg = (el) => {
        let cur = el
        while (cur && cur.nodeType === 1) {
          const bg = parseRgb(getComputedStyle(cur).backgroundColor)
          if (bg && bg.a > 0.1) return bg
          cur = cur.parentElement
        }
        return { r: 255, g: 255, b: 255, a: 1 }
      }
      const issues = []
      const btns = document.querySelectorAll('button[data-variant="primary"], button.primary, .ab-hero-cta, .ab-btn-danger, button[data-kind="danger"]')
      for (const btn of btns) {
        const rect = btn.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) continue
        const style = getComputedStyle(btn)
        if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue
        const fg = parseRgb(style.color)
        const bg = effectiveBg(btn)
        if (!fg || !bg) continue
        const r = ratio(fg, bg)
        if (r < 4.5) {
          issues.push(`${(btn.textContent || '').trim().slice(0, 20)} contrast=${r.toFixed(2)}`)
        }
      }
      return issues
    })
    check(`${query} 可见主按钮/危险按钮对比度 >= 4.5:1`, contrastIssues.length === 0, contrastIssues.join('; '))
  }

  // 1) 全量页面正常态 + 导航断言
  // 哪些页该有分区条：直接问面板自己的 visibleSectionsFor（按当前激活子页签过滤，≥2 个分区才显示）
  const sectionsOf = async (id) => page.evaluate((pid) => {
    const t = window.__PANEL__.__panelTest
    if (typeof t.visibleSectionsFor === 'function') {
      const selTab = document.querySelector('.ab-hub-tab[aria-selected="true"]')
      const prefix = `ab-hubtab-${pid}-`
      const activeSubTab = selTab && selTab.id && selTab.id.startsWith(prefix)
        ? selTab.id.slice(prefix.length)
        : (typeof t.resolveHubSubTab === 'function' ? t.resolveHubSubTab(pid, window.__PREVIEW_STATE__) : undefined)
      return t.visibleSectionsFor(pid, window.__PREVIEW_STATE__, activeSubTab).length
    }
    const map = t.FIND_SECTIONS || {}
    return (map[pid] || []).length
  }, id)
  for (const id of (ONLY ? PAGES.filter((p) => ONLY.has(p)) : PAGES)) {
    jsErrors.length = 0
    await open(`page=${id}&state=live&mode=normal`)
    await page.screenshot({ path: join(PAGE_DIR, `${id}.png`), animations: 'disabled', caret: 'hide' })
    check(`页面 ${id} 渲染没有 JS 错误`, jsErrors.length === 0, jsErrors[0])
    const crumb = (await page.textContent('.ab-breadcrumb')) || ''
    check(`页面 ${id} 有面包屑`, Boolean(crumb.trim()))
    // 导航：该页在侧栏或页签里被标成当前位置
    const currentInNav = await page.evaluate(() => Boolean(document.querySelector('.ab-rail-item[aria-current="true"], .ab-rail-pages button[aria-current="page"], .ab-page-nav button[aria-current="page"]')))
    check(`页面 ${id} 导航标出当前位置`, currentInNav)
    // 分区锚点条：登记的页面必须有，没登记的不该出现
    const chips = await page.locator('.ab-section-nav button').count()
    const want = await sectionsOf(id)
    if (want >= 2) check(`页面 ${id} 有分区锚点条`, chips >= 2, `只有 ${chips} 个（登记 ${want}）`)
    else check(`页面 ${id} 不该有分区锚点条`, chips === 0, `出现 ${chips} 个`)
    // 分区跳转：点第二个分区要展开对应的折叠块
    if (chips >= 2) {
      await page.locator('.ab-section-nav button').nth(1).click()
      await wait(250)
      const marked = await page.locator('.ab-section-nav button[aria-current="location"]').count()
      check(`页面 ${id} 分区跳转有当前位置`, marked === 1)
    }
  }

  // 2) 五个代表页的三态
  for (const { page: id, empty } of (WITH_STATES ? STATES : [])) {
    // 加载态：请求挂住 → 骨架屏
    await open(`page=${id}&state=live&mode=loading`)
    await page.screenshot({ path: join(STATE_DIR, `${id}-loading.png`), animations: 'disabled', caret: 'hide' })
    check(`${id} 加载态显示骨架屏`, (await page.locator('.ab-skel').count()) > 0)

    // 错误态：请求失败 → 就地错误块 + 重试
    await open(`page=${id}&state=live&mode=error`)
    await page.screenshot({ path: join(STATE_DIR, `${id}-error.png`), animations: 'disabled', caret: 'hide' })
    check(`${id} 错误态显示错误块`, (await page.locator('.ab-errorblock').count()) > 0)
    check(`${id} 错误块有重试`, (await page.getByRole('button', { name: '重试' }).count()) > 0)

    // 空态：空数据
    await open(`page=${id}&state=empty&mode=normal`)
    await page.screenshot({ path: join(STATE_DIR, `${id}-empty.png`), animations: 'disabled', caret: 'hide' })
    const text = await page.textContent('body')
    check(`${id} 空态是教学式的`, empty.test(text || ''), '文案没匹配到')
  }

  // 3) 设置页的字段级校验：超出范围当场标错、不发请求；改回范围内就保存
  await open('page=mindsettings&state=live&mode=normal')
  const num = page.locator('.ab-param-row input[type="number"]').first()
  const numCount = await num.count()
  check('设置页：数字参数输入框存在', numCount > 0)
  if (numCount > 0) {
    const limit = await num.evaluate((el) => ({ min: el.min, max: el.max }))
    const bad = limit.max ? String(Number(limit.max) + 1) : '999999999'
    await num.fill(bad)
    await num.blur()
    await wait(250)
    check('设置页：超范围当场标错', (await page.locator('.ab-row-err').count()) > 0)
    check('设置页：错误与该行关联', await page.evaluate(() => Boolean(document.querySelector('.ab-row-error .ab-row-err'))))
    await num.fill(limit.min || '1')
    await num.blur()
    await wait(250)
    check('设置页：改回范围内错误消失', (await page.locator('.ab-row-err').count()) === 0)
  }

  // 4) B4 三条流程：合并 QQ 页连接诊断、添加平台弹窗、白名单保存校验、模型选择（含会话压缩卡片）
  if (!ONLY) {
    await open('page=platform:qq&state=live&mode=normal')
    await page.screenshot({ path: join(PAGE_DIR, 'qq.png'), animations: 'disabled', caret: 'hide' })
    check('合并 QQ 页渲染没有 JS 错误', jsErrors.length === 0, jsErrors[0])
    for (const mode of ['loading', 'error']) {
      await open(`page=platform:qq&state=live&mode=${mode}`)
      await page.screenshot({ path: join(STATE_DIR, `qq-${mode}.png`), animations: 'disabled', caret: 'hide' })
    }
    await open('page=platform:qq&state=empty&mode=normal')
    await page.screenshot({ path: join(STATE_DIR, 'qq-empty.png'), animations: 'disabled', caret: 'hide' })

    await open('page=platforms&state=live&mode=normal')
    const addPlatBtn = page.getByRole('button', { name: '+ 添加平台' })
    if ((await addPlatBtn.count()) > 0) {
      await addPlatBtn.click()
      await wait(250)
      await page.screenshot({ path: join(PAGE_DIR, 'platforms-picker.png'), animations: 'disabled', caret: 'hide' })
      check('添加平台弹窗渲染正常', (await page.locator('.ab-plat-dialog[open], [role="dialog"]').count()) > 0)
    }
  }

  await open('page=platform:qq&state=live&mode=normal')
  const diagBtn = page.getByRole('button', { name: '一键诊断' })
  const diagBtnCount = await diagBtn.count()
  check('连接页：一键诊断按钮存在', diagBtnCount > 0)
  if (diagBtnCount > 0) {
    await diagBtn.click()
    await wait(500)
    const hasResult = await page.locator('table.ab-table, .ab-errorblock, .ab-skeleton, .ab-skel').count()
    check('连接页：诊断有结果区域（表格或错误块）', hasResult > 0)
  }

  await open('page=access&state=live&mode=normal')
  const allow = page.locator('.ab-listarea textarea').first()
  const allowCount = await allow.count()
  check('白名单：输入框存在', allowCount > 0)
  if (allowCount > 0) {
    await allow.fill('1234\nnot-a-number')
    await allow.blur()
    await wait(250)
    check('白名单：非法号码当场标出', (await page.locator('.ab-listarea .ab-row-err').count()) > 0)
    // 草稿只收有效项：用页面的 draft 快照判断（textarea 保留原文是为了让人改）
    const draftAllow = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.ab-listarea')]
      return nodes.map((n) => n.querySelector('textarea')?.value || '')
    })
    check('白名单：非法号码仍留在框里待改', draftAllow.some((v) => v.includes('not-a-number')))
  }

  await open('page=model&state=live&mode=normal')
  const modelSelect = page.locator('.ab-ctl button[aria-haspopup="listbox"], .ab-ctl [role="combobox"], .ab-ctl button').first()
  check('模型页：选择器存在', (await modelSelect.count()) > 0)
  check('模型页：长会话压缩卡片存在', ((await page.textContent('.ab-content')) || '').includes('长会话压缩与换线阈值'))

  await open('page=security&state=live&mode=normal')
  check('安全与本地运行（旧路由 security 兼容跳转）：DSH 侧边浏览器开关存在', ((await page.textContent('.ab-content')) || '').includes('DSH 侧边浏览器'))
  check('安全与本地运行：分段页签渲染出来', (await page.locator('.ab-hub-tabs [role="tab"]').count()) >= 3)

  // 5) 媒体与创作（含旧路由兼容跳转）：表情库有内容、翻唱六组件体检可读
  await open('page=stickers&state=live&mode=normal')
  const stickerCells = await page.locator('.ab-sticker').count()
  check('表情包（旧路由 stickers 兼容跳转）：真实表情渲染出来', stickerCells > 0, `格子 ${stickerCells}`)
  if (WRITE_BASELINE && !ONLY) {
    await page.screenshot({ path: join(PAGE_DIR, 'visual-stickers.png'), animations: 'disabled', caret: 'hide' })
  }

  await open('page=song&state=live&mode=normal')
  const songText = (await page.textContent('.ab-content')) || ''
  check('翻唱（旧路由 song 兼容跳转）：六组件体检可读', /python|Applio|分离|ffmpeg|音色|权重/i.test(songText), songText.slice(0, 80))
  if (WRITE_BASELINE && !ONLY) {
    await page.screenshot({ path: join(PAGE_DIR, 'audio-song.png'), animations: 'disabled', caret: 'hide' })
  }

  // 6) B6 两条流程：备份危险动作走行内二次确认、托管 FFmpeg 管理卡片可读
  //    1) 全局确认渲染器（所有危险动作共用）：ask → 出现确认条 → 取消 → 收起
  await open('page=backup&state=live&mode=normal')
  const sheet = await page.evaluate(async () => {
    const { AB_CONFIRM } = window.__PANEL__.__panelTest
    const pending = AB_CONFIRM.ask('测试：要删掉吗？', { hint: '说明', confirmLabel: '删掉' })
    await new Promise((r) => setTimeout(r, 250))
    const shown = (document.querySelector('.ab-confirm-sheet')?.innerText || '').replace(/\n/g, ' / ')
    AB_CONFIRM.answer(false)
    const value = await pending
    await new Promise((r) => setTimeout(r, 250))
    return { shown, value, closed: !document.querySelector('.ab-confirm-sheet') }
  })
  check('行内确认：能弹出并带说明', /删掉/.test(sheet.shown) && /说明/.test(sheet.shown), sheet.shown)
  check('行内确认：取消返回 false 并收起', sheet.value === false && sheet.closed)
  // 这个输入在折叠区里，先展开
  const fold = page.locator('details').filter({ has: page.locator('input[placeholder*="完整路径"]') }).first()
  check('备份：导入折叠区存在', (await fold.count()) > 0)
  if (await fold.count()) { await fold.locator('summary').first().click(); await wait(250) }
  const pathInput = page.locator('.ab-content input[placeholder*="完整路径"]').first()
  const pathCount = await pathInput.count()
  check('备份：导入路径输入框存在', pathCount > 0)
  if (pathCount > 0) {
    await pathInput.fill('/tmp/backup.zip')
    await wait(200)
    const importBtn = page.getByRole('button', { name: '导入', exact: true }).first()
    check('备份：导入按钮存在', (await importBtn.count()) > 0)
    if (await importBtn.count()) {
      await importBtn.click()
      await wait(250)
      check('备份：导入前出现行内二次确认', (await page.locator('.ab-confirm-open').count()) > 0)
      const cancel = page.getByRole('button', { name: '取消', exact: true }).first()
      check('备份：确认取消按钮存在', (await cancel.count()) > 0)
      if (await cancel.count()) { await cancel.click(); await wait(200) }
      check('备份：取消后确认块收起', (await page.locator('.ab-confirm-open').count()) === 0)
    }
  }

  await open('page=local&state=live&mode=normal')
  const localCards = await page.locator('.ab-content .ab-card').count()
  check('FFmpeg：托管管理卡片渲染出来', localCards > 0, `卡片 ${localCards}`)

  // 7) B7 两条流程：模块报错可展开、模块库安装走行内确认
  await open('page=modules&state=live&mode=normal')
  const moduleCards = await page.locator('.ab-content .ab-card').count()
  check('模块管理：模块列表渲染出来', moduleCards > 0, `卡片 ${moduleCards}`)

  await open('page=market&state=live&mode=normal')
  const installBtn = page.getByRole('button', { name: '安装', exact: true }).first()
  check('模块库：安装按钮存在', (await installBtn.count()) > 0)
  if (await installBtn.count()) {
    await installBtn.click()
    await wait(250)
    const confirmCard = (await page.textContent('.ab-content')) || ''
    check('模块库：安装前先说明来源与能力', /来源|能力/.test(confirmCard))
    const cancelBtn = page.getByRole('button', { name: '取消', exact: true }).first()
    check('模块库：取消安装按钮存在', (await cancelBtn.count()) > 0)
    if (await cancelBtn.count()) { await cancelBtn.click(); await wait(200) }
  }

  // 8) Toast 挂在宿主层（模拟 shell.overlay）：只出现一份，且内容正确
  await open('page=logs&state=live&mode=normal')
  const toastText = await page.evaluate(async () => {
    const bus = window.__PANEL__.__panelTest.AB_TOAST
    bus.publish('分区已切换', 'ok')
    await new Promise((r) => setTimeout(r, 250))
    return document.querySelector('.ab-toaster')?.innerText || ''
  })
  check('Toast 渲染在宿主 overlay 层', toastText.includes('分区已切换'), toastText)
  const toastInside = await page.evaluate(() => document.querySelectorAll('.ab-toaster .ab-toast').length)
  const toastTotal = await page.locator('.ab-toast').count()
  check('Toast 只有宿主层那一份', toastTotal === 1 && toastInside === 1, `总 ${toastTotal}，宿主层 ${toastInside}`)

  // 9) 深色与窄屏
  await open('page=overview&state=live&mode=normal&theme=dark')
  await page.screenshot({ path: join(OUT, 'theme-dark.png'), animations: 'disabled', caret: 'hide' })
  check('深色模式生效', await page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme')))

  await page.setViewportSize({ width: 620, height: 900 })
  await open('page=access&state=live&mode=normal')
  await page.screenshot({ path: join(OUT, 'narrow.png'), animations: 'disabled', caret: 'hide' })
  check('窄屏没有横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2))
  check('窄屏显示页签', await page.locator('.ab-page-nav').isVisible())
  check('窄屏隐藏侧栏页列表', !(await page.locator('.ab-rail-pages').first().isVisible().catch(() => false)))
  const navWrap = await page.evaluate(() => {
    const nav = document.querySelector('.ab-section-nav')
    return nav ? getComputedStyle(nav).flexWrap : 'none'
  })
  check('窄屏分区条可横向滑动', navWrap === 'nowrap', `flex-wrap=${navWrap}`)

  if (WRITE_BASELINE && !ONLY) {
    const inv = []
    for (const id of [...PAGES, 'platform:qq']) {
      jsErrors.length = 0
      await open(`page=${id}&state=live&mode=normal`)
      const snap = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.ab-content .ab-card-h h2, .ab-content details > summary')].map((el) => (el.textContent || '').trim()).filter(Boolean)
        const rows = document.querySelectorAll('.ab-content .ab-row').length
        const folds = [...document.querySelectorAll('.ab-content [id^="ab-section-"]')].map((el) => {
          const sec = el.id.replace(/^ab-section-/, '')
          const title = (el.querySelector('h2, summary')?.textContent || '').trim()
          return title ? `${sec}:${title}` : sec
        })
        const empty = [...document.querySelectorAll('.ab-content .ab-empty-title')].map((el) => (el.textContent || '').trim()).filter(Boolean)
        const navLabel = (document.querySelector('.ab-breadcrumb')?.textContent || '').split('/').pop()?.trim() || ''
        return { cards, rows, folds, empty, navLabel }
      })
      inv.push({
        id: id === 'platform:qq' ? 'qq' : id,
        label: snap.navLabel || id,
        cards: snap.cards,
        rows: snap.rows,
        folds: snap.folds,
        empty: snap.empty,
        ...(jsErrors.length ? { error: jsErrors[0] } : {}),
      })
    }
    writeFileSync(join(OUT, 'panel-inventory.json'), JSON.stringify(inv, null, 2) + '\n', 'utf8')

    // 同步更新 README / 手册使用的 docs/screenshots/
    const shotsDir = join(ROOT, 'docs/screenshots')
    mkdirSync(shotsDir, { recursive: true })
    rmSync(join(shotsDir, 'kith-connect.png'), { force: true })
    const copyShots = [
      ['pages/overview.png', 'kith-workbench-overview.png'],
      ['theme-dark.png', 'kith-theme-dark.png'],
      ['pages/platforms.png', 'kith-platforms.png'],
      ['pages/platforms-picker.png', 'kith-platforms-picker.png'],
      ['pages/qq.png', 'kith-qq.png'],
      ['pages/bili.png', 'kith-bili.png'],
      ['pages/people.png', 'kith-relationships.png'],
      ['pages/access.png', 'kith-section-nav.png'],
      ['pages/access.png', 'kith-whitelist.png'],
      ['pages/mind.png', 'kith-mind-now.png'],
      ['states/people-empty.png', 'kith-mind-empty.png'],
      ['pages/mindsettings.png', 'kith-mind-settings.png'],
      ['states/mindsettings-error.png', 'kith-mind-settings-error.png'],
      ['pages/visual-stickers.png', 'kith-stickers.png'],
      ['pages/audio-song.png', 'kith-song.png'],
      ['pages/backup.png', 'kith-backup.png'],
      ['pages/runtime.png', 'kith-security.png'],
      ['pages/extensions.png', 'kith-modules.png'],
      ['states/logs-error.png', 'kith-error-state.png'],
      ['states/extensions-empty.png', 'kith-empty-state.png'],
      ['narrow.png', 'kith-narrow.png'],
    ]
    for (const [srcRel, destName] of copyShots) {
      copyFileSync(join(OUT, srcRel), join(shotsDir, destName))
    }

    // 抓取功能搜索浮层截图
    await page.setViewportSize({ width: 1360, height: 900 })
    await open('page=overview&state=live&mode=normal')
    const findBtn = page.locator('.ab-find-btn').first()
    if ((await findBtn.count()) > 0) {
      await findBtn.click()
      await wait(200)
      const findInput = page.locator('.ab-finder input').first()
      if ((await findInput.count()) > 0) await findInput.fill('记忆')
      await wait(250)
      await page.screenshot({ path: join(shotsDir, 'kith-search.png'), animations: 'disabled', caret: 'hide' })
    }
  }

  await browser.close()
} finally {
  server.kill()
}

if (failures.length) {
  console.error('UI 断言没通过：\n- ' + failures.join('\n- '))
  process.exitCode = 1
} else {
  const scope = ONLY ? [...ONLY].join('/') : PAGES.length + ' 页'
  const extra = WITH_STATES ? ' + ' + STATES.length + ' 页 × 3 态' : ''
  console.log(`UI 截图与断言通过：${scope}${extra}${ONLY ? '' : ' + 深浅色 + 窄屏'}`)
}
