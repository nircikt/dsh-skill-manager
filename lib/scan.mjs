/**
 * Disk-side skill inventory scanner.
 *
 * 扫描宿主 skill 的全部落盘来源，产出「磁盘全集」；与宿主 ctx.skills.list()
 * 的权威清单做差集，差集就是「未进入会话的技能」，再按来源与 profile 声明
 * 推导可行动的原因。全部同步 fs、只扫直接子层，最坏几十毫秒。
 */

import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join, sep } from 'node:path'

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

/**
 * 判断一个链接的真实目标是否落在 magpie 的 skill-router 下。
 *
 * magpie 的 MCP 技能导入会在 DSH_HOME\skills\ 下建 junction，指向
 * ...\magpie\skill-router\<hash>[-slash]\<name>（真实路径可能在别的盘，
 * 例如 D:\...\0\01-magpie\skill-router\...）。判定用 realpath 后的整串
 * 小写包含即可，不做精确路径匹配 —— magpie 配置根的位置机器间会漂。
 */
export function isMagpieRouterPath(realPath) {
  const s = String(realPath || '').toLowerCase()
  return s.includes('magpie') && s.includes('skill-router')
}

/**
 * 读一个技能目录的链接信息。是 junction/symlink 才返回，否则 null。
 * broken link（目标已删）时 real 为空串、existsSync(SKILL.md) 也会 false，
 * 调用方（skillFromDir）本来就跳过 —— 这里不额外处理。
 */
export function readLinkInfo(dir) {
  try {
    const st = lstatSync(dir)
    if (!st.isSymbolicLink()) return null
    let target = ''
    try { target = readlinkSync(dir) } catch { /* 竞态：刚被删 */ }
    let real = ''
    try { real = realpathSync(dir) } catch { /* broken link */ }
    return {
      kind: 'junction',
      target: String(target || ''),
      real: String(real || ''),
      magpieRouter: isMagpieRouterPath(real || target),
    }
  } catch {
    return null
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
  // 关键：junction/symlink 的 dirent 是 isDirectory=false + isSymbolicLink=true
  // （Windows 实测）。只认 isDirectory 会把链接形态的技能整体漏掉 ——
  // 2026-12-06 magpie MCP 技能导入建了 14 个 junction，旧扫描器全部跳过，
  // 面板于是把它们全误判成「未启用」。这里两种都要收。
  for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
    const full = join(baseDir, entry.name)
    const skill = skillFromDir(full, source, extra)
    if (!skill) continue
    const link = readLinkInfo(full)
    if (link) {
      skill.link = link
      if (link.magpieRouter) {
        skill.magpieLink = true
        skill.source = 'magpie 联动（junction）'
      }
    }
    out.push(skill)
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

/**
 * 插件原件的版本指纹：目录内所有 SKILL.md 等文件的内容哈希。
 * 同步后记进 state；扫描时若副本记录的 hash 与当前原件一致，就认为已是最新，
 * 不再显示「同步/更新」按钮。插件升级后 hash 变化，按钮自动回来。
 */
export function sourceFingerprint(dir) {
  try {
    const files = readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort()
    const h = createHash('sha256')
    for (const name of files) {
      h.update(name)
      try {
        h.update(readFileSync(join(dir, name)))
      } catch {
        h.update('<unreadable>')
      }
    }
    return h.digest('hex').slice(0, 16)
  } catch {
    return ''
  }
}

/** 宿主扫描根之外、由管理动作使用的禁用区。 */
export function disabledDir(dshHome) {
  const dir = join(dshHome, 'skills-disabled')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * 管理状态文件：记录「用户目录里的某个技能是从哪个插件 bundle 复制来的」。
 *
 * 架构：bundle 技能不再靠插件启停控制。启用 = 把 bundle 里的技能目录复制到
 * DSH_HOME\skills\<name>，宿主从用户目录读到它就是独立生效的；禁用 = 挪进
 * skills-disabled。这份状态只用来在界面上说明来源、以及支持重新同步。
 */
export function stateFile(dshHome) {
  return join(dshHome, '.skill-manager.json')
}

export function readState(dshHome) {
  try {
    const raw = readFileSync(stateFile(dshHome), 'utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { copies: {} }
    return { copies: parsed.copies && typeof parsed.copies === 'object' ? parsed.copies : {} }
  } catch {
    return { copies: {} }
  }
}

export function writeState(dshHome, state) {
  const file = stateFile(dshHome)
  writeFileSync(file, JSON.stringify({ version: 1, ...state }, null, 2), 'utf8')
  return file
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
  const state = readState(homes.dshHome)
  const userSkillDir = join(homes.dshHome, 'skills')
  const userSkills = scanRootSkillsDir(userSkillDir, 'user（DSH_HOME\\skills）')
  const userNames = new Set(userSkills.map((s) => s.name))

  // 用户目录里的副本：标出来自哪个 bundle（这样面板能说明「这是插件技能的独立副本」）
  for (const skill of userSkills) {
    const copy = state.copies[skill.name]
    if (copy?.from) {
      skill.source = `独立副本（来自 ${copy.from}）`
      skill.copyOf = copy.from
      const originalDir = copy.fromDir ? copy.fromDir.split('/').join(sep) : ''
      const nowHash = originalDir && existsSync(originalDir) ? sourceFingerprint(originalDir) : ''
      skill.upToDate = Boolean(copy.syncedHash && nowHash && copy.syncedHash === nowHash)
    }
  }

  const bundleSkills = scanBundleSkills(join(homes.profileDir, 'node_modules'), profileMeta)
  // bundle 里的技能：如果用户目录已有同名副本，说明它已经被独立启用 —— 此时不再单列
  // bundle 条目，由用户目录那份副本代表（否则同一技能会出现两行）。
  const installed = new Set(userNames)
  const bundleOnly = []
  const bundleIndex = new Map()
  for (const skill of bundleSkills) {
    bundleIndex.set(skill.name, skill)
    if (installed.has(skill.name)) continue
    skill.installedAs = false
    bundleOnly.push(skill)
  }

  const skills = [
    ...userSkills,
    ...bundleOnly,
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
  return { skills, builtins: BUILTIN_SKILLS, profileMeta, homes, bundleIndex }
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

    // 每个技能都能卸载：彻底删除目录，不可恢复（与「禁用」的挪走可逆不同）
    const uninstallAction = {
      action: 'uninstall',
      label: '卸载',
      kind: 'danger',
      note: '彻底删除该技能的目录，不可撤销',
    }

    if (skill.source === '禁用区（可启用）') {
      skill.status = 'disabled'
      skill.reason = '已被本插件禁用：目录挪到了 DSH_HOME\\skills-disabled（在宿主扫描根之外）。点「启用」即可搬回。'
      skill.actions.push({ action: 'enable', label: '启用', kind: 'primary' })
      skill.actions.push(uninstallAction)
      continue
    }

    if (skill.source === '隔离（dsh-purge）') {
      skill.status = 'quarantined'
      skill.reason = '被 dsh-purge 移入隔离区，宿主扫描不到。点「恢复」搬回用户技能目录。'
      skill.actions.push({ action: 'restore', label: '恢复', kind: 'primary' })
      skill.actions.push(uninstallAction)
      continue
    }

    if (skill.source === 'bundle') {
      // 统一口径：bundle 技能与插件启停解耦。装成独立副本 = 启用；否则 = 未启用。
      if (skill.installedAs) {
        skill.status = 'enabled'
        skill.reason = `已作为独立副本装入用户技能目录，宿主直接读取它（插件启停不影响）。`
      } else {
        skill.status = 'disabled'
        skill.reason = `插件内技能尚未启用。点「启用」会把它复制到 DSH_HOME\\skills\\ 成为独立副本，宿主立即读取。`
        if (!skill.frontmatterOk) skill.reason += ' ⚠ SKILL.md 缺 name/description，装上也可能被跳过。'
        else if (skill.claudeFormat) skill.reason += ' ⚠ 带 Claude Code 格式字段，宿主可能过滤。'
      }
      skill.actions.push({
        action: skill.installedAs ? 'disable' : 'enable',
        label: skill.installedAs ? '禁用' : '启用',
        kind: skill.installedAs ? 'danger' : 'primary',
        note: skill.installedAs ? '从用户技能目录移除（副本挪进禁用区，可再启用）' : '复制到用户技能目录成为独立副本',
      })
      // 插件包内的原件不提供卸载：删它会破坏插件安装，装成副本后才有删除的意义
      continue
    }

    // magpie 联动 junction：magpie 的 MCP 技能导入建的链接，宿主照样读。
    // 是「启用中」—— 之前版本把它误判成未启用，因为扫描器根本看不见链接。
    if (skill.magpieLink) {
      skill.status = 'enabled'
      skill.reason = skill.link?.real
        ? 'magpie 技能导入建的 junction，宿主正常读取（目标见下方链接路径）。想脱离 magpie 独立生效，点「落成实体副本」。'
        : '⚠ magpie 建的 junction，但链接目标已不存在（magpie 重导后 hash 目录变了）——宿主读不到它。重新在 magpie 导入，或删掉这个死链接。'
      skill.actions.push({
        action: 'materialize',
        label: '落成实体副本',
        kind: 'primary',
        note: '删掉 junction，把链接目标复制成真实目录 —— 脱离 magpie 管理，magpie 重导也不会再动它',
      })
      skill.actions.push({ action: 'disable', label: '禁用', kind: 'danger', note: '把 junction 挪进禁用区（只挪链接本身，不动 magpie 里的源）' })
      skill.actions.push(uninstallAction)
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
    skill.actions.push(uninstallAction)
    // 独立副本：仅在插件原件比副本新时才给「同步」按钮。
    // syncedHash 是上次同步时记下的原件指纹；一致说明已是最新，按钮消失。
    if (skill.copyOf && result.bundleIndex?.has(skill.name) && !skill.upToDate) {
      skill.actions.push({
        action: 'resync',
        label: '同步插件最新版',
        kind: 'primary',
        note: `用 ${skill.copyOf} 里的当前版本覆盖这份副本`,
      })
    }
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
