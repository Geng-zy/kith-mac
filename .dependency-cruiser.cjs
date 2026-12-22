/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: '全仓禁止循环依赖（src 与 client/src DAG 约束）',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'client-no-backend-or-node',
      severity: 'error',
      comment: 'client/src 只走 HTTP API，禁止 import src/ 或 Node 内置模块',
      from: {
        path: '^client/src/',
      },
      to: {
        path: '^src/|^(node:|fs$|path$|os$|child_process$|http$|https$|net$|crypto$|worker_threads$)',
      },
    },
    {
      name: 'core-only-core',
      severity: 'error',
      comment: 'core 层只能依赖 core 内部与 Node 内置（docs/REFACTOR-PLAN.md §1）',
      from: {
        path: '^src/core/',
      },
      to: {
        path: '^src/(?!core/)',
      },
    },
    {
      name: 'mind-only-mind-or-core',
      severity: 'error',
      comment: 'mind 层只能依赖 mind 与 core（兼容 shim src/mind/local/runner.js 除外）',
      from: {
        path: '^src/mind/',
        pathNot: '^src/mind/local/runner\\.js$',
      },
      to: {
        path: '^src/(?!mind/|core/)',
      },
    },
    {
      name: 'mind-adapter-no-ui-or-host',
      severity: 'error',
      comment: 'mind-adapter 不得依赖 host 或面板路由',
      from: {
        path: '^src/mind-adapter/',
      },
      to: {
        path: '^src/(host\\.js|host/|features/.*-routes\\.js)',
      },
    },
    {
      name: 'channels-no-chat-mind-or-panel',
      severity: 'error',
      comment: 'channels 不得反向依赖 chat / mind / mind-adapter / 面板路由 / host',
      from: {
        path: '^src/channels/',
      },
      to: {
        path: '^src/(chat/|mind/|mind-adapter/|host\\.js|host/|features/.*-routes\\.js)',
      },
    },
    {
      name: 'chat-no-host-or-panel-routes',
      severity: 'error',
      comment: 'chat 不得反向依赖 host、面板路由或平台适配器内部实现',
      from: {
        path: '^src/chat/',
      },
      to: {
        path: '^src/(host\\.js|host/|features/.*-routes\\.js)',
      },
    },
    {
      name: 'features-service-no-panel-or-host',
      severity: 'error',
      comment: '领域服务不得反向依赖面板路由、host 或 chat 内部',
      from: {
        path: '^src/features/',
        pathNot: '-routes\\.js$',
      },
      to: {
        path: '^src/(host\\.js|host/|features/.*-routes\\.js|chat/)',
      },
    },
    {
      name: 'security-only-core',
      severity: 'error',
      comment: 'security 层只能依赖 security 与 core',
      from: {
        path: '^src/security/',
      },
      to: {
        path: '^src/(?!security/|core/)',
      },
    },
    {
      name: 'persona-no-upper-layers',
      severity: 'error',
      comment: 'persona 不得依赖 chat / channels / features / mind-adapter / modules / extensions / host',
      from: {
        path: '^src/persona/',
      },
      to: {
        path: '^src/(chat/|channels/|features/|mind-adapter/|modules/|extensions/|host\\.js|host/)',
      },
    },
    {
      name: 'media-no-chat-or-panel',
      severity: 'error',
      comment: 'voice / song / local 等媒体层不得依赖 chat / 面板路由 / host',
      from: {
        path: '^src/(voice|song|local)/',
      },
      to: {
        path: '^src/(chat/|features/.*-routes\\.js|host\\.js|host/)',
      },
    },
    {
      name: 'modules-no-panel-or-host',
      severity: 'error',
      comment: 'modules 层不得依赖面板路由或 host',
      from: {
        path: '^src/modules/',
      },
      to: {
        path: '^src/(features/.*-routes\\.js|host\\.js|host/)',
      },
    },
    {
      name: 'extensions-no-panel-or-host',
      severity: 'error',
      comment: 'extensions 引擎不得依赖面板路由、host、mind 或 chat 内部',
      from: {
        path: '^src/extensions/',
      },
      to: {
        path: '^src/(features/.*-routes\\.js|host\\.js|host/|mind/|chat/)',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    exclude: {
      path: '^models/|^node_modules/',
    },
    parser: 'swc',
    tsConfig: {
      fileName: 'tsconfig.client.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
}
