import React, { useEffect, useState } from 'react'
import { errMsg } from '../types'
import type {
  ApiResponse, KithConfig, DraftSetter, FfmpegStatusResponse, LocalScriptItem, LocalStatusResponse,
} from '../types'
import { clipboard, get, post } from '../lib/api'
import { cx, type ToastFn } from '../lib/format'
import { Btn, Card, Row } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { notify, useField } from '../components/FormKit'

const SOURCE_LABELS: Record<string, string> = {
  config: '配置路径',
  managed: '托管目录（~/Kith/bin）',
  path: '系统 PATH',
  homebrew: 'Homebrew',
  'usr-local': '/usr/local',
  missing: '未找到',
}

function ManagedFfmpegCard({ draft, setDraft, toast }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  const f = useField(draft, setDraft)
  const [ff, setFf] = useState<FfmpegStatusResponse | null>(null)
  const [installing, setInstalling] = useState(false)
  const load = () => get<FfmpegStatusResponse>('/local/ffmpeg/status').then((r) => {
    if (r && r.ok !== false) setFf(r)
  }).catch(() => {})
  useEffect(() => { void load() }, [draft.local?.ffmpegPath])
  const install = async () => {
    setInstalling(true)
    try {
      const r = await post<{ status?: FfmpegStatusResponse }>('/local/ffmpeg/install', {})
      notify(toast, r)
      if (r.status) setFf(r.status)
      else await load()
    } catch (e: unknown) {
      toast(errMsg(e), 'err')
    } finally {
      setInstalling(false)
    }
  }
  return (
    <Card
      section="local-ffmpeg"
      title="FFmpeg 工具管理（Apple Silicon macOS）"
      desc="视频抽帧理解、音轨转码、表情包缩放与翻唱混音共用，按「配置 → ~/Kith/bin/ffmpeg → PATH → Homebrew」顺序自动探测。"
      right={<span className={cx('ab-badge', ff?.found ? 'on' : '')}>{ff?.found ? '已就绪' : '缺失'}</span>}
    >
      <Row label="探测状态">
        <div className="ab-flex">
          <span className={cx('ab-small', ff?.found ? 'ab-ok-text' : 'ab-muted')}>
            {ff ? `${SOURCE_LABELS[ff.source || 'missing'] || ff.source}${ff.path ? ` · ${ff.path}` : ''}` : '正在探测…'}
          </span>
          <Btn
            small={true}
            kind={ff?.found ? undefined : 'primary'}
            disabled={installing || ff?.supported === false}
            onClick={install}
          >
            {installing ? '校验安装中…' : ff?.source === 'managed' ? '检查与修复' : '一键安装（SHA256 校验）'}
          </Btn>
        </div>
      </Row>
      <Row label="ffmpeg 路径" hint="留空时优先使用托管目录 ~/Kith/bin/ffmpeg 与系统探测">{f.text('local.ffmpegPath', { placeholder: '/opt/homebrew/bin/ffmpeg' })}</Row>
    </Card>
  )
}

export function LocalApi({ draft, setDraft, toast, slot }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn; slot?: string }) {
  const f = useField(draft, setDraft)
  const [st, setSt] = useState<ApiResponse<LocalStatusResponse> | null>(null)
  const [busy, setBusy] = useState('')
  const [img, setImg] = useState('')
  const [loadErr, setLoadErr] = useState('')
  const load = () => get<LocalStatusResponse>('/local/status').then((r) => {
    if (r && r.ok !== false) { setSt(r); setLoadErr('') } else { setSt(null); setLoadErr(r?.message || '读不到本地接口状态') }
  }).catch((e: unknown) => setLoadErr('连不上插件：' + errMsg(e)))
  useEffect(() => { void load() }, [])
  const act = async (path: string, target: string, label: string) => {
    setBusy(target + label)
    try {
      const r = await post<{ image?: string }>(path, { slot: target })
      notify(toast, r)
      if (r.image) setImg(r.image)
      await load()
    } catch (error: unknown) { toast(errMsg(error), 'err') } finally { setBusy('') }
  }
  if (loadErr) return <div className="ab-grid"><ErrorBlock title="读不到本地接口状态" message={loadErr} hint="脚本放在数据目录 local/，改完即生效。" onRetry={load} /></div>
  const items: LocalScriptItem[] = st ? (st.list || []).filter((x) => !slot || x.slot === slot) : []
  return (
    <div className="ab-grid">
      {slot === 'video' ? <Card title="本地视频脚本" desc="生成视频需要可用的本机服务和接入脚本。" /> : slot ? null : (
        <>
          <ManagedFfmpegCard draft={draft} setDraft={setDraft} toast={toast} />
          <Card section="local-interface" title="本地接口" desc="想用自己电脑上的模型或服务（GPT-SoVITS 语音、SD WebUI / ComfyUI 画图、自己训练的 so-vits-svc 音色、本地语音识别……）？在这里生成一个脚本模板，照注释改，或者点「复制给 DSH」粘给 DSH，让它帮你改。脚本放在插件数据目录的 local 文件夹里，插件升级不会覆盖；改完保存就生效，不用重启。每一项要打开开关才会用，出错时语音和识别会自动退回内置方式。">
            <div className="ab-flex">
              <code className="ab-small ab-code-path">{st ? st.dir : '…'}</code>
              <Btn small={true} onClick={() => post('/local/open').then((r) => toast(r.message))}>打开文件夹</Btn>
            </div>
          </Card>
        </>
      )}
      {!st ? <Skeleton kind="row" rows={3} label="正在读本地接口" />
        : items.length === 0 ? <Empty icon="🧰" title="还没有本地脚本" text="语音、生图、翻唱换声、语音识别都能换成自己电脑上的模型：在这一页生成带示例的脚本，放进数据目录 local/ 后立刻生效。" />
        : items.map((x) => (
          <Card key={x.slot} title={x.title + '（' + x.file + '）'} right={f.sw('local.' + x.slot)}>
            <div className="ab-flex ab-mb-2">
              <span className={cx('ab-small', x.active ? 'ab-ok-text' : 'ab-muted')}>
                {x.active ? '● 正在由本地脚本接管' : !x.exists ? '还没有这个脚本' : x.exists && !x.approved ? '脚本还没确认（不会执行）' : !x.enabled ? '脚本已经有了，开关没开（用内置方式）' : '用内置方式'}
              </span>
              {x.last ? <span className={cx('ab-small', x.last.ok ? 'ab-ok-text' : 'ab-err-text')}>{' · 上次' + (x.last.ok ? '成功，' + (x.last.message || '') : '出错：' + (x.last.message || ''))}</span> : null}
            </div>
            <div className="ab-flex">
              {x.exists
                ? (x.approved ? null : <Btn small={true} kind="primary" disabled={!!busy} onClick={() => act('/local/trust', x.slot, 't')}>确认这个脚本</Btn>)
                : <Btn small={true} kind="primary" disabled={!!busy} onClick={() => act('/local/template', x.slot, 't')}>生成模板</Btn>}
              <Btn small={true} onClick={() => { void clipboard(x.prompt || '').then(() => toast('修改提示词复制好了，粘给 DSH，再把【】里那句换成你的情况', 'ok'), () => toast('复制失败，手动选中复制吧', 'err')) }}>复制给 DSH</Btn>
              {x.exists && (x.slot === 'tts' || x.slot === 'image') ? (
                <Btn small={true} disabled={!!busy} onClick={() => act('/local/test', x.slot, 'x')}>{busy === x.slot + 'x' ? '正在试…' : '试一下'}</Btn>
              ) : null}
            </div>
            {x.slot === 'video' ? <Row label="最多等多久" hint="生视频很慢，超过这个时间算失败">{f.num('local.videoTimeoutMin', { min: 1 })}<span className="ab-muted">分钟</span></Row> : null}
            {x.slot === 'image' && img ? <img className="ab-img-preview ab-mt-3" src={'data:image/png;base64,' + img} alt="本地生图脚本测试" /> : null}
          </Card>
        ))}
    </div>
  )
}
