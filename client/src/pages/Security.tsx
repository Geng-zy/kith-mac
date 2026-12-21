import React from 'react'
import type { KithConfig, DraftSetter, PanelState } from '../types'
import { useField } from '../components/FormKit'
import { Card, Row, Seg, Switch } from '../components/Primitives'
import { setPath } from '../lib/format'

export function Security({ st: _st, draft, setDraft }: {
  st?: PanelState
  draft: KithConfig
  setDraft: DraftSetter
}) {
  const f = useField(draft, setDraft)
  const mode = (draft.security && draft.security.ssrfMode) || 'strict'
  const browserOn = (draft.browser && draft.browser.useDshSidebar) === true
  const webCfg = draft.web || { enabled: true, searchUrl: '', maxResults: 5, timeoutSec: 10 }
  const webOn = webCfg.enabled !== false
  const rawSearchUrl = String(webCfg.searchUrl || '').trim()
  const searchUrlErr = (() => {
    if (!rawSearchUrl) return ''
    try {
      const u = new URL(rawSearchUrl)
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '仅支持 http:// 或 https:// 开头的公网地址。'
      if (u.username || u.password) return '不支持在搜索地址中携带用户名或密码凭据。'
      return ''
    } catch {
      return '自定义搜索地址格式不合法，保存时将被忽略并回落内置搜索。'
    }
  })()
  return (
    <div className="ab-grid">
      <Card
        title="危险命令确认"
        right={f.sw('security.dangerConfirm')}
        desc="打开后，ta在私聊里要执行终端危险命令（删根目录、格式化、关机、下载后直接执行等）之前，会先发 QQ 私聊问你；你回复「确认」才执行，回复「取消」或 60 秒没回就拦下。默认关。只拦真正致命的命令，普通删除/构建/改文件不受影响。"
      />
      <Card
        fold="security-download"
        title="SSRF 防护"
        desc="限制 ta 下载图片、语音时能访问哪些地址 —— 防止有人用一条链接诱导 ta 去访问你电脑或内网里的服务（路由器管理页、云服务器的 169.254.169.254、本机端口之类）。"
      >
        <Row label="防护强度" hint="部署在服务器上、或者群里有陌生人时，用「严格」">
          <Seg
            value={mode}
            onChange={(v) => setDraft(setPath(draft, 'security.ssrfMode', v))}
            options={[{ value: 'strict', label: '严格' }, { value: 'loose', label: '宽松' }]}
          />
        </Row>
        {mode === 'strict' ? (
          <div className="ab-note">
            严格：解析结果里只要有一个地址落在内网段（10./127./169.254./172.16-31/192.168./100.64-127/fd00::/8 等）就拒绝。最安全；但如果你的代理 DNS 会给公网域名塞一条 IPv6 假地址，正常图片也会被拦下来。
          </div>
        ) : (
          <div className="ab-note warn">
            宽松：只有解析结果全部是内网才拒绝。适合本机开着 fake-ip 代理、DNS 会给公网域名同时返回公网地址和 IPv6 ULA（fd00::/8）的情况。代价是「公网 + 内网混合返回」的域名会被放行 —— 别在服务器上开。
          </div>
        )}
        <div className="ab-muted ab-small ab-mt-2">
          严格模式下图片老是下不来时，先查一下这个域名是不是解析出了内网地址：nslookup -type=AAAA multimedia.nt.qq.com.cn
        </div>
      </Card>
      <Card
        fold="security-web"
        title="联网搜索与读网页"
        right={(
          <Switch
            title="启用联网搜索与读网页"
            on={webOn}
            onChange={(v) => setDraft(setPath(draft, 'web.enabled', v))}
          />
        )}
        desc="开启后为允许使用工具的会话提供纯只读的 web_search 与 web_read，用于查证实时热点、天气或网页正文；所有请求强制经过 SSRF 护栏、体积与频控限制，并附带防提示词注入边界。"
      >
        {webOn ? (
          <>
            <Row
              label="自定义搜索地址（可选）"
              hint="留空使用内置免 Key 轻量搜索；仅支持公网 HTTP/HTTPS 地址（如自建 SearXNG JSON 接口），受 SSRF 防护约束"
            >
              <input
                className="ab-input wide"
                type="url"
                aria-label="自定义搜索地址"
                aria-invalid={searchUrlErr ? 'true' : 'false'}
                aria-describedby={searchUrlErr ? 'ab-web-search-url-err' : undefined}
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                placeholder="https://searx.example.com/search"
                value={webCfg.searchUrl || ''}
                onChange={(e) => setDraft(setPath(draft, 'web.searchUrl', e.target.value))}
              />
            </Row>
            {searchUrlErr ? (
              <div id="ab-web-search-url-err" className="ab-note warn ab-small ab-mb-2" role="alert">
                {searchUrlErr}
              </div>
            ) : null}
            <Row label="最大结果数" hint="单次联网搜索最多返回的条数（1–8，默认 5）">
              {f.num('web.maxResults', { min: 1, max: 8, step: 1, defaultValue: 5, ariaLabel: '最大结果数' })}
              <span className="ab-muted">条</span>
            </Row>
            <Row label="请求超时（秒）" hint="单次搜索或读取网页的最长等待时间（3–25 秒，默认 10 秒）">
              {f.num('web.timeoutSec', { min: 3, max: 25, step: 1, defaultValue: 10, ariaLabel: '请求超时（秒）' })}
              <span className="ab-muted">秒</span>
            </Row>
          </>
        ) : (
          <div className="ab-note">已关闭：不会向任何会话暴露 web_search 与 web_read 工具。</div>
        )}
      </Card>
      <Card
        fold="security-remote"
        title="远端管理（反代部署）"
        desc="默认只有本机能打开面板、调管理接口——能改配置、装模块、取联动密钥，所以默认不外放。要做远端管理必须在这里显式打开，并且务必在反向代理层再加一道认证（Basic Auth / OAuth）。"
      >
        <Row label="允许远端访问管理接口" hint="⚠ 打开后任何能连到插件端口的人都能改你的配置。只在反代已加认证时才开">
          <Switch
            on={(draft.security && draft.security.panelRemoteAccess) === true}
            onChange={(v) => setDraft(setPath(draft, 'security.panelRemoteAccess', v))}
          />
        </Row>
        {(draft.security && draft.security.panelRemoteAccess) === true ? (
          <div className="ab-note warn">已允许远端管理。请确认反向代理上已经加了认证，否则等于把管理权交给任何扫到你端口的人。</div>
        ) : (
          <div className="ab-note">只允许本机访问。直接连公网或经反代进来都会被 403 挡下。</div>
        )}
        <Row
          label="可信反向代理地址"
          hint="放在反代后面才需要填。填反代自己的地址（127.0.0.1 = 本机 nginx，172.17.0.1 = 容器网关），多个用逗号分隔"
        >
          <input
            className="ab-input"
            value={(draft.security && draft.security.trustedProxy) || ''}
            placeholder="127.0.0.1"
            onChange={(e) => setDraft(setPath(draft, 'security.trustedProxy', e.target.value))}
          />
        </Row>
        <Row
          label="面板对外域名（反代部署）"
          hint="面板经反代对外时填域名（如 panel.example.com）。跨站防护把这个域名发来的请求也算「同源」，不然从远端打开面板一保存就会被 403"
        >
          <input
            className="ab-input"
            value={(draft.security && draft.security.publicHostname) || ''}
            placeholder="panel.example.com"
            onChange={(e) => setDraft(setPath(draft, 'security.publicHostname', e.target.value))}
          />
        </Row>
        <div className="ab-muted ab-small ab-mt-2">
          插件判断「请求从哪来」只看 TCP 连接的对端地址——X-Forwarded-For 是客户端自己就能写的头，不能信。
          放在反代后面时连接对端永远是反代自己，所以要把反代地址填进上面，插件才会采信 X-Forwarded-For 的最后一跳。
          留空 = 从不相信任何转发头（最安全，适合直连暴露或纯同机）。
        </div>
      </Card>
      <Card fold="security-basics" title="其它内置防护" desc="这些是固定行为，暂时没有开关。">
        <div className="ab-muted ab-small ab-pre-wrap">
          {[
            '· 只下载 http / https，并限制单张图片大小',
            '· 只从白名单里的会话收表情',
            '· 群管操作只认管理员，对象不能是管理员自己',
            '· 联动（bridge）默认关闭，开放时必须带密钥',
            '· 表情的改名 / 删除只对管理员开放',
          ].join('\n')}
        </div>
      </Card>
      <Card
        fold="security-browser"
        title="使用 DSH 侧边浏览器"
        desc="打开后，ta 需要浏览器的功能都连 DSH 的共享浏览器（侧边浏览器）：画面在 DSH 右侧「Agent 浏览器」里实时可见、可直接接手点按；不再为逛网页 / 平台验证各开一个独立窗口。关掉则回到原来的专用浏览器（每模块独立窗口、独立登录资料）。"
      >
        <Row label="使用 DSH 侧边浏览器" hint="共享一个浏览器实例；切换过去后各平台要在共享浏览器里重新登录一次">
          <Switch on={browserOn} onChange={(v) => setDraft(setPath(draft, 'browser.useDshSidebar', v))} />
        </Row>
        {browserOn ? (
          <div className="ab-note">已启用：共享浏览器没在跑时会自动拉起；这些功能「关闭浏览器」只断开连接，不会关掉 DSH 的共享窗口。</div>
        ) : (
          <div className="ab-note">当前走各模块的专用浏览器：每个模块一个独立窗口、独立登录资料。</div>
        )}
      </Card>
    </div>
  )
}
