import React, { useEffect, useState } from 'react'
import { errMsg, get, post } from '../lib/api'
import { cx, fmtNextChange, getPath, setPath, type ToastFn } from '../lib/format'
import type { KithConfig, ChatModelsConfig, DraftSetter, HostModelItem, ModelPingResponse, ModelRef, ModelsListResponse, PanelState } from '../types'
import { Btn, Card, Row, Seg, Select } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { useField } from '../components/FormKit'

function ChatModels({ draft, setDraft, list }: { draft: KithConfig; setDraft: DraftSetter; list: HostModelItem[] | null }) {
  const cm: ChatModelsConfig = draft.chatModels || {
    privateDefault: { provider: '', model: '' },
    groupDefault: { provider: '', model: '' },
    privates: {},
    groups: {},
  }
  const [open, setOpen] = useState(false)
  const [add, setAdd] = useState({ kind: 'private', id: '', sel: '' })
  const key = (m: { provider?: string; model?: string }) => (m.provider || '') + '::' + (m.model || '')
  const val = (s?: Partial<ModelRef> | null) => (s && s.provider && s.model ? s.provider + '::' + s.model : '')
  const toSel = (v: string): ModelRef => {
    const [p = '', ...m] = v.split('::')
    return v ? { provider: p, model: m.join('::'), reasoningEffort: '' } : { provider: '', model: '', reasoningEffort: '' }
  }
  const base = [{ value: '', label: '跟随全局模型', desc: '上面「聊天用的模型」' }].concat((list || []).map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider })))
  const optsFor = (v: string) => (v && !base.some((o) => o.value === v) ? base.concat([{ value: v, label: v.split('::').slice(1).join('::'), desc: '（DSH 里没找到）' }]) : base)
  const setCm = (patch: Partial<ChatModelsConfig>) => setDraft(setPath(draft, 'chatModels', { ...cm, ...patch }))
  const rows = ([['private', cm.privates || {}], ['group', cm.groups || {}]] as const).flatMap(([kind, m]) => Object.entries(m).map(([id, sel]) => ({ kind, id, sel })))
  const label = (sel: Partial<ModelRef>) => { const v = val(sel); const hit = (list || []).find((m) => key(m) === v); return hit ? hit.name : (sel.model || '') }
  const addRow = () => {
    if (!add.id || !add.sel) return
    const field = add.kind === 'private' ? 'privates' : 'groups'
    setCm({ [field]: { ...cm[field], [add.id]: toSel(add.sel) } })
    setAdd({ ...add, id: '' })
  }
  const remove = (kind: string, id: string) => {
    const field = kind === 'private' ? 'privates' : 'groups'
    const n = { ...cm[field] }
    delete n[id]
    setCm({ [field]: n })
  }
  return (
    <Card fold="qq-chat-models" title="按会话选模型" desc="顺序：这个私聊 > 这个群 > 所有私聊 / 所有群的默认 > 上面的全局模型。没选的一级就用下一级；选的模型在 DSH 里找不到时也自动退回。只有你能在这里改，聊天里的人换不了。换了之后从那个聊天的下一条消息起生效。">
      <Row label="私聊默认模型"><Select value={val(cm.privateDefault)} width={280} options={optsFor(val(cm.privateDefault))} onChange={(v) => setCm({ privateDefault: toSel(v) })} /></Row>
      <Row label="群聊默认模型"><Select value={val(cm.groupDefault)} width={280} options={optsFor(val(cm.groupDefault))} onChange={(v) => setCm({ groupDefault: toSel(v) })} /></Row>
      <div className="ab-mt-2">
        <Btn small={true} kind="ghost" onClick={() => setOpen(!open)}>{(open ? '收起' : '展开') + '单个 QQ / 群的例外（' + rows.length + '）'}</Btn>
      </div>
      {open ? (
        <div className="ab-mt-2">
          {rows.length === 0 ? <div className="ab-muted ab-mb-2">还没有单独设置的 QQ 或群。</div>
            : rows.map((r) => (
              <Row key={r.kind + r.id} label={(r.kind === 'private' ? '私聊 ' : '群 ') + r.id}>
                <span className="ab-muted">{label(r.sel)}</span>
                <Btn small={true} kind="ghost" onClick={() => remove(r.kind, r.id)}>移除</Btn>
              </Row>
            ))}
          <div className="ab-flex">
            <Seg value={add.kind} onChange={(v) => setAdd({ ...add, kind: v })} options={[{ value: 'private', label: '私聊' }, { value: 'group', label: '群' }]} />
            <input className="ab-input" placeholder={add.kind === 'private' ? 'QQ 号' : '群号'} value={add.id} onChange={(e) => setAdd({ ...add, id: e.target.value.replace(/\D/g, '') })} />
            <Select value={add.sel} width={220} options={base.filter((o) => o.value)} placeholder="选模型" onChange={(v) => setAdd({ ...add, sel: v })} />
            <Btn small={true} disabled={!add.id || !add.sel} onClick={addRow}>添加</Btn>
          </div>
        </div>
      ) : null}
    </Card>
  )
}

function CostCard({ draft, setDraft, st }: { draft: KithConfig; setDraft: DraftSetter; st: PanelState }) {
  const f = useField(draft, setDraft)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const off = !!getPath(draft, 'cost.offPeak')
  const peak = Boolean(st?.offpeak?.peak)
  const next = Number(st?.offpeak?.next) || 0
  return (
    <Card
      title="DeepSeek 峰谷省钱模式"
      right={f.sw('cost.offPeak')}
      desc="默认为关，现有行为不变。打开后只把「不着急的后台模型调用」尽量放到谷时，聊天回复不受影响。峰时 = 工作日北京时间 09:00–12:00、14:00–18:00；周末和法定节假日全天谷价，谷价约为峰价一半（以 DeepSeek 官网为准）。"
    >
      <Row label="现在的时段" hint="按北京时间算；周末和下面填的节假日全天都算谷时">
        <span className={cx('ab-small', peak ? 'ab-warn-text' : 'ab-ok-text')}>{peak ? '峰时 · 省着用' : '谷时 · 可以跑'}</span>
        {next ? <span className="ab-small ab-muted ab-ml-2">{'下次切换 ' + fmtNextChange(next, now) + '（北京时间）'}</span> : null}
      </Row>
      {off ? (
        <Row label="峰时推迟什么" hint="这些是额外的后台模型调用；聊天、工具、审批、定时任务本身不受影响，到点照常">
          <span className="ab-small ab-muted">心情模型判断（退回关键词）。心智核心的睡觉整理本来就在夜里（谷时）；白天聊完记经历用的是最低思考深度，花得很少</span>
        </Row>
      ) : null}
      {off ? (
        <Row label="法定节假日" hint="一行一个 YYYY-MM-DD（北京时间）。中国法定节假日日期每年不同，这里不硬编码，按官网公布的放假日期自己填；填了当天全天按谷价">
          {f.list('cost.offPeakHolidays', { placeholder: '2026-10-01\n2026-10-02' })}
        </Row>
      ) : null}
    </Card>
  )
}

function CompactionCard({ draft, setDraft }: { draft: KithConfig; setDraft: DraftSetter }) {
  const f = useField(draft, setDraft)
  const triggerRatio = Number(getPath(draft, 'chat.compaction.triggerRatio') ?? 0.55)
  const keepRatio = Number(getPath(draft, 'chat.compaction.keepRatio') ?? 0.05)
  return (
    <Card
      fold="qq-compaction"
      title="长会话压缩与换线阈值"
      desc="聊天上下文用到一定比例时，自动归档旧会话、另开新线并只带回近期衔接对话；避免长对话越聊越慢或被底层截断。"
    >
      <Row label="触发换线比例" hint="达到模型上下文窗口的该比例时自动换新线（默认 0.55，范围 0.10–0.90）">
        {f.num('chat.compaction.triggerRatio', { min: 0.1, max: 0.9, step: 0.05 })}
        <span className="ab-small ab-muted ab-ml-2">{`约 ${Math.round(triggerRatio * 100)}% 窗口`}</span>
      </Row>
      <Row label="保留衔接比例" hint="换新线时保留最近上下文的相对比例（需小于触发比例，默认 0.05，范围 0.01–0.50）">
        {f.num('chat.compaction.keepRatio', { min: 0.01, max: 0.5, step: 0.01 })}
        <span className="ab-small ab-muted ab-ml-2">{`约 ${Math.round(keepRatio * 100)}% 预算`}</span>
      </Row>
    </Card>
  )
}

export function Model({ draft, setDraft, toast, st }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn; st: PanelState }) {
  const [list, setList] = useState<HostModelItem[] | null>(null)
  const [ping, setPing] = useState<Record<string, string>>({})
  const [loadErr, setLoadErr] = useState('')
  const load = () => get<ModelsListResponse>('/models').then((r) => {
    if (r && r.ok !== false) { setList(r.list || []); setLoadErr('') } else { setList([]); setLoadErr(r?.message || '读不到模型列表') }
  }).catch((e: unknown) => { setList([]); setLoadErr('连不上插件：' + errMsg(e)) })
  useEffect(() => { void load() }, [])
  const key = (m: { provider?: string; model?: string }) => (m.provider || '') + '::' + (m.model || '')
  const cur = draft.model.provider && draft.model.model ? draft.model.provider + '::' + draft.model.model : ''
  const curModel = cur && list ? list.find((m) => key(m) === cur) : null
  const noReasoning = Boolean(curModel && curModel.reasoning === null)
  const vmVal = draft.model.visionModel && draft.model.visionModel.provider && draft.model.visionModel.model
    ? key(draft.model.visionModel) : ''
  const vmModel = vmVal && list ? list.find((m) => key(m) === vmVal) : null
  const vmNoReasoning = Boolean(vmModel && vmModel.reasoning === null)
  const vmOptions = [{ value: '', label: '跟随聊天模型', desc: '聊天模型自己看图（默认）' }]
    .concat((list || []).filter((m) => m.vision !== false).map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider })))
  const vmHint = vmVal ? '已单独指定：图片先交给它看，再把文字描述交回聊天模型' : '留空 = 由聊天模型自己看图；聊天模型不支持看图时可在这里挑一个多模态模型'
  const autoVision = curModel ? curModel.vision : undefined
  const visionHint = draft.model.vision === 'on'
    ? '强制当「能看图」；模型其实看不了的话，带图的那一轮会报错'
    : draft.model.vision === 'off'
      ? '强制当「看不懂」：收到图片只给一行文字提示，不会把图塞给模型'
      : autoVision === true ? '自动：DSH 说这个模型支持看图'
      : autoVision === false ? '自动：DSH 说这个模型看不了图，会自动降级成文字提示'
      : '自动：DSH 没声明，默认照发；真看不了就手动选「不支持」'
  const test = async (m: { provider: string; model: string }) => {
    setPing({ ...ping, [key(m)]: '测速中…' })
    const r = await post<ModelPingResponse>('/model/ping', { provider: m.provider, model: m.model })
    setPing((p) => ({ ...p, [key(m)]: r.ok ? ((Number(r.ms) || 0) / 1000).toFixed(1) + ' 秒' : '失败：' + (r.message || '') }))
  }
  if (loadErr) return <div className="ab-grid"><ErrorBlock title="读不到模型列表" message={loadErr} hint="模型由 DSH 提供；确认 DSH 里有可用模型后重试。" onRetry={load} /></div>
  return (
    <div className="ab-grid">
      {list === null ? <Skeleton kind="card" label="正在读模型列表" /> : null}
      {list && list.length === 0 ? <Empty icon="🧩" title="DSH 里还没有可用模型" text="先在 DSH 里配好一个模型（设置 → 模型），这里就能选它；也可以先留「跟随 DSH 默认」。" /> : null}
      <Card title="聊天用的模型" desc="新建的 QQ 会话按这里的设置来；已有会话也可以在 DSH 里点开单独切换。聊天对速度很敏感，可以先点「测速」挑个快的。">
        <Row label="思考强度" hint={noReasoning ? '这个模型不支持思考强度，会自动忽略' : '聊天建议「低」，回得快'}>
          <Seg value={draft.model.reasoningEffort || 'low'} disabled={noReasoning} onChange={(v) => setDraft(setPath(draft, 'model.reasoningEffort', v))} options={[{ value: 'low', label: '低' }, { value: 'high', label: '高' }, { value: 'max', label: '最高' }]} />
        </Row>
        {vmVal ? (
          <Row label="识图思考强度" hint={vmNoReasoning ? '这个模型不支持思考强度，会自动忽略' : '只影响识图，和上面聊天的「思考强度」互不影响；模型不支持会自动省略'}>
            <Seg value={draft.model.visionReasoningEffort || 'low'} disabled={vmNoReasoning} onChange={(v) => setDraft(setPath(draft, 'model.visionReasoningEffort', v))} options={[{ value: 'low', label: '低' }, { value: 'high', label: '高' }, { value: 'max', label: '最高' }]} />
          </Row>
        ) : null}
        <Row label="视觉能力" hint={visionHint}>
          <Seg value={draft.model.vision || 'auto'} onChange={(v) => setDraft(setPath(draft, 'model.vision', v))} options={[{ value: 'auto', label: '自动' }, { value: 'on', label: '支持' }, { value: 'off', label: '不支持' }]} />
        </Row>
        <Row label="模型">
          <Select
            value={cur}
            width={280}
            options={[{ value: '', label: '跟随 DSH 默认', desc: '和你在 DSH 里平时用的一样' }].concat((list || []).map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider })))}
            onChange={(v) => { const [p, ...m] = v.split('::'); setDraft(setPath(setPath(draft, 'model.provider', v ? p : ''), 'model.model', v ? m.join('::') : '')) }}
          />
          {cur ? <Btn small={true} onClick={() => test({ provider: draft.model.provider, model: draft.model.model })}>测速</Btn> : null}
          {cur && ping[cur] ? <span className="ab-muted ab-small">{ping[cur]}</span> : null}
        </Row>
        <Row label="识图模型" hint={vmHint}>
          <Select
            value={vmVal}
            width={280}
            options={vmOptions}
            onChange={(v) => {
              const [p, ...m] = v.split('::')
              setDraft(setPath(setPath(draft, 'model.visionModel.provider', v ? p : ''), 'model.visionModel.model', v ? m.join('::') : ''))
            }}
          />
        </Row>
      </Card>
      <ChatModels draft={draft} setDraft={setDraft} list={list} />
      <CompactionCard draft={draft} setDraft={setDraft} />
      <CostCard draft={draft} setDraft={setDraft} st={st} />
      <Card fold="qq-model-speed" title="模型列表与测速" desc="点「测速」会真的问一次模型（花一点点额度），看它回一句话要多久。">
        {list === null ? <Empty icon="⏳" text="加载中…" /> : list.length === 0 ? <Empty text="DSH 没有列出模型" /> : (
          <div className="ab-scroll-table">
            <table className="ab-table">
              <tbody>
                {list.map((m) => (
                  <tr key={key(m)}>
                    <td>{m.name}</td>
                    <td className="ab-muted">{m.provider}</td>
                    <td>{ping[key(m)] || ''}</td>
                    <td className="ab-right ab-nowrap">
                      <Btn small={true} kind="ghost" onClick={() => test(m)}>测速</Btn>
                      <Btn small={true} kind="ghost" onClick={() => { setDraft(setPath(setPath(draft, 'model.provider', m.provider), 'model.model', m.model)); toast('选好了，记得保存') }}>用这个</Btn>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
