export interface ModuleSettingOption {
  value: string | number
  label: string
}

export interface ModuleSettingSchema {
  key: string
  label: string
  hint?: string
  type?: 'boolean' | 'switch' | 'number' | 'select' | 'text' | 'textarea' | 'list' | string
  def?: unknown
  min?: number
  max?: number
  step?: number
  placeholder?: string
  secret?: boolean
  options?: Array<ModuleSettingOption | string>
}

export interface ModuleErrorEntry {
  at?: number
  message?: string
  label?: string
}

export interface ModuleDescriptor {
  id: string
  name: string
  description?: string
  version?: string
  builtin?: boolean
  builtinVersion?: string
  hasUser?: boolean
  community?: boolean
  platformFeature?: boolean
  userDir?: string
  safeSkipped?: boolean
  running?: 'user' | 'builtin' | 'off' | string
  fallback?: boolean
  enabled?: boolean
  useBuiltin?: boolean
  forkedFrom?: string
  outdated?: boolean
  startedAt?: number
  error?: string
  errors?: Array<ModuleErrorEntry | string>
  tools?: string[]
  commands?: string[]
  routes?: string[]
  settings?: ModuleSettingSchema[]
  defaults?: Record<string, unknown>
  panel?: boolean | string
  tab?: string
  routesAtRoot?: boolean
}

export interface ModulesListResponse {
  dir?: string
  safeMode?: boolean
  apiVersion?: number
  list?: ModuleDescriptor[]
  prompt?: string
}

export interface MarketModuleEntry {
  id: string
  name: string
  registry: string
  version?: string
  description?: string
  author?: string
  category?: string
  tags?: string[]
  capabilities?: string[]
  installed?: string | boolean
  update?: boolean
  hasUpdate?: boolean
  installedVersion?: string
  installedRegistry?: string
  switchSource?: boolean
  replacesBuiltin?: boolean
  delisted?: boolean
  foreign?: boolean
  blocked?: string
  license?: string
  builtinMatch?: boolean
  tab?: string
  url?: string
  readme?: string
}

export interface MarketCatalogResponse {
  repo?: string
  repoDefault?: string
  proxy?: string
  fetchedAt?: number
  cached?: boolean
  partial?: boolean
  referenceUnavailable?: boolean
  revoked?: Array<{ id: string; version: string; reason: string }>
  list?: MarketModuleEntry[]
}

export interface MarketProgressItem {
  id: string
  name?: string
  stage?: string
  received: number
  total?: number
}

export interface ModulesToolParamSchema {
  description?: string
}

export interface ModulesToolItem {
  name: string
  description?: string
  parameters?: {
    properties?: Record<string, ModulesToolParamSchema>
  }
}

export interface ModulesToolsResponse {
  list?: ModulesToolItem[]
}

export interface ModulesSentMessage {
  chatId: string
  text: string
}

export interface ModulesSimulateResponse {
  steps: string[]
  sent: ModulesSentMessage[]
}

export interface ModulesToolCallResponse {
  result?: unknown
  sent: ModulesSentMessage[]
}
