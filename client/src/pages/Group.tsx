import React, { useEffect, useState } from 'react'
import { errMsg, get } from '../lib/api'
import { cx, pct, setPath } from '../lib/format'
import type {
  ChatHumanizeConfig,
  ChatHumanizeEffort,
  ChatHumanizeMode,
  ChatHumanizeModelSource,
  DraftSetter,
  GoFn,
  GroupsTitlesResponse,
  HostModelItem,
  KithConfig,
  MemberFilterRule,
  ModelsListResponse,
  SecretaryLogItem,
  SecretaryResponse,
  SecretaryStats,
} from '../types'
import { Btn, Card, ListArea, Row, Seg, Select, Switch, type SelectOption } from '../components/Primitives'
import { useField } from '../components/FormKit'

function HumanizeCard({ draft, setDraft }: { draft: KithConfig; setDraft: DraftSetter }) {
  const f = useField(draft, setDraft)
  const raw = draft.chat?.humanize
  const h: ChatHumanizeConfig = {
    mode: raw?.mode || 'smart',
    modelSource: raw?.modelSource || 'auto-flash',
    customModel: {
      provider: raw?.customModel?.provider || '',
      model: raw?.customModel?.model || '',
    },
    effort: raw?.effort || 'low',
    timeoutMs: typeof raw?.timeoutMs === 'number' ? raw.timeoutMs : 7000,
  }
  const showModelParams = h.mode === 'smart' || h.mode === 'always'
  const needsCustomModels = showModelParams && h.modelSource === 'custom'
  const [modelsState, setModelsState] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle')
  const [models, setModels] = useState<HostModelItem[]>([])
  const [modelsErr, setModelsErr] = useState('')

  useEffect(() => {
    if (!needsCustomModels) {
      if (modelsState === 'error') { setModelsState('idle'); setModelsErr('') }
      return
    }
    if (modelsState !== 'idle') return
    let cancelled = false
    setModelsState('loading')
    get<ModelsListResponse>('/models')
      .then((r) => {
        if (cancelled) return
        if (r && r.ok !== false) { setModels(r.list || []); setModelsErr(''); setModelsState('loaded') }
        else { setModels([]); setModelsErr(r?.message || '读不到模型列表'); setModelsState('error') }
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setModels([])
        setModelsErr('连不上插件：' + errMsg(e))
        setModelsState('error')
      })
    return () => { cancelled = true }
  }, [needsCustomModels, modelsState])

  const patch = (next: Partial<ChatHumanizeConfig>) => setDraft(setPath(draft, 'chat.humanize', { ...h, ...next }))
  const key = (m: { provider?: string; model?: string }) => (m.provider || '') + '::' + (m.model || '')
  const customVal = h.customModel.provider && h.customModel.model ? key(h.customModel) : ''
  const baseModelOpts: SelectOption<string>[] = [
    {
      value: '',
      label: modelsState === 'loading' ? '加载模型列表中…' : '未指定（回退自动 Flash）',
      desc: '留空时自动匹配当前渠道的 DeepSeek Flash',
    },
    ...models.map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider })),
  ]
  const modelOpts = customVal && !baseModelOpts.some((o) => o.value === customVal)
    ? baseModelOpts.concat([{
        value: customVal,
        label: h.customModel.model,
        desc: modelsState === 'loading' ? '加载模型列表中…' : modelsState === 'error' ? '（模型列表暂不可用）' : '（DSH 里没找到）',
      }])
    : baseModelOpts

  return (
    <Card fold="qq-humanize" title="发前去人机味自检">
      <Row label="检测模式" hint="智能漏斗仅在命中人机味特征或被洗空时触发单次轻改写；自然闲聊 0 延迟、0 额外开销。">
        <Select<ChatHumanizeMode>
          ariaLabel="检测模式"
          value={h.mode}
          width={280}
          options={[
            { value: 'smart', label: '智能漏斗（推荐，省 token）' },
            { value: 'always', label: '每轮必检' },
            { value: 'rules-only', label: '仅本地规则（0 token）' },
            { value: 'off', label: '关闭' },
          ]}
          onChange={(mode) => patch({ mode })}
        />
      </Row>
      {showModelParams ? (
        <>
          <Row label="自检模型" hint="自动模式会优先匹配当前聊天所在渠道的 DeepSeek Flash；仅本地小模型绝不调用远程 API。">
            <Select<ChatHumanizeModelSource>
              ariaLabel="自检模型"
              value={h.modelSource}
              width={280}
              options={[
                { value: 'auto-flash', label: '自动优先 DeepSeek Flash（默认）' },
                { value: 'custom', label: '指定模型' },
                { value: 'local', label: '仅本地小模型' },
              ]}
              onChange={(modelSource) => patch({ modelSource })}
            />
          </Row>
          {h.modelSource === 'custom' ? (
            <Row label="指定模型" hint="从 DSH 已配置模型中选择；留空或找不到时自动回退自动 Flash。" error={modelsErr || undefined}>
              <Select<string>
                ariaLabel="指定自检模型"
                value={customVal}
                width={280}
                options={modelOpts}
                onChange={(v) => {
                  const [p = '', ...m] = v.split('::')
                  patch({ customModel: v ? { provider: p, model: m.join('::') } : { provider: '', model: '' } })
                }}
              />
            </Row>
          ) : null}
          <Row label="思考等级" hint="模型不支持思考等级时会自动安全省略，不会报错。">
            <Seg<ChatHumanizeEffort>
              value={h.effort}
              onChange={(effort) => patch({ effort })}
              options={[
                { value: 'none', label: '不思考' },
                { value: 'low', label: '低（推荐）' },
                { value: 'medium', label: '中' },
              ]}
            />
          </Row>
          <Row label="单次超时（毫秒）" hint="范围 2000–15000，默认 7000；超时自动放行原文。">
            {f.num('chat.humanize.timeoutMs', { min: 2000, max: 15000, step: 500, defaultValue: 7000, ariaLabel: '单次超时（毫秒）' })}
          </Row>
        </>
      ) : null}
      <div className="ab-note ab-mt-2">
        命中 DeepSeek 装深沉/网文腔/客服腔时自动补写自然口语发出，绝不吞消息；超时原样放行。上方「自定义套话屏蔽词」也会联动触发改写。
      </div>
    </Card>
  )
}

function MemberFilter({ draft, setDraft }: { draft: KithConfig; setDraft: DraftSetter }) {
  const value = draft.memberFilter || { enabled: true, rules: [] }
  const rules: MemberFilterRule[] = Array.isArray(value.rules) ? value.rules : []
  const [input, setInput] = useState('')
  const [selected, setSelected] = useState('')
  const current = rules.find((r) => r.userId === selected) || rules[0] || null
  const qq = input.trim()
  const saveRules = (next: MemberFilterRule[]) => setDraft(setPath(draft, 'memberFilter', { ...value, rules: next }))
  const change = (patch: Partial<MemberFilterRule>) => {
    if (!current) return
    saveRules(rules.map((r) => (r.userId === current.userId ? { ...r, ...patch } : r)))
  }
  const valid = /^[1-9]\d{4,11}$/.test(qq) && qq !== String(draft.ownerQQ)

  return (
    <Card fold="qq-member-filter" title="成员触发限制" right={<Switch title="启用成员限制" on={value.enabled !== false} onChange={(enabled) => setDraft(setPath(draft, 'memberFilter', { ...value, enabled }))} />} desc="限制哪些群成员能触发回复（包括 @、引用、戳一戳和模块指令）。私聊和管理员不受影响。">
      {!value.enabled ? <p className="ab-note warn">名单已暂停，下面的规则暂不生效。</p> : null}
      <div className="ab-flex ab-mb-3">
        <input className="ab-input" aria-label="添加受限的 QQ 号" inputMode="numeric" placeholder="输入一个 QQ 号" value={input} onChange={(e) => setInput(e.target.value)} />
        <Btn small={true} disabled={!valid || (rules.length >= 100 && !rules.some((r) => r.userId === qq))} onClick={() => {
          if (!rules.some((r) => r.userId === qq)) saveRules([...rules, { userId: qq, scope: 'groups', groups: [], mode: 'observe' }])
          setSelected(qq)
          setInput('')
        }}>{rules.some((r) => r.userId === qq) ? '查看' : '添加'}</Btn>
      </div>
      {qq && !valid ? <p className="ab-note warn">{qq === String(draft.ownerQQ) ? '管理员不会被屏蔽，无需添加。' : '请填一个 5～12 位数字 QQ 号。'}</p> : null}
      {rules.length ? (
        <div className="ab-psec-add">
          {rules.map((r) => (
            <button key={r.userId} type="button" className={cx('ab-chip', current && current.userId === r.userId && 'on')} onClick={() => setSelected(r.userId)}>
              {r.userId}
              <span className="n">{r.scope === 'all' ? '所有群' : r.groups.length ? r.groups.length + ' 个群' : '待选群'}</span>
            </button>
          ))}
        </div>
      ) : null}
      {!current ? <p className="ab-muted">名单为空，没有按 QQ 号限制任何人。</p> : (
        <div key={current.userId} className="ab-mt-4">
          <div className="ab-flex">
            <b>{'QQ ' + current.userId}</b>
            <div className="ab-spacer" />
            <Btn small={true} kind="ghost" onClick={() => saveRules(rules.filter((r) => r.userId !== current.userId))}>移出名单</Btn>
          </div>
          {current.userId === String(draft.ownerQQ) ? <p className="ab-note">这是当前管理员，规则不会拦截此人。</p> : null}
          <Row label="限制方式" hint={current.mode === 'observe' ? '不能主动触发；别人提问时，仍可看到他的文字和图片。' : '不触发，也不把新消息加入聊天背景。'}>
            <Select ariaLabel={'QQ ' + current.userId + ' 限制方式'} value={current.mode || 'ignore'} options={[{ value: 'observe', label: '仅禁止触发' }, { value: 'ignore', label: '完全忽略' }]} onChange={(mode) => change({ mode })} />
          </Row>
          <Row label="生效群聊">
            <Select ariaLabel={'QQ ' + current.userId + ' 限制范围'} value={current.scope} options={[{ value: 'groups', label: '仅指定群' }, { value: 'all', label: '所有群（含以后加入的群）' }]} onChange={(scope) => change({ scope })} />
          </Row>
          {current.scope === 'groups' ? (
            <Row label="指定群号" hint="一行一个，也可用逗号分隔。留空不生效，不会自动变成所有群。">
              <ListArea value={current.groups} numbers={true} placeholder="填写要生效的群号" onChange={(groups) => change({ groups })} />
            </Row>
          ) : null}
        </div>
      )}
    </Card>
  )
}

function TitleFilter({ draft, setDraft }: { draft: KithConfig; setDraft: DraftSetter }) {
  const tf = draft.titleFilter || { enabled: true, groups: [], title: '大肥鱼' }
  const [info, setInfo] = useState<(GroupsTitlesResponse & { message?: string }) | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (p: Partial<KithConfig['titleFilter']>) => setDraft(setPath(draft, 'titleFilter', { ...tf, ...p }))
  const pull = async () => {
    setBusy(true)
    const r = await get<GroupsTitlesResponse>('/groups/titles')
    setBusy(false)
    if (r.ok) setInfo(r)
    else setInfo({ groups: [], titles: [], message: r.message || '没拉到' })
  }
  useEffect(() => { void pull() }, [])
  const groups = (draft.allow.groups || []).map(String)
  const nameOf = (gid: string) => { const g = ((info && info.groups) || []).find((x) => x.groupId === gid); return g && g.name && g.name !== gid ? g.name : '' }
  const on = (gid: string) => tf.groups.includes(gid)
  const hit = info && info.titles ? info.titles.find((t) => t.title === tf.title.trim()) : null
  return (
    <Card fold="qq-title-filter" title="按头衔不理（防机器人互聊）" right={<Switch on={tf.enabled} onChange={(v) => set({ enabled: v })} />} desc="同一个群里有别的机器人时，给它们挂上同一个专属头衔（比如「大肥鱼」），ta在勾选的群里就不理它们：说话、@ ta、戳ta都不回，免得机器人之间互相接话停不下来。只认专属头衔，昵称和群名片不算；私聊不受影响。">
      <Row label="要不理的头衔" hint="一字不差才算。下面列出白名单群里现有的头衔，点一个就填进来。">
        <div className="ab-w-full">
          <div className="ab-flex">
            <input className="ab-input" value={tf.title} maxLength={30} placeholder="大肥鱼" onChange={(e) => set({ title: e.target.value })} />
            <Btn small={true} onClick={pull} disabled={busy}>{busy ? '拉取中…' : '从群里拉取头衔'}</Btn>
          </div>
          {info && info.titles ? (
            <div className="ab-psec-add ab-mt-3">
              {info.titles.length ? info.titles.slice(0, 30).map((t) => (
                <button key={t.title} type="button" className={cx('ab-chip', t.title === tf.title.trim() && 'on')} title={t.members.map((m) => m.name).join('、')} onClick={() => set({ title: t.title })}>
                  {t.title}<span className="n">{t.count + ' 人'}</span>
                </button>
              )) : <span className="ab-muted ab-small">{groups.length ? '这些群里还没有人挂专属头衔。' : '群白名单是空的，先在「权限」页加群。'}</span>}
            </div>
          ) : null}
          {hit ? <div className="ab-tf-who">{'挂着「' + hit.title + '」的：' + hit.members.map((m) => m.name + '（' + m.id + '）').join('、') + (hit.count > hit.members.length ? ' 等 ' + hit.count + ' 人' : '')}</div> : null}
          {info && info.message ? <div className="ab-muted ab-small ab-mt-2">{info.message}</div> : null}
        </div>
      </Row>
      <Row label="在哪些群生效" hint="没勾的群照常回。只列白名单里的群。">
        {groups.length ? (
          <div className="ab-flex">
            {groups.map((gid: string) => (
              <button key={gid} type="button" className={cx('ab-chip', on(gid) && 'on')} onClick={() => set({ groups: on(gid) ? tf.groups.filter((x: string) => x !== gid) : [...tf.groups, gid] })}>
                {(on(gid) ? '✓ ' : '') + (nameOf(gid) || '群')}<span className="n">{gid}</span>
              </button>
            ))}
          </div>
        ) : <span className="ab-muted ab-small">群白名单是空的。</span>}
      </Row>
      <div className="ab-muted ab-small ab-mt-2">查不到某人的头衔时（网关抽风），那条先不回，过几秒再查；成员改了头衔一分钟内生效。</div>
    </Card>
  )
}

export function Group({ draft, setDraft, go }: { draft: KithConfig; setDraft: DraftSetter; go?: GoFn }) {
  const f = useField(draft, setDraft)
  const overrides = draft.group.overrides || {}
  const [newGid, setNewGid] = useState('')
  const [secChat, setSecChat] = useState('')
  const [secLog, setSecLog] = useState<SecretaryLogItem[] | null>(null)
  const [secGroupId, setSecGroupId] = useState('')
  const [secGroupProvider, setSecGroupProvider] = useState('')
  const [secGroupModel, setSecGroupModel] = useState('')
  const [secStats, setSecStats] = useState<SecretaryStats>({})

  const loadSecretary = async () => {
    if (!secChat.trim()) { setSecLog([]); setSecStats({}); return }
    const r = await get<SecretaryResponse>('/chat/secretary?chatId=' + encodeURIComponent(secChat.trim()))
    setSecLog(r.list || [])
    setSecStats(r.stats || {})
  }

  return (
    <div className="ab-grid">
      <Card
        section="qq-wake"
        title="群聊回应与唤醒词"
        desc="被 @、有人引用回复ta的消息、或者提到下面这些名字时，ta一定会回。"
        right={go ? <Btn small={true} kind="ghost" onClick={() => go('access', { section: 'qq-host-tools' })}>{'本机工具与发文件 →'}</Btn> : null}
      >
        <Row label="@ 了别人不算叫ta" hint="有人 @ 别人时顺口提到ta的名字，不算在叫ta；ta还是可以按平时的频率插话。默认关">{f.sw('group.ignoreAtOthers')}</Row>
        <Row label="别的叫法" hint="她的名字和小名自动算（她改名后跟着变）；这里加别的叫法，一行一个">{f.list('group.wakeWords', { placeholder: '一行一个' })}</Row>
        <Row label="每小时必回上限" hint="一个群里一小时内因被 @、引用、叫名字而必回的次数最多这么多，超过就不回（管理员说话不受限，也不计入）；小时一过自动恢复。0 = 不限">{f.range('group.mustMaxPerHour', 0, 100, 5, (v) => (v === 0 ? '不限' : v + ' 次'))}</Row>
      </Card>
      <Card fold="qq-secretary" title="群聊秘书闸" right={f.sw('chat.secretary.enabled')} desc="可选：先用便宜的模型判断这段群聊值不值得叫主模型。默认关；@、引用、叫名字的必回不经过这里。">
        <Row label="秘书模型" hint="填 provider/model；留空用当前聊天模型。建议用便宜的小模型">
          {f.text('chat.secretary.provider', { placeholder: 'provider，如 openai' })}
          {f.text('chat.secretary.model', { placeholder: 'model，如 gpt-4o-mini' })}
        </Row>
        <Row label="最多看几条" hint="最近这么多条群消息 + 本轮合并内容">{f.num('chat.secretary.maxRecent', { min: 1, max: 100, step: 1 })}</Row>
      </Card>
      <Card fold="qq-secretary-groups" title="按群秘书覆盖" desc="只对某个群改秘书模型；没写的群继承上面的全局设置。">
        {Object.keys(draft.chat?.secretary?.groups || {}).length === 0 ? <div className="ab-muted ab-small">还没有单独设置。</div> : (
          Object.entries(draft.chat.secretary.groups || {}).map(([gid, v]) => (
            <Row key={gid} label={'群 ' + gid}>
              <span className="ab-muted">{`${v.enabled === false ? '关' : '开'} · ${v.provider || '默认'}/${v.model || '默认'}`}</span>
              <Btn small={true} kind="ghost" onClick={() => {
                const groups = { ...draft.chat.secretary.groups, [gid]: { ...v, enabled: v.enabled === false } }
                setDraft(setPath(draft, 'chat.secretary.groups', groups))
              }}>{v.enabled === false ? '开启' : '关闭'}</Btn>
              <Btn small={true} kind="ghost" onClick={() => {
                const next = { ...draft.chat.secretary.groups }
                delete next[gid]
                setDraft(setPath(draft, 'chat.secretary.groups', next))
              }}>移除</Btn>
            </Row>
          ))
        )}
        <div className="ab-flex ab-gap-1 ab-mt-2">
          <input className="ab-input sm" placeholder="群号" value={secGroupId} onChange={(e) => setSecGroupId(e.target.value.replace(/\D/g, ''))} />
          <input className="ab-input sm" placeholder="provider" value={secGroupProvider} onChange={(e) => setSecGroupProvider(e.target.value)} />
          <input className="ab-input sm" placeholder="model" value={secGroupModel} onChange={(e) => setSecGroupModel(e.target.value)} />
          <Btn small={true} disabled={!secGroupId} onClick={() => {
            const id = secGroupId.startsWith('qq:') ? secGroupId : 'qq:group:' + secGroupId
            const groups = { ...draft.chat?.secretary?.groups, [id]: { enabled: true, provider: secGroupProvider, model: secGroupModel } }
            setDraft(setPath(draft, 'chat.secretary.groups', groups))
            setSecGroupId(''); setSecGroupProvider(''); setSecGroupModel('')
          }}>添加</Btn>
        </div>
      </Card>
      <Card
        fold="qq-secretary-log"
        title="最近秘书判断"
        desc="按会话查看最近 20 次秘书闸结果，排查“为什么没回”。"
        right={(
          <span className="ab-flex ab-gap-1">
            <Btn small={true} kind="ghost" onClick={loadSecretary}>刷新</Btn>
            <Btn small={true} kind="ghost" onClick={async () => {
              const r = await get('/chat/secretary/export')
              const blob = new Blob([JSON.stringify(r.stats || {}, null, 2)], { type: 'application/json' })
              const a = document.createElement('a')
              a.href = URL.createObjectURL(blob)
              a.download = 'secretary-stats.json'
              a.click()
              URL.revokeObjectURL(a.href)
            }}>导出</Btn>
          </span>
        )}
      >
        <Row label="会话 ID" hint="如 qq:group:123456 或 telegram:group:-100…">
          <input className="ab-input wide" value={secChat} placeholder="渠道:group:群号" onChange={(e) => setSecChat(e.target.value)} />
        </Row>
        {secLog === null ? <div className="ab-muted ab-small">填会话 ID 后点刷新</div>
          : secLog.length === 0 ? <div className="ab-muted ab-small">还没有记录</div>
          : (
            <div>
              <div className="ab-muted ab-small ab-mb-2">
                {`累计：放行 ${secStats.allowed || 0}，不接 ${secStats.blocked || 0}；本页最近 ${secLog.length} 次`}
              </div>
              <div className="ab-scroll-table">
                <table className="ab-table">
                  <tbody>
                    {secLog.toReversed().map((x, i) => (
                      <tr key={i}><td>{new Date(x.at).toLocaleString()}</td><td>{x.allowed ? '放行' : '不接'}</td><td className="ab-muted">{x.reason}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {secStats.days && Object.keys(secStats.days).length ? (
                <div className="ab-mt-3">
                  <div className="ab-muted ab-small">按天</div>
                  <div className="ab-scroll-table">
                    <table className="ab-table">
                      <tbody>
                        {Object.entries(secStats.days).slice(0, 7).map(([day, n]) => (
                          <tr key={day}><td>{day}</td><td>{`放行 ${n.allowed || 0}`}</td><td>{`不接 ${n.blocked || 0}`}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          )}
      </Card>
      <Card fold="qq-merge" title="连发合并" right={f.sw('merge.enabled')} desc="人常常一口气发好几句。打开后ta会等对方说完再一起回，而不是一句一回。">
        <Row label="对方停顿多久算说完">{f.range('merge.waitSec', 0.5, 10, 0.5, (v) => v + ' 秒')}</Row>
        <Row label="最多等多久" hint="对方一直在发也最多等这么久">{f.range('merge.maxSec', 2, 30, 1, (v) => v + ' 秒')}</Row>
        <Row label="群里停顿多久算一段" hint="群里大家你一句我一句，多等一会儿把一段话攒齐再回；ta回上一段的时候，新消息也会先攒着">{f.range('merge.groupWaitSec', 1, 20, 1, (v) => v + ' 秒')}</Row>
        <Row label="群里最多等多久">{f.range('merge.groupMaxSec', 3, 60, 1, (v) => v + ' 秒')}</Row>
      </Card>
      <Card fold="qq-history" title="跨群阅读与会话上下文">
        <Row label="能不能看别的群" hint="只读白名单里的群，一次最多 50 条，管理员随时能看。开到「群里也行」后，ta在 A 群的回答全群都看得到，里面可能有不在 B 群的人；读到的内容也会留在这个会话里。">
          {f.choices('group.crossRead', [{ value: 'off', label: '关', desc: '只看当前聊天' }, { value: 'private', label: '私聊可以', desc: '管理员，以及私聊里问的人本身在那个群（默认）' }, { value: 'group', label: '群里也行', desc: '再加上群里问的人都在那个群' }])}
        </Row>
        <Row label="新会话先补看聊天记录" hint="会话第一次开口时先读最近几条，接得上话。默认开">{f.sw('chat.seedHistory')}</Row>
        <Row label="提取群聊长期记忆" hint="默认关闭：只保留短期会话上下文，不把群友发言自动提炼成长期记忆；也可在下方「按群单独设置」对指定群单独开启">{f.sw('group.memoryExtract')}</Row>
        <Row label="给扩展提供近期私聊线索" hint="默认关闭。开启后，已安装扩展的提示词钩子可收到当前管理员私聊的近期原话，用于授权的历史资料检索。">{f.sw('chat.shareRecentWithModules')}</Row>
      </Card>
      <Card fold="qq-reply-output" title="回复正文与超时">
        <Row label="每段都发" hint="一轮里她分几段说，就发几条。私聊多半是闲聊，连着说的几句常常各说各的，关着只发最后一段，看起来就像只回了一个话题；干活时前面多是「我先去查」这类过程话，开着会啰嗦。默认关">{f.sw('chat.everyStep')}</Row>
        <Row label="回复防漏" hint="过滤明显混进回复的思考和草稿，保留围栏中的代码">{f.sw('chat.thinkingGuard')}</Row>
        <Row label="严格正文标记" hint="只发送完整标记内的正文。缺失时尝试重写一次">{f.sw('chat.replyMarker')}</Row>
        <Row label="话写在思考里也捞出来" hint="她偶尔把要说的话全写在思考里，正文是空的，这一轮就什么都发不出去。打开后从思考里找她自己定稿的那段，找不到就不发。默认关">{f.sw('chat.rescueFromThinking')}</Row>
        <Row label="不要说的台词" hint="一行一条。她整条回复都是这些台词时会改成「嗯」或「啊？」；正常句子里出现不会乱删。">{f.list('chat.clicheFilters', { placeholder: '一行一条，例如：这句话稳' })}</Row>
        <Row label="对方撤回消息时" hint="撤回原文仅在短期内存中保留（不落盘、严格按会话隔离）；识趣回应会对轻松口误偶发轻调侃，错别字或敏感内容则体面装作没看见">
          {f.select<'tactful' | 'ignore'>('chat.recallReaction', [
            { value: 'tactful', label: '识趣回应（轻松内容偶发调侃，错字/敏感装没看见）' },
            { value: 'ignore', label: '完全忽略（一律装作没看见）' },
          ], { width: 380, defaultValue: 'tactful', ariaLabel: '对方撤回消息时' })}
        </Row>
        <Row label="一轮最多等多久（分钟）" hint="模型或工具卡住时，超过这么多分钟就强制放开，后面的消息正常开新一轮；不然会一直哑着。填 0 不兜底。默认 30">{f.num('chat.turnTimeoutMinutes', { min: 0, max: 180 })}</Row>
      </Card>
      <HumanizeCard draft={draft} setDraft={setDraft} />
      <MemberFilter draft={draft} setDraft={setDraft} />
      <TitleFilter draft={draft} setDraft={setDraft} />
      <Card fold="qq-brakes" title="安全刹车" desc="只防失控（比如和别的机器人聊停不下来）：ta在一个群里短时间说太多就歇一会儿；别人 @ ta、引用 ta、喊 ta 名字或追问 ta 不算主动接话，不会被刹车拦。平时碰不到。">
        <Row label="连着接话几次" hint="她会自己判断该不该停，这里只是兜底：没人叫她时最多连着接几次。0 = 不接话">{f.range('group.engagedMax', 0, 10, 1, (v) => v + ' 次')}</Row>
        <Row label="最多说几次">
          {f.range('group.burstMax', 1, 20, 1, (v) => v + ' 次')}
          <span className="ab-muted">/</span>
          {f.range('group.burstWindowSec', 30, 600, 30, (v) => Math.round(v / 6) / 10 + ' 分钟')}
        </Row>
      </Card>
      <Card fold="qq-interject" title="群聊插话与限制" desc="没人叫她的时候插不插话由她自己：看她的性格（爱社交那一项）、此刻的心情和精力、群里在聊的和她记得的事、她的爱好有多相关、在场的人和她多亲近；看完群里在聊什么，她也可以决定不说话。睡没睡由她的身体管，不用设静默时段。整体多爱接话、每小时最多几次在「设置 → 社会认知与关系」里调。">
        <Row label="冷却" hint="两次主动插话至少隔多久">{f.range('group.cooldownSec', 0, 600, 10, (v) => v + ' 秒')}</Row>
        <Row label="群冷清时不插话" hint="最近几分钟内消息少于这个数就不插">
          {f.num('group.minRecentMessages', { min: 0 })}
          <span className="ab-muted">条 / </span>
          {f.num('group.activeWindowSec', { min: 30 })}
          <span className="ab-muted">秒</span>
        </Row>
        <div className="ab-note ab-mt-2">
          ta被叫到或插上话以后算「加入了话题」：话题还和ta相关、ta 3 分钟内说过话，就会接着聊下去（每次看完群里新说的一段再回），不受冷却限制；话题跑偏或者ta选择不说话就退出。
        </div>
      </Card>
      <Card fold="qq-group-overrides" title="按群单独设置" desc="填 0：这个群里她不主动插话（被叫到还是会回）；填 100：这个群每条消息都给她看一眼（说不说还是她自己定，花钱多）。其他数值不起作用——插不插由她自己定。">
        {Object.keys(overrides).length === 0 ? <div className="ab-muted ab-mb-2">还没有单独设置的群。</div> : (
          Object.entries(overrides).map(([gid, o]) => (
            <Row key={gid} label={'群 ' + gid}>
              <input className="ab-input sm" type="number" min={0} max={100} value={pct(o.interjectChance ?? draft.group.interjectChance)} onChange={(e) => setDraft(setPath(draft, 'group.overrides', { ...overrides, [gid]: { ...o, interjectChance: Number(e.target.value) / 100 } }))} />
              <span className="ab-muted">% 插话</span>
              <Switch
                title="提取群记忆"
                on={typeof o.memoryExtract === 'boolean' ? o.memoryExtract : Boolean(draft.group.memoryExtract)}
                onChange={(v) => setDraft(setPath(draft, 'group.overrides', { ...overrides, [gid]: { ...o, memoryExtract: v } }))}
              />
              <span className="ab-muted ab-small">提取记忆</span>
              <Btn small={true} kind="ghost" onClick={() => { const n = { ...overrides }; delete n[gid]; setDraft(setPath(draft, 'group.overrides', n)) }}>移除</Btn>
            </Row>
          ))
        )}
        <div className="ab-flex">
          <input className="ab-input" placeholder="群号" value={newGid} onChange={(e) => setNewGid(e.target.value.replace(/\D/g, ''))} />
          <Btn small={true} disabled={!newGid} onClick={() => { setDraft(setPath(draft, 'group.overrides', { ...overrides, [newGid]: { interjectChance: draft.group.interjectChance } })); setNewGid('') }}>添加</Btn>
        </div>
      </Card>
    </div>
  )
}
