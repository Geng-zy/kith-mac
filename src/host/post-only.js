// 需要请求包体的面板接口：一律只接受 POST。
//
// 为什么单独列一张表：route() 的写操作闸原来只看路径里的动词（save/delete/…）。
// 但有一类接口路径看着是查询、其实要读包体，GET 没有 body，handler 会拿到空对象继续跑：
//   GET /kith/api/notice/toggle  → b = {} → 把「审批通知」直接打开并写盘；
//   GET /kith/api/debug/say      → 空文本直接进调试回合。
// 这类接口必须显式登记，不能靠路径词根猜。
//
// 维护规则：新接口只要读了 readBody / readRaw，就登记进来；
// test/panel-post-only.test.js 会扫源码核对，漏登记或僵尸条目都会失败。

export const POST_ONLY = new Set([
  // 备份：包里带路径/字节流
  '/backup/remote/list',
  '/backup/verify',
  '/backup/open',
  '/backup/restore-path',
  '/backup/cancel',
  '/backup/sessions/retry',
  '/backup/sessions/cancel',
  '/backup/mind-reset',
  // 调试与人格
  '/debug/say',
  '/persona/polish',
  '/bridge/examples',
  // 知识库
  '/knowledge/rename',
  // 心智
  '/mind/permission/decide',
  '/mind/people/link',
  '/mind/people/unlink',
  '/mind/people/bind-code',
  '/mind/people/bind-redeem',
  // 模型（拿草稿配置试连通性）
  '/model/ping',
  '/provider-models',
  // 通知开关与更新检查
  '/notice/toggle',
  '/update/check',
  '/update/apply',
  '/mind/local/test',
  '/mind/thread/resolve',
  // 运行环境安全治理（缓存清理 / 卸载受管 venv）
  '/runtime/cache/clear',
  '/runtime/env/uninstall',
  // 用户扩展管理（全部写操作只接受 POST）
  '/extensions/action',
  '/extensions/config',
  '/extensions/create',
  '/extensions/delete',
  '/extensions/import',
  '/extensions/reload',
  '/extensions/safe-mode',
  '/extensions/toggle',
  '/extensions/trust',
])
