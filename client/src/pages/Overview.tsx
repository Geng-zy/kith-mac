import React, { useEffect, useState } from 'react'
import {
  errMsg,
  type ApiResponse,
  type ConnectionSummary,
  type GoFn,
  type JumpTarget,
  type ModelDescriptor,
  type ModelsResponse,
  type PanelState,
  type UpdateCheckResult,
  type UsageBreakdownRow,
  type UsageResponse,
} from '../types'
import { avatarSrc, get, post } from '../lib/api'
import { PANEL_CACHE } from '../lib/cache'
import { cx, fmtCost, fmtTokens, chatLabel, isEnterSubmit, runMode, type ToastFn } from '../lib/format'
import { modOn, navIcon } from '../lib/navData'
import { addedPlatformItems } from '../lib/platforms'
import { Btn, Card } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { notify } from '../components/FormKit'
import { RecentLogs } from '../components/LogsView'

function UpdateNotes({ st }: { st: PanelState }) {
  const [notes, setNotes] = useState<string | null>(null)
  useEffect(() => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    let seen: string | null = null
    try { seen = localStorage.getItem('kith.seenVersion') } catch {}
    if (seen && seen !== st.version) {
      get<{ notes?: string }>('/changelog', { signal: controller?.signal }).then((r) => {
        if (!r?.aborted && r?.notes) setNotes(r.notes)
      })
    } else if (!seen) {
      try { localStorage.setItem('kith.seenVersion', st.version) } catch {}
    }
    return () => controller?.abort()
  }, [st.version])
  const dismiss = () => {
    try { localStorage.setItem('kith.seenVersion', st.version) } catch {}
    setNotes(null)
  }
  return notes ? (
    <div className="ab-note">
      <div className="ab-flex">
        <b>{'已更新到 v' + st.version}</b>
        <div className="ab-spacer" />
        <Btn small={true} kind="ghost" onClick={dismiss}>知道了</Btn>
      </div>
      <div className="ab-pre-wrap ab-mt-2">{notes}</div>
    </div>
  ) : null
}

function DebugChat({ toast: _toast }: { toast?: ToastFn }) {
  const [msgs, setMsgs] = useState<Array<{ who: string; text: string }>>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const say = async () => {
    const t = text.trim()
    if (!t || busy) return
    setMsgs((m) => [...m, { who: 'me', text: t }])
    setText('')
    setBusy(true)
    try {
      const r = await post<{ text?: string }>('/debug/say', { text: t })
      setMsgs((m) => [...m, { who: 'her', text: r.ok ? (r.text || '（她这次没说话）') : '✗ ' + (r.message || '出错了') }])
    } catch (error: unknown) {
      setMsgs((m) => [...m, { who: 'her', text: '✗ ' + errMsg(error) }])
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      {msgs.length ? (
        <div className="ab-list ab-scroll-md ab-mb-2">
          {msgs.map((m, i) => (
            <div key={i} className="ab-li">
              <div className="meta">{m.who === 'me' ? '你' : '她'}</div>
              <div className="body">{m.text}</div>
            </div>
          ))}
        </div>
      ) : <Empty icon="💬" text="说点什么试试，比如「在吗」「今天心情怎么样」" />}
      <div className="ab-flex ab-mt-2">
        <input
          className="ab-input ab-flex-1"
          value={text}
          placeholder="对她说…（回车发送）"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (isEnterSubmit(e)) void say() }}
        />
        <Btn small={true} kind="primary" disabled={busy || !text.trim()} onClick={say}>{busy ? '她在想…' : '发送'}</Btn>
      </div>
    </div>
  )
}

export function Overview({ st, toast, go, connection, displayName = '大肥鱼', coreReady = true, updateInfo }: {
  st: PanelState
  toast: ToastFn
  go: GoFn
  connection: Pick<ConnectionSummary, 'cls' | 'text'>
  displayName?: string
  coreReady?: boolean
  updateInfo?: UpdateCheckResult | null
}) {
  const [dismissedVer, setDismissedVer] = useState<string>(() => {
    try { return localStorage.getItem('kith.dismissedUpdateVersion') || '' } catch { return '' }
  })
  const [usage, setUsage] = useState<ApiResponse<UsageResponse> | null>(() => PANEL_CACHE.readSecondary<ApiResponse<UsageResponse>>('usage:7'))
  const [models, setModels] = useState<ModelDescriptor[]>(() => PANEL_CACHE.readSecondary<ModelDescriptor[]>('models') || [])
  const [usageOpen, setUsageOpen] = useState(false)
  const [usageRange, setUsageRange] = useState('7')
  const [usageErr, setUsageErr] = useState('')

  const loadUsage = (range?: string, signal?: AbortSignal) => {
    const key = range || usageRange
    return get<UsageResponse>('/usage?range=' + key, { signal }).then((r) => {
      if (r?.aborted) return
      if (r && r.ok !== false) { PANEL_CACHE.writeSecondary('usage:' + key, r); setUsage(r); setUsageErr('') }
      else setUsageErr(r?.message || '读不到用量')
    }).catch((e: unknown) => setUsageErr('连不上插件：' + errMsg(e)))
  }

  useEffect(() => {
    if (!coreReady) return
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = setTimeout(() => {
      void loadUsage(usageRange, controller?.signal)
      void get<ModelsResponse>('/models', { signal: controller?.signal }).then((r) => {
        if (r?.aborted) return
        const list = r.list || []
        PANEL_CACHE.writeSecondary('models', list)
        setModels(list)
      })
    }, 60)
    return () => {
      clearTimeout(timer)
      controller?.abort()
    }
  }, [coreReady])

  const cfg = st.config
  const s = st.stats || {}
  const conn = st.onebot.state === 'connected' && !st.onebot.problem
  const anyConn = conn || (st.channels || []).some((c) => c && (c.state === 'connected' || c.ready === true))
  const anyAdded = addedPlatformItems(cfg, st).length > 0
  const gatewayProblem = st.onebot.problem || (st.channels || []).find((c) => c.problem)?.problem
  const quick = (p: string, body?: unknown) => async () => { notify(toast, await post(p, body)) }
  const model = models.find((m) => m.provider === cfg.model.provider && m.model === cfg.model.model)
  const vision = cfg.model.vision === 'off' ? '仅文字提示'
    : cfg.model.vision === 'on' ? '按视觉模式发送'
    : model?.vision === true ? '默认模型支持看图'
    : model?.vision === false ? '默认模型仅接收提示' : '随会话模型'
  const voice = modOn(st, 'voice')
  const image = cfg.imageGen
  const imageModel = image.provider === 'local' ? '本地部署 · Qwen Image 2.1'
    : image.provider === 'codex' ? image.codex?.model
    : image.provider === 'custom' ? '自定义接口' : image.model
  const imageLabel = !modOn(st, 'imagegen') ? '模块已停用'
    : !image.enabled ? '未启用'
    : imageModel ? (image.provider === 'codex' ? 'Codex · ' : '') + imageModel : '尚未选择模型'
  const chatModel = cfg.model.model || '跟随 DSH 默认'
  const sessionCount = Object.keys(st.sessions || {}).filter((k) => !k.startsWith('system:')).length
  const capabilities: Array<[string, string, string | null, string, JumpTarget | undefined]> = [
    ['图片', vision, 'model', 'image', undefined],
    ['语音', voice && cfg.voice.asr ? '转写成文字' : '未开启转写', voice ? 'audio' : 'extensions', 'mic', voice ? { subTab: 'asr' } : undefined],
    ['合并转发', '展开文字和图片', null, 'forward', undefined],
    ['视频', '显示消息提示', null, 'video', undefined],
  ]
  const usageToday = usage && usage.ranges ? usage.ranges.today : null

  const dimTable = (list: UsageBreakdownRow[] | undefined, nameOf: (k: string) => string) => (list && list.length ? (
    <div className="ab-scroll-table">
      <table className="ab-table num">
        <thead>
          <tr>{['名称', '调用', '合计 tokens', '缓存命中率', '花费'].map((t) => <th key={t}>{t}</th>)}</tr>
        </thead>
        <tbody>
          {list.map((x) => (
            <tr key={x.key}>
              <td>{nameOf(x.key)}</td>
              <td>{x.runs}</td>
              <td>{fmtTokens(x.totalTokens)}</td>
              <td>{x.promptTokens ? Math.round(x.cacheHitRate * 100) + '%' : '–'}</td>
              <td className="money">{fmtCost(x.cost, usage?.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : <div className="ab-muted ab-small">这段时间没有记录。</div>)

  const openUsage = () => {
    const next = !usageOpen
    setUsageOpen(next)
    if (next) void loadUsage()
  }
  const cur = usage && usage.current
  const RANGE_LABEL: Record<string, string> = { today: '今日', yesterday: '昨日', 7: '近 7 天', 30: '近 30 天' }
  const pickRange = (param: string) => (e?: React.SyntheticEvent) => {
    if (e && e.stopPropagation) e.stopPropagation()
    if (usageRange === param) return
    setUsageRange(param)
    void loadUsage(param)
  }
  const usageTile = ([label, key, param]: [string, 'today' | 'yesterday' | 'last7' | 'last30', string]) => {
    const r = usage?.ranges?.[key]
    if (!r) return null
    const active = usageRange === param
    return (
      <button
        key={key}
        type="button"
        aria-pressed={active}
        className={cx('ab-utile', 'pick', active && 'hi')}
        title={active ? '下面三张表就是在看' + label : '点一下，下面三张表换成' + label}
        onClick={pickRange(param)}
      >
        <div className="k">{label}{active ? <span className="ab-utile-cur"> · 明细中</span> : null}</div>
        <div className="v">{fmtTokens(r.totalTokens)}</div>
        <div className="s">{fmtCost(r.cost, usage.currency) + ' · ' + r.runs + ' 次' + (r.promptTokens ? ' · 命中 ' + Math.round(r.cacheHitRate * 100) + '%' : '')}</div>
      </button>
    )
  }

  const usagePanel = !usageOpen ? null : usage && usage.ranges ? (
    <Card
      title="token 用量与花费"
      right={<Btn small={true} kind="ghost" onClick={() => setUsageOpen(false)}>收起</Btn>}
      desc="按模块、会话和模型查看用量。费用按价目表估算，未定价的调用单独显示。"
    >
      <div className="ab-utiles">
        {usageTile(['今日', 'today', 'today'])}
        {usageTile(['昨日', 'yesterday', 'yesterday'])}
        {usageTile(['近 7 天', 'last7', '7'])}
        {usageTile(['近 30 天', 'last30', '30'])}
      </div>
      {cur ? (
        <div className="ab-upills">
          <span className="ab-upill">新输入 <b>{fmtCost(cur.freshCost, usage.currency)}</b></span>
          <span className="ab-upill">缓存命中 <b>{fmtCost(cur.cachedCost, usage.currency)}</b></span>
          <span className="ab-upill">输出 <b>{fmtCost(cur.outputCost, usage.currency)}</b></span>
          <span className={cx('ab-upill', usage.peak && 'warn')}>
            {'峰时占比 '}<b>{Math.round((cur.peakRatio || 0) * 100) + '%'}</b>{usage.peak ? '（现在高峰价）' : '（现在空闲价）'}
          </span>
          {cur.unpricedCalls ? <span className="ab-upill warn">未定价 <b>{cur.unpricedCalls + ' 次'}</b> 不算花费</span> : null}
          {cur.assumedCalls ? <span className="ab-upill">含 <b>{cur.assumedCalls + ' 次'}</b> 旧数据按 DeepSeek flash 价估</span> : null}
        </div>
      ) : null}
      {cur ? (
        <div>
          <div className="ab-section-title">{'按模块（' + RANGE_LABEL[usageRange] + '）'}</div>
          {dimTable(cur.byModule, (k) => k)}
          <div className="ab-section-title">{'按聊天（' + RANGE_LABEL[usageRange] + ' · 哪个群 / 哪个私聊花得多）'}</div>
          {dimTable(cur.byChat, chatLabel)}
          <div className="ab-section-title">{'按模型（' + RANGE_LABEL[usageRange] + '）'}</div>
          {dimTable(cur.byModel, (k) => k || '（跟随默认）')}
        </div>
      ) : null}
      {cur && cur.unpricedCalls ? (
        <div className="ab-note warn ab-mt-3">
          {'有 ' + cur.unpricedCalls + ' 次调用没算进花费（' + fmtTokens(cur.unpricedTokens) + ' tokens）：'
            + (cur.unpricedModels || []).map((m) => m.model).join('、')
            + '。这些模型价格表里没有，在 config.usage.pricing 里加一条就会算进去。'}
        </div>
      ) : null}
      <div className="ab-muted ab-small ab-mt-3">
        {'数据保留 ' + (usage.days || 90) + ' 天；聊天回合的 token 由 DSH 会话上报，后台任务由插件自己记。'}
      </div>
    </Card>
  ) : (
    <Card title="token 用量与花费" right={<Btn small={true} kind="ghost" onClick={() => setUsageOpen(false)}>收起</Btn>}>
      {usageErr
        ? <ErrorBlock title="读不到用量" message={usageErr} hint="统计来自 DSH 会话上报，稍后会自动更新。" onRetry={() => loadUsage()} />
        : <Skeleton kind="card" label="正在取用量" />}
    </Card>
  )

  const noChannel = !anyConn
  const emptyHint = noChannel ? (
    <Empty
      icon="🔌"
      title="还没有接上任何一个平台"
      text="先把 QQ、飞书、Telegram 或微信等任意平台接上，她才能收到消息；接好以后这一页会显示连接状态、用量和最近日志。"
      action="去接入平台"
      onAction={() => go('platforms')}
      secondary="看接入说明"
      onSecondary={() => go('about')}
    />
  ) : null

  return (
    <div className="ab-overview">
      <UpdateNotes st={st} />
      {st.pendingRestart ? (
        <div className="ab-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--ab-sea)', background: 'var(--ab-card-2)', marginBottom: 12 }}>
          <span style={{ fontSize: 13 }}>
            {'已通过 '}<b>{st.pendingRestart.usedSource}</b>{' 更新至 '}<b>{'v' + st.pendingRestart.toVersion}</b>{'，请彻底退出（⌘ + Q）并重新打开 DeepSeek Harness 以生效。'}
          </span>
          <Btn small={true} kind="primary" onClick={() => go('about')}>查看详情</Btn>
        </div>
      ) : updateInfo?.hasUpdate && updateInfo.latestVersion && dismissedVer !== updateInfo.latestVersion ? (
        <div className="ab-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--ab-line-2)', background: 'var(--ab-card-2)', marginBottom: 12 }}>
          <span style={{ fontSize: 13 }}>
            发现新版本 <b>{'v' + updateInfo.latestVersion}</b>（当前 {'v' + (updateInfo.currentVersion || st.version)}）
          </span>
          <span style={{ display: 'flex', gap: 8 }}>
            <Btn small={true} kind="primary" onClick={() => go('about')}>查看更新</Btn>
            <Btn small={true} kind="ghost" onClick={() => {
              setDismissedVer(updateInfo.latestVersion || '')
              try { localStorage.setItem('kith.dismissedUpdateVersion', updateInfo.latestVersion || '') } catch {}
            }}>忽略</Btn>
          </span>
        </div>
      ) : null}
      <section className="ab-hero-bar" aria-label="运行概览">
        <button type="button" className="ab-hero-portrait" aria-label="查看人格卡和头像" onClick={() => go('selfmind')}>
          <img src={avatarSrc(st)} alt="" />
        </button>
        <div className="ab-hero-info">
          <div className="ab-hero-status">
            <span className="ab-hero-pill">
              <i className={cx('ab-dot', connection.cls)} aria-hidden={true} />
              {connection.text}
            </span>
            <span className="ab-badge accent">{cfg.enabled ? runMode(cfg) : '已停用'}</span>
          </div>
          <h1>{displayName}</h1>
          <div className="ab-hero-chips">
            <span className="ab-hero-chip"><span>聊天模型</span><strong>{chatModel}</strong></span>
          </div>
        </div>
        <div className="ab-hero-actions">
          <button type="button" className="ab-hero-cta" onClick={() => go(anyConn ? 'mind' : 'platforms', anyConn ? { subTab: 'now' } : undefined)}>
            {anyConn ? '查看她现在' : '检查平台连接'}
            {navIcon('next')}
          </button>
          <button type="button" className="ab-hero-cta-sub" onClick={() => go('selfmind')}>
            人格与设定
          </button>
        </div>
      </section>
      {emptyHint}
      {cfg.enabled && anyAdded && !anyConn ? <div className="ab-note err">{gatewayProblem || '平台网关未就绪，请检查连接设置。'}</div> : null}
      {st.outbox?.count ? <div className="ab-note warn">{`${st.outbox.count} 条消息待补发，平台连接恢复后会继续发送。`}</div> : null}
      {cfg.enabled && cfg.debug ? (
        <Card
          title="调试对话"
          desc="对话仅在面板和 DSH 中可见，不会发到外部聊天平台或写入长期记忆。"
          right={<Btn small={true} onClick={quick('/debug/session')}>打开 DSH 调试会话</Btn>}
        >
          <DebugChat toast={toast} />
        </Card>
      ) : null}
      {cfg.enabled && !cfg.debug && cfg.dryRun ? <div className="ab-note">试运行会照常记录记忆，回复只写日志。</div> : null}
      <section className="ab-kpi-grid" aria-label="今日活动">
        <h2 className="ab-sr">今日活动</h2>
        <div className="ab-kpi-card">
          <div className="ab-kpi-head"><span>收到消息</span>{navIcon('chat')}</div>
          <div className="ab-kpi-val">{s.received ?? '—'}</div>
          <div className="ab-kpi-sub">今日入站事件</div>
        </div>
        <div className="ab-kpi-card">
          <div className="ab-kpi-head"><span>发出消息</span>{navIcon('next')}</div>
          <div className="ab-kpi-val">{s.sent ?? '—'}</div>
          <div className="ab-kpi-sub">今日发送回复</div>
        </div>
        <div className="ab-kpi-card">
          <div className="ab-kpi-head"><span>语音 · 表情</span>{navIcon('sparkles')}</div>
          <div className="ab-kpi-val">{(s.voice ?? '—') + ' / ' + (s.stickers ?? '—')}</div>
          <div className="ab-kpi-sub">{'语音 ' + (s.voice ?? 0) + ' · 表情 ' + (s.stickers ?? 0)}</div>
        </div>
        <button
          type="button"
          className={cx('ab-kpi-card', 'ab-kpi-btn', usageOpen && 'on')}
          aria-expanded={usageOpen}
          onClick={openUsage}
        >
          <div className="ab-kpi-head"><span>今日 token</span>{navIcon('chevron')}</div>
          <div className="ab-kpi-val">{usageToday ? fmtTokens(usageToday.totalTokens ?? usageToday.total ?? 0) : '—'}</div>
          <div className="ab-kpi-sub">{usageOpen ? '收起用量明细' : '点击查看明细与花费'}</div>
        </button>
      </section>
      {usagePanel}
      <div className="ab-bento-grid">
        <section className="ab-bento-card">
          <div className="ab-bento-head">
            <h2>消息接收能力</h2>
            <span className="ab-badge">{sessionCount + ' 个会话'}</span>
          </div>
          <ul className="ab-bento-list">
            {capabilities.map(([label, state, target, icon, jumpTarget]) => (
              <li key={label}>
                {target ? (
                  <button type="button" className="ab-bento-item" onClick={() => go(target, jumpTarget)}>
                    <span className="ab-tile-ic">{navIcon(icon)}</span>
                    <span className="ab-bento-copy"><b>{label}</b><small>{state}</small></span>
                    {navIcon('next')}
                  </button>
                ) : (
                  <div className="ab-bento-item">
                    <span className="ab-tile-ic">{navIcon(icon)}</span>
                    <span className="ab-bento-copy"><b>{label}</b><small>{state}</small></span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className="ab-bento-card">
          <div className="ab-bento-head">
            <h2>常用入口</h2>
            <span className="ab-muted ab-small">高频配置直达</span>
          </div>
          <div className="ab-quick-grid">
            {([
              ['记忆', '跨会话使用与私聊隐私', 'memory', 'memory', false, undefined],
              ['生图配置', imageLabel, modOn(st, 'imagegen') ? 'visual' : 'extensions', 'sparkles', false, modOn(st, 'imagegen') ? { subTab: 'imagegen' } : undefined],
              ['回复规则', '群聊插话、连发合并', 'group', 'chat', false, undefined],
              ['权限与白名单', '谁可以和她聊天', 'access', 'lock', false, undefined],
              ['聊天模型', '默认模型与每个会话的模型', 'model', 'settings', true, undefined],
            ] as Array<[string, string, string, string, boolean, JumpTarget | undefined]>).map(([label, description, id, icon, span, jumpTarget]) => (
              <button key={label} type="button" className={cx('ab-quick-tile', span && 'ab-quick-span')} onClick={() => go(id, jumpTarget)}>
                <span className="ab-tile-ic">{navIcon(icon)}</span>
                <span className="ab-bento-copy"><b>{label}</b><small>{description}</small></span>
                {navIcon('next')}
              </button>
            ))}
          </div>
        </section>
      </div>
      <RecentLogs go={go} />
    </div>
  )
}
