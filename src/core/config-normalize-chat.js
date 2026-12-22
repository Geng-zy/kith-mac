// @ts-check
// 配置归一化子模块（群聊策略、对话/心智迁移、云备份、内置模块与桥接）。

import { DEFAULT_GROUP_POLICY } from './group-policy.js'
import { normalizeMemberFilter } from './member-filter.js'

/**
 * @typedef {{
 *   BIG: number,
 *   isObj: (v: unknown) => v is Record<string, unknown>,
 *   num: (v: unknown, d: number, lo: number, hi: number) => number,
 *   bool: (v: unknown, d: boolean) => boolean,
 *   qqList: (v: unknown) => string[],
 *   hhmm: (v: unknown, d: string) => string,
 *   defaults: {
 *     mind: Record<string, unknown>,
 *     backup: { remote: Record<string, unknown> },
 *   },
 * }} NormalizePrimitives
 */

/**
 * 归一化 chat.humanize 配置（单一真相源，供 config-normalize 与 chat/humanize 共用）。
 * @param {unknown} raw
 * @returns {import('../../types/kith-core.d.ts').ChatHumanizeConfig}
 */
export function normalizeHumanizeConfig(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? /** @type {Record<string, unknown>} */ (raw) : {}
  const cm = r.customModel && typeof r.customModel === 'object' && !Array.isArray(r.customModel)
    ? /** @type {Record<string, unknown>} */ (r.customModel)
    : {}
  const rawTimeout = r.timeoutMs === '' ? 7000 : Number(r.timeoutMs)
  return {
    mode: /** @type {import('../../types/kith-core.d.ts').HumanizeMode} */ (['smart', 'always', 'rules-only', 'off'].includes(String(r.mode)) ? String(r.mode) : 'smart'),
    modelSource: /** @type {import('../../types/kith-core.d.ts').HumanizeModelSource} */ (['auto-flash', 'custom', 'local'].includes(String(r.modelSource)) ? String(r.modelSource) : 'auto-flash'),
    customModel: {
      provider: String(cm.provider || '').trim().slice(0, 80),
      model: String(cm.model || '').trim().slice(0, 120),
    },
    effort: /** @type {import('../../types/kith-core.d.ts').HumanizeEffort} */ (['none', 'low', 'medium'].includes(String(r.effort)) ? String(r.effort) : 'low'),
    timeoutMs: Number.isFinite(rawTimeout) ? Math.min(15000, Math.max(2000, Math.round(rawTimeout))) : 7000,
  }
}

/**
 * 归一化群聊策略、触发过滤与合并发送规则。
 * @param {Record<string, unknown>} c
 * @param {NormalizePrimitives} p
 */
function normalizeGroupAndFilter(c, { BIG, isObj, num, bool, qqList }) {
  const g = /** @type {Record<string, unknown>} */ (c.group)
  g.wakeWords = (Array.isArray(g.wakeWords) ? g.wakeWords : String(g.wakeWords || '').split(/[\s,，]+/)).map((s) => String(s).trim()).filter(Boolean)
  g.interjectChance = num(g.interjectChance, 0.15, 0, 1)
  g.cooldownSec = num(g.cooldownSec, 90, 0, BIG)
  g.maxPerHour = num(g.maxPerHour, 6, 0, BIG)
  g.mustMaxPerHour = num(g.mustMaxPerHour, 20, 0, BIG)
  g.minRecentMessages = num(g.minRecentMessages, 3, 0, BIG)
  g.activeWindowSec = num(g.activeWindowSec, 300, 1, BIG)
  if (!Array.isArray(g.quietHours) || g.quietHours.length !== 2) g.quietHours = DEFAULT_GROUP_POLICY.quietHours
  g.quietHours = (/** @type {unknown[]} */ (g.quietHours)).map((h) => num(h, 0, 0, 23))
  if (!isObj(g.overrides)) g.overrides = {}
  g.memoryExtract = bool(g.memoryExtract, false)
  for (const [gid, ov] of Object.entries(/** @type {Record<string, unknown>} */ (g.overrides))) {
    if (!isObj(ov)) { delete (/** @type {Record<string, unknown>} */ (g.overrides))[gid]; continue }
    if (ov.memoryExtract !== undefined) ov.memoryExtract = bool(ov.memoryExtract, false)
  }
  delete g.ownerBrief // 「管理员私聊：群聊摘要」换成了心智核心的「别的聊天里刚发生了什么」
  // 群里的本机工具：默认关；只有明确写了 owner 才开（原项目删掉了「谁问都行」一档，74eece2）
  g.ownerTools = g.ownerTools === 'owner' ? 'owner' : 'off'
  g.ownerToolsGroups = qqList(g.ownerToolsGroups)
  g.interests = (Array.isArray(g.interests) ? g.interests : String(g.interests || '').split(/[\s,，]+/)).map((s) => String(s).trim()).filter(Boolean)
  g.minRelevance = num(g.minRelevance, 0.25, 0, 1)
  // @ 了别人时不算叫她（只挡必回，仍然可以插话）；默认关，保持原行为
  g.ignoreAtOthers = bool(g.ignoreAtOthers, false)
  // 看白名单里别的群：off 关 / private 管理员和私聊里的群成员（默认）/ group 群里的成员也行
  g.crossRead = ['off', 'group'].includes(String(g.crossRead)) ? g.crossRead : 'private'
  g.burstMax = num(g.burstMax, 8, 1, BIG)
  g.engagedMax = num(g.engagedMax, 6, 0, BIG)
  g.burstWindowSec = num(g.burstWindowSec, 120, 1, BIG)

  const merge = /** @type {Record<string, unknown>} */ (c.merge)
  merge.enabled = bool(merge.enabled, true)
  merge.waitSec = num(merge.waitSec, 3, 0, BIG)
  merge.maxSec = Math.max(Number(merge.waitSec), num(merge.maxSec, 9, 0, BIG))
  merge.groupWaitSec = num(merge.groupWaitSec, 5, 0, BIG)
  merge.groupMaxSec = Math.max(Number(merge.groupWaitSec), num(merge.groupMaxSec, 15, 0, BIG))

  const tf = /** @type {Record<string, unknown>} */ (c.titleFilter)
  tf.enabled = bool(tf.enabled, true)
  tf.groups = qqList(tf.groups) // 和群白名单同一套规则
  tf.title = String(tf.title ?? '').replace(/[​-‍﻿]/g, '').trim().slice(0, 30) || '大肥鱼'
  c.memberFilter = normalizeMemberFilter(/** @type {Parameters<typeof normalizeMemberFilter>[0]} */ (c.memberFilter))
}

/**
 * 归一化对话、心智/旧记忆迁移、云备份、模块、扩展、价格表与桥接设置。
 * @param {Record<string, unknown>} c
 * @param {Record<string, unknown>} raw
 * @param {NormalizePrimitives} p
 */
export function normalizeChatAndSystemConfig(c, raw, p) {
  const { BIG, isObj, num, bool, hhmm, defaults } = p
  normalizeGroupAndFilter(c, p)

  // 心智核心接手以后不用的旧设置：主动搭话、心情、旧记忆模块（向量密钥先搬到 mind.embedKey）
  const rawMemory = isObj(raw?.memory) ? raw.memory : null
  const rawVector = rawMemory && isObj(rawMemory.vector) ? rawMemory.vector : null
  const oldVectorKey = String(rawVector?.apiKey || '').trim()
  delete c.speakUp
  delete c.mood
  delete c.purpose
  delete c.modules
  delete c.safeMode

  const chat = isObj(c.chat) ? c.chat : {}
  c.chat = chat
  chat.seedHistory = bool(chat.seedHistory, true)
  chat.seedHistoryCount = num(chat.seedHistoryCount, 20, 1, BIG)
  chat.everyStep = bool(chat.everyStep, false)
  chat.rescueFromThinking = bool(chat.rescueFromThinking, false)
  const tgGuard = isObj(chat.thinkingGuard) ? chat.thinkingGuard.enabled : chat.thinkingGuard
  chat.thinkingGuard = bool(tgGuard, true)
  chat.shareRecentWithModules = bool(chat.shareRecentWithModules, false)
  const rMarker = isObj(chat.replyMarker) ? chat.replyMarker.enabled : chat.replyMarker
  chat.replyMarker = bool(rMarker, false)
  chat.turnTimeoutMinutes = num(chat.turnTimeoutMinutes, 30, 0, 180)
  chat.recallReaction = chat.recallReaction === 'ignore' ? 'ignore' : 'tactful'
  chat.clicheFilters = (Array.isArray(chat.clicheFilters) ? chat.clicheFilters : String(chat.clicheFilters || '').split(/[\n,，;；]+/))
    .map((s) => String(s).trim()).filter(Boolean).slice(0, 100)
  chat.humanize = normalizeHumanizeConfig(chat.humanize)
  const rawCompaction = isObj(chat.compaction) ? chat.compaction : {}
  const triggerRatio = Math.round(num(rawCompaction.triggerRatio, 0.55, 0.1, 0.9) * 1000) / 1000
  const rawKeepRatio = Math.round(num(rawCompaction.keepRatio, 0.05, 0.01, 0.5) * 1000) / 1000
  const keepRatio = Math.min(rawKeepRatio, Math.max(0.01, Math.round((triggerRatio - 0.01) * 1000) / 1000))
  chat.compaction = { triggerRatio, keepRatio }

  const rawSec = isObj(chat.secretary) ? chat.secretary : {}
  /** @type {Record<string, { enabled: boolean, provider: string, model: string }>} */
  const secGroups = {}
  if (isObj(rawSec.groups)) {
    for (const [gid, ov] of Object.entries(rawSec.groups)) {
      const k = String(gid || '').trim()
      if (!k || !isObj(ov)) continue
      secGroups[k] = {
        enabled: ov.enabled !== false,
        provider: String(ov.provider || '').trim().slice(0, 80),
        model: String(ov.model || '').trim().slice(0, 120),
      }
    }
  }
  chat.secretary = {
    enabled: bool(rawSec.enabled, false),
    provider: String(rawSec.provider || '').trim().slice(0, 80),
    model: String(rawSec.model || '').trim().slice(0, 120),
    maxRecent: Math.round(num(rawSec.maxRecent, 20, 1, 100)),
    groups: secGroups,
  }

  const mem = /** @type {Record<string, unknown>} */ (c.memory)
  c.memory = { keepChatlogDays: num(mem.keepChatlogDays, 7, -1, 3650) }

  if (!isObj(c.mind)) c.mind = { ...defaults.mind }
  const mind = /** @type {Record<string, unknown>} */ (c.mind)
  mind.embedBackend = mind.embedBackend === 'local' ? 'local' : 'remote'
  mind.embedKey = String(mind.embedKey || '').trim() || oldVectorKey
  mind.visualMemoryDailyCap = Math.round(num(mind.visualMemoryDailyCap === '' ? 30 : mind.visualMemoryDailyCap, 30, 0, 200))

  // 云备份：owner/repo 去空格，令牌按密钥处理（SECRETS 里有登记）。
  // owner/repo 只留 URL 白名单字符（@ : / ? # 空格等能改语义的直接去掉，push 时还有白名单硬校验兜底）；
  // branch 拒 .. 与 - 开头，防 refspec/选项注入。
  const backup = isObj(c.backup) ? c.backup : {}
  c.backup = backup
  if (!isObj(backup.remote)) backup.remote = { ...defaults.backup.remote }
  const br = /** @type {Record<string, unknown>} */ (backup.remote)
  br.enabled = bool(br.enabled, false)
  br.provider = br.provider === 'webdav' ? 'webdav' : 'gitee'
  const rawWd = isObj(br.webdav) ? br.webdav : {}
  const wdUrl = String(rawWd.url || '').trim().slice(0, 500)
  br.webdav = {
    url: /^https?:\/\//i.test(wdUrl) ? wdUrl : '',
    username: String(rawWd.username || '').trim().slice(0, 200),
    password: String(rawWd.password || '').trim(),
    configOnly: bool(rawWd.configOnly, false),
  }
  br.owner = String(br.owner || '').trim().replace(/^https?:\/\//i, '').replace(/^gitee\.com\//i, '').split(/[/?]/)[0].replace(/\.git$/, '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 100)
  br.repo = String(br.repo || '').trim().replace(/\.git$/, '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 100)
  br.token = String(br.token || '').trim()
  br.branch = String(br.branch || '').trim().replace(/^refs\/heads\//, '').replace(/[^A-Za-z0-9._/-]/g, '').replace(/^[.-]+/, '').replace(/\.\.+/g, '.').slice(0, 100) || 'master'
  br.time = hhmm(br.time, '03:30')
  br.keep = Math.round(num(br.keep, 10, 1, 365))
  br.autoCreate = bool(br.autoCreate, true)
  br.forceOverwrite = bool(br.forceOverwrite, false)

  if (!isObj(c.ext)) c.ext = {}
  const ext = /** @type {Record<string, unknown>} */ (c.ext)
  for (const k of Object.keys(ext)) if (!isObj(ext[k])) delete ext[k] // 传 null = 删掉这个扩展的设置

  const EXT_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/
  const FORBIDDEN_EXT_IDS = new Set(['__proto__', 'constructor', 'prototype'])
  const SHA256_RE = /^[a-f0-9]{64}$/i
  const rawExts = isObj(c.extensions) ? c.extensions : {}
  /** @type {Record<string, { hash: string, enabled: boolean }>} */
  const trusted = {}
  if (isObj(rawExts.trusted)) {
    for (const [id, entry] of Object.entries(rawExts.trusted)) {
      if (!EXT_ID_RE.test(id) || FORBIDDEN_EXT_IDS.has(id) || !isObj(entry)) continue
      const hash = String(entry.hash || '').trim().toLowerCase()
      if (!SHA256_RE.test(hash)) continue
      trusted[id] = { hash, enabled: bool(entry.enabled, false) }
    }
  }
  /** @type {Record<string, Record<string, unknown>>} */
  const extSettings = {}
  if (isObj(rawExts.settings)) {
    for (const [id, vals] of Object.entries(rawExts.settings)) {
      if (!EXT_ID_RE.test(id) || FORBIDDEN_EXT_IDS.has(id) || !isObj(vals)) continue
      /** @type {Record<string, unknown>} */
      const clean = {}
      for (const [sk, sv] of Object.entries(vals)) {
        if (sk === '__proto__' || sk === 'constructor' || sk === 'prototype') continue
        clean[sk] = sv
      }
      extSettings[id] = clean
    }
  }
  c.extensions = {
    safeMode: bool(rawExts.safeMode, false),
    trusted,
    settings: extSettings,
  }

  // 花费估算的价格表：手动填了就用手填的（手填的部分覆盖内置价），没填就用内置 DeepSeek 价
  if (!isObj(c.usage)) c.usage = { pricing: {} }
  const usage = /** @type {Record<string, unknown>} */ (c.usage)
  if (!isObj(usage.pricing)) usage.pricing = {}

  const bridge = /** @type {Record<string, unknown>} */ (c.bridge)
  bridge.dshTools = bool(bridge.dshTools, false)
  bridge.http = bool(bridge.http, false)
  bridge.token = String(bridge.token || '')
  if (!['whitelist', 'owner'].includes(String(bridge.allowTargets))) bridge.allowTargets = 'whitelist'

  const rawWeb = isObj(c.web) ? c.web : {}
  const rawSearchUrl = String(rawWeb.searchUrl || '').trim().slice(0, 500)
  let validSearchUrl = ''
  if (rawSearchUrl) {
    try {
      const parsed = new URL(rawSearchUrl)
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password) {
        validSearchUrl = parsed.href
      }
    } catch { /* 非法 URL 忽略并回落内置搜索 */ }
  }
  c.web = {
    enabled: bool(rawWeb.enabled, true),
    searchUrl: validSearchUrl,
    maxResults: Math.round(num(rawWeb.maxResults === '' ? 5 : rawWeb.maxResults, 5, 1, 8)),
    timeoutSec: Math.round(num(rawWeb.timeoutSec === '' ? 10 : rawWeb.timeoutSec, 10, 3, 25)),
  }
}
