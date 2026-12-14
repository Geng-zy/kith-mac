import React, { useEffect, useState } from 'react'
import { errMsg, get, post } from '../lib/api'
import { pitchLabel, pitchNum, pitchText, setPath, type ToastFn } from '../lib/format'
import type {
  ApiResponse, KithConfig, BreezeStatusResponse, BreezeVoiceItem, BreezeVoicesResponse,
  DoubaoVoicePreset, DoubaoVoicesResponse, DraftSetter, FishBalanceResponse, PanelState,
  VoiceConfig, VoiceSongVoicesResponse, VoiceTestResponse,
} from '../types'
import { Btn, Card, Range, Row, Seg, Select } from '../components/Primitives'
import { Empty } from '../components/StateViews'
import { notify, secretPlaceholder, useField } from '../components/FormKit'

function BreezeVoices({ b, draft, setDraft }: { b: VoiceConfig['breeze']; draft: KithConfig; setDraft: DraftSetter }) {
  const [list, setList] = useState<BreezeVoiceItem[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await get<BreezeVoicesResponse>('/voice/breeze-voices')
      if (r && r.ok) setList(r.voices || [])
      else setErr(r?.message || '拉不到音色列表')
    } catch (e: unknown) { setErr(errMsg(e)) } finally { setBusy(false) }
  }
  const cur = String(b?.voiceId || '')
  const opts = (list || []).map((v) => ({ value: v.id, label: v.name || v.id, desc: [v.origin === 'cloned' ? '克隆' : v.origin, v.desc].filter(Boolean).join(' · ') || undefined }))
  if (list && cur && !opts.some((o) => o.value === cur)) opts.unshift({ value: cur, label: cur, desc: '当前配置里的音色（不在列表里）' })
  return (
    <div>
      <Row label="Breeze 音色" hint={list ? '共 ' + list.length + ' 个，选一个就填进上面的音色 id' : '点「列出音色」从 Breeze 拉列表，选中自动填 id，不用去官网抄'}>
        <div className="ab-flex">
          {list ? <Select width={340} value={cur} options={opts} onChange={(v) => setDraft(setPath(draft, 'voice.breeze.voiceId', v))} /> : null}
          <Btn small={true} kind="ghost" disabled={busy} onClick={load}>{busy ? '拉取中…' : (list ? '刷新' : '列出音色')}</Btn>
        </div>
      </Row>
      {err ? <div className="ab-note warn ab-mt-2">{err}</div> : null}
    </div>
  )
}

function BreezeQuota({ b, toast }: { b: VoiceConfig['breeze']; toast: ToastFn }) {
  const [st, setSt] = useState<BreezeStatusResponse | null>(null)
  const [busy, setBusy] = useState('')
  const load = () => get<BreezeStatusResponse>('/voice/breeze-status').then((r) => setSt(r && r.ok !== false ? r : null)).catch(() => setSt(null))
  useEffect(() => { void load() }, [b?.mode, b?.keySet, b?.emailSet, b?.autoClaim])
  const claim = async () => {
    setBusy('claim')
    try {
      const r = await post('/voice/breeze-claim', {})
      notify(toast, r, '领完了')
      void load()
    } catch (e: unknown) { toast(errMsg(e), 'err') } finally { setBusy('') }
  }
  if (b?.mode === 'local') return <div className="ab-muted ab-small">本地自建模式：不查额度，也不用登录。</div>
  const when = st?.lastClaimAt ? new Date(st.lastClaimAt).toLocaleString() : ''
  return (
    <div className="ab-note ab-mt-2">
      {st ? [
        <div key="a">{st.online ? '云端在线' + (st.balance == null ? '' : '（额度 ' + st.balance + '）') : '云端离线' + (st.note ? '：' + st.note : '')}</div>,
        when ? <div key="b" className="ab-muted ab-small">{'上次领取：' + when + (st.lastTier ? '（' + st.lastTier + '）' : '')}</div> : null,
        !st.emailSet ? <div key="c" className="ab-muted ab-small">填了邮箱密码才能自动领每日额度。</div> : null,
      ] : <div className="ab-muted ab-small">正在查额度…</div>}
      <div className="ab-mt-2">
        <Btn small={true} disabled={busy === 'claim' || !st?.emailSet} onClick={claim}>{busy === 'claim' ? '领取中…' : '领取今日额度'}</Btn>
      </div>
    </div>
  )
}

function DoubaoSection({ draft, setDraft, toast, onPreview }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn; onPreview: (v?: string) => Promise<void> }) {
  const f = useField(draft, setDraft)
  const [presets, setPresets] = useState<DoubaoVoicePreset[]>([])
  const [query, setQuery] = useState('')
  const [ver, setVer] = useState<'all' | '2.0' | '1.0'>('all')
  useEffect(() => {
    void get<DoubaoVoicesResponse>('/voice/doubao-voices').then((r) => {
      if (r && Array.isArray(r.voices)) setPresets(r.voices)
    }).catch(() => {})
  }, [])
  const q = query.trim().toLowerCase()
  const filtered = presets.filter((v) => (ver === 'all' || v.version === ver)
    && (!q || v.name.toLowerCase().includes(q) || v.id.toLowerCase().includes(q) || v.desc.toLowerCase().includes(q)))
  const currentVoice = String(draft.voice.doubao?.voiceType || '')
  return (
    <div className="ab-grid">
      <Row label="服务地址" hint="默认火山豆包 v3 单向流式接口">{f.text('voice.doubao.url', { size: 'wide', placeholder: 'https://openspeech.bytedance.com/api/v3/tts/unidirectional' })}</Row>
      <Row label="API Key" hint="新版控制台单串密钥（X-Api-Key），已保存不回显">{f.secret('voice.doubao.apiKey', { size: 'wide' })}</Row>
      <Row label="或 AppID / Token" hint="若使用旧版 AppID + Access Token 鉴权，两项填全即可">
        <div className="ab-flex">
          {f.text('voice.doubao.appId', { placeholder: 'App ID' })}
          {f.secret('voice.doubao.accessToken', { fallback: 'Access Token' })}
        </div>
      </Row>
      <Row label="模型代次" hint="auto 按音色名后缀自动匹配 seed-tts-2.0 / seed-tts-1.0，避免 55000000 资源不匹配">
        <Seg
          value={draft.voice.doubao?.modelVersion || 'auto'}
          options={[{ value: 'auto', label: '自动匹配' }, { value: '2.0', label: 'Seed 2.0' }, { value: '1.0', label: 'Seed 1.0' }]}
          onChange={(v) => setDraft(setPath(draft, 'voice.doubao.modelVersion', String(v)))}
        />
      </Row>
      <Row label="音色 ID" hint="可直接选下方预置音色，或填写自定义 S_ 声音复刻 ID">
        {f.text('voice.doubao.voiceType', { size: 'wide', placeholder: 'zh_female_vv_uranus_bigtts' })}
      </Row>
      <Row label="预置音色检索" hint={`匹配 ${filtered.length} / ${presets.length} 个核验音色`}>
        <div className="ab-grid">
          <div className="ab-flex">
            <search>
              <input
                className="ab-input"
                type="search"
                value={query}
                placeholder="搜音色名或 ID"
                onChange={(e) => setQuery(e.target.value)}
              />
            </search>
            <Seg
              value={ver}
              options={[{ value: 'all', label: '全部' }, { value: '2.0', label: '2.0' }, { value: '1.0', label: '1.0' }]}
              onChange={(v) => setVer(String(v) as 'all' | '2.0' | '1.0')}
            />
          </div>
          {filtered.length ? (
            <div className="ab-flex">
              <Select
                width={320}
                value={filtered.some((p) => p.id === currentVoice) ? currentVoice : ''}
                options={filtered.map((p) => ({ value: p.id, label: `${p.name}（${p.version}）`, desc: p.desc }))}
                onChange={(val) => setDraft(setPath(draft, 'voice.doubao.voiceType', val))}
              />
              <Btn
                small={true}
                onClick={() => {
                  const chosen = filtered.find((p) => p.id === currentVoice) || filtered[0]
                  if (!chosen) return
                  const next = setPath(draft, 'voice.doubao.voiceType', chosen.id)
                  setDraft(next)
                  void onPreview(chosen.id).catch((e: unknown) => toast(errMsg(e), 'err'))
                }}
              >
                试听所选
              </Btn>
            </div>
          ) : <div className="ab-small ab-muted">没有匹配的预置音色，可在上方输入框手填自定义 ID。</div>}
        </div>
      </Row>
      <Row label="语速倍率">{f.range('voice.doubao.speedRatio', 0.5, 2.0, 0.1, (v) => v.toFixed(1) + 'x')}</Row>
      <details className="ab-param-details ab-mt-2">
        <summary>更多豆包参数（资源 ID / 编码 / 音量 / 音调）</summary>
        <div className="ab-grid ab-mt-2">
          <Row label="覆盖 Resource ID" hint="留空按模型代次自动选择 seed-tts-2.0 / seed-tts-1.0；声音复刻可填 seed-icl-2.0">
            {f.text('voice.doubao.resourceId', { placeholder: '自动匹配，留空即可' })}
          </Row>
          <Row label="音频编码格式">
            {f.select('voice.doubao.encoding', [
              { value: 'mp3', label: 'mp3' },
              { value: 'wav', label: 'wav' },
              { value: 'ogg_opus', label: 'ogg_opus' },
              { value: 'pcm', label: 'pcm' },
            ], { width: 160 })}
          </Row>
          <Row label="音量倍率">{f.range('voice.doubao.volumeRatio', 0.1, 3.0, 0.1, (v) => v.toFixed(1) + 'x')}</Row>
          <Row label="音调倍率">{f.range('voice.doubao.pitchRatio', 0.1, 3.0, 0.1, (v) => v.toFixed(1) + 'x')}</Row>
        </div>
      </details>
    </div>
  )
}

function FishSection({ draft, setDraft, toast }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  const f = useField(draft, setDraft)
  const [bal, setBal] = useState<ApiResponse<FishBalanceResponse> | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = async () => {
    setBusy(true)
    try {
      const r = await get<FishBalanceResponse>('/voice/fish-balance')
      setBal(r)
      if (!r.ok && r.note) toast(r.note, 'err')
    } catch (e: unknown) {
      toast(errMsg(e), 'err')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void get<FishBalanceResponse>('/voice/fish-balance').then(setBal).catch(() => {})
  }, [draft.voice.fish?.apiKeySet, draft.voice.fish?.keysSet])
  const pool = bal?.poolStatus
  return (
    <div className="ab-grid">
      <Row label="服务地址">{f.text('voice.fish.url', { size: 'wide', placeholder: 'https://api.fish.audio' })}</Row>
      <Row label="模型版本" hint="通过 Fish API 的 model 请求头指定">
        {f.select('voice.fish.model', [
          { value: 's2.1-pro', label: 's2.1-pro（推荐）' },
          { value: 's2.1-pro-free', label: 's2.1-pro-free' },
          { value: 's2-pro', label: 's2-pro' },
          { value: 'drama-3', label: 'drama-3' },
          { value: 'speech-1.6', label: 'speech-1.6' },
          { value: 'speech-1.5', label: 'speech-1.5' },
        ], { width: 240 })}
      </Row>
      <Row label="音色 reference_id" hint="在 Fish Audio 音色库复制 32 位参考 ID；留空用默认">{f.text('voice.fish.referenceId', { size: 'wide', placeholder: '例如 933563129e564b19a115bedd57b7406a' })}</Row>
      <Row label="多 Key 轮询池" hint="每行或逗号分隔多个 API Key；遇到限流/402 自动冷却并切换下一把。已保存不回显，留空保留原池">
        <textarea
          className="ab-input ab-textarea-mono"
          rows={3}
          spellCheck={false}
          value={draft.voice.fish?.keys || ''}
          placeholder={secretPlaceholder(draft.voice.fish?.keysSet, { savedText: '已保存多 Key 池（留空保持不变，填入则整体替换）', fallback: '每行一把 API Key…' })}
          onChange={(e) => setDraft(setPath(draft, 'voice.fish.keys', e.target.value))}
        />
      </Row>
      <Row label="账户额度与 Key 池">
        <div className="ab-note">
          <div className="ab-flex">
            <span className="ab-small">
              {bal?.ok
                ? `可用额度：${bal.credit ?? '未知'}`
                : bal?.hasKey
                  ? (bal.note || '暂时连不上余额接口')
                  : '尚未配置 Fish Audio API Key'}
            </span>
            {pool ? (
              <span className="ab-upill">
                {`Key 池 ${pool.available}/${pool.total} 可用${pool.cooling ? `（${pool.cooling} 冷却中）` : ''}`}
              </span>
            ) : null}
            <Btn small={true} disabled={busy} onClick={refresh}>{busy ? '查询中…' : '刷新余额'}</Btn>
          </div>
          {pool?.items?.length ? (
            <div className="ab-flex ab-mt-2">
              {pool.items.map((item) => (
                <span key={item.mask} className="ab-upill">
                  {`${item.mask}${item.cooling ? ' · 冷却' : item.failures ? ` · 失败${item.failures}` : ' · 健康'}`}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </Row>
      <details className="ab-param-details ab-mt-2">
        <summary>更多 Fish 参数（单 Key 备选 / 账户 ID / 采样格式）</summary>
        <div className="ab-grid ab-mt-2">
          <Row label="单 API Key（备选）" hint="如仅用单把 Key 可填这里；会与上方多 Key 池合并调度">
            {f.secret('voice.fish.apiKey', { size: 'wide' })}
          </Row>
          <Row label="账户 User ID" hint="用于查询 API 额度（默认 self）">
            {f.text('voice.fish.userId', { placeholder: 'self' })}
          </Row>
          <Row label="音频格式与采样率">
            <div className="ab-flex">
              {f.select('voice.fish.format', [
                { value: 'mp3', label: 'mp3' },
                { value: 'wav', label: 'wav' },
                { value: 'opus', label: 'opus' },
              ], { width: 120 })}
              {f.select('voice.fish.sampleRate', [
                { value: 24000, label: '24000 Hz' },
                { value: 32000, label: '32000 Hz' },
                { value: 44100, label: '44100 Hz' },
                { value: 16000, label: '16000 Hz' },
              ], { width: 140 })}
            </div>
          </Row>
        </div>
      </details>
    </div>
  )
}

function VoiceSongModel({ draft, setDraft }: { draft: KithConfig; setDraft: DraftSetter }) {
  const [s, setS] = useState<ApiResponse<VoiceSongVoicesResponse> | null>(null)
  const f = useField(draft, setDraft)
  useEffect(() => { void get<VoiceSongVoicesResponse>('/voice/song-voices').then(setS).catch(() => setS({ ok: false, voices: [], message: '没查到翻唱音色' })) }, [])
  const voices = (s && s.voices) || []
  return (
    <Card fold="voice-rvc" title="语音条变声（RVC）" desc="把ta说话的声音也换成「翻唱」页导入的 RVC 音色模型：先 TTS 念出来，再用同一个音色变声。默认不变声，直接用 TTS 原声；变声失败会自动回退原声，不影响发送。">
      <Row label="翻唱音色" hint={s && s.available === false ? (s.message || '翻唱环境还没装好，装好并导入音色后才能选') : '只列「翻唱」页导入过的 .pth 音色（带 index 的会标出来）'}>
        {f.select('voice.songVoice', [{ value: '', label: '不变声（TTS 原声）' }, ...voices.map((v) => ({ value: v.id, label: v.id + (v.hasIndex ? '（有 index）' : '') }))], { width: 280 })}
      </Row>
      <Row label="变调" hint="模型是男声训练的、想变成女声一般 +12；不确定就 0">
        {f.num('voice.songPitch', { min: -24, max: 24 })}
        <span className="ab-muted"> 半音</span>
      </Row>
      <div className="ab-muted ab-small">
        {!s ? '正在查翻唱音色…' : (s.available ? '变声要跑一次 RVC，会比普通语音慢几秒；单次变声失败会自动用原声。' : (s.message || '翻唱环境还没装好（面板「翻唱」页一键安装、导入音色后才能给语音条变声）'))}
      </div>
    </Card>
  )
}

export function Voice({ st, draft, setDraft, toast, reload }: { st: PanelState; draft: KithConfig; setDraft: DraftSetter; toast: ToastFn; reload?: () => void }) {
  const f = useField(draft, setDraft)
  const voiceDirty = Boolean(st && st.config) && JSON.stringify(draft.voice) !== JSON.stringify(st.config.voice)
  const [txt, setTxt] = useState('晚安啦，今天也辛苦了，明天见～')
  const noEngine = Boolean(st && st.voice) && !st.voice?.edgeInstalled && !(st.voice?.custom && st.voice.custom.url)
  const [src, setSrc] = useState('')
  const b = draft.voice.breeze
  const miss = b.mode === 'local'
    ? (!String(b.url || '').trim() ? ['服务地址'] : [])
    : [!String(b.key || '').trim() && !b.keySet ? 'API Key' : '', !String(b.voiceId || '').trim() ? '音色 id' : ''].filter(Boolean)
  const localDown = b.mode === 'local' && !String(b.url || '').trim()

  return (
    <div className="ab-grid">
      {noEngine ? (
        <Empty
          icon="🔈"
          title="还没有可用的语音引擎"
          text="装一个语音组件（edge-tts，会建在插件自己的 Python 环境里），或者在下面填一个你自己的 HTTP 语音接口；装好后再打开开关。"
          action="安装语音组件"
          onAction={async () => { toast('正在安装，装完这里会自己变'); await post('/voice/install', {}); if (reload) reload() }}
        />
      ) : null}
      <Card title="说话（文字转语音）" right={f.sw('voice.enabled')} desc="回复里写了 <voice>…</voice> 的部分会变成 QQ 语音条；对方明确要语音时一定发语音；短回复也有一定概率整条变语音。">
        {voiceDirty ? <div className="ab-note">语音设置有没保存的改动：点「生成」试听会直接用这一页现在的设置；真正聊天要点底部「保存设置」后才生效。</div> : null}
        <div className="ab-mt-1 ab-mb-3">
          {f.choices('voice.engine', [
            { value: 'auto', label: '自动', desc: 'edge-tts 优先，不行用 macOS 自带语音' },
            { value: 'edge', label: '微软 edge-tts', desc: st.voice?.edgeInstalled ? '在线，音色自然（已装好）' : '在线，音色自然（还没装）' },
            { value: 'doubao', label: '火山豆包 TTS', desc: 'Seed-TTS 1.0/2.0，海量自然音色 + 复刻' },
            { value: 'fish', label: 'Fish Audio', desc: '多 Key 轮询冷却池与余额查询' },
            { value: 'cosyvoice', label: '本地 CosyVoice', desc: '自己部署的 CosyVoice 服务，可克隆音色' },
            { value: 'gptsovits', label: '本地 GPT-SoVITS', desc: 'GPT-SoVITS api_v2，用参考音频定音色' },
            { value: 'breeze', label: 'Breeze 语音', desc: 'BreezeBlue 云端或自建，填 Key + 音色 id' },
            { value: 'http', label: '其他 HTTP 接口', desc: '任意返回音频的地址' },
            { value: 'system', label: 'macOS 自带', desc: '离线可用，机械感重一些' },
          ])}
        </div>
        {draft.voice.engine === 'doubao' ? (
          <DoubaoSection
            draft={draft}
            setDraft={setDraft}
            toast={toast}
            onPreview={async (voiceType) => {
              setSrc('')
              const previewDraft = voiceType ? setPath(draft, 'voice.doubao.voiceType', voiceType) : draft
              const r = await post<VoiceTestResponse>('/voice/test', { text: txt, voice: previewDraft.voice })
              if (r.ok) setSrc('data:' + (r.mime || 'audio/mpeg') + ';base64,' + (r.data || ''))
              else toast(r.message)
            }}
          />
        ) : null}
        {draft.voice.engine === 'fish' ? <FishSection draft={draft} setDraft={setDraft} toast={toast} /> : null}
        {['auto', 'edge'].includes(draft.voice.engine) ? [
          !st.voice?.edgeInstalled ? <Row key="i" label="edge-tts" hint="装在插件自己的 Python 环境里，不影响系统"><Btn small={true} onClick={async () => { toast('正在安装，可能要一两分钟…'); const r = await post('/voice/install'); toast(r.message); reload?.() }}>安装 edge-tts</Btn></Row> : null,
          <Row key="v" label="音色">
            {f.select('voice.voice', [
              { value: 'zh-CN-XiaoyiNeural', label: '晓伊', desc: '活泼女声', group: '普通话' },
              { value: 'zh-CN-XiaoxiaoNeural', label: '晓晓', desc: '温柔女声', group: '普通话' },
              { value: 'zh-CN-YunxiNeural', label: '云希', desc: '少年男声', group: '普通话' },
              { value: 'zh-CN-liaoning-XiaobeiNeural', label: '晓北', desc: '东北女声', group: '方言' },
              { value: 'zh-CN-shaanxi-XiaoniNeural', label: '晓妮', desc: '陕西女声', group: '方言' },
              { value: 'zh-TW-HsiaoChenNeural', label: '曉臻', desc: '台湾女声', group: '方言' },
            ], { width: 220 })}
          </Row>,
          <Row key="r" label="语速">{f.select('voice.rate', [{ value: '-20%', label: '慢一点' }, { value: '-10%', label: '稍慢' }, { value: '+0%', label: '正常' }, { value: '+10%', label: '稍快' }, { value: '+20%', label: '快一点' }], { width: 140 })}</Row>,
          <Row key="p" label="音调" hint="拖动调整，±80Hz 为上限（实测再往上 edge-tts 会静默夹住）；只对 edge-tts 有效">
            <Range min={-80} max={80} step={10} value={pitchNum(draft.voice.pitch)} fmt={pitchLabel} onChange={(v) => setDraft(setPath(draft, 'voice.pitch', pitchText(v)))} />
          </Row>,
        ] : null}
        {draft.voice.engine === 'cosyvoice' ? [
          <Row key="u" label="服务地址" hint="CosyVoice 自带 runtime/python/fastapi/server.py">{f.text('voice.cosyvoice.url', { size: 'wide', placeholder: 'http://127.0.0.1:50000' })}</Row>,
          <Row key="m" label="模式">{f.select('voice.cosyvoice.mode', [{ value: 'sft', label: '预置音色（sft）' }, { value: 'instruct', label: '带语气指令（instruct）' }], { width: 220 })}</Row>,
          <Row key="s" label="音色 ID" hint="例如 中文女、中文男">{f.text('voice.cosyvoice.spkId')}</Row>,
          draft.voice.cosyvoice.mode === 'instruct' ? <Row key="i" label="语气指令" hint="例如：用甜美撒娇的语气说">{f.text('voice.cosyvoice.instruct', { size: 'wide' })}</Row> : null,
          <Row key="r" label="采样率" hint="CosyVoice 1 是 22050，CosyVoice 2 是 24000">{f.select('voice.cosyvoice.sampleRate', [{ value: 22050, label: '22050 Hz' }, { value: 24000, label: '24000 Hz' }], { width: 160 })}</Row>,
        ] : null}
        {draft.voice.engine === 'gptsovits' ? [
          <Row key="u" label="服务地址" hint="GPT-SoVITS 的 api_v2.py">{f.text('voice.gptsovits.url', { size: 'wide', placeholder: 'http://127.0.0.1:9880' })}</Row>,
          <Row key="a" label="参考音频路径" hint="服务那台电脑上的路径">{f.text('voice.gptsovits.refAudio', { size: 'wide' })}</Row>,
          <Row key="p" label="参考音频的文字">{f.text('voice.gptsovits.promptText', { size: 'wide' })}</Row>,
        ] : null}
        {draft.voice.engine === 'breeze' ? [
          miss.length ? (
            <div key="miss" className="ab-note warn ab-mb-2">
              {'还差：' + miss.join('、') + '。不填的话说话会退回 macOS 自带语音（照常发声，只是不是 Breeze 的音色）。'}
              {localDown ? '本地模式要先把 breeze_infer 跑起来，地址填它的 /v1 前缀（例如 http://127.0.0.1:7860）。' : ''}
            </div>
          ) : null,
          <Row key="mode" label="模式" hint="云端走 BreezeBlue 官方接口；本地走自己跑的 breeze_infer">
            <Select
              width={240}
              value={draft.voice.breeze?.mode || 'cloud'}
              options={[{ value: 'cloud', label: '云端（BreezeBlue）' }, { value: 'local', label: '本地自建（breeze_infer）' }]}
              onChange={(v) => {
                const cur = String(draft.voice.breeze?.url || '').trim()
                const defaults = ['', 'https://api.breeze.blue', 'http://127.0.0.1:7860']
                const url = defaults.includes(cur) ? (v === 'local' ? 'http://127.0.0.1:7860' : 'https://api.breeze.blue') : cur
                setDraft(setPath(setPath(draft, 'voice.breeze.mode', v), 'voice.breeze.url', url))
              }}
            />
          </Row>,
          <Row key="u" label="服务地址" hint="云端填 https://api.breeze.blue；自建就填自己的地址">{f.text('voice.breeze.url', { size: 'wide', placeholder: 'https://api.breeze.blue' })}</Row>,
          draft.voice.breeze?.mode === 'local' ? null : <Row key="k" label="API Key" hint="Breeze 控制台 → API Keys 生成，brz_ 开头；已保存就不回显">{f.secret('voice.breeze.key', { savedText: '已保存', fallback: 'brz_…', size: 'wide' })}</Row>,
          draft.voice.breeze?.mode === 'local' ? null : <Row key="v" label="音色 id" hint="云端只用这个 id（不发描述，音色最稳）；也可以点下面的「列出音色」直接挑">{f.text('voice.breeze.voiceId', { size: 'wide', placeholder: 'voc_…' })}</Row>,
          draft.voice.breeze?.mode === 'local' ? null : <BreezeVoices key="voices" b={draft.voice.breeze} draft={draft} setDraft={setDraft} />,
          <Row key="m" label="模型" hint="默认 breeze-tts-2">{f.text('voice.breeze.model', { placeholder: 'breeze-tts-2' })}</Row>,
          <Row key="l" label="语种">{f.text('voice.breeze.languageCode', { placeholder: 'zh' })}</Row>,
          draft.voice.breeze?.mode === 'local' ? <Row key="i" label="语气说明" hint="本地模式用：这段描述就是音色设计（voice design），不填就用模型默认声音">{f.text('voice.breeze.instructions', { size: 'wide', placeholder: '清亮柔软、略带奶气的普通话少女音' })}</Row> : null,
          draft.voice.breeze?.mode === 'local' ? <Row key="g" label="指令遵循强度" hint="本地模式的 cfg_scale，越大越贴着描述走（默认 4）">{f.range('voice.breeze.guidanceScale', 0, 10, 0.5, (v) => String(v || '4'))}</Row> : null,
          draft.voice.breeze?.mode === 'local' ? null : <Row key="em" label="账号邮箱" hint="填了才能自动领每日额度（免费额度约 250 句短话）">{f.text('voice.breeze.email', { size: 'wide', placeholder: 'you@example.com' })}</Row>,
          draft.voice.breeze?.mode === 'local' ? null : <Row key="pw" label="账号密码" hint="存在本机 config.json（和别的密钥一样，面板里不回显）；留空 = 用已保存的">{f.secret('voice.breeze.password', { savedText: '已保存', fallback: '不填就不自动领额度' })}</Row>,
          draft.voice.breeze?.mode === 'local' ? null : <Row key="ac" label="自动领每日额度" hint="每小时醒一次，一天最多领一次；失败只记日志">{f.sw('voice.breeze.autoClaim')}</Row>,
          draft.voice.breeze?.mode === 'local' ? null : <BreezeQuota key="quota" b={draft.voice.breeze} toast={toast} />,
        ] : null}
        {draft.voice.engine === 'http' ? [
          <Row key="u" label="接口地址" hint="GET：地址里带 {text}；POST：填接口地址就行">{f.text('voice.http.urlTemplate', { size: 'wide', placeholder: 'https://openspeech.bytedance.com/api/v1/tts' })}</Row>,
          <Row key="m" label="请求方式">{f.select('voice.http.method', [{ value: 'GET', label: 'GET' }, { value: 'POST', label: 'POST' }], { width: 140 })}</Row>,
          <Row key="h" label="请求头" hint="一行一个。多个头就多写几行">{f.area('voice.http.headers', { size: 'wide', rows: 2, placeholder: 'Authorization: Bearer;你的token' })}</Row>,
          String((draft.voice.http || {}).method || 'GET').toUpperCase() !== 'GET' ? (
            <Row key="b" label="请求体" hint="{text} 换成要念的话（自动转义），{reqid} 换成每次不同的随机串">
              {f.area('voice.http.body', { size: 'wide', rows: 6, placeholder: '{"app":{"appid":"你的appid","token":"随便填","cluster":"volcano_tts"},"user":{"uid":"kith"},"audio":{"voice_type":"zh_female_wanwanxiaohe_moon_bigtts","encoding":"mp3"},"request":{"reqid":"{reqid}","text":"{text}"}}' })}
            </Row>
          ) : null,
        ] : null}
        <Row label="短回复变语音的概率" hint="默认 10%；回复中存在非代码短气泡时可单条转语音，保留其余文字/表情">{f.percent('voice.autoChance')}</Row>
        <Row label="多短算短回复" hint="默认 65 字以内才可能自动转成短语音">{f.range('voice.autoMaxChars', 10, 200, 5, (v) => v + ' 字')}</Row>
        <Row label="表情和语音分开发" hint="语音条里的表情 / emoji 不念出来，语音发完再单独补一条文字发出去（没有表情就不补）；关掉 = 表情直接丢掉，不补发">{f.sw('voice.emojiSeparate')}</Row>
        <Row label="试听" hint="用这一页现在的设置试听（没保存也行；本地接口不会把这里顶掉）">
          <div className="ab-flex">
            <input className="ab-input" value={txt} onChange={(e) => setTxt(e.target.value)} />
            <Btn small={true} onClick={async () => {
              setSrc('')
              const r = await post<VoiceTestResponse>('/voice/test', { text: txt, voice: draft.voice })
              if (r.ok) setSrc('data:' + (r.mime || 'audio/mpeg') + ';base64,' + (r.data || ''))
              else toast(r.message)
            }}>生成</Btn>
          </div>
          {src ? <audio key={src} className="ab-audio-ctl" src={src} controls={true} autoPlay={true} /> : null}
        </Row>
      </Card>
      <VoiceSongModel draft={draft} setDraft={setDraft} />
    </div>
  )
}
