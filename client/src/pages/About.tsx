import React, { useEffect, useState } from 'react'
import type { KithConfig, DraftSetter, PanelState, UpdateCheckResult } from '../types'
import { Btn, Card, Row, Seg } from '../components/Primitives'
import { PROJECT_REPO, UPSTREAM_REPO, errMsg, post } from '../lib/api'
import { setPath, type ToastFn } from '../lib/format'

export function About({ st, draft, setDraft, toast, updateInfo, onUpdateInfo, reload }: {
  st: PanelState
  draft?: KithConfig
  setDraft?: DraftSetter
  toast?: ToastFn
  updateInfo?: UpdateCheckResult | null
  onUpdateInfo?: (next: UpdateCheckResult | null) => void
  reload?: (signal?: AbortSignal) => Promise<void>
}) {
  const savedMirror = st?.config?.update?.mirror
  const activeMirror = draft?.update?.mirror || savedMirror || { mode: 'direct', customUrl: '' }
  const [mirrorLocal, setMirrorLocal] = useState(activeMirror)
  const [checking, setChecking] = useState(false)
  const [applying, setApplying] = useState(false)
  const [checkRes, setCheckRes] = useState<UpdateCheckResult | null>(null)
  useEffect(() => { setCheckRes(null) }, [st.version])
  const rawDisplay = checkRes ?? updateInfo ?? null
  const displayRes = rawDisplay && (!rawDisplay.currentVersion || rawDisplay.currentVersion === st.version) ? rawDisplay : null
  const currentMirror = setDraft && draft ? (draft.update?.mirror || { mode: 'direct', customUrl: '' }) : mirrorLocal
  const updateMirror = (patch: { mode?: string; customUrl?: string }) => {
    const next = { mode: currentMirror.mode || 'direct', customUrl: currentMirror.customUrl || '', ...patch }
    setMirrorLocal(next)
    if (setDraft && draft) setDraft(setPath(draft, 'update.mirror', next))
  }
  const runCheck = async () => {
    setChecking(true)
    try {
      const r = await post<UpdateCheckResult>('/update/check', { mirror: currentMirror })
      setCheckRes(r)
      onUpdateInfo?.(r)
      if (r.ok === false && r.message) toast?.(r.message, 'err')
    } catch (e: unknown) {
      const msg = errMsg(e)
      setCheckRes({ ok: false, message: msg })
      toast?.(msg, 'err')
    } finally {
      setChecking(false)
    }
  }
  const runApply = async () => {
    setApplying(true)
    try {
      const r = await post<UpdateCheckResult>('/update/apply', { mirror: currentMirror })
      setCheckRes(r)
      if (r.ok && r.updated) {
        onUpdateInfo?.(null)
        void reload?.()
      }
      toast?.(r.message || (r.ok ? '更新完成' : '未能更新'), r.ok ? 'ok' : 'err')
    } catch (e: unknown) {
      const msg = errMsg(e)
      setCheckRes({ ok: false, message: msg })
      toast?.(msg, 'err')
    } finally {
      setApplying(false)
    }
  }
  const link = (label: string, href: string, button = false) => (
    <a href={href} className={button ? 'ab-link-btn' : undefined} target="_blank" rel="noreferrer">{label}</a>
  )
  const entry = (title: string, ...content: React.ReactNode[]) => (
    <div key={title}><dt>{title}</dt><dd>{content}</dd></div>
  )
  return (
    <div className="ab-grid">
      <Card className="ab-about-project" title="Kith for macOS" desc={'v' + st.version + ' · 面板 API v' + (st.apiVersion || '?')}>
        {st.pendingRestart ? (
          <div className="ab-note ab-mb-3" style={{ borderColor: 'var(--ab-sea)', fontWeight: 600 }}>
            {'已通过 '}<b>{st.pendingRestart.usedSource}</b>{' 更新至 '}<b>{'v' + st.pendingRestart.toVersion}</b>{'，请彻底退出（⌘ + Q）并重新打开 DeepSeek Harness 以生效。'}
          </div>
        ) : null}
        <p>由 Geng-zy 维护的 DeepSeek Harness 多平台 AI 伙伴插件。心智核心管理大肥鱼的记忆、情绪与关系，支持 QQ、Telegram、飞书、钉钉、企业微信、微信等多渠道接入，并可在 Apple Silicon Mac 上部署本地念头、语音与生图/生视频模型。</p>
        <div className="ab-note">支持在此通过 GitHub Release 或加速镜像检查与安装更新；若当前以软链接（link）或 Git 仓库方式安装，会自动保护原目录不覆盖。也可继续在 DSH 插件管理器中更新。</div>
        <div className="ab-about-links">
          {link('项目仓库', PROJECT_REPO, true)}
          {link('用户手册', PROJECT_REPO + '/blob/main/docs/USER-MANUAL.md', true)}
          {link('发布记录', PROJECT_REPO + '/releases', true)}
          {link('提交改动', PROJECT_REPO + '/pulls', true)}
        </div>
      </Card>
      <Card
        fold="about-update"
        title="检查更新与 GitHub 镜像"
        desc="为国内网络环境提供 gh-proxy / ghfast / 自定义 HTTPS 镜像加速，镜像不可用时自动回退 GitHub 直连。"
      >
        <Row label="下载源 / 镜像" hint="选择加速代理或保持 GitHub 直连">
          <Seg
            value={currentMirror.mode || 'direct'}
            onChange={(v) => updateMirror({ mode: v })}
            options={[
              { value: 'direct', label: '直连 GitHub' },
              { value: 'gh-proxy', label: 'gh-proxy' },
              { value: 'ghfast', label: 'ghfast' },
              { value: 'custom', label: '自定义' },
            ]}
          />
        </Row>
        {currentMirror.mode === 'custom' ? (
          <Row label="自定义镜像前缀" hint="必须以 https:// 开头，例如 https://mirror.example.com/">
            <input
              className="ab-input wide"
              value={currentMirror.customUrl || ''}
              placeholder="https://mirror.example.com/"
              onChange={(e) => updateMirror({ customUrl: e.target.value })}
            />
          </Row>
        ) : null}
        <div className="ab-flex ab-mt-3">
          <Btn small={true} disabled={checking || applying} onClick={runCheck}>
            {checking ? '正在检查…' : '检查新版本'}
          </Btn>
          <Btn small={true} kind="primary" disabled={checking || applying || displayRes?.hasUpdate === false} onClick={runApply}>
            {applying ? '正在更新…' : '一键更新'}
          </Btn>
          {displayRes?.releaseUrl ? (
            <a href={displayRes.releaseUrl} className="ab-link-btn" target="_blank" rel="noreferrer">查看 Release</a>
          ) : null}
        </div>
        {displayRes?.updated && displayRes.needsRestart ? (
          <div className="ab-note ab-mt-3" style={{ borderColor: 'var(--ab-sea)', fontWeight: 600 }}>
            {'已更新至 v' + (displayRes.updatedVersion || displayRes.latestVersion || '') + '，请重启 DeepSeek Harness 生效。'}
          </div>
        ) : null}
        {displayRes ? (
          <div className={displayRes.ok === false && !displayRes.preservedLink ? 'ab-note warn ab-mt-3' : 'ab-note ab-mt-3'}>
            {displayRes.message
              || (displayRes.hasUpdate
                ? `发现新版本 v${displayRes.latestVersion}（当前 v${displayRes.currentVersion}，安装方式：${displayRes.installKind || 'unknown'}）`
                : `当前已是最新版本 v${displayRes.currentVersion || st.version}`)}
          </div>
        ) : null}
        {(displayRes?.releaseNotes || displayRes?.notes) ? (
          <pre className="ab-mt-3" style={{ maxHeight: 180, overflow: 'auto', padding: 10, borderRadius: 8, background: 'var(--ab-card-2)', border: '1px solid var(--ab-line-2)', fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {displayRes.releaseNotes || displayRes.notes}
          </pre>
        ) : null}
        {displayRes?.cliUpgradeCmd && (displayRes.ok === false || displayRes.preservedLink) ? (
          <div className="ab-mt-3" style={{ padding: 10, borderRadius: 8, background: 'var(--ab-card-2)', border: '1px solid var(--ab-line-2)' }}>
            <div style={{ fontSize: 12, marginBottom: 6, color: 'var(--ab-sub)' }}>终端升级命令（退出 DSH Desktop 后执行）：</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <code style={{ flex: 1, fontSize: 11.5, wordBreak: 'break-all' }}>{displayRes.cliUpgradeCmd}</code>
              <Btn small={true} onClick={() => {
                navigator.clipboard?.writeText(displayRes.cliUpgradeCmd || '').then(() => toast?.('已复制升级命令', 'ok')).catch(() => toast?.('复制失败，请手动复制', 'err'))
              }}>复制</Btn>
            </div>
          </div>
        ) : null}
      </Card>
      <Card title="来源与许可">
        <dl className="ab-about-origin">
          {entry('上游项目', link('aureth-labs/dsh-aurabot-qq', UPSTREAM_REPO), ' · ', link('上游贡献者', UPSTREAM_REPO + '/graphs/contributors'))}
          {entry('许可证', link('MIT（插件代码）', PROJECT_REPO + '/blob/main/LICENSE'), ' · ', link('素材和第三方署名', PROJECT_REPO + '/blob/main/THIRD-PARTY-NOTICES.md'))}
        </dl>
      </Card>
    </div>
  )
}
