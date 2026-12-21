import React, { useEffect, useState } from 'react'
import { errMsg } from '../types'
import type { KithConfig, DraftSetter, FfmpegStatusResponse } from '../types'
import { get, post } from '../lib/api'
import { cx, type ToastFn } from '../lib/format'
import { Btn, Card, Row } from '../components/Primitives'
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
  useEffect(() => {
    let alive = true
    void get<FfmpegStatusResponse>('/local/ffmpeg/status').then((r) => {
      if (alive && r && r.ok !== false) setFf(r)
    }).catch(() => {})
    return () => { alive = false }
  }, [draft.local?.ffmpegPath])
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

export function LocalApi({ draft, setDraft, toast }: { draft: KithConfig; setDraft: DraftSetter; toast: ToastFn }) {
  return (
    <div className="ab-grid">
      <ManagedFfmpegCard draft={draft} setDraft={setDraft} toast={toast} />
    </div>
  )
}
