import React, { useEffect, useState } from 'react'
import { errMsg, get, post } from '../lib/api'
import { cx, setPath, timeAgo, type ToastFn } from '../lib/format'
import type {
  KithConfig, DraftSetter, VideoStatusResponse, VideoUnderstandStatusResponse,
} from '../types'
import { Btn, Card, Row, Seg } from '../components/Primitives'
import { notify, useField } from '../components/FormKit'

const PROVIDER_OPTS = [
  { value: 'minimax', label: 'MiniMax 海螺' },
  { value: 'custom', label: '自定义 HTTP' },
]

const RESOLUTION_OPTS = [
  { value: '1080P', label: '1080P 高清' },
  { value: '768P', label: '768P 标准' },
]

const DURATION_OPTS = [
  { value: 6, label: '6 秒' },
  { value: 10, label: '10 秒' },
]

const METHOD_OPTS = [
  { value: 'POST', label: 'POST' },
  { value: 'GET', label: 'GET' },
]

export function Video({ draft, setDraft, toast }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  const f = useField(draft, setDraft)
  const [st, setSt] = useState<VideoStatusResponse | null>(null)
  const [vu, setVu] = useState<VideoUnderstandStatusResponse | null>(null)
  const [busy, setBusy] = useState('')
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)

  const load = () => {
    void get<VideoStatusResponse>('/video/status').then((r) => {
      if (r && r.ok !== false) setSt(r)
    }).catch(() => {})
    void get<VideoUnderstandStatusResponse>('/video/understand/status').then((r) => {
      if (r && r.ok !== false) setVu(r)
    }).catch(() => {})
  }

  useEffect(() => { load() }, [])

  const provider = String(draft.video?.provider || 'minimax') === 'custom' ? 'custom' : 'minimax'
  const pending = Array.isArray(st?.pending) ? st.pending : []

  const runTest = async () => {
    setBusy('test')
    setTestResult(null)
    try {
      const r = await post('/video/test', { video: draft.video })
      setTestResult({ ok: Boolean(r.ok), message: String(r.message || (r.ok ? '连通测试通过' : '连通检查未通过')) })
      notify(toast, r, '连通测试通过')
    } catch (e: unknown) {
      const msg = errMsg(e)
      setTestResult({ ok: false, message: msg })
      toast(msg, 'err')
    } finally {
      setBusy('')
    }
  }

  const handleConfirm = async (id: string, action: 'confirm' | 'cancel') => {
    setBusy(id + action)
    try {
      const r = await post('/video/confirm', { id, action })
      notify(toast, r)
      load()
    } catch (e: unknown) {
      toast(errMsg(e), 'err')
    } finally {
      setBusy('')
    }
  }

  const clearUnderstandCache = async () => {
    setBusy('clear-vu')
    try {
      const r = await post('/video/understand/cache/clear', {})
      notify(toast, r)
      load()
    } catch (e: unknown) {
      toast(errMsg(e), 'err')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="ab-grid">
      <Card
        section="video-backend"
        title="生视频后端"
        desc="支持 MiniMax Hailuo 官方接口与通用异步 HTTP 轮询后端。统一提供跨平台工具 generate_video 与兼容别名 qq_generate_video。"
        right={
          <span className={cx('ab-badge', st?.active ? 'on' : '')}>
            {st?.running ? '正在生成' : st?.active ? '已就绪' : '未就绪'}
          </span>
        }
      >
        <Row label="生成方式" hint="远程接口默认先在聊天里让对方回复「确认」再发起计费生成">
          <Seg
            value={provider}
            options={PROVIDER_OPTS}
            onChange={(val) => setDraft(setPath(draft, 'video.provider', String(val)))}
          />
        </Row>

        {provider === 'minimax' ? (
          <>
            <Row label="API 地址" hint="海外默认 https://api.minimax.io，国内可用 https://api.minimaxi.com">
              {f.text('video.minimax.baseUrl', { placeholder: 'https://api.minimax.io' })}
            </Row>
            <Row label="API Key" hint="仅用于服务端 Bearer 鉴权，面板不回显原文">
              {f.secret('video.minimax.apiKey')}
            </Row>
            <Row label="模型" hint="推荐 MiniMax-Hailuo-2.3 或 Hailuo-2.3-Fast">
              {f.text('video.minimax.model', { placeholder: 'MiniMax-Hailuo-2.3' })}
            </Row>
            <Row label="默认时长与清晰度">
              <div className="ab-flex">
                <Seg
                  value={Number(draft.video?.minimax?.duration) === 10 ? 10 : 6}
                  options={DURATION_OPTS}
                  onChange={(val) => setDraft(setPath(draft, 'video.minimax.duration', Number(val)))}
                />
                <Seg
                  value={draft.video?.minimax?.resolution === '768P' ? '768P' : '1080P'}
                  options={RESOLUTION_OPTS}
                  onChange={(val) => setDraft(setPath(draft, 'video.minimax.resolution', String(val)))}
                />
              </div>
            </Row>
          </>
        ) : null}

        {provider === 'custom' ? (
          <>
            <Row label="创建任务 URL" hint="只允许公网 HTTP/HTTPS；支持 {prompt}、{seconds}、{reqid}">
              {f.text('video.custom.createUrl', { placeholder: 'https://api.example.com/v1/videos' })}
            </Row>
            <Row label="请求方式与 API Key">
              <div className="ab-flex">
                <Seg
                  value={draft.video?.custom?.createMethod === 'GET' ? 'GET' : 'POST'}
                  options={METHOD_OPTS}
                  onChange={(val) => setDraft(setPath(draft, 'video.custom.createMethod', String(val)))}
                />
                {f.secret('video.custom.apiKey')}
              </div>
            </Row>
            <Row label="创建请求头" hint="一行一个 Header；可用 {{apiKey}} 占位符">
              {f.area('video.custom.createHeaders', { rows: 2, placeholder: 'Authorization: Bearer {{apiKey}}' })}
            </Row>
            <Row label="创建请求体" hint="JSON 模板；{prompt} 会自动转义">
              {f.area('video.custom.createBody', { rows: 3, placeholder: '{"prompt":{prompt},"seconds":{seconds}}' })}
            </Row>
            <Row label="轮询 URL" hint="支持 {taskId}；与 taskIdPath、videoUrlPath 配合完成异步轮询">
              {f.text('video.custom.pollUrl', { placeholder: 'https://api.example.com/v1/videos/{taskId}' })}
            </Row>
            <Row label="JSON 取值路径" hint="taskId / status / videoUrl（点分路径）">
              <div className="ab-flex">
                {f.text('video.custom.taskIdPath', { size: 'sm', placeholder: 'task_id' })}
                {f.text('video.custom.statusPath', { size: 'sm', placeholder: 'status' })}
                {f.text('video.custom.videoUrlPath', { size: 'sm', placeholder: 'video_url' })}
              </div>
            </Row>
            <details className="ab-param-details ab-mt-2">
              <summary>轮询与状态判定高级参数</summary>
              <div className="ab-grid ab-mt-2">
                <Row label="轮询请求头" hint="留空则沿用创建请求头；支持 {{apiKey}} 占位符">
                  {f.area('video.custom.pollHeaders', { rows: 2, placeholder: 'Authorization: Bearer {{apiKey}}' })}
                </Row>
                <Row label="成功/失败状态值" hint="逗号分隔的状态匹配词（不区分大小写）">
                  <div className="ab-flex">
                    {f.text('video.custom.successValues', { placeholder: 'Success,success,completed,succeeded,done' })}
                    {f.text('video.custom.failValues', { placeholder: 'Fail,fail,failed,error,cancelled' })}
                  </div>
                </Row>
                <Row label="轮询间隔与超时（毫秒）" hint="起始退避间隔 500–30000 ms；最长等待 10000–1800000 ms">
                  <div className="ab-flex">
                    {f.num('video.custom.pollIntervalMs', { min: 500, max: 30000, step: 500 })}
                    {f.num('video.custom.maxPollMs', { min: 10000, max: 1800000, step: 10000 })}
                  </div>
                </Row>
              </div>
            </details>
          </>
        ) : null}

        <Row label="生成前确认门控" hint="开启后在聊天触发远程计费后端生成前需明确回复「确认」或在此放行，防止误扣费">
          {f.sw('video.confirmBeforeGenerate')}
        </Row>
        <Row label="自动提示词扩写" hint="用模型把简短想法润色成带镜头语言的分镜描述，失败自动退回原句">
          {f.sw('video.expandPrompt')}
        </Row>
        <Row label="生成后 4 帧自检" hint="调用可复用视频理解模块抽取 4 个时间点，交给 VLM 检查画面质量">
          {f.sw('video.selfCheck')}
        </Row>

        <Row label="连通性校验">
          <Btn small={true} kind="primary" disabled={Boolean(busy)} onClick={runTest}>
            {busy === 'test' ? '正在检查…' : '测试连通性'}
          </Btn>
          {testResult ? (
            <span role="status" aria-live="polite" className={cx('ab-small', testResult.ok ? 'ab-ok-text' : 'ab-err-text')}>
              {testResult.message}
            </span>
          ) : null}
        </Row>
      </Card>

      {pending.length > 0 ? (
        <Card id="video-confirm-queue" title="待确认的生成请求" desc="以下请求等待发起方回复「确认」或由面板放行，5 分钟未答将自动作废。">
          {pending.map((item) => (
            <Row key={item.id} label={`${item.provider} · ${item.chatId}`} hint={`单号 ${item.id} · ${item.prompt}`}>
              <div className="ab-flex">
                <Btn small={true} kind="primary" disabled={Boolean(busy)} onClick={() => handleConfirm(item.id, 'confirm')}>确认生成</Btn>
                <Btn small={true} kind="ghost" disabled={Boolean(busy)} onClick={() => handleConfirm(item.id, 'cancel')}>取消</Btn>
              </div>
            </Row>
          ))}
        </Card>
      ) : null}

      <Card section="video-understand" title="视频理解管线与缓存" desc="三级渐进分析（字幕直读 → 音轨 ASR → FFmpeg 抽帧 VLM），内置内容哈希缓存与体积/时长限制。">
        <Row label="抽帧与理解能力">
          <span className={cx('ab-small', vu?.ffmpegReady ? 'ab-ok-text' : 'ab-muted')}>
            {vu?.ffmpegReady ? '● ffmpeg 已就绪，可解析音轨与抽取关键帧' : '未检测到 ffmpeg（仅支持外挂字幕）'}
          </span>
        </Row>
        <Row label="哈希缓存条目">
          <div className="ab-flex">
            <span className="ab-small">{`${vu?.entries ?? 0} / ${vu?.maxEntries ?? 64} 条`}</span>
            <Btn small={true} disabled={Boolean(busy)} onClick={clearUnderstandCache}>清空缓存</Btn>
          </div>
        </Row>
        {st?.lastJob ? (
          <Row label="最近一次任务" hint={`${st.lastJob.provider} · ${timeAgo(st.lastJob.at)}`}>
            <span className={cx('ab-small', st.lastJob.ok ? 'ab-ok-text' : 'ab-err-text')}>
              {st.lastJob.ok
                ? `生成成功${st.lastJob.selfCheck?.summary ? ' · 自检：' + st.lastJob.selfCheck.summary : ''}`
                : `失败：${st.lastJob.error || '未知原因'}`}
            </span>
          </Row>
        ) : null}
      </Card>
    </div>
  )
}
