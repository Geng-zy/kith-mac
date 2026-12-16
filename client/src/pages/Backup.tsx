import React, { useEffect, useRef, useState } from 'react'
import { errMsg, type ApiResponse, type BackupEntry, type BackupStateResponse } from '../types'
import { API, exPath, get } from '../lib/api'
import { usePolling } from '../lib/usePolling'
import { AB_CONFIRM } from '../lib/confirmBus'
import { cx, type ToastFn } from '../lib/format'
import { Btn, Card, ConfirmInline, Seg } from '../components/Primitives'
import { ErrorBlock, Skeleton } from '../components/StateViews'

interface RemoteBackupState {
  nextAt?: number | string
  job?: { running?: boolean; error?: string; result?: { message?: string } } | null
  remote?: {
    provider?: string
    enabled?: boolean
    owner?: string
    repo?: string
    branch?: string
    time?: string
    keep?: number
    autoCreate?: boolean
    forceOverwrite?: boolean
    hasToken?: boolean
    webdav?: { url?: string; username?: string; configOnly?: boolean; hasPassword?: boolean }
  }
}

interface RemoteFormState {
  provider: 'gitee' | 'webdav'
  enabled: boolean
  owner: string
  repo: string
  token: string
  branch: string
  time: string
  keep: number
  autoCreate: boolean
  forceOverwrite: boolean
  webdavUrl: string
  webdavUsername: string
  webdavPassword: string
  webdavConfigOnly: boolean
}

type RemoteBoolKey = 'enabled' | 'autoCreate' | 'forceOverwrite' | 'webdavConfigOnly'
type RemoteStrKey = 'owner' | 'repo' | 'token' | 'branch' | 'time' | 'webdavUrl' | 'webdavUsername' | 'webdavPassword'
type RemoteFieldKey = RemoteBoolKey | RemoteStrKey | 'keep'

interface BackupApiResult {
  ok?: boolean
  message?: string
  files?: number | string[]
  configOnly?: boolean
  version?: string
  sessions?: number
  busy?: boolean
  snapshot?: string
}

function RemoteBackup({ toast }: { toast: ToastFn }) {
  const [s, setS] = useState<ApiResponse<RemoteBackupState> | null>(null)
  const [form, setForm] = useState<RemoteFormState | null>(null)
  const set = (k: RemoteFieldKey) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((old) => {
    if (!old) return old
    if (k === 'keep') return { ...old, keep: Math.max(1, Math.round(Number(e.target.value) || 1)) }
    if (k === 'enabled' || k === 'autoCreate' || k === 'forceOverwrite' || k === 'webdavConfigOnly') {
      return { ...old, [k]: e.target.checked }
    }
    return { ...old, [k]: e.target.value }
  })
  const load = async (refreshForm = false, signal?: AbortSignal) => {
    const st = await get<RemoteBackupState>('/backup/remote/state', { signal })
    if (signal?.aborted || st?.aborted) return
    if (!st.ok) { if (refreshForm) toast(st.message || '读不到云备份设置', 'err'); return }
    setS(st)
    if (!refreshForm) return
    const v = st.remote || {}
    setForm({
      provider: v.provider === 'webdav' ? 'webdav' : 'gitee',
      enabled: !!v.enabled, owner: v.owner || '', repo: v.repo || '', token: '', branch: v.branch || 'master',
      time: v.time || '03:30', keep: v.keep || 10, autoCreate: v.autoCreate !== false, forceOverwrite: !!v.forceOverwrite,
      webdavUrl: v.webdav?.url || '', webdavUsername: v.webdav?.username || '', webdavPassword: '', webdavConfigOnly: v.webdav?.configOnly === true,
    })
  }
  useEffect(() => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    void load(true, controller?.signal)
    return () => controller?.abort()
  }, [])
  const running = Boolean(s && s.job && s.job.running)
  usePolling((signal) => load(false, signal), 1000, [running], { enabled: running, immediate: false })
  const call = (p: string, body?: unknown): Promise<BackupApiResult> =>
    fetch(API + p, { method: 'POST', headers: { 'x-kith-backup': '1', 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then((r) => r.json() as Promise<BackupApiResult>)
      .catch((error: unknown) => ({ ok: false, message: '备份请求失败：' + errMsg(error) }))
  const after = (r2: BackupApiResult, refreshForm = false) => { toast(r2.ok ? (r2.message || '好了') : r2.message, r2.ok ? 'ok' : 'err'); void load(Boolean(r2.ok && refreshForm)) }
  if (!form) return null
  const job = s && s.job
  const webdav = form.provider === 'webdav'
  const FieldBox = (label: string, k: RemoteStrKey | 'keep', placeholder: string, type?: string) => (
    <div className="ab-flex-1">
      <div className="ab-small ab-muted ab-mb-1">{label}</div>
      <input className="ab-input ab-w-full" type={type || 'text'} placeholder={placeholder} value={String(form[k])} onChange={set(k)} />
    </div>
  )
  const saveBody = () => {
    const b: Record<string, unknown> = { provider: form.provider, enabled: form.enabled, time: form.time, keep: form.keep }
    if (webdav) {
      b.webdav = { url: form.webdavUrl.trim(), username: form.webdavUsername.trim(), configOnly: form.webdavConfigOnly, ...(form.webdavPassword ? { password: form.webdavPassword } : {}) }
    } else {
      Object.assign(b, { owner: form.owner.trim(), repo: form.repo.trim(), branch: form.branch.trim() || 'master', autoCreate: form.autoCreate, forceOverwrite: form.forceOverwrite })
      if (form.token) b.token = form.token
    }
    return b
  }
  return (
    <Card fold="backup-cloud" title="云备份（Gitee / WebDAV）" desc="每天到点自动打包一份备份，推到你的私有仓库或 WebDAV，换电脑或坏盘时也能找回来。">
      <Seg value={form.provider} onChange={(v) => setForm({ ...form, provider: v })} options={[{ value: 'gitee', label: 'Gitee 私有仓库' }, { value: 'webdav', label: 'WebDAV' }]} />
      {webdav
        ? <div className="ab-note warn ab-mt-3 ab-mb-3">⚠️ 备份里有全部聊天记录、记忆和账号凭证。WebDAV 请用自己可控的私有网盘，并尽量走 HTTPS；插件会自动创建 kith-backups 文件夹，只把 zip 上传到你的服务器，不会传给第三方。</div>
        : <div className="ab-note warn ab-mt-3 ab-mb-3">⚠️ 仓库必须是「私有」的！备份里有你全部的聊天记录、记忆和账号凭证，推到公开仓库等于把它们挂到网上。推送前会先向 Gitee 核实仓库确实是私有的，公开仓库一律拒绝推。</div>}
      <div className="ab-flex">
        <label className="ab-small ab-checkline">
          <input type="checkbox" checked={form.enabled} onChange={set('enabled')} /> 每天自动备份并推送
        </label>
        {form.enabled ? <span className="ab-small ab-muted">{'下次：' + (s && s.nextAt ? String(s.nextAt).slice(0, 16).replace('T', ' ') : '到点就跑')}</span> : null}
      </div>
      {webdav ? (
        <div>
          <div className="ab-flex ab-mt-3">{FieldBox('服务器地址', 'webdavUrl', 'https://dav.jianguoyun.com/dav/')}</div>
          <div className="ab-flex ab-wrap ab-mt-2">
            {FieldBox('用户名', 'webdavUsername', '坚果云账号邮箱 / WebDAV 用户名')}
            {FieldBox('密码/应用授权码', 'webdavPassword', s && s.remote && s.remote.webdav && s.remote.webdav.hasPassword ? '已保存，留空就不改' : '坚果云：账户信息 → 安全选项 → 添加应用密码', 'password')}
          </div>
          <div className="ab-small ab-muted ab-mt-2">会自动在服务器根目录创建 kith-backups 文件夹；填到已有文件夹也可以。</div>
          <label className="ab-small ab-checkline ab-mt-3">
            <input type="checkbox" checked={form.webdavConfigOnly} onChange={set('webdavConfigOnly')} /> 仅备份配置文件（不含画作、表情、截图等媒体）
          </label>
          <div className="ab-small ab-muted ab-mt-1 ab-prose-hint">
            勾选后打包 config.json、人格、心智核心（她的记忆、情绪、性格、关系）、日记、模块配置、聊天流水和当前工作区 DSH 会话；不包含画作 imagegen、表情 stickers、旧版截图、外部模块数据、语音缓存、模块库代码、日志和缓存。上传的 zip 会明显更小；远端保留份数对完整备份和仅配置备份分别计算。
          </div>
        </div>
      ) : (
        <div>
          <div className="ab-flex ab-wrap ab-mt-3">
            {FieldBox('Gitee 用户名', 'owner', '如 gitee.com/小鱼 里的「小鱼」')}
            {FieldBox('仓库名（私有）', 'repo', '如 kith-backup，没有会自动建')}
            {FieldBox('分支（一般不用改）', 'branch', 'master')}
          </div>
          <div className="ab-flex ab-mt-2">{FieldBox('Gitee 私人令牌', 'token', s && s.remote && s.remote.hasToken ? '已保存，留空就不改' : '下面第 2 步生成的那串', 'password')}</div>
          <div className="ab-flex ab-wrap ab-mt-2">
            <label className="ab-small ab-checkline">
              <input type="checkbox" checked={form.autoCreate} onChange={set('autoCreate')} /> 仓库不存在时自动建（建的就是私有，推荐开）
            </label>
            <label className="ab-small ab-checkline">
              <input type="checkbox" checked={form.forceOverwrite} onChange={set('forceOverwrite')} /> 允许覆盖已有内容的仓库
            </label>
          </div>
        </div>
      )}
      <div className="ab-flex ab-mt-2">
        {FieldBox('每天几点备份', 'time', '如 03:30')}
        {FieldBox('远端留几份', 'keep', '如 10')}
      </div>
      <div className="ab-flex ab-mt-3">
        <span className="ab-flex">
          <Btn small={true} kind="primary" disabled={running} onClick={async () => after(await call('/backup/remote/config', saveBody()), true)}>保存设置</Btn>
          <Btn small={true} disabled={running} onClick={async () => {
            if (!(await AB_CONFIRM.ask('现在就把最新备份推到 ' + (webdav ? 'WebDAV' : 'Gitee') + '？', { hint: '不会重新打包，推 backups 里最新的一份。', confirmLabel: '推送' }))) return
            after(await call('/backup/push'))
          }}>{running ? '推送中…' : '立即推送'}</Btn>
        </span>
      </div>
      {job && job.error ? <div className="ab-note err ab-mt-3">{'推送失败：' + job.error}</div> : null}
      {job && job.result ? <div className="ab-small ab-muted ab-mt-3">{'上次推送：' + job.result.message}</div> : null}
      <details className="ab-details-card">
        <summary className="ab-details-summary">{webdav ? '📖 WebDAV 怎么填（点这里收起）' : '📖 第一次用？跟着下面 4 步做（点这里收起）'}</summary>
        {webdav ? (
          <div className="ab-small ab-muted ab-mt-2 ab-prose-hint">
            <div><b>第 1 步 · 服务器地址：</b>坚果云填 https://dav.jianguoyun.com/dav/（带 /dav/，只填域名根目录会 HTTP 410）；其他网盘填 WebDAV 根地址。</div>
            <div><b>第 2 步 · 用户名和密码/应用授权码：</b>坚果云用户名就是账号邮箱；密码不是登录密码，去网页端「账户信息 → 安全选项 → 添加应用密码」生成一个，填到第二栏。</div>
            <div><b>第 3 步 · 保存并试推：</b>点「保存设置」，再点「立即推送」。成功后每天按设置时间自动上传，远端按「留几份」清理旧 zip。</div>
            <div className="ab-mt-2">插件会自动创建 kith-backups 文件夹；如果服务器不允许根目录建目录，可以先手动建好再把地址填到该文件夹。</div>
          </div>
        ) : (
          <div className="ab-small ab-muted ab-mt-2 ab-prose-hint">
            <div><b>第 1 步 · 注册 Gitee：</b>打开 <a href="https://gitee.com/signup" target="_blank" rel="noreferrer">gitee.com</a> 注册一个账号（手机号或邮箱都行，免费的）。</div>
            <div><b>第 2 步 · 生成令牌：</b>登录后点右上角头像 →「设置」→ 左侧「安全设置」→「私人令牌」→「+ 生成新令牌」，勾选 <b>projects</b> 权限后提交，把显示出来的那串字符复制粘贴到上面的「Gitee 私人令牌」里（只显示一次，丢了就重新生成一个）。</div>
            <div><b>第 3 步 · 准备 git：</b>Mac 上 git 跟着苹果的「命令行开发者工具」一起装：打开「终端」输入 <code>git --version</code> 回车，没装的话系统会弹窗问要不要安装，点「安装」等它装完，然后重启 DSH。能显示版本号就说明装过了，跳过这步。</div>
            <div><b>第 4 步 · 填上面的表格：</b>「Gitee 用户名」填你个人主页地址 gitee.com/ 后面那串；「仓库名」自己起一个，比如 kith-backup；「私人令牌」粘第 2 步的；勾上「每天自动备份并推送」，点「保存设置」。仓库让插件自动建就行（建出来就是私有的）。如果自己在 Gitee 网页上建，右上角「+」→ 新建仓库时务必选 <b>「私有」</b>，不要勾「设置初始化 README」。</div>
            <div className="ab-mt-2">弄完点一次「立即推送」试试，提示「已推送」就成功了，之后每天都会自动备份。备份超过 95MB 会自动分成若干卷推送（文件名带 .part01、.part02…）；恢复时把各卷按顺序合并回一个 zip 再导入——Windows 命令示例：copy /b kith-backup-xxx.zip.part01+kith-backup-xxx.zip.part02+… 完整的.zip</div>
          </div>
        )}
      </details>
      <div className="ab-small ab-muted ab-mt-3">
        {webdav ? 'WebDAV 密码只存在本机配置里，不会展示；推送由插件直接上传，不经过第三方。' : '令牌只存在本机配置里，不会上传；推送走电脑上装的 git。有报错看上面的红字，一般都是令牌权限没勾对或 git 没装。'}
      </div>
    </Card>
  )
}

export function Backup({ toast }: { toast: ToastFn }) {
  const [s, setS] = useState<ApiResponse<BackupStateResponse> | null>(null)
  const [path, setPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [remoteFiles, setRemoteFiles] = useState<string[] | null>(null)
  const [remoteBusy, setRemoteBusy] = useState(false)
  const [checks, setChecks] = useState<Record<string, BackupApiResult>>({})
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [pendingRemote, setPendingRemote] = useState('')
  const [confirmCancelSessions, setConfirmCancelSessions] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [resetSnapshot, setResetSnapshot] = useState('')

  const load = async (signal?: AbortSignal) => {
    try {
      const r = await get<BackupStateResponse>('/backup/state', { signal })
      if (signal?.aborted || r?.aborted) return
      if (r && r.ok !== false) { setS(r); setLoadErr('') } else { setS(null); setLoadErr(r?.message || '读不到备份状态') }
    } catch (e: unknown) {
      if (!signal?.aborted) setLoadErr('连不上插件：' + errMsg(e))
    }
  }
  useEffect(() => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    void load(controller?.signal)
    return () => controller?.abort()
  }, [])
  const running = Boolean(s && s.job && s.job.running)
  usePolling(load, 1000, [running], { enabled: running, immediate: false })
  const call = (p: string, body?: unknown): Promise<BackupApiResult> =>
    fetch(API + p, { method: 'POST', headers: { 'x-kith-backup': '1', 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then((r) => r.json() as Promise<BackupApiResult>)
      .catch((error: unknown) => ({ ok: false, message: '备份请求失败：' + errMsg(error) }))
  const after = (r: BackupApiResult) => { toast(r.ok ? (r.message || ('备份已导入（' + String(r.files ?? 0) + ' 个文件），重启 DSH 后换上')) : r.message, r.ok ? 'ok' : 'err'); void load() }
  const upload = async (file?: File | null) => { if (file) setPendingFile(file) }
  const uploadConfirmed = async () => {
    const file = pendingFile
    setPendingFile(null)
    if (!file) return
    setBusy(true)
    try { after(await fetch(API + '/backup/upload', { method: 'POST', headers: { 'x-kith-backup': '1' }, body: file }).then((r) => r.json() as Promise<BackupApiResult>)) } catch (e: unknown) { toast(errMsg(e), 'err') } finally { setBusy(false) }
  }
  const loadRemote = async () => {
    setRemoteBusy(true)
    try { const r = await call('/backup/remote/list'); if (!r.ok) toast(r.message, 'err'); else setRemoteFiles(Array.isArray(r.files) ? r.files : []) } finally { setRemoteBusy(false) }
  }
  const restoreRemote = async (name: string) => setPendingRemote(name)
  const restoreRemoteConfirmed = async () => {
    const name = pendingRemote
    setPendingRemote('')
    if (!name) return
    setBusy(true)
    try { after(await call('/backup/remote/restore', { name })) } finally { setBusy(false) }
  }
  const deferredHint = () => (s?.deferredSessions?.remaining ? `\n\n注意：现在还有 ${s.deferredSessions.remaining} 个会话等待工作区「${s.deferredSessions.target || ''}」，导入新备份会替换这个等待任务。` : '')
  const retrySessions = async () => { setBusy(true); try { after(await call('/backup/sessions/retry')) } finally { setBusy(false) } }
  const cancelSessions = async () => { setConfirmCancelSessions(false); setBusy(true); try { after(await call('/backup/sessions/cancel')) } finally { setBusy(false) } }
  const resetMind = async () => {
    setResetBusy(true)
    try {
      const r = await call('/backup/mind-reset', { confirm: true })
      if (r.ok) {
        const snap = r.snapshot || ''
        setResetSnapshot(snap)
        toast(snap ? `已全新开养，旧数据已自动备份至 ${snap}` : (r.message || '已清空心智记忆'), 'ok')
      } else {
        toast(r.message || '重置心智记忆失败', 'err')
      }
    } finally { setResetBusy(false) }
  }
  const size = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB')
  const verify = async (name: string) => {
    setChecks((old) => ({ ...old, [name]: { busy: true } }))
    const r = await call('/backup/verify', { name })
    setChecks((old) => ({ ...old, [name]: r }))
    toast(r.ok ? '备份校验通过' : (r.message || '校验失败'), r.ok ? 'ok' : 'err')
  }
  const job = s && s.job
  const backupRows = s?.list?.length ? (
    <div className="ab-mt-3">
      {s.list.slice(0, 8).map((b: BackupEntry) => {
        const c = checks[b.name] || {}
        return (
          <div key={b.name} className="ab-small ab-mt-1">
            <div>{b.name + ' · ' + size(b.bytes) + (b.createdAt ? ' · ' + String(b.createdAt).replace(/^(\d{4})(\d{2})(\d{2})-(\d{6}).*$/, '$1-$2-$3 $4') : '')}</div>
            <div className="ab-flex ab-gap-1 ab-mt-1">
              <Btn small={true} disabled={c.busy} onClick={() => verify(b.name)}>{c.busy ? '校验中…' : '验证'}</Btn>
              {c.ok ? <span className="ab-muted">{`✓ ${String(c.files ?? 0)} 个文件 · ${c.configOnly ? '仅配置' : '完整'} · ${c.version || '版本未知'}${c.sessions ? ' · ' + c.sessions + ' 个会话' : ''}`}</span> : c.message ? <span className="ab-err-text">{c.message}</span> : null}
            </div>
          </div>
        )
      })}
    </div>
  ) : null

  if (loadErr) return <div className="ab-grid"><ErrorBlock title="读不到备份状态" message={loadErr} hint="备份目录在数据目录 backups/ 下。" onRetry={() => { void load() }} /></div>
  if (!s) return <div className="ab-grid"><Skeleton kind="card" label="正在读备份状态" /><Skeleton kind="row" rows={3} label="正在读备份状态" /></div>
  return (
    <div className="ab-grid">
      <Card title="备份" desc="把配置、记忆、人设、表情、模块和ta的数据打成一个文件，放到新电脑上恢复。">
        <div className="ab-note warn ab-mb-3">备份文件里有账号凭证和聊天记录，别发给别人，也别传到公开的地方。</div>
        <div className="ab-flex">
          <Btn small={true} kind="primary" disabled={running} onClick={async () => after(await call('/backup/create'))}>
            {running ? '打包中 ' + (job?.done || 0) + ' / ' + (job?.total || '…') : '立即备份'}
          </Btn>
          <Btn small={true} onClick={async () => { const r = await call('/backup/open'); if (!r.ok) toast(r.message) }}>打开备份文件夹</Btn>
        </div>
        {job && job.error ? <div className="ab-note err ab-mt-3">{'备份失败：' + job.error}</div> : null}
        {job && job.result ? <div className="ab-small ab-muted ab-mt-3">{'刚生成：' + (job.result.name || '') + '，' + (job.result.files ?? 0) + ' 个文件' + (job.result.skipped?.length ? '；有 ' + job.result.skipped.length + ' 个文件没能带上：' + job.result.skipped.slice(0, 5).join('、') : '')}</div> : null}
        {s?.ok === false ? <div className="ab-note err" role="status">{s.message || '读不到备份状态'}</div> : null}
        {backupRows}
      </Card>
      <RemoteBackup toast={toast} />
      <Card fold="backup-restore" title="从备份恢复" desc="在新电脑上先装好 DSH 和 Kith，再把备份拖进来。重启 DSH 后自动换上设置和数据、重新安装模块库里的模块、放回 QQ 会话，原来的文件留在 backups 文件夹。">
        {s && s.modules && s.modules.length ? <div className="ab-small ab-muted ab-mb-2">{'还没装回来的模块：' + s.modules.join('、') + '（下次启动再试）'}</div> : null}
        {s && s.deferredSessions ? (
          <div className="ab-note warn ab-mb-3">
            {'还有 ' + s.deferredSessions.remaining + ' 个会话等待工作区「' + s.deferredSessions.target + '」；普通数据已经恢复。挂回外盘后可以继续补会话。'}
            <div className="ab-flex ab-mt-2">
              <Btn small={true} kind="primary" disabled={busy || !s.deferredSessions.remaining} onClick={retrySessions}>{busy ? '处理中…' : '继续恢复会话'}</Btn>
              {confirmCancelSessions
                ? <ConfirmInline question="取消等待中的会话恢复？" hint="已经恢复的普通数据不会撤销。" confirmLabel="取消等待" onConfirm={cancelSessions} onCancel={() => setConfirmCancelSessions(false)}>取消等待</ConfirmInline>
                : <Btn small={true} kind="ghost" disabled={busy} onClick={() => setConfirmCancelSessions(true)}>取消等待</Btn>}
            </div>
          </div>
        ) : null}
        {s && s.pending ? (
          <div className="ab-note warn">
            {'已导入 ' + s.pending.files + ' 个文件（备份于 ' + String(s.pending.createdAt || '').slice(0, 16).replace('T', ' ') + '），重启 DSH 后换上。'}
            <div className="ab-mt-2"><Btn small={true} kind="ghost" onClick={async () => after(await call('/backup/cancel'))}>取消恢复</Btn></div>
          </div>
        ) : [
          <input key="f" ref={fileRef} type="file" accept=".zip" className="ab-hidden-input" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />,
          <div
            key="b"
            className={cx('ab-drop', over && 'over')}
            onClick={() => fileRef.current && fileRef.current.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files[0]) }}
          >
            {busy ? '导入中…' : '把备份 zip 拖到这里，或点这里选择文件'}
          </div>,
          pendingFile ? (
            <ConfirmInline
              key="pf"
              question={'导入「' + pendingFile.name + '」并替换本机数据？'}
              hint={'重启 DSH 后，这台电脑上的配置、记忆、人设等会被这份备份替换；原来的文件留在 backups 文件夹。' + (deferredHint() ? ' 注意：' + String(deferredHint()).trim() : '')}
              confirmLabel="导入并替换"
              onConfirm={uploadConfirmed}
              onCancel={() => setPendingFile(null)}
            >确认导入</ConfirmInline>
          ) : null,
          <div key="p" className="ab-flex ab-mt-3">
            <input className="ab-input" placeholder={'文件很大时填完整路径，如 ' + exPath('Desktop/kith-backup.zip')} value={path} onChange={(e) => setPath(e.target.value)} />
            {path.trim() ? (
              <ConfirmInline
                question={'导入「' + path.trim() + '」并替换本机数据？'}
                hint={'重启 DSH 后会替换这台电脑上的配置、记忆与人设。' + (deferredHint() ? ' 注意：' + String(deferredHint()).trim() : '')}
                confirmLabel="导入并替换"
                onConfirm={async () => { setBusy(true); try { after(await call('/backup/restore-path', { path })) } finally { setBusy(false) } }}
              >导入</ConfirmInline>
            ) : <Btn small={true} disabled={true}>导入</Btn>}
          </div>,
          <div key="r" className="ab-mt-3">
            <div className="ab-section-title">从 WebDAV 恢复</div>
            <div className="ab-flex"><Btn small={true} disabled={remoteBusy} onClick={loadRemote}>{remoteBusy ? '读取中…' : '拉取备份列表'}</Btn></div>
            {remoteFiles === null ? <div className="ab-muted ab-small ab-mt-2">先在「云备份」里切到 WebDAV 并保存设置。</div>
              : remoteFiles.length === 0 ? <div className="ab-muted ab-small ab-mt-2">远端 kith-backups 里还没有备份。</div>
              : (
                <div className="ab-mt-2">
                  {remoteFiles.map((name) => (
                    <div key={name} className="ab-remote-row">
                      <span className="ab-small ab-code-path">{(name.startsWith('kith-config-') ? '仅配置 · ' : '') + name}</span>
                      {pendingRemote === name
                        ? <ConfirmInline question={'从 WebDAV 拉回「' + name + '」并恢复？'} hint="重启 DSH 后替换本机数据。" confirmLabel="拉回并恢复" onConfirm={restoreRemoteConfirmed} onCancel={() => setPendingRemote('')}>拉回并恢复</ConfirmInline>
                        : <Btn small={true} disabled={busy} onClick={() => restoreRemote(name)}>拉回并恢复</Btn>}
                    </div>
                  ))}
                </div>
              )}
          </div>,
        ]}
      </Card>
      <Card section="backup-mind-reset" title="全新开养（重置心智记忆）" desc="会清空历史记忆、人物关系、情绪与生活日志，保留你的人格卡、平台连接、聊天配置与参数设置，并在清空前自动生成一份本地快照供随时反悔恢复。">
        <div className="ab-note warn ab-mb-3">
          重置会立刻清空当前心智库中的经历、人物关系、生活线索与内心日志，但不会改动人格卡、平台账号与各项设置；重置前会自动在 <code>mind/snapshots/</code> 下保存一份完整的 SQLite 快照。
        </div>
        <div className="ab-flex ab-wrap ab-gap-2">
          {resetBusy ? (
            <Btn small={true} kind="danger" disabled={true}>正在快照并重置…</Btn>
          ) : (
            <ConfirmInline
              question="确认清空心智记忆并重新开始？"
              hint="将自动先生成一份本地快照；人格卡、平台连接、聊天配置与所有参数设置均会完整保留。"
              confirmLabel="确认清空并全新开养"
              triggerKind="danger"
              onConfirm={() => { void resetMind() }}
            >
              清空记忆，全新开养
            </ConfirmInline>
          )}
        </div>
        {resetSnapshot ? (
          <div className="ab-note accent ab-mt-3" role="status">
            {'已完成重置并全新开养。重置前的数据已自动保存为本地快照：'}
            <code>{resetSnapshot}</code>
          </div>
        ) : null}
      </Card>
      <Card fold="backup-exclusions" title="备份范围" desc="这些要在新电脑上重新弄一下。">
        <div className="ab-small ab-muted">DSH 自己的设置和模型密钥、QQ 网关 SnowLuma 的登录、QQ 工作区以外的 DSH 会话；外部模块的浏览器登录要重新扫码；日志和缓存不备份；翻唱环境和外部桌面模块的 Electron 要重新安装；数据目录以外的路径（比如 ffmpeg、本地图片文件夹）在新电脑上要重新填。</div>
      </Card>
    </div>
  )
}
