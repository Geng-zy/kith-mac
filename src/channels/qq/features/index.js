import qqTools from './qq-tools/index.js'
import qqApi from './qq-api/index.js'
import qzoneSocial from './qzone-social/index.js'
import groupAdmin from './group-admin/index.js'
import contacts from './contacts/index.js'
import profile from './profile/index.js'
import diary from './diary/index.js'

// 原生集成的 7 个 QQ 平台专属能力，保留原有 id 与业务配置键。
export const QQ_FEATURES = [qqTools, qqApi, qzoneSocial, groupAdmin, contacts, profile, diary].map((def) => ({
  ...def,
  platforms: ['qq'],
  platform: 'qq',
  platformFeature: true,
}))
