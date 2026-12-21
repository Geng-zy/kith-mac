// 装哪个版本的 Applio（RVC 推理引擎）：单一真相源位于 src/core/runtime-manifest.js，
// 这里保持向后兼容导出，供 studio（面板显示）与 installer（下载 zip）共用。

import { APPLIO_REPO, APPLIO_COMMIT } from '../core/runtime-manifest.js'

export { APPLIO_REPO, APPLIO_COMMIT }
