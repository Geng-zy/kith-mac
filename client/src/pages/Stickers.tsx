import React, { useEffect, useRef, useState } from 'react'
import { API, clipboard, errMsg, get, post } from '../lib/api'
import { usePolling } from '../lib/usePolling'
import { useConfirm } from '../lib/confirmBus'
import { REACT_MOOD_BANDS, cx, pct, setPath, type ToastFn } from '../lib/format'
import type { KithConfig, DraftSetter, FacesResponse, HostModelItem, ModelsListResponse, StickerCaptionJob, StickerItem, StickersResponse } from '../types'
import { Btn, Card, Range, Row, Seg, Select } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { notify, useField } from '../components/FormKit'

const QFACE_IMG = (id: string) => 'https://koishi.js.org/QFace/assets/qq_emoji/' + id + '/png/' + id + '.png'
export const STICKER_PAGE_SIZE = 60

function FaceMapCard() {
  const [data, setData] = useState<FacesResponse | null>(null)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('all')
  const [copied, setCopied] = useState('')
  useEffect(() => {
    let alive = true
    get<FacesResponse>('/panel/faces')
      .then((r) => { if (alive && r && r.ok !== false) setData(r) })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  const faces = data ? data.faces || [] : []
  const emojis = data ? data.emojis || [] : []
  const all = [
    ...faces.map((x) => ({ kind: 'face', name: String(x.name), id: String(x.id), label: String(x.name) })),
    ...emojis.map((x) => ({ kind: 'emoji', name: String(x.name), id: String(x.id), label: x.char + ' ' + x.name })),
  ]
  const key = String(q || '').trim().toLowerCase()
  const rows = all.filter((x) => (kind === 'all' || x.kind === kind) && (!key || x.name.toLowerCase().includes(key) || x.id.includes(key) || x.label.toLowerCase().includes(key)))
  const doCopy = (x: { id: string }) => {
    void clipboard(x.id).catch(() => {})
    setCopied(x.id)
    setTimeout(() => setCopied(''), 1200)
  }
  return (
    <Card title={'可用映射' + (all.length ? '（' + all.length + ' 条）' : '')} desc="两种编号混着用都行。点一行复制编号，填进贴表情或让她自己挑。">
      <div className="ab-flex ab-gap-2 ab-mb-2 ab-wrap">
        <Seg
          value={kind}
          options={[{ value: 'all', label: '全部' }, { value: 'face', label: 'QQ 表情 ' + faces.length }, { value: 'emoji', label: 'emoji ' + emojis.length }]}
          onChange={setKind}
        />
        <input className="ab-input ab-input-sm" placeholder="搜名字或编号" value={q} onChange={(e) => setQ(e.target.value)} />
        {copied ? <span className="ab-small ab-ok-text">{'已复制 ' + copied}</span> : null}
      </div>
      {data === null ? <div className="ab-muted ab-small">正在读表情目录…</div>
        : rows.length === 0 ? <div className="ab-muted ab-small">没有匹配的</div>
        : (
          <div className="ab-emoji-grid">
            {rows.map((x) => (
              <button
                key={x.kind + x.id}
                type="button"
                className="ab-emoji-chip"
                title={'复制 ' + x.id}
                onClick={() => doCopy(x)}
              >
                <span className="ab-emoji-name">
                  {x.kind === 'face' ? (
                    <img
                      className="ab-emoji-icon"
                      src={QFACE_IMG(x.id)}
                      alt=""
                      width={18}
                      height={18}
                      loading="lazy"
                      onError={(e) => { e.currentTarget.style.visibility = 'hidden' }}
                    />
                  ) : null}
                  <span>{x.kind === 'emoji' ? x.label : x.name}</span>
                </span>
                <span className="ab-emoji-code">{x.id}</span>
              </button>
            ))}
          </div>
        )}
    </Card>
  )
}

function StickerCell({ it, onChanged, toast, picking, selected, onToggle }: {
  it: StickerItem
  onChanged: () => void
  toast: ToastFn
  picking: boolean
  selected: boolean
  onToggle: (md5: string) => void
}) {
  const [name, setName] = useState(it.name || '')
  const tagText = (it.tags || []).join(' ')
  const [tags, setTags] = useState(tagText)
  useEffect(() => { setName(it.name || '') }, [it.name])
  useEffect(() => { setTags((it.tags || []).join(' ')) }, [(it.tags || []).join(' ')])
  const save = async (body: Record<string, unknown>, label: string) => {
    const r = await post('/sticker/rename', { md5: it.md5, ...body })
    toast(r.ok ? label + '改好了' : '没改成：' + (r.message || '找不到这张表情'), r.ok ? 'ok' : 'err')
    if (r.ok) onChanged()
  }
  const confirm = useConfirm()
  return (
    <div
      className={cx('ab-sticker', picking && 'pick', selected && 'on')}
      onClick={picking ? () => onToggle(it.md5) : undefined}
      title={picking ? (selected ? '再点一下取消选中' : '点一下选中这张') : undefined}
    >
      <img src={API + '/sticker/image?md5=' + it.md5} alt={it.name || '表情'} loading="lazy" />
      {it.variantOf ? <span className="ab-badge ab-sticker-tag-left" title="同名表情的变体">变体</span> : null}
      {picking ? <span className="ck">{selected ? '✓' : ''}</span> : null}
      {it.primary ? <span className="ab-badge ab-sticker-tag-right" title="同名表情的主图">主图</span> : null}
      <input
        className="nm"
        value={name}
        placeholder="未命名（点这里改）"
        title="名字 / 备注，最多 12 字"
        maxLength={12}
        readOnly={Boolean(picking)}
        tabIndex={picking ? -1 : undefined}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => { if (!picking && name !== (it.name || '')) void save({ name }, '名字') }}
      />
      <input
        className="tg"
        value={tags}
        placeholder="加标签，空格隔开"
        title="标签，空格或逗号隔开，最多 5 个"
        readOnly={Boolean(picking)}
        tabIndex={picking ? -1 : undefined}
        onChange={(e) => setTags(e.target.value)}
        onBlur={() => {
          if (!picking && tags.trim() !== tagText) {
            void save({ tags: tags.split(/[\s,，、#]+/).map((x: string) => x.trim()).filter(Boolean).slice(0, 5) }, '标签')
          }
        }}
      />
      {picking ? null : (
        <Btn small={true} kind="danger" title="删除" onClick={async () => {
          if (!(await confirm.ask('删掉这张表情？', { hint: 'QQ 收藏里也会删。', confirmLabel: '删掉' }))) return
          await post('/sticker/delete', { md5: it.md5 })
          onChanged()
        }}>✕</Btn>
      )}
      {!picking && it.name ? (
        <Btn small={true} kind="ghost" title="同名表情默认发这张" onClick={async () => {
          const r = await post('/sticker/primary', { md5: it.md5 })
          notify(toast, r, '设为主图了')
          if (r.ok) onChanged()
        }}>主图</Btn>
      ) : null}
      {confirm.node}
    </div>
  )
}

export function Stickers({ draft, setDraft, toast }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  const f = useField(draft, setDraft)
  const [items, setItems] = useState<StickerItem[] | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const mountedRef = useRef(true)
  const load = async (signal?: AbortSignal) => {
    try {
      const r = await get<StickersResponse>('/stickers', { signal })
      if (!mountedRef.current || signal?.aborted || r?.aborted) return
      if (r && r.ok !== false) { setItems(r.items || []); setLoadErr('') } else { setItems([]); setLoadErr(r?.message || '读不到表情库') }
    } catch (e: unknown) {
      if (mountedRef.current && !signal?.aborted) { setItems([]); setLoadErr('连不上插件：' + errMsg(e)) }
    }
  }
  useEffect(() => {
    mountedRef.current = true
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    void load(controller?.signal)
    return () => { mountedRef.current = false; controller?.abort() }
  }, [])
  const [newName, setNewName] = useState('')
  const [models, setModels] = useState<HostModelItem[] | null>(null)
  useEffect(() => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    void get<ModelsListResponse>('/models', { signal: controller?.signal })
      .then((r) => { if (!controller?.signal.aborted && !r?.aborted) setModels(r.list || []) })
      .catch(() => { if (!controller?.signal.aborted) setModels([]) })
    return () => controller?.abort()
  }, [])
  const cm = (draft.stickers && draft.stickers.captionModel) || {}
  const cmKey = cm.provider && cm.model ? cm.provider + '::' + cm.model : ''
  const cmHit = cmKey && models ? models.find((m) => m.provider + '::' + m.model === cmKey) : null
  const pickCaptionModel = (v: string) => {
    const [p = '', ...rest] = String(v || '').split('::')
    setDraft(setPath(setPath(draft, 'stickers.captionModel.provider', v ? p : ''), 'stickers.captionModel.model', v ? rest.join('::') : ''))
  }
  const [picking, setPicking] = useState(false)
  const [pickedSet, setPickedSet] = useState<Set<string>>(() => new Set())
  const [page, setPage] = useState(0)
  const [dropQQ, setDropQQ] = useState(true)
  const [job, setJob] = useState<StickerCaptionJob | null>(null)
  const [redoAll, setRedoAll] = useState(false)
  const shown = useRef(0)
  const jobRunning = Boolean(job && job.running)
  const confirm = useConfirm()

  useEffect(() => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    void get<StickerCaptionJob>('/sticker/caption-status', { signal: controller?.signal }).then((r) => {
      if (!controller?.signal.aborted && !r?.aborted && r && r.running) { shown.current = r.done || 0; setJob(r) }
    })
    return () => controller?.abort()
  }, [])
  usePolling(async (signal) => {
    const r = await get<StickerCaptionJob>('/sticker/caption-status', { signal })
    if (!mountedRef.current || signal?.aborted || !r || r.aborted || r.ok === false) return
    setJob(r)
    if (!r.running) {
      void load(signal)
      toast(r.message || '整理完了', r.failed ? 'err' : 'ok')
      return 'stop'
    }
    if ((r.done || 0) - shown.current >= 5) {
      shown.current = r.done || 0
      void load(signal)
    }
  }, 2000, [jobRunning], { enabled: jobRunning, immediate: false })

  const startCaption = async () => {
    const r = await post<{ total?: number }>('/sticker/caption-all', { all: redoAll })
    if (!r.ok) { toast(r.message || '没开始', 'err'); return }
    toast(r.message || '开始了')
    if (!r.total) return
    shown.current = 0
    setJob({ running: true, total: r.total, done: 0, ok: 0, failed: 0, skipped: 0, last: '' })
  }
  const toggle = (md5: string) => setPickedSet((cur) => {
    const next = new Set(cur)
    if (next.has(md5)) next.delete(md5)
    else next.add(md5)
    return next
  })
  const allPicked = Boolean(items && items.length && pickedSet.size === items.length)
  const dropPicked = async () => {
    if (!pickedSet.size) return
    const n = pickedSet.size
    const ask = dropQQ ? '删掉选中的 ' + n + ' 张表情？（QQ 收藏里也会一起删）' : '删掉选中的 ' + n + ' 张表情？（只删本地库，QQ 收藏保留）'
    if (!(await confirm.ask(ask, { confirmLabel: '继续' }))) return
    const r = await post('/sticker/delete-batch', { md5s: [...pickedSet], fromQQ: dropQQ })
    notify(toast, r, '删掉了 ' + n + ' 张')
    setPickedSet(new Set())
    void load()
  }
  const upload = async (files: FileList | null) => {
    const list = [...(files || [])]
    if (!list.length) return
    let ok = 0
    const errs: string[] = []
    for (const file of list) {
      if (file.size > 5 * 1024 * 1024) { errs.push(file.name + ' 超过 5MB'); continue }
      try {
        const data = await new Promise<string>((res, rej) => {
          const fr = new FileReader()
          fr.onload = () => res(String(fr.result || ''))
          fr.onerror = () => rej(new Error('读不了这个文件'))
          fr.readAsDataURL(file)
        })
        const r = await post<{ reason?: string }>('/sticker/upload', { data, name: list.length === 1 ? newName.trim().slice(0, 12) : '' })
        if (r.ok) ok++
        else errs.push(file.name + '：' + (r.reason || r.message || '没加成功'))
      } catch (e: unknown) {
        errs.push(file.name + '：' + errMsg(e))
      }
    }
    setNewName('')
    toast(errs.length ? (ok ? `加好 ${ok} 张；` : '') + errs.join('；') : `加好了 ${ok} 张`, errs.length ? 'err' : 'ok')
    void load()
  }

  const bar = picking ? [
    <span key="n" className="ab-muted ab-small">{'已选 ' + pickedSet.size + ' 张'}</span>,
    <Btn key="all" small={true} kind="ghost" onClick={() => setPickedSet(allPicked ? new Set() : new Set((items || []).map((i) => i.md5)))}>{allPicked ? '全不选' : '全选'}</Btn>,
    <Btn key="inv" small={true} kind="ghost" onClick={() => setPickedSet((cur) => new Set((items || []).map((i) => i.md5).filter((md5) => !cur.has(md5))))}>反选</Btn>,
    <label key="qq" className="ab-small ab-muted" title="取消勾选就只删本地库，QQ 收藏里的表情留着">
      <input type="checkbox" checked={dropQQ} onChange={(e) => setDropQQ(e.target.checked)} /> 连 QQ 收藏一起删
    </label>,
    <Btn key="del" small={true} kind="danger" disabled={!pickedSet.size} onClick={dropPicked}>删除所选</Btn>,
    <Btn key="end" small={true} kind="ghost" onClick={() => { setPicking(false); setPickedSet(new Set()) }}>取消多选</Btn>,
  ] : [
    <input key="file" ref={fileRef} type="file" accept="image/*" multiple={true} className="ab-hidden-input" onChange={(e) => { void upload(e.target.files); e.target.value = '' }} />,
    <input key="name" className="ab-input ab-input-sm" placeholder="名字（可不填）" value={newName} onChange={(e) => setNewName(e.target.value)} />,
    <Btn key="up" small={true} onClick={() => fileRef.current && fileRef.current.click()}>＋ 上传</Btn>,
    <Btn key="imp" small={true} title="把机器人号 QQ「我喜欢的」里已有的表情导进来" onClick={async () => { toast('正在从 QQ 收藏导入…'); const r = await post('/sticker/import-qq'); toast(r.message, r.ok === false ? 'err' : 'ok'); void load() }}>从 QQ 收藏导入</Btn>,
    <Btn key="ai" small={true} kind="primary" disabled={jobRunning} title="用「起名用的模型」看图（默认跟随聊天模型），给还没有名字或标签的表情起名字、打标签（后台跑，可以关掉面板）" onClick={startCaption}>AI 补全标签</Btn>,
    <label key="redo" className="ab-small ab-muted ab-checkline" title="勾上以后连已经有名字的也重新起一遍（会重新花模型调用）">
      <input type="checkbox" checked={redoAll} onChange={(e) => setRedoAll(e.target.checked)} /> 全部重做
    </label>,
    <Btn key="pick" small={true} kind="ghost" onClick={() => { setPicking(true); setPickedSet(new Set()) }}>多选</Btn>,
    <Btn key="reload" small={true} kind="ghost" onClick={() => { void load() }}>刷新</Btn>,
  ]

  const totalPages = items ? Math.max(1, Math.ceil(items.length / STICKER_PAGE_SIZE)) : 1
  const safePage = Math.min(page, totalPages - 1)
  const visibleItems = items ? items.slice(safePage * STICKER_PAGE_SIZE, (safePage + 1) * STICKER_PAGE_SIZE) : []

  const reactBase = Number(draft.stickers.reactChance ?? 0.12) || 0

  return (
    <div className="ab-grid">
      <Card title="表情包" right={f.sw('stickers.enabled')} desc="回复里写 <sticker:名字> 就会发对应的表情；也会按概率自动配一张。">
        <Row label="自动配表情的概率" hint="默认 12%，仅在标签/语义或当前情绪匹配时附带，无匹配不盲抽">{f.percent('stickers.autoChance')}</Row>
        <Row label="夹 QQ 小黄脸" hint="回复里能夹 QQ 自带的系统表情（/捂脸 /斜眼笑 这种），和文字在同一条消息里">{f.sw('stickers.faces')}</Row>
        <Row label="偷表情" hint="别人发的表情包会被收藏（普通照片不收）。">
          {f.sw('stickers.collect')}<span className="ab-muted">从群里</span>{f.sw('stickers.fromGroups')}<span className="ab-muted">从私聊</span>{f.sw('stickers.fromPrivate')}
        </Row>
        {draft.stickers.collect ? (
          <Row label="怎么偷" hint="「ta挑」只递给ta看，喜欢才收；「只听管理员的」只在管理员私聊 / 这一轮只有管理员时ta才可自己收，有别人在场要管理员发话">
            {f.choices('stickers.collectMode', [
              { value: 'auto', label: '全都偷', desc: '看到就收，不用ta同意（默认，保持原行为）' },
              { value: 'ask', label: 'ta挑', desc: '先记着，给ta一句轻提示，喜欢才凭编号收' },
              { value: 'owner', label: '只听管理员的', desc: '只有管理员私聊 / 只有管理员时ta才可自己收；别人在场要管理员发话' },
            ])}
          </Row>
        ) : null}
        <Row label="每小时最多收">{f.num('stickers.maxPerHour', { min: 0 })}<span className="ab-muted">张</span></Row>
        <Row label="表情库最多存" hint="QQ 收藏表情有数量上限，满了就收不进去了。超过这个数会自动清掉最少用的偷来的表情（你自己加的不会动）">
          {f.num('stickers.maxLibrary', { min: 20, max: 2000 })}<span className="ab-muted">张</span>
        </Row>
        <Row label="看图起名" hint="收下后让模型看图起个 12 字以内的备注；库里已有的名字可以点右边「AI 补全标签」批量补">{f.sw('stickers.caption')}</Row>
        <Row label="起名用的模型" hint="AI 补全标签 / 看图起名都要看图：留空就用「模型」页那个聊天模型，也可以单独挑一个 DSH 里已经接好的视觉模型。">
          <Select
            value={cmKey}
            width={320}
            options={[{ value: '', label: '跟随聊天模型', desc: '和「模型」页选的一样' }].concat((models || []).map((m) => ({
              value: m.provider + '::' + m.model,
              label: m.name + (m.vision === true ? '（能看图）' : m.vision === false ? '（不看图）' : ''),
              desc: m.provider,
              group: m.provider,
            })))}
            onChange={pickCaptionModel}
          />
          {models === null ? <span className="ab-muted ab-small"> 正在查模型…</span> : null}
          {cmHit && cmHit.vision === false ? <span className="ab-small ab-warn-text"> 这个模型看不了图，起名会被跳过</span> : null}
        </Row>
      </Card>
      <Card title={'表情库' + (items ? '（' + items.length + ' 张）' : '')} right={<div className="ab-flex">{bar}</div>}>
        {job ? (
          <div className="ab-flex ab-mb-3">
            {job.running ? <i key="s" className="ab-spin" /> : <span key="k" className={job.failed ? 'ab-warn-text' : 'ab-ok-text'}>✓</span>}
            <span key="t" className="ab-small">
              {job.running
                ? 'AI 起名中 ' + (job.done || 0) + ' / ' + (job.total || 0) + (job.model ? '（' + job.model + '）' : '') + (job.last ? '，刚起好「' + job.last + '」' : '')
                : (job.message || '整理完了')}
            </span>
            {job.running ? <div key="bar" className="ab-progress"><i style={{ width: Math.round(((job.done || 0) / Math.max(job.total || 1, 1)) * 100) + '%' }} /></div> : null}
            {job.running
              ? <Btn key="stop" small={true} kind="ghost" onClick={async () => { const r = await post('/sticker/caption-stop', {}); toast(r.message || '停了') }}>停</Btn>
              : <Btn key="ok" small={true} kind="ghost" onClick={() => setJob(null)}>知道了</Btn>}
          </div>
        ) : null}
        {loadErr ? <ErrorBlock title="读不到表情库" message={loadErr} hint="表情存在数据目录 stickers/ 下。" onRetry={() => { void load() }} />
          : items === null ? <Skeleton kind="row" rows={4} label="正在读表情库" />
          : items.length === 0 ? <Empty icon="🐳" title="表情库还是空的" text="别人在群里发真表情包时她会自己收；也可以点右上角上传，或者「从 QQ 收藏导入」机器人号已经收藏的表情。" />
          : (
            <div>
              <div className={cx('ab-stickers', picking && 'picking')}>
                {visibleItems.map((it) => <StickerCell key={it.md5} it={it} onChanged={() => { void load() }} toast={toast} picking={picking} selected={pickedSet.has(it.md5)} onToggle={toggle} />)}
              </div>
              {items.length > STICKER_PAGE_SIZE ? (
                <div className="ab-flex ab-between ab-mt-3">
                  <span className="ab-small ab-muted">{`第 ${safePage + 1} / ${totalPages} 页 · 共 ${items.length} 张`}</span>
                  <div className="ab-flex">
                    <Btn small={true} kind="ghost" disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>上一页</Btn>
                    <Btn small={true} kind="ghost" disabled={safePage >= totalPages - 1} onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}>下一页</Btn>
                  </div>
                </div>
              ) : null}
            </div>
          )}
      </Card>
      <Card title="贴表情" right={f.sw('stickers.react')} desc="默认开。通过群聊与心智门禁并经拟人阅读停顿后，按语境与心情给消息贴表情（抱怨、难过、求助与严肃提问自动避让）。emoji 直接给 Unicode 码点（🍬 127852、👍 128077），QQ 老表情是另一套编号（❓ 10068）。">
        <Row label="主动贴表情的概率" hint="默认 12%，和「表情包」那张卡里的自动配表情各算各的，互不影响；心情好会更频繁">
          <Range min={0} max={100} value={pct(draft.stickers.reactChance ?? 0.12)} onChange={(v) => setDraft(setPath(draft, 'stickers.reactChance', v / 100))} fmt={(v) => v + '%'} />
        </Row>
        <Row label="概率表" hint="实际概率 = 拖拽条的值 × 心情系数（心情越高越爱贴；超过 100% 就是必贴）">
          <table className="ab-mood-table">
            <thead>
              <tr>
                <td>心情</td>
                <td className="ab-right">系数</td>
                <td className="ab-right">实际概率</td>
              </tr>
            </thead>
            <tbody>
              {REACT_MOOD_BANDS.map(([label, mult]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td className="ab-right">{mult + '×'}</td>
                  <td className="ab-right">{Math.min(100, Math.round(reactBase * mult * 1000) / 10) + '%'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Row>
        <Row label="每小时上限" hint="每个会话单独算，免得在热闹的群里刷屏">{f.range('stickers.reactMaxPerHour', 0, 60, 1, (v) => v + ' 次')}</Row>
      </Card>
      <FaceMapCard />
      {confirm.node}
    </div>
  )
}
