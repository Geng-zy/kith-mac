import React, { Fragment, useEffect, useState } from 'react'
import { errMsg, get, post } from '../lib/api'
import { usePolling } from '../lib/usePolling'
import { AB_CONFIRM } from '../lib/confirmBus'
import { timeAgo, type ToastFn } from '../lib/format'
import type {
  ApiResponse, GoFn, MindInnerJournalEntry, MindInnerLifeThread, MindInnerMotive, MindInnerResponse,
  MindLocalInstallPollResponse, MindSettingsResponse, MindUsageSummary,
} from '../types'
import { Btn, Card, Meter, Row } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { notify } from '../components/FormKit'

const JOURNAL_KIND_META: Record<string, { label: string; cls: string }> = {
  bili: { label: 'B 站', cls: 'accent' },
  meal: { label: '饮食', cls: 'dim' },
  dream: { label: '梦境', cls: 'accent' },
  art: { label: '画画', cls: 'accent' },
  song: { label: '翻唱', cls: 'accent' },
  thought: { label: '念头', cls: 'dim' },
}

const THREAD_SCOPE_LABEL: Record<string, string> = {
  owner_private: '管理员私聊',
  person_private: '好友私聊',
  group: '群聊',
}

function journalKindBadge(kind: string): { label: string; cls: string } {
  return JOURNAL_KIND_META[kind] || { label: kind || '日常', cls: 'dim' }
}

function journalStatusBadge(entry: MindInnerJournalEntry): { label: string; cls: string } {
  if (entry.sharedAt) return { label: '已分享', cls: 'ok' }
  if (entry.visibility === 'private') return { label: '私密', cls: 'dim' }
  return { label: '可分享', cls: 'accent' }
}

export function MindLocalModel({ toast, usage, settings }: { toast: ToastFn; usage?: MindUsageSummary; settings?: MindSettingsResponse | null }) {
  const [status, setStatus] = useState<MindLocalInstallPollResponse | null>(null)
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState<{ ok?: boolean; message?: string } | null>(null)
  const load = () => get<MindLocalInstallPollResponse>('/mind/local/install/status').then(setStatus)
  useEffect(() => { void load() }, [settings])
  useEffect(() => {
    if (!status?.running) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async () => {
      const next = await get<MindLocalInstallPollResponse>('/mind/local/install/status')
      if (cancelled) return
      if (typeof next.running === 'boolean') setStatus(next)
      if (next.running !== false) timer = setTimeout(poll, 1000)
    }
    timer = setTimeout(poll, 1000)
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [status?.running])

  const act = async (action: string) => {
    setBusy(action)
    setResult(null)
    try {
      const response = await post('/mind/local/' + action)
      if (action === 'install' && response.ok) {
        setStatus((current) => ({ ...current, running: true, step: '', log: [], message: '' }))
        return
      }
      setResult(response)
      notify(toast, response)
      await load()
    } finally { setBusy('') }
  }
  const local = status?.local
  const canInstall = status?.supported !== false
  const notice = status?.running ? '' : result?.message || status?.message || local?.lastError
  const pathRow = (label: string, path?: string) => (path
    ? <Row label={label}><code className="ab-small ab-code-path">{path}</code></Row>
    : null)
  return (
    <Card fold="mind-local-model" title="本地小模型" desc="处理日常念头。已有模型和 Python 环境会直接复用，约占 6 GB 内存，闲置后自动停止。">
      <Row label="状态">
        {!status ? '读取中…' : !local ? status.message || '心智核心未就绪'
          : local.configured ? (local.running ? '已就绪 · 运行中' : '已就绪 · 用时启动') : local.reason || '尚未安装'}
      </Row>
      {pathRow('实际模型路径', local?.modelDir || status?.paths?.model)}
      {pathRow('实际 Python 路径', local?.python || status?.paths?.python)}
      {usage ? <Row label="今日后台用量">{Math.round((usage.tokens || 0) / 1000) + 'K token'}</Row> : null}
      {status?.running || busy === 'install' ? (
        <Row
          label="安装进度"
          hint={[
            status?.downloadedBytes ? `已下载 ${status.downloadedBytes >= 1024 ** 3 ? (status.downloadedBytes / 1024 ** 3).toFixed(2) + ' GB' : (status.downloadedBytes / 1024 ** 2).toFixed(1) + ' MB'}` : '',
            status?.progressDetail || (status?.log || []).at(-1) || '',
          ].filter(Boolean).join(' · ')}
        >
          {status?.step || '正在检查本地环境…'}
        </Row>
      ) : null}
      {notice && busy !== 'install' ? <div className="ab-small" role="status">{notice}</div> : null}
      {local ? (
        <div className="ab-flex ab-gap-2">
          <Btn
            small={true}
            kind={local.configured ? undefined : 'primary'}
            disabled={!canInstall || status.running || Boolean(busy)}
            onClick={async () => {
              if (local.configured || (await AB_CONFIRM.ask('安装到 ~/Kith/mind？', { hint: '已有文件会复用。缺少模型时会下载约 18 GB 的原版权重并在本机转换。', confirmLabel: '安装' }))) await act('install')
            }}
          >
            {status.running ? '正在检查或安装…' : local.configured ? '检查与修复' : '一键下载安装'}
          </Btn>
          <Btn small={true} disabled={!local.configured || status.running || Boolean(busy)} onClick={() => act('test')}>
            {busy === 'test' ? '正在测试…' : '试一下'}
          </Btn>
        </div>
      ) : null}
      {local && !canInstall ? <p className="ab-muted ab-small">一键安装需要 Apple 芯片 Mac。</p> : null}
    </Card>
  )
}

export function MindInner({ toast, go }: { toast: ToastFn; go?: GoFn }) {
  const [d, setD] = useState<ApiResponse<MindInnerResponse> | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const load = async (signal?: AbortSignal) => {
    try {
      const r = await get<MindInnerResponse>('/mind/inner', { signal })
      if (signal?.aborted || r?.aborted) return
      if (r && r.ok !== false) { setD(r); setErr('') } else { setD(r || null); setErr(r?.message || '读不到内心') }
    } catch (e: unknown) {
      if (!signal?.aborted) setErr('连不上插件：' + errMsg(e))
    }
  }
  usePolling(load, 30000, [])
  if (err) return <div className="ab-grid"><ErrorBlock title="读不到内心活动" message={err} hint="内心活动跟着心智核心走，稍后会自动刷新。" onRetry={() => { void load() }} /></div>
  if (!d) return <div className="ab-grid"><Skeleton kind="card" label="正在读内心活动" /><Skeleton kind="row" rows={3} label="正在读内心活动" /></div>
  if (!d.ok) {
    return (
      <div className="ab-grid">
        <Empty
          icon="💭"
          title="心智核心没起来"
          text={d.message || '念头、愿望和主动行为都读不到；去「模块管理」看看心智核心在不在跑。'}
          action="重新读取"
          onAction={() => { void load() }}
        />
      </div>
    )
  }
  const act = async (path: string, body?: unknown, label?: string) => {
    setBusy(label || path)
    try {
      const r = await post(path, body || {})
      notify(toast, r)
      void load()
    } finally { setBusy('') }
  }
  const m = d.motivation || {}
  const motivesByWant = new Map<string, MindInnerMotive>()
  for (const motive of d.motives || []) {
    for (const id of motive.wantIds || []) {
      const previous = motivesByWant.get(id)
      if (!previous || (!previous.available && motive.available)) motivesByWant.set(id, motive)
    }
  }
  const grants = d.grants || {}
  const outreach = d.outreach || {}
  const socialOutreach = d.socialOutreach
  const pending = (grants.requests || []).filter((r) => r.status === 'pending')
  const grantedKeys = Object.keys(grants.granted || {})
  const diary = (d.diary || []).slice(0, 40)
  const lifeJournal = (d.journal || []).slice(0, 30)
  const threads: MindInnerLifeThread[] = (d.threads || []).slice(0, 20)
  const wants = m.wants || []
  const diaryTime = new Intl.DateTimeFormat('zh-CN', { timeZone: d.timezone, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const resolveThread = async (thread: MindInnerLifeThread) => {
    const key = 'thread:' + thread.id
    setBusy(key)
    try {
      const r = await post('/mind/thread/resolve', { id: thread.id })
      notify(toast, r)
      if (r.ok) {
        setD((prev) => (prev ? { ...prev, threads: (prev.threads || []).filter((item) => item.id !== thread.id) } : prev))
      }
      void load()
    } finally { setBusy('') }
  }

  return (
    <Fragment>
      <Card fold="mind-journal" title={'内心日记（最近 ' + diary.length + ' 条）'} collapseAtEnd={diary.length > 5} desc={'她醒着、空闲时，会结合各会话近况和回忆想一会儿。每条左侧是实际生成时间，正文是她的念头。标有「深想」的是她进一步思考后的结果。' + ((d.boredom ?? 0) >= 0.5 ? '　现在有点无聊。' : '')}>
        {diary.length ? (
          <div className="ab-list">
            {diary.map((x, i) => (
              <div key={i} className="ab-li">
                <div className="meta">{diaryTime.format(x.at) + ' · ' + timeAgo(x.at) + (x.by === 'local' ? ' · 本地' : ' · 聊天模型') + (x.repeated ? ' · 在重复，放空了' : '')}</div>
                <div className="body">
                  {x.thought}
                  {x.feel?.name ? <span className="ab-muted ab-small">{'  （' + x.feel.name + '）'}</span> : null}
                  {x.plan ? <div className="ab-small">{'想去：' + x.plan}</div> : null}
                  {x.deep ? <div className="ab-note ab-mt-1">{'深想（' + (x.deep.reason || '') + '）：' + (x.deep.thought || '')}</div> : null}
                </div>
              </div>
            ))}
          </div>
        ) : <Empty text="还没想过什么" />}
      </Card>
      <Card fold="mind-life-journal" title={'生活日志（最近 ' + lifeJournal.length + ' 条）'} collapseAtEnd={lifeJournal.length > 5} desc="记录她屏幕外的自主生活：逛 B 站、三餐饮食、记得的梦境、自主画画翻唱与新鲜念头。私密条目绝不跨会话外泄。">
        {lifeJournal.length ? (
          <div className="ab-list">
            {lifeJournal.map((entry) => {
              const kindMeta = journalKindBadge(entry.kind)
              const statusMeta = journalStatusBadge(entry)
              const ownerOnly = Boolean(entry.meta && entry.meta.ownerOnly)
              return (
                <div key={entry.id} className="ab-li">
                  <div className="meta">
                    <div>{diaryTime.format(entry.at) + ' · ' + timeAgo(entry.at)}</div>
                    <div className="ab-flex ab-wrap ab-gap-1 ab-mt-1">
                      <span className={'ab-badge ' + kindMeta.cls}>{kindMeta.label}</span>
                      <span className={'ab-badge ' + statusMeta.cls}>{statusMeta.label}</span>
                      {ownerOnly ? <span className="ab-badge warn">仅管理员</span> : null}
                    </div>
                  </div>
                  <div className="body">{entry.text}</div>
                </div>
              )
            })}
          </div>
        ) : <Empty text="还没有记录生活日志；她自主逛 B 站、吃饭、做梦或创作后会自动记在这里。" />}
      </Card>
      <Card fold="mind-threads" title={'持续关心的近况（' + threads.length + ' 项）'} collapseAtEnd={threads.length > 5} desc="她记在心里的持续近况（考试、项目、出差、追番、约定等），到时间后聊天有空档会自然顺口关心一句。已完结的事可以随时帮她放下。">
        {threads.length ? (
          <div className="ab-list">
            {threads.map((th) => {
              const scopeText = THREAD_SCOPE_LABEL[th.scope] || th.scope || '私聊'
              const nextText = th.nextCheckAt ? '下次关心：' + diaryTime.format(th.nextCheckAt) : '更新于 ' + timeAgo(th.updatedAt)
              const busyKey = 'thread:' + th.id
              return (
                <div key={th.id} className="ab-li">
                  <div className="meta">
                    <div>{(th.personName ? th.personName + ' · ' : '') + scopeText}</div>
                    <div className="ab-mt-1">{nextText}</div>
                  </div>
                  <div className="body">
                    <b>{th.topic}</b>
                    {th.detail ? <div className="ab-muted ab-small ab-mt-1">{th.detail}</div> : null}
                  </div>
                  <Btn
                    small={true}
                    disabled={Boolean(busy)}
                    title={'将「' + th.topic + '」标为已完结'}
                    onClick={() => resolveThread(th)}
                  >
                    {busy === busyKey ? '处理中…' : '放下'}
                  </Btn>
                </div>
              )
            })}
          </div>
        ) : <Empty text="目前没有正在持续跟进的生活线索。" />}
      </Card>
      <Card fold="mind-wants" title={'她想要的（' + wants.length + ' 项）'} collapseAtEnd={wants.length > 5} desc="这些念头会影响她的动力。醒着、空闲时，她会从能做的事里选一件。">
        {wants.length ? (
          <div className="ab-list ab-mb-3">
            {wants.map((w) => {
              const motive = motivesByWant.get(w.id)
              const status = motive?.why || (motive ? (motive.motive < (d.actThreshold ?? 0) ? '动力还不够' : '等她空闲时决定') : '没有对应的动作')
              return (
                <div key={w.id} className="ab-li">
                  <div className="meta">{timeAgo(w.at)}</div>
                  <div className="body">{w.text}<div className="ab-muted ab-small">{motive ? motive.label + ' · ' + status : status}</div></div>
                  <Btn small={true} onClick={() => act('/mind/want/close', { id: w.id })}>帮她放下</Btn>
                </div>
              )
            })}
          </div>
        ) : <p className="ab-muted">现在没什么特别想要的</p>}
        {(m.needs || []).filter((n) => n.deficit >= 0.05).sort((a, b) => b.deficit - a.deficit).slice(0, 8).map((n) => (
          <Meter key={n.id} label={n.name} value={n.deficit} warn={n.deficit >= 0.7} />
        ))}
      </Card>
      <Card fold="mind-actions" title="能做的事" desc="模块交给她的事，什么时候做由她决定：动力 ≈ 觉得能做成 × 有多想要 ÷（1 + 容易分心 × 回报要等多久），再看费不费力、精力和心情。动力没过门槛就犯懒不做。做完按结果学：比预想的开心，下次更想做。">
        {(d.motives || []).length ? (
          <div className="ab-list">
            {(d.motives || []).map((x) => {
              const learned = m.learned?.[x.id]
              return (
                <div key={x.id} className="ab-li">
                  <div className="meta">{'动力 ' + x.motive.toFixed(2) + (x.why ? ' · ' + x.why : '') + (learned ? ' · 以前做了 ' + learned.runs + ' 次，满意度 ' + Math.round(learned.expect * 100) + '%' : '')}</div>
                  <div className="body">{x.label}{x.wants.length ? <span className="ab-muted ab-small">{'  惦记着：' + x.wants.join('、')}</span> : null}</div>
                  <Btn small={true} disabled={!x.available || Boolean(busy)} onClick={() => act('/mind/act', { id: x.id }, x.id)}>{busy === x.id ? '在做…' : '让她现在去'}</Btn>
                </div>
              )
            })}
          </div>
        ) : <Empty text="还没有模块交给她事情做" />}
        {(m.log || []).length ? (
          <div className="ab-mt-3">
            <b>最近做过的</b>
            <div className="ab-list">
              {(m.log || []).slice(0, 10).map((x, i) => (
                <div key={i} className="ab-li">
                  <div className="meta">{timeAgo(x.at)}</div>
                  <div className="body">{(x.ok ? '' : '没做成：') + (x.label || '') + (x.summary ? '——' + x.summary : '')}</div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Card>
      <Card fold="mind-outreach" title="主动找你" desc="想你了、有事想分享、答应你的事做好了、要申请权限时，她自己决定找不找你。你没回之前她不会追着发；一直没回她会有点失落。勿扰时段和每天上限在「设置 → 动机与行动」里设（默认不设，由她自己拿捏）。">
        {socialOutreach ? (
          <div className="ab-small ab-muted ab-mb-2">
            {'熟人冷场破冰：' + (socialOutreach.enabled ? `已开启（今日 ${socialOutreach.todayCount} / ${socialOutreach.dailyCap} 次）` : '未开启（可在「心智参数 → 动机与行动」按需开启）')}
          </div>
        ) : null}
        {outreach.pending ? <p>{'刚找过你，还在等你回：' + (outreach.pending.reason || '')}</p> : null}
        {(outreach.log || []).length ? (
          <div className="ab-list">
            {(outreach.log || []).slice(0, 10).map((x, i) => (
              <div key={i} className="ab-li">
                <div className="meta">{timeAgo(x.at) + (x.kind === 'permission' ? ' · 申请权限' : '')}</div>
                <div className="body">{x.reason}</div>
              </div>
            ))}
          </div>
        ) : <p className="ab-muted">还没主动找过你</p>}
      </Card>
      <Card fold="mind-grants" title="权限申请" desc="她想要一项还没有的权限时会私聊问你，说清楚要什么、为什么。你在 QQ 私聊里回「同意 #编号」或「不同意 #编号」就行（群里有人替你说不算），这里也能批。批过的随时可以收回。">
        {pending.length ? (
          <div className="ab-list">
            {pending.map((r) => (
              <div key={r.n} className="ab-li">
                <div className="meta">{'#' + r.n + ' · ' + timeAgo(r.at)}</div>
                <div className="body">{r.what}{r.why ? <div className="ab-muted ab-small">{'因为：' + r.why}</div> : null}</div>
                <div className="ab-flex ab-gap-1">
                  <Btn small={true} kind="primary" onClick={() => act('/mind/permission/decide', { n: r.n, yes: true })}>批准</Btn>
                  <Btn small={true} onClick={() => act('/mind/permission/decide', { n: r.n, yes: false })}>不批</Btn>
                </div>
              </div>
            ))}
          </div>
        ) : <p className="ab-muted">没有等你批的</p>}
        {grantedKeys.length ? (
          <div className="ab-mt-3">
            <b>已经批过的</b>
            <div className="ab-flex ab-wrap ab-gap-1 ab-mt-2">
              {grantedKeys.map((k) => (
                <Btn key={k} small={true} onClick={async () => { if (await AB_CONFIRM.ask('收回「' + k + '」？', { confirmLabel: '收回' })) await act('/mind/permission/revoke', { key: k }) }}>
                  {k + ' ✕'}
                </Btn>
              ))}
            </div>
          </div>
        ) : null}
      </Card>
      <div className="ab-note ab-flex ab-between ab-wrap">
        <span>
          {'本地小模型安装与状态已收口到「安全与本地运行 → 本地小模型」' + (d.usage ? `（今日后台用量 ${Math.round((d.usage.tokens || 0) / 1000)}K token）` : '') + '。'}
        </span>
        {go ? <Btn small={true} kind="ghost" onClick={() => go('runtime', { subTab: 'localModel' })}>前往本地小模型 →</Btn> : null}
      </div>
    </Fragment>
  )
}
