import React, { Fragment, useEffect, useRef, useState } from 'react'
import { get, post } from '../lib/api'
import { usePolling } from '../lib/usePolling'
import { useConfirm } from '../lib/confirmBus'
import { MIND_KIND, MIND_LEVEL, fmtTokens, mindDay, type ToastFn } from '../lib/format'
import type {
  ApiResponse, KithConfig, DraftSetter, GoFn, MindMemoryListResponse, MindMemoryRecord,
  MindMemoryRelatedItem, MindMemoryRelatedResponse, MindParamValue,
  MindStateResponse, MindVectorsResponse,
} from '../types'
import { Btn, Card, Row, Seg, Select, Switch } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { ModelPicker, notify, useField } from '../components/FormKit'

export function MindMemory({ toast, privacy, go }: { toast: ToastFn; privacy?: React.ReactNode; go?: GoFn }) {
  const [state, setState] = useState<ApiResponse<MindStateResponse> | null>(null)
  const [items, setItems] = useState<MindMemoryRecord[] | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('live')
  const [kind, setKind] = useState('')
  const [sleeping, setSleeping] = useState(false)
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sources, setSources] = useState<Array<{ platform: string; count: number }>>([])
  const [relation, setRelation] = useState<{ id: string; loading?: boolean; items?: MindMemoryRelatedItem[]; error?: string } | null>(null)
  const [share, setShare] = useState<{ id: string; text: string; kind: string; target: string } | null>(null)
  const [sharing, setSharing] = useState(false)
  const pageTicket = useRef(0)
  const relatedTicket = useRef(0)
  const sourceLabel = (id?: string) => (id === 'qq' ? 'QQ' : id || '未标平台')

  const load = async (offset = 0) => {
    const ticket = ++pageTicket.current
    setLoading(true)
    setError('')
    const r = await get<MindMemoryListResponse>('/mind/memories?status=' + status + '&kind=' + encodeURIComponent(kind) + '&q=' + encodeURIComponent(q) + '&limit=40&offset=' + offset)
    if (ticket !== pageTicket.current) return
    setLoading(false)
    if (!r.ok) { setError(r.message || '记忆读取失败'); return }
    const nextItems = r.items || []
    setItems((old) => (offset ? [...(old || []), ...nextItems.filter((item) => !old?.some((x) => x.id === item.id))] : nextItems))
    if (!offset) setSources(r.sources || [])
    setNext(r.next ?? null)
  }

  const toggleRelated = async (id: string) => {
    const ticket = ++relatedTicket.current
    if (relation?.id === id) { setRelation(null); return }
    setRelation({ id, loading: true })
    const r = await get<MindMemoryRelatedResponse>('/mind/memory/related?id=' + encodeURIComponent(id))
    if (ticket === relatedTicket.current) setRelation({ id, items: r.items || [], error: r.ok ? '' : r.message || '关联读取失败' })
  }

  const loadState = () => get<MindStateResponse>('/mind/state').then(setState)
  useEffect(() => { void loadState() }, [])
  useEffect(() => {
    setItems(null)
    setNext(null)
    setRelation(null)
    setSources([])
    const timer = setTimeout(() => { void load() }, 250)
    return () => { clearTimeout(timer); pageTicket.current++; relatedTicket.current++ }
  }, [q, status, kind])

  const confirm = useConfirm()
  if (state && !state.ok) {
    return (
      <div className="ab-grid">
        <Empty
          icon="🧠"
          title="心智核心没起来"
          text={state.message || '记忆库暂时不可用；可前往「日志」查看心智核心启动详情。'}
          action={go ? '查看日志' : undefined}
          onAction={go ? () => go('logs') : undefined}
        />
      </div>
    )
  }
  const counts = state?.status?.counts || {}
  const mem = counts.memory || {}
  const usage = state?.usage

  const act = async (path: string, id: string, ask?: string) => {
    if (ask && !(await confirm.ask(ask, { confirmLabel: '继续' }))) return
    const r = await post(path, { id })
    notify(toast, r)
    relatedTicket.current++
    setRelation(null)
    void load()
    void loadState()
  }
  const sleepNow = async () => {
    if (!(await confirm.ask('现在就让她睡一觉整理记忆？', { hint: '会调用模型、花 token（按睡觉整理的思考深度），一般几十秒到几分钟。', confirmLabel: '让她睡' }))) return
    setSleeping(true)
    const r = await post('/mind/sleep', {})
    setSleeping(false)
    notify(toast, r, '整理完了')
    void load()
    void loadState()
  }
  const last = state?.sleep
  const saveShare = async () => {
    if (!share) return
    setSharing(true)
    try {
      const r = await post('/mind/memory/share', { ...share, audience: share.kind + ':' + share.target.trim() })
      toast(r.message)
      if (r.ok) { setShare(null); void load() }
    } finally { setSharing(false) }
  }

  return (
    <Fragment>
      <div className="ab-memory-head">
        <Card title="记忆概况" className="ab-memory-summary">
          <dl className="ab-metrics ab-memory-totals">
            {[
              ['记得的经历', state?.ok ? mem.live ?? 0 : '—'],
              ['已淡忘的经历', state?.ok ? mem.archived ?? 0 : '—'],
              ['看到和说过的原话', counts.perception ?? '—'],
              ['今日后台用量', usage ? fmtTokens(usage.tokens) : '—'],
            ].map(([label, value]) => (
              <div key={String(label)} className="ab-metric"><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <Row
            label="上次睡觉整理"
            hint={last ? mindDay(last.at || 0) + (last.report ? ' · ' + Object.entries(last.report).map(([k, v]) => k + '：' + (typeof v === 'object' && v ? JSON.stringify(v) : v)).join('，').slice(0, 200) : '') : '还没整理过'}
          >
            <Btn small={true} onClick={sleepNow} disabled={sleeping}>{sleeping ? '正在整理…' : '现在整理一次'}</Btn>
          </Row>
          {state?.pending ? <p className="ab-muted ab-small">{state.pending + ' 个聊天有还没记下的新消息（停下几分钟后自动记）'}</p> : null}
          {state?.deferredThoughts ? <p className="ab-muted ab-small">{state.deferredThoughts + ' 件事排到后面的日子继续想。'}</p> : null}
          {state?.status?.recovered ? <p className="ab-note warn">数据库曾损坏，已从完好的快照恢复。快照之后的部分数据可能需要补回。</p> : null}
        </Card>
        {privacy}
      </div>
      <Card fold="memory-entries" title="她记得的事" collapseAtEnd={(items?.length || 0) > 5}>
        <div className="ab-flex ab-gap-2 ab-mb-3 ab-wrap">
          <input className="ab-input ab-grow-sm" placeholder="按字找（大意、细节、原始记录）" value={q} onChange={(e) => setQ(e.target.value)} />
          <Seg value={status} onChange={setStatus} options={[{ value: 'live', label: '记得的' }, { value: 'archived', label: '想不起来的' }]} />
          <Select value={kind} onChange={setKind} options={[{ value: '', label: '全部种类' }, ...Object.entries(MIND_KIND).map(([value, label]) => ({ value, label }))]} />
        </div>
        {sources.length ? <p className="ab-muted ab-small">{'来源分布 · ' + sources.map((s) => sourceLabel(s.platform) + ' ' + s.count).join(' · ')}</p> : null}
        {error ? <p className="ab-muted">{error}</p> : null}
        {error ? <ErrorBlock title="读不到记忆" message={error} onRetry={() => load()} />
          : !items ? <Skeleton kind="row" rows={5} label="正在读记忆" />
          : !items.length ? (
            <Empty
              icon={q ? '🔍' : '🌱'}
              title={q ? '没有匹配的记忆' : status === 'archived' ? '暂时没有淡忘的经历' : '还没有记下的经历'}
              text={q ? '换个词试试，或者把筛选切到「全部状态」。' : '她会在聊天和睡觉整理时自己记；也可以在这一页手动添加一条。'}
              action={q ? '清空搜索' : undefined}
              onAction={q ? () => { setQ('') } : undefined}
            />
          ) : (
            <div className="ab-list">
              {items.map((m) => (
                <div key={m.id} className="ab-li">
                  <div className="meta">
                    {mindDay(m.at)}{' · '}{sourceLabel(m.platform)}{' · '}{MIND_KIND[m.kind || ''] || m.kind || ''}{' · '}{MIND_LEVEL[m.level || ''] || '想不起来了'}
                    {m.emotion?.name ? ' · ' + m.emotion.name : ''}
                    {m.outdated ? ' · 已过时：' + (m.outdated.now || '') : ''}
                  </div>
                  <div className="body">
                    {m.gist}
                    {m.detail ? <div className="ab-muted ab-small">{m.detail}</div> : null}
                    {m.original ? <div className="ab-muted ab-small" title="她看不到原始记录；这里给你对照">{'原来记的：' + (m.original.gist || '')}</div> : null}
                  </div>
                  <div className="ab-flex ab-gap-1">
                    <Btn small={true} onClick={() => toggleRelated(m.id)}>{relation?.id === m.id ? '收起关联' : '查看关联'}</Btn>
                    <Btn small={true} onClick={() => act('/mind/memory/boost', m.id)}>加强</Btn>
                    {m.canShare ? <Btn small={true} onClick={() => setShare({ id: m.id, text: '', kind: 'group', target: '' })} disabled={sharing}>允许分享</Btn> : null}
                    {m.shareWith?.length ? <Btn small={true} onClick={() => act('/mind/memory/share/revoke', m.id, '撤回这个会话的分享？')} kind="danger">撤回分享</Btn> : null}
                    <Btn small={true} onClick={async () => { const r = await post('/mind/memory/private', { id: m.id, enabled: !m.privateOnly }); toast(r.message); void load() }}>
                      {m.privateOnly ? '取消仅私聊' : '仅在私聊提'}
                    </Btn>
                    <Btn small={true} kind="danger" onClick={() => act('/mind/memory/delete', m.id, '删掉这条记忆？由它整理出来的「知道的事」会跟着删或重算。从备份恢复后也不会复活。')}>删除</Btn>
                  </div>
                  {m.shareWith?.length ? <div className="ab-muted ab-small">{'分享对象：' + m.shareWith.map((id) => id.replace(/^qq:group:/, 'QQ群 ').replace(/^qq:private:/, 'QQ 私聊 ')).join('、')}</div> : null}
                  {share?.id === m.id ? (
                    <div className="ab-note">
                      <Row label="可以聊的内容" hint="只填你允许这个会话知道的细节">
                        <textarea className="ab-textarea" maxLength={300} value={share.text} disabled={sharing} onChange={(e) => setShare({ ...share, text: e.target.value })} />
                      </Row>
                      <Row label="分享给">
                        <Select value={share.kind} options={[{ value: 'group', label: 'QQ群' }, { value: 'private', label: 'QQ 私聊' }]} onChange={(k) => setShare({ ...share, kind: k })} disabled={sharing} />
                        <input className="ab-input" inputMode="numeric" placeholder={share.kind === 'group' ? '群号' : '对方 QQ 号'} value={share.target} disabled={sharing} onChange={(e) => setShare({ ...share, target: e.target.value })} />
                      </Row>
                      <Btn small={true} kind="primary" disabled={sharing || !share.text.trim() || !/^\d+$/.test(share.target.trim())} onClick={saveShare}>
                        {sharing ? '正在保存…' : '保存分享'}
                      </Btn>
                      <Btn small={true} disabled={sharing} onClick={() => setShare(null)}>取消</Btn>
                    </div>
                  ) : null}
                  {relation?.id === m.id ? (
                    <div className="ab-muted ab-small">
                      {relation.loading ? '读取关联…' : relation.error || ((relation.items || []).length ? (relation.items || []).map((item) => (
                        <div key={item.id}>
                          {mindDay(item.at)}{' · '}{sourceLabel(item.platform)}{' · '}
                          {({ source: '来源', similar: '相近', cause: '因果', followup: '后续' } as Record<string, string>)[item.relation] || item.relation}
                          {' · '}{item.gist}
                        </div>
                      )) : '暂无关联')}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        {next !== null ? <Btn onClick={() => load(next)} disabled={loading}>{loading ? '读取中…' : '加载更多'}</Btn> : null}
        {error && next === null ? <Btn onClick={() => load()} disabled={loading}>重试</Btn> : null}
      </Card>
      <Card fold="memory-dreams" title="最近的梦" desc="睡觉整理时做的梦。大部分醒来就忘；情绪强的、被叫醒的会记得，记得的才会变成她的记忆（梦不会被当成真发生过的事）。">
        {(state?.dreams || []).length ? (
          <div className="ab-list">
            {(state?.dreams || []).map((d, i) => (
              <div key={i} className="ab-li">
                <div className="meta">{mindDay(d.at)}{d.remembered ? ' · 她记得' : ' · 醒来忘了'}</div>
                <div className="body">{d.text}</div>
              </div>
            ))}
          </div>
        ) : <Empty text="还没做过梦" />}
      </Card>
      {confirm.node}
    </Fragment>
  )
}

export function Mood({ draft, setDraft, toast, go }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn; go?: GoFn }) {
  const f = useField(draft, setDraft)
  const mc = draft.mind || {}
  const [vp, setVp] = useState<MindVectorsResponse | null>(null)
  const [ms, setMs] = useState<Record<string, MindParamValue> | null>(null)
  const [savingPrivacy, setSavingPrivacy] = useState(false)
  const [savingRerank, setSavingRerank] = useState(false)
  const loadMs = () => get<{ values?: Record<string, MindParamValue> }>('/mind/settings').then((r) => setMs(r && r.ok ? (r.values || null) : null)).catch(() => {})
  const shareEveryday = 'memory.ownerEverydayExcerpts'
  const setPrivacy = async (value: boolean) => {
    setSavingPrivacy(true)
    try {
      const r = await post<{ values?: Record<string, MindParamValue> }>('/mind/settings/save', { patch: { [shareEveryday]: value } })
      if (!r.ok) { toast(r.message || '隐私设置保存失败', 'err'); return }
      setMs(r.values || null)
      toast('已保存隐私设置', 'ok')
    } finally { setSavingPrivacy(false) }
  }
  const setRerank = async (value: boolean) => {
    setSavingRerank(true)
    try {
      const r = await post<{ values?: Record<string, MindParamValue> }>('/mind/settings/save', { patch: { 'memory.rerank': value } })
      if (!r.ok) { toast(r.message || '精排开关保存失败', 'err'); return }
      setMs(r.values || null)
      toast(value ? '已开启记忆精排' : '已关闭记忆精排', 'ok')
    } finally { setSavingRerank(false) }
  }
  const backend = mc.embedBackend || 'remote'
  const offline = backend === 'local'
  useEffect(() => { void loadMs() }, [])
  usePolling(async (signal) => {
    const r = await get<MindVectorsResponse>('/mind/vectors', { signal })
    if (!signal?.aborted && r && !r.aborted) setVp(r.ok ? r : null)
  }, 5000, [backend])

  const pickMind = async (key: string, m: string) => {
    const r = await post('/mind/settings/save', { patch: { [key]: m } })
    if (r && r.ok === false) toast(r.message, 'err')
    void loadMs()
  }
  const privacy = typeof ms?.[shareEveryday] === 'boolean' ? (
    <Card section="memory-privacy" title="私聊隐私" className="ab-privacy">
      <Row className="ab-param-row" label="跨会话使用日常片段" hint="你们的私聊原话和私密经历留在原会话。关掉后，日常片段也留在原会话。你指定会话的分享仍然有效。">
        <Switch label="跨会话使用日常片段" on={Boolean(ms[shareEveryday])} disabled={savingPrivacy} onChange={setPrivacy} />
      </Row>
    </Card>
  ) : null

  return (
    <div className="ab-grid">
      <MindMemory toast={toast} privacy={privacy} go={go} />
      <Card fold="memory-vectors" title="向量检索与精排" desc="向量可用来找措辞不同但意思相近的记忆。切换方式并保存后，旧记忆会在睡眠整理时分批重算。">
        <Row label="向量后端">
          {f.select('mind.embedBackend', [
            { value: 'remote', label: '兼容接口', desc: '用设置的接口计算向量' },
            { value: 'local', label: '离线中文模型', desc: '在本机计算，暂停远程精排' },
          ])}
        </Row>
        {offline ? (
          <div className="ab-muted ab-small">
            {vp?.backend !== 'local' ? '保存设置后切换到离线模型。' : vp.error || '本机模型 bge-small-zh-v1.5 已就绪。'}
          </div>
        ) : null}
        {!offline ? <Row label="向量服务密钥" hint="只存在本机，不会显示出来。按意思想起相近的事（向量）和下方精排都用它">{f.secret('mind.embedKey')}</Row> : null}
        {!offline && ms ? (
          <Row label="向量模型" hint={'现在用的：' + (String(ms['memory.embedModel'] || '—')) + '。换了以后，旧记忆她每晚睡觉时分批重新算'}>
            <div className="ab-flex-1">
              <ModelPicker kind="embedding" keyFrom="mind" toast={toast} baseUrl={String(ms['memory.embedUrl'] || '')} apiKey={mc.embedKey} value={String(ms['memory.embedModel'] || '')} onPick={(m) => pickMind('memory.embedModel', m)} />
            </div>
          </Row>
        ) : null}
        {!offline && ms && typeof ms['memory.rerank'] === 'boolean' ? (
          <Row className="ab-param-row" label="启用精排" hint="候选记忆较多时用交叉编码器重新排序；请求失败或超时会沿用原排序，离线中文模型模式会自动暂停远程精排。">
            <Switch label="启用精排" on={Boolean(ms['memory.rerank'])} disabled={savingRerank} onChange={setRerank} />
          </Row>
        ) : null}
        {!offline && ms ? (
          <Row label="精排模型" hint={'现在用的：' + (String(ms['memory.rerankModel'] || '—')) + (ms['memory.rerank'] ? '' : '（上方精排开关未开）')}>
            <div className="ab-flex-1">
              <ModelPicker kind="rerank" keyFrom="mind" toast={toast} baseUrl={String(ms['memory.embedUrl'] || '')} apiKey={mc.embedKey} value={String(ms['memory.rerankModel'] || '')} onPick={(m) => pickMind('memory.rerankModel', m)} />
            </div>
          </Row>
        ) : null}
        {vp && vp.backend === backend && vp.total ? (
          <div className="ab-muted ab-small ab-mt-2">
            {(vp.done ?? 0) >= vp.total
              ? '全部 ' + vp.total + ' 条记忆都算好了（' + (vp.model || '') + '）。'
              : '已经按意思算好 ' + (vp.done ?? 0) + ' / ' + vp.total + ' 条（' + (vp.model || '') + '）。换过向量模型或刚填密钥时，剩下的她每晚睡觉时分批算，没算到的照常按字找。'}
          </div>
        ) : null}
      </Card>
      <Card fold="memory-visual" title="视觉记忆" desc="后台为聊天收到的图片、短视频关键帧与 QQ 空间好友配图生成简短中文摘要，并严格按当前会话隔离存储。">
        <Row label="每日视觉记忆上限" hint="范围 0–200，默认 30；设为 0 仅停止后台视觉记忆入库，不影响聊天当轮正常看图与短视频抽帧">
          {f.num('mind.visualMemoryDailyCap', { min: 0, max: 200, step: 1, defaultValue: 30, ariaLabel: '每日视觉记忆上限' })}
          <span className="ab-muted">条 / 天</span>
        </Row>
      </Card>
      <Card fold="memory-chat-log" title="聊天流水保留" desc="聊天中枢自己的近几天流水（空间日记等功能会看今天的）。她的完整经历在心智核心里，和这个无关。">
        <Row label="聊天流水留多久" hint="超过的按天移到废纸篓（不直接删）；-1 = 一直留；0 = 只留今天">
          {f.num('memory.keepChatlogDays', { min: -1, max: 3650 })}
        </Row>
      </Card>
    </div>
  )
}
