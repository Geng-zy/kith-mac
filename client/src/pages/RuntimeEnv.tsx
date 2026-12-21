import React, { useEffect, useRef, useState } from 'react'
import {
  errMsg,
  type ApiResponse,
  type RuntimeCacheClearResponse,
  type RuntimeOverviewResponse,
  type RuntimeUninstallResponse,
  type RuntimeVenvItem,
} from '../types'
import { get, post, postRuntime } from '../lib/api'
import { cx, timeAgo, type ToastFn } from '../lib/format'
import {
  binarySourceLabel,
  formatDiskBytes,
  summarizePackages,
  totalCacheBytes,
  venvStatusMeta,
} from '../lib/runtimeEnv'
import { Btn, Card, ConfirmInline } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { navIcon } from '../lib/navData'

export function RuntimeEnv({ toast }: { toast: ToastFn }) {
  const [data, setData] = useState<ApiResponse<RuntimeOverviewResponse> | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [acting, setActing] = useState('')

  const mountedRef = useRef(true)
  const hasDataRef = useRef(false)
  const loadSeqRef = useRef(0)
  const loadCtrlRef = useRef<AbortController | null>(null)

  const load = async (refresh = false) => {
    loadCtrlRef.current?.abort()
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    loadCtrlRef.current = controller
    const seq = ++loadSeqRef.current
    if (refresh && mountedRef.current) setRefreshing(true)
    try {
      const res = await get<RuntimeOverviewResponse>(
        refresh ? '/runtime/overview?refresh=1' : '/runtime/overview',
        { signal: controller?.signal },
      )
      if (!mountedRef.current || controller?.signal.aborted || res?.aborted || seq !== loadSeqRef.current) return
      if (res.ok === false || !res.sharedBase) {
        const msg = res.message || res.error || '读取运行环境状态失败'
        if (hasDataRef.current) toast(msg, 'err')
        else setLoadErr(msg)
        return
      }
      hasDataRef.current = true
      setData(res)
      setLoadErr('')
    } catch (error: unknown) {
      if (!mountedRef.current || controller?.signal.aborted || seq !== loadSeqRef.current) return
      const msg = '连不上插件：' + errMsg(error)
      if (hasDataRef.current) toast(msg, 'err')
      else setLoadErr(msg)
    } finally {
      if (mountedRef.current && refresh && seq === loadSeqRef.current) setRefreshing(false)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    void load(false)
    return () => {
      mountedRef.current = false
      loadCtrlRef.current?.abort()
    }
  }, [])

  const onInstallFfmpeg = async (repairRoute: string) => {
    if (acting) return
    setActing('ffmpeg')
    try {
      const res = await post(repairRoute || '/local/ffmpeg/install', {})
      if (!mountedRef.current) return
      const ok = res.ok !== false
      toast(res.message || res.error || (ok ? 'FFmpeg 已就绪' : 'FFmpeg 安装失败'), ok ? 'ok' : 'err')
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('FFmpeg 安装失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onRepairVenv = async (v: RuntimeVenvItem) => {
    if (acting) return
    setActing(`repair:${v.id}`)
    try {
      const res = await post(v.repairRoute, {})
      if (!mountedRef.current) return
      const ok = res.ok !== false
      toast(
        res.message || res.error || (ok ? `已触发「${v.label}」检查与修复` : `触发「${v.label}」修复失败`),
        ok ? 'ok' : 'err',
      )
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast(`触发「${v.label}」修复失败：` + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onUninstallVenv = async (v: RuntimeVenvItem) => {
    if (acting) return
    setActing(`uninstall:${v.id}`)
    try {
      const res = await postRuntime<RuntimeUninstallResponse>('/runtime/env/uninstall', {
        id: v.id,
        confirm: true,
      })
      if (!mountedRef.current) return
      if (res.ok) {
        const freed = res.freedBytes ? `，已释放 ${formatDiskBytes(res.freedBytes)}` : ''
        toast(`${res.message || `已卸载 ${v.label}`}${freed}`, 'ok')
      } else {
        toast(res.message || res.error || `卸载 ${v.label} 失败`, 'err')
      }
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast(`卸载 ${v.label} 失败：` + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onClearCache = async (target: string, label: string) => {
    if (acting) return
    setActing(`cache:${target}`)
    try {
      const res = await postRuntime<RuntimeCacheClearResponse>('/runtime/cache/clear', { target })
      if (!mountedRef.current) return
      if (res.ok) {
        const freed = res.freedBytes > 0 ? `，已释放 ${formatDiskBytes(res.freedBytes)}` : '（当前无需清理）'
        toast(`${label}清理完成${freed}`, 'ok')
      } else {
        toast(res.message || res.error || `清理${label}失败`, 'err')
      }
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast(`清理${label}失败：` + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  if (loadErr && !data) {
    return (
      <div className="ab-grid">
        <ErrorBlock
          title="读不到运行环境状态"
          message={loadErr}
          hint="盘点过程为只读异步扫描，不会影响正在运行的任务。"
          onRetry={() => void load(true)}
        />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="ab-grid">
        <Skeleton kind="card" rows={4} label="正在扫描运行环境与磁盘占用" />
      </div>
    )
  }

  const { sharedBase, venvs = [], models = [], caches = [] } = data
  const cacheTotal = totalCacheBytes(caches)
  const modelTotal = models.reduce((sum, m) => sum + (m.exists && m.bytes > 0 ? m.bytes : 0), 0)

  return (
    <div className="ab-grid" aria-busy={Boolean(acting) || refreshing}>
      <Card
        section="runtime-base"
        title="共享底座与空间总览"
        desc="统一盘点 Kith 托管的共享底座、虚拟环境、模型权重与缓存占用；所有统计基于只读异步扫描并去重汇总。"
        right={
          <Btn small={true} disabled={refreshing || Boolean(acting)} onClick={() => void load(true)}>
            {refreshing ? '扫描中…' : '重新扫描'}
          </Btn>
        }
      >
        <div className="ab-rt-summary">
          <div className="ab-rt-summary-main">
            <span className="ab-rt-summary-label">受管空间总占用</span>
            <strong className="ab-rt-total">{formatDiskBytes(data.totalBytes)}</strong>
          </div>
          <div className="ab-rt-summary-meta">
            <span>底座根目录</span>
            <code className="ab-rt-inline-code">{sharedBase.runtimeRoot}</code>
            <span className="ab-rt-dot-sep" aria-hidden="true">·</span>
            <span>上次扫描：{timeAgo(data.scannedAt)}</span>
          </div>
        </div>

        {sharedBase.legacyPending ? (
          <div className="ab-note accent ab-mt-3" role="status">
            检测到历史底座目录仍在旧路径下，将在下次触发本地运行环境时自动搬迁至 ~/Kith/runtime 并原地修正虚拟环境链接，无需手动重装。
          </div>
        ) : null}

        <div className="ab-rt-base-grid ab-mt-3">
          <div className="ab-rt-base-item">
            <div className="ab-rt-base-head">
              <b>uv {sharedBase.uv.version}</b>
              <span className={cx('ab-badge', sharedBase.uv.installed ? 'ok' : 'dim')}>
                {sharedBase.uv.installed ? '已就绪' : '未安装'}
              </span>
              <span className="ab-rt-size">{formatDiskBytes(sharedBase.uv.bytes)}</span>
            </div>
            <div className="ab-rt-path">{sharedBase.uv.path}</div>
          </div>

          <div className="ab-rt-base-item">
            <div className="ab-rt-base-head">
              <b>Python {sharedBase.python.version}</b>
              <span className={cx('ab-badge', sharedBase.python.installed ? 'ok' : 'dim')}>
                {sharedBase.python.installed ? '已就绪' : '未安装'}
              </span>
              <span className="ab-rt-size">{formatDiskBytes(sharedBase.python.bytes)}</span>
            </div>
            <div className="ab-rt-path">{sharedBase.python.path}</div>
          </div>

          <div className="ab-rt-base-item">
            <div className="ab-rt-base-head">
              <b>FFmpeg</b>
              <span className={cx('ab-badge', sharedBase.ffmpeg.ready ? 'ok' : 'warn')}>
                {sharedBase.ffmpeg.ready ? binarySourceLabel(sharedBase.ffmpeg.source) : '缺失'}
              </span>
              <span className="ab-rt-size">{formatDiskBytes(sharedBase.ffmpeg.bytes)}</span>
            </div>
            <div className="ab-rt-path">{sharedBase.ffmpeg.path}</div>
            {!sharedBase.ffmpeg.ready || sharedBase.ffmpeg.source === 'managed' ? (
              <div className="ab-rt-base-act">
                <Btn
                  small={true}
                  kind={sharedBase.ffmpeg.ready ? undefined : 'primary'}
                  disabled={Boolean(acting)}
                  onClick={() => void onInstallFfmpeg(sharedBase.ffmpeg.repairRoute)}
                >
                  {acting === 'ffmpeg' ? '安装中…' : sharedBase.ffmpeg.ready ? '检查与修复 FFmpeg' : '安装 FFmpeg'}
                </Btn>
              </div>
            ) : null}
          </div>

          <div className="ab-rt-base-item">
            <div className="ab-rt-base-head">
              <b>Rubber Band {sharedBase.rubberband.version}</b>
              <span className={cx('ab-badge', sharedBase.rubberband.ready ? 'ok' : 'dim')}>
                {sharedBase.rubberband.ready ? binarySourceLabel(sharedBase.rubberband.source) : '未安装'}
              </span>
              <span className="ab-rt-size">{formatDiskBytes(sharedBase.rubberband.bytes)}</span>
            </div>
            <div className="ab-rt-path">{sharedBase.rubberband.path}</div>
          </div>
        </div>

        <details className="ab-details-card ab-mt-3">
          <summary className="ab-details-summary ab-rt-models-summary">
            <span className="ab-rt-models-title">{navIcon('chevron')}<span>模型权重占用（只读 · 不会随卸载自动删除）</span></span>
            <span className="ab-rt-size">{formatDiskBytes(modelTotal)}</span>
          </summary>
          <div className="ab-rt-models-body">
            {models.length === 0 ? (
              <Empty icon="📦" title="暂无已登记模型目录" text="部署本地小模型、生图模型或导入 RVC 音色后，这里会显示实际磁盘占用。" />
            ) : (
              <ul className="ab-rt-list" role="list">
                {models.map((m) => (
                  <li key={m.id} className="ab-rt-item ab-rt-item-compact">
                    <div className="ab-rt-item-main">
                      <div className="ab-rt-item-head">
                        <b>{m.label}</b>
                        {m.userOwned ? <span className="ab-badge accent">用户自管 · 不会自动删除</span> : null}
                        {!m.exists ? <span className="ab-badge dim">未下载</span> : null}
                      </div>
                      <div className="ab-rt-path">{m.path}</div>
                    </div>
                    <span className="ab-rt-size">{formatDiskBytes(m.bytes)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      </Card>

      <Card
        section="runtime-venvs"
        title="托管运行环境"
        desc="5 套独立 Python 虚拟环境按上游依赖冲突隔离，共享公共包利用 macOS APFS 零拷贝缓存节省空间。卸载仅移除虚拟环境本身，绝不删除模型权重与心智数据。"
      >
        {venvs.length === 0 ? (
          <Empty icon="🧪" title="暂无托管运行环境" text="启用本地小模型、本地生图、翻唱或语音模块后，这里会展示对应虚拟环境状态。" />
        ) : (
          <ul className="ab-rt-list" role="list">
            {venvs.map((v) => {
              const st = venvStatusMeta(v)
              const busyOrActing = v.busy || Boolean(acting)
              return (
                <li key={v.id} className="ab-rt-item">
                  <div className="ab-rt-item-main">
                    <div className="ab-rt-item-head">
                      <b>{v.label}</b>
                      <span className={cx('ab-badge', st.tone)}>{st.label}</span>
                      <span className="ab-rt-size">{formatDiskBytes(v.bytes)}</span>
                    </div>
                    <div className="ab-rt-path">{v.path}</div>
                    <div className="ab-rt-pkgs">{summarizePackages(v.packages)}</div>
                    <div className="ab-rt-note">{v.isolationNote}</div>
                    {v.busy && v.busyReason ? (
                      <div className="ab-rt-busy" role="status">{v.busyReason}（任务期间暂停卸载）</div>
                    ) : null}
                  </div>
                  <div className="ab-rt-actions">
                    <Btn
                      small={true}
                      disabled={busyOrActing}
                      title={`检查与修复 ${v.label}`}
                      onClick={() => void onRepairVenv(v)}
                    >
                      {acting === `repair:${v.id}` ? '处理中…' : <>检查与修复<span className="ab-sr"> {v.label}</span></>}
                    </Btn>
                    {v.exists ? (
                      busyOrActing ? (
                        <Btn
                          small={true}
                          kind="danger"
                          disabled={true}
                          title={v.busy ? v.busyReason : '请等待当前操作完成'}
                        >
                          卸载环境<span className="ab-sr"> {v.label}</span>
                        </Btn>
                      ) : (
                        <ConfirmInline
                          triggerKind="danger"
                          tone="danger"
                          question={`卸载「${v.label}」虚拟环境？`}
                          hint="仅删除该 Python 虚拟环境，不删模型权重、心智记忆与配置。"
                          confirmLabel="确认卸载"
                          onConfirm={() => void onUninstallVenv(v)}
                        >
                          卸载环境<span className="ab-sr"> {v.label}</span>
                        </ConfirmInline>
                      )
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card
        section="runtime-caches"
        title="缓存与临时文件"
        desc="仅清理白名单内的下载临时文件与包管理缓存，绝不触碰心智数据库（mind.sqlite）、人格卡、配置文件、聊天记录、模型权重与虚拟环境。"
        right={
          <Btn
            small={true}
            kind={cacheTotal > 0 ? 'primary' : undefined}
            disabled={cacheTotal <= 0 || Boolean(acting)}
            title="清理全部白名单缓存"
            onClick={() => void onClearCache('all', '全部缓存')}
          >
            {acting === 'cache:all' ? '清理中…' : `一键清理全部缓存（${formatDiskBytes(cacheTotal)}）`}
          </Btn>
        }
      >
        {caches.length === 0 ? (
          <Empty icon="🧹" title="暂无缓存目录" text="下载或安装本地依赖后产生的缓存会在此汇总并支持安全清理。" />
        ) : (
          <ul className="ab-rt-list" role="list">
            {caches.map((c) => {
              const emptyDir = !c.exists || c.bytes <= 0
              return (
                <li key={c.id} className="ab-rt-item">
                  <div className="ab-rt-item-main">
                    <div className="ab-rt-item-head">
                      <b>{c.label}</b>
                      <span className="ab-rt-size">{formatDiskBytes(c.bytes)}</span>
                    </div>
                    <div className="ab-rt-note">{c.description}</div>
                    <div className="ab-rt-path">{c.path}</div>
                  </div>
                  <div className="ab-rt-actions">
                    <Btn
                      small={true}
                      disabled={emptyDir || Boolean(acting)}
                      title={`清理 ${c.label}`}
                      onClick={() => void onClearCache(c.id, c.label)}
                    >
                      {acting === `cache:${c.id}` ? '清理中…' : <>清理<span className="ab-sr"> {c.label}</span></>}
                    </Btn>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
