import React, { useState } from 'react'
import type { ApiResponse, KithConfig, DraftSetter } from '../types'
import { get, post } from '../lib/api'
import { usePolling } from '../lib/usePolling'
import { cx, setPath, type ToastFn } from '../lib/format'
import { Btn, Card, Row } from '../components/Primitives'
import { ModelPicker, useField } from '../components/FormKit'

interface AsrRuntimeStatus {
  enabled?: boolean
  provider?: string
  phase?: string
  message?: string
}

function AsrStatus({ toast }: { toast: ToastFn }) {
  const [s, setS] = useState<ApiResponse<AsrRuntimeStatus> | null>(null)
  const load = async (signal?: AbortSignal) => {
    const r = await get<AsrRuntimeStatus>('/voice/asr-status', { signal })
    if (!signal?.aborted && !r?.aborted) setS(r)
  }
  usePolling(load, 5000, [])
  const phaseKey = String(s?.phase || '')
  const active = Boolean(s?.enabled && s.provider)
  const downloading = ['preparing', 'downloading'].includes(phaseKey)
  const phaseMap: Record<string, string> = {
    ready: '已就绪',
    standby: '已就绪（休眠中）',
    idle: '还没下载模型',
    preparing: '正在下载模型…',
    downloading: '正在下载模型…',
    failed: '下载失败',
    error: '下载失败',
  }
  const phase = active ? (phaseMap[phaseKey] || s?.phase) : null
  return (
    <div className="ab-flex">
      <span className="ab-pill">
        <i className={cx('ab-dot', active && ['ready', 'standby'].includes(phaseKey) ? 'ok' : s ? 'warn' : '')} />
        {s === null ? '查询中…' : 'DSH 识别：' + (phase || s.message || '读取状态失败')}
      </span>
      {active && !['ready', 'standby'].includes(phaseKey) ? (
        <Btn small={true} disabled={downloading} onClick={async () => { const r = await post('/voice/asr-prepare'); toast(r.message); void load() }}>下载识别模型</Btn>
      ) : null}
      {active && ['ready', 'standby'].includes(phaseKey) ? (
        <Btn small={true} onClick={async () => { toast('正在测试…'); const r = await post<{ said?: string; heard?: string }>('/voice/asr-test', { text: '今天想吃白米饭' }); toast(r.ok ? '念的是「' + (r.said || '') + '」，听成了「' + (r.heard || '') + '」' : r.message) }}>测试一下</Btn>
      ) : null}
    </div>
  )
}

export function Asr({ draft, setDraft, toast }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  const f = useField(draft, setDraft)
  const a = draft.voice.asrApi
  const ph = (sf: string, oa: string, other: string) => (a.provider === 'siliconflow' ? sf : a.provider === 'openai' ? oa : other)
  return (
    <div className="ab-grid">
      <Card title="听语音（语音转文字）" right={f.sw('voice.asr')} desc="别人发来的语音会先转成文字再交给ta（群里没 @ 她的语音也会转，她能接上话）：QQ 自带转文字 → 云端识别（可选）→ DSH 自带识别，哪一层不行就试下一层。">
        <Row label="云端识别" hint="可选；不选就按 QQ → DSH 的顺序">
          {f.select('voice.asrApi.provider', [
            { value: '', label: '不用云端识别' },
            { value: 'siliconflow', label: '硅基流动' },
            { value: 'openai', label: 'OpenAI' },
            { value: 'custom', label: '自定义（OpenAI 兼容）' },
          ], { width: 220 })}
        </Row>
        {a.provider ? [
          <Row key="u" label="服务地址" hint="只填到 /v1，不要带 /audio/transcriptions；留空用预置地址">
            {f.text('voice.asrApi.baseUrl', { size: 'wide', placeholder: ph('https://api.siliconflow.cn/v1', 'https://api.openai.com/v1', 'http://127.0.0.1:8000/v1') })}
          </Row>,
          <Row key="m" label="模型" hint="留空用预置：硅基 FunAudioLLM/SenseVoiceSmall（免费），OpenAI whisper-1">
            <div className="ab-flex-1">
              {f.text('voice.asrApi.model', { size: 'wide', placeholder: ph('FunAudioLLM/SenseVoiceSmall', 'whisper-1', 'whisper-1') })}
              <ModelPicker kind="asr" keyFrom="asr" toast={toast} baseUrl={a.baseUrl || ph('https://api.siliconflow.cn/v1', 'https://api.openai.com/v1', '')} apiKey={a.apiKey} value={a.model} onPick={(m) => setDraft(setPath(draft, 'voice.asrApi.model', m))} />
            </div>
          </Row>,
          <Row key="k" label="API Key" hint="只存在本机，面板不回显；本地服务可留空。硅基的 Key 可以和「记忆」页的向量 Key 是同一个">{f.secret('voice.asrApi.apiKey')}</Row>,
          <Row key="l" label="语言" hint="可留空；只对支持 language 的模型有效">{f.text('voice.asrApi.language', { placeholder: 'zh' })}</Row>,
          <Row key="p" label="先用谁" hint="QQ 自带一般 1~2 秒；硅基 SenseVoice 实测约 14 秒，建议先 QQ">
            {f.select('voice.asrApi.prefer', [{ value: 'qq', label: '先 QQ 自带（推荐）' }, { value: 'cloud', label: '先云端识别' }], { width: 220 })}
          </Row>,
          <Row key="t" label="测试" hint="先用 macOS 自带语音念一句，再交给云端识别；用这一页现在的设置，没保存也行">
            <Btn small={true} onClick={async () => {
              toast('正在念一句再识别，可能要十几秒…')
              const r = await post<{ said?: string; heard?: string; ms?: number }>('/voice/asr-provider-test', { text: '今天天气不错', voice: draft.voice })
              toast(r.ok ? '念的是「' + (r.said || '') + '」，听成了「' + (r.heard || '') + '」（' + (r.ms ?? 0) + ' 毫秒）' : r.message)
            }}>测试云端识别</Btn>
          </Row>,
        ] : null}
        <AsrStatus toast={toast} />
      </Card>
    </div>
  )
}
