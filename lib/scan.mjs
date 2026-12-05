/**
 * Disk-side skill inventory scanner.
 *
 * 扫描宿主 skill 的全部落盘来源，产出「磁盘全集」；与宿主 ctx.skills.list()
 * 的权威清单做差集，差集就是「未进入会话的技能」，再按来源与 profile 声明
 * 推导可行动的原因。全部同步 fs、只扫直接子层，最坏几十毫秒。
 */

import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** 宿主内置（app.asar）技能：磁盘扫描不可见，静态列出以补全集。 */
export const BUILTIN_SKILLS = [
  { name: 'office', note: 'DSH 官方 Office 技能集' },
  { name: 'office-docx', note: 'Word 文档' },
  { name: 'office-pptx', note: 'PPT 演示文稿' },
  { name: 'office-xlsx', note: 'Excel 表格' },
  { name: 'autoglm-browser-agent', note: '浏览器自动化代理' },
  { name: 'dsh-doc', note: 'DSH 官方文档技能' },
]

export function resolveHomes(env = process.env, profileFallback = 'desktop') {
  const dshHome = env.DSH_HOME || join(homedir(), '.dsh')
  const profile = env.DSH_PROFILE || profileFallback
  const agentsHome = env.DSH_AGENTS_HOME || join(homedir(), '.agents')
  return {
    dshHome,
    profile,
    profileDir: join(dshHome, 'profiles', profile),
    agentsHome,
  }
}

/**
 * 解析 SKILL.md frontmatter。返回 hasName/hasDescription 供分类，
 * claudeFormat = 出现 allowed-tools / compatibility 这类宿主不认的字段。
 */
export function parseSkillMd(file) {
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return { ok: false, error: '无法读取文件' }
  }
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return { ok: true, meta: {}, claudeFormat: false, hasName: false, hasDescription: false, body: text }
  const meta = {}
  const fmLines = match[1].split(/\r?\n/)
  for (let i = 0; i < fmLines.length; i += 1) {
    const kv = fmLines[i].match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/)
    if (!kv) continue
    let value = kv[2].trim()
    // YAML 多行块：`description: >-` / `|` / `>-` 后面跟缩进行。
    // 不处理的话简介会只剩一个 ">-"（autoglm-browser-agent 就是这种写法）。
    if (/^[>|][-+]?$/.test(value)) {
      const parts = []
      let j = i + 1
      while (j < fmLines.length && /^\s+\S/.test(fmLines[j])) {
        parts.push(fmLines[j].trim())
        j += 1
      }
      // `|` 保留换行，`>` 折叠成空格
      value = value.startsWith('|') ? parts.join('\n') : parts.join(' ')
      i = j - 1
    }
    meta[kv[1]] = value.replace(/^['"]|['"]$/g, '')
  }
  return {
    ok: true,
    meta,
    claudeFormat: 'allowed-tools' in meta || 'compatibility' in meta,
    hasName: Boolean(meta.name),
    hasDescription: Boolean(meta.description),
    body: match[2],
  }
}

function skillFromDir(dir, source, extra = {}) {
  const file = join(dir, 'SKILL.md')
  if (!existsSync(file)) return null
  const parsed = parseSkillMd(file)
  const name = parsed.ok && parsed.meta.name ? parsed.meta.name : dir.split(/[\\/]/).pop()
  return {
    name,
    status: 'unknown',
    reason: '',
    source,
    dir: dir.split('\\').join('/'),
    path: file.split('\\').join('/'),
    description: parsed.ok ? (parsed.meta.description ?? '') : '',
    whenToUse: parsed.ok ? (parsed.meta.whenToUse ?? '') : '',
    claudeFormat: parsed.ok ? parsed.claudeFormat : false,
    frontmatterOk: parsed.ok && parsed.hasName && parsed.hasDescription,
    ...extra,
  }
}

function scanRootSkillsDir(baseDir, source, extra = {}) {
  const out = []
  if (!existsSync(baseDir)) return out
  for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const skill = skillFromDir(join(baseDir, entry.name), source, extra)
    if (skill) out.push(skill)
  }
  return out
}

/** 扫 profile node_modules 里各 bundle 自带的 skills/。 */
function scanBundleSkills(nodeModulesDir, profileMeta) {
  const out = []
  if (!existsSync(nodeModulesDir)) return out
  const push = (pkgName, pkgDir) => {
    const skillsDir = join(pkgDir, 'skills')
    if (!existsSync(skillsDir)) return
    const declared = profileMeta.bundles.includes(pkgName)
    const pluginId = readPluginId(pkgDir) || pkgName
    for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const skill = skillFromDir(join(skillsDir, entry.name), 'bundle', { bundle: pkgName, pluginId, declared })
      if (skill) out.push(skill)
    }
  }
  for (const entry of readdirSync(nodeModulesDir, { withFileTypes: true })) {
    if (entry.name.startsWith('@')) {
      const scopeDir = join(nodeModulesDir, entry.name)
      for (const sub of readdirSync(scopeDir, { withFileTypes: true })) {
        if (sub.isDirectory()) push(`${entry.name}/${sub.name}`, join(scopeDir, sub.name))
      }
    } else if (entry.isDirectory()) {
      push(entry.name, join(nodeModulesDir, entry.name))
    }
  }
  return out
}

/** 读 bundle 入口的 `export const name = '...'`（cordis patch 的 id 就是它）。 */
function readPluginId(pkgDir) {
  try {
    const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
    const main = pkg.main ?? 'index.mjs'
    const text = readFileSync(join(pkgDir, main), 'utf8')
    const m = text.match(/export\s+const\s+name\s*=\s*['"]([^'"]+)['"]/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

export function readProfileMeta(profileDir) {
  const meta = { bundles: [], dependencies: {}, disabledBundleIds: new Set(), patchIssues: [] }
  try {
    const pkg = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8'))
    meta.bundles = pkg.dsh?.profile?.bundles ?? []
    meta.dependencies = pkg.dependencies ?? {}
  } catch (error) {
    meta.patchIssues.push(`profile package.json 不可读: ${error.message}`)
  }
  const patchFile = join(profileDir, 'cordis.patch.yml')
  if (existsSync(patchFile)) {
    try {
      const lines = readFileSync(patchFile, 'utf8').split(/\r?\n/)
      let currentId = null
      let topLevel = false
      for (const line of lines) {
        if (/^- insert:/.test(line)) { topLevel = false; currentId = null; continue }
        const topId = line.match(/^- id:\s*(\S+)/)
        if (topId) { topLevel = true; currentId = topId[1]; continue }
        const nestedId = line.match(/^\s{3,}- id:\s*(\S+)/)
        if (nestedId) { topLevel = false; currentId = null; continue }
        if (topLevel && currentId && /^\s*disabled:\s*true/.test(line)) {
          meta.disabledBundleIds.add(currentId)
        }
      }
    } catch (error) {
      meta.patchIssues.push(`cordis.patch.yml 不可读: ${error.message}`)
    }
  }
  return meta
}

/** 宿主扫描根之外、由管理动作使用的禁用区。 */
export function disabledDir(dshHome) {
  const dir = join(dshHome, 'skills-disabled')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

/** 折叠进扫描结果：给禁用区技能造条目（来源标为「禁用区（可启用）」）。 */
export function appendDisabledEntries(result) {
  const dir = disabledDir(result.homes.dshHome)
  if (!existsSync(dir)) return result
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const skill = skillFromDir(join(dir, entry.name), '禁用区（可启用）', { disabledEntry: true, restoreSource: 'user（DSH_HOME\\skills）' })
    if (skill) result.skills.push(skill)
  }
  return result
}

/**
 * 扫描磁盘全集。返回 { skills, builtins, profileMeta, homes }。
 * 每个条目此时只有磁盘事实；status/reason 由 classify() 结合宿主清单填写。
 */
export function scanDisk(homes) {
  const profileMeta = readProfileMeta(homes.profileDir)
  const skills = [
    ...scanRootSkillsDir(join(homes.dshHome, 'skills'), 'user（DSH_HOME\\skills）'),
    ...scanBundleSkills(join(homes.profileDir, 'node_modules'), profileMeta),
    ...scanRootSkillsDir(join(homes.agentsHome, 'skills'), 'agents-home（~/.agents\\skills）'),
  ]
  const quarantineRoot = join(homes.dshHome, '_purge-quarantine')
  if (existsSync(quarantineRoot)) {
    for (const stamp of readdirSync(quarantineRoot, { withFileTypes: true })) {
      if (!stamp.isDirectory()) continue
      skills.push(...scanRootSkillsDir(join(quarantineRoot, stamp.name, 'agents-skills'), '隔离（dsh-purge）'))
    }
  }
  appendDisabledEntries({ skills, homes })
  return { skills, builtins: BUILTIN_SKILLS, profileMeta, homes }
}

/**
 * 给磁盘条目定性 + 标注可用动作。
 *
 * 判定口径（重要）：主判据是**技能在磁盘上的生效位置**，不是宿主清单。
 * `ctx.skills.list()` 不带 scope 时只读 global layer（见 dsh-skill 的
 * SkillViewOptions 注释：「omitted reads the global layer alone」），用户技能
 * 目录由 filesystem provider 提供、根本不在 global layer 里 —— 若拿它做差集，
 * 用户技能会全被误判成「未启用」。所以：
 *
 *   · 在用户/agents-home 目录、或 bundle 已声明且未禁用 → enabled（宿主会加载）
 *   · 在 DSH_HOME\skills-disabled                          → disabled（本插件禁用）
 *   · 在 _purge-quarantine                                  → quarantined
 *   · list() 命中与否只作为 inHostCatalog 附加信息
 *
 * activeSummaries: SkillSummary[]（可为空/不完整）。
 */
export function classify(result, activeSummaries) {
  const catalog = new Map(activeSummaries.map((s) => [s.name, s]))
  for (const skill of result.skills) {
    const hit = catalog.get(skill.name)
    // 附加信息：是否确在宿主 global layer 清单里
    skill.inHostCatalog = Boolean(hit)
    if (hit) {
      skill.provider = hit.provider ?? ''
      skill.modelInvocable = hit.invocation?.modelInvocable ?? true
      skill.userInvocable = hit.invocation?.userInvocable ?? true
    }
    skill.actions = []

    if (skill.source === '禁用区（可启用）') {
      skill.status = 'disabled'
      skill.reason = '已被本插件禁用：目录挪到了 DSH_HOME\\skills-disabled（在宿主扫描根之外）。点「启用」即可搬回。'
      skill.actions.push({ action: 'enable', label: '启用', kind: 'primary' })
      continue
    }

    if (skill.source === '隔离（dsh-purge）') {
      skill.status = 'quarantined'
      skill.reason = '被 dsh-purge 移入隔离区，宿主扫描不到。点「恢复」搬回用户技能目录。'
      skill.actions.push({ action: 'restore', label: '恢复到用户技能目录', kind: 'primary' })
      continue
    }

    if (skill.source === 'bundle') {
      const bundleDisabled =
        result.profileMeta.disabledBundleIds.has(skill.pluginId) ||
        result.profileMeta.disabledBundleIds.has(skill.bundle)
      if (!skill.declared) {
        skill.status = 'disabled'
        skill.reason = `所属插件「${skill.bundle}」未在 profile 的 bundles 声明，宿主不会加载它。`
      } else if (bundleDisabled) {
        skill.status = 'disabled'
        skill.reason = `所属插件「${skill.bundle}」被 cordis.patch.yml 的 disabled: true 停用。点「启用整个 …」恢复（需重启 DSH）。`
      } else {
        skill.status = 'enabled'
        const notes = ['插件已声明且未禁用，宿主会随插件加载它。']
        if (!skill.frontmatterOk) notes.push('⚠ SKILL.md frontmatter 缺 name 或 description，宿主发现器可能跳过。')
        else if (skill.claudeFormat) notes.push('⚠ 带 Claude Code 格式字段（allowed-tools/compatibility），宿主可能过滤。')
        skill.reason = notes.join('')
      }
      skill.actions.push({
        action: bundleDisabled || !skill.declared ? 'enable-bundle' : 'disable-bundle',
        label:
          bundleDisabled || !skill.declared
            ? `启用整个 ${skill.bundle}`
            : `禁用整个 ${skill.bundle}`,
        kind: bundleDisabled || !skill.declared ? 'primary' : 'danger',
        note: 'bundle 级操作，影响该插件全部技能；启用需重启 DSH',
      })
      continue
    }

    // 用户技能 / agents-home：只要目录在扫描根内，宿主 watcher 就会加载
    skill.status = 'enabled'
    if (!skill.frontmatterOk) {
      skill.reason = '⚠ SKILL.md frontmatter 缺 name 或 description，宿主发现器会跳过它。补上即可。'
    } else if (skill.claudeFormat) {
      skill.reason = '⚠ 带 Claude Code 格式字段（allowed-tools/compatibility），宿主发现器可能过滤。'
    } else {
      skill.reason = ''
    }
    skill.actions.push({ action: 'disable', label: '禁用', kind: 'danger' })
  }

  for (const builtin of result.builtins) {
    const hit = catalog.get(builtin.name)
    // 内置技能随宿主分发，只要宿主在跑就是启用的
    builtin.status = 'enabled'
    builtin.inHostCatalog = Boolean(hit)
    builtin.reason = ''
    builtin.actions = []
    if (hit) builtin.provider = hit.provider ?? ''
  }
  return result
}

/**
 * 组装 API payload。
 *
 * `skills.list({})` 只读 global layer，用户技能不在其中，因此它只用来标
 * `inHostCatalog`（附加信息），失败也不影响主判定。
 */
export async function buildPayload(skillsService, env, profileFallback) {
  const homes = resolveHomes(env, profileFallback)
  const result = scanDisk(homes)
  let catalog = []
  let catalogError = null
  if (skillsService && typeof skillsService.list === 'function') {
    try {
      catalog = await skillsService.list({})
    } catch (error) {
      catalogError = error instanceof Error ? error.message : String(error)
    }
  } else {
    catalogError = 'skills 服务不可用或无 list()'
  }
  const merged = classify(result, catalog)
  const count = (st) => merged.skills.filter((s) => s.status === st).length
  return {
    plugin: 'dsh-skill-manager',
    generatedAt: new Date().toISOString(),
    homes: { dshHome: homes.dshHome, profile: homes.profile, agentsHome: homes.agentsHome },
    catalogError,
    summary: {
      enabled: count('enabled'),
      disabled: count('disabled'),
      quarantined: count('quarantined'),
      diskSkills: merged.skills.length,
      builtins: merged.builtins.length,
      inCatalog: catalog.length,
    },
    skills: merged.skills,
    builtins: merged.builtins,
    profile: {
      bundles: merged.profileMeta.bundles,
      disabledBundleIds: [...merged.profileMeta.disabledBundleIds],
      patchIssues: merged.profileMeta.patchIssues,
    },
    catalogRaw: catalog.map((s) => ({
      name: s.name,
      provider: s.provider ?? '',
      source: s.source ?? '',
      whenToUse: s.whenToUse ?? '',
      modelInvocable: s.invocation?.modelInvocable ?? true,
      userInvocable: s.invocation?.userInvocable ?? true,
    })),
  }
}
