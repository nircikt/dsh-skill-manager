/**
 * Skill 管理动作：启用 / 禁用 / 恢复隔离。
 *
 * 宿主 skills 注册表没有运行时禁用 API（见 docs/host-skills-internals.md），
 * 所以管理动作是文件级的：
 *   · user / agents-home 技能：整目录挪进 <dshHome>/skills-disabled\（宿主
 *     扫描根之外）——挪出即禁用，挪回即启用
 *   · bundle 技能：不能单技能禁用，改 profile cordis.patch.yml 的
 *     `- id: <pluginId> ... disabled: true`（整 bundle 级）
 *   · 隔离区技能：从 _purge-quarantine\<stamp>\agents-skills\ 搬回用户技能目录
 *
 * 全部动作带路径防逃逸校验：name 只允许 kebab-case，实际路径必须落在预期根内。
 */

import { existsSync, cpSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { disabledDir, isMagpieRouterPath, readProfileMeta, readState, sourceFingerprint, writeState } from './scan.mjs'

// 技能名：kebab-case（kebab 允许点，如某些技能带版本号后缀）
const NAME_RE = /^[a-z0-9][a-z0-9._-]*$/i
// 插件 id：可能是 scoped 包（@liustack/modlens）或普通名（dsh-plugin-rea-kit）。
// 带 scope 的插件此前被 NAME_RE 拒掉，导致「更新/卸载」按钮点了报「非法插件名」。
const PLUGIN_RE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i

function guardUnder(base, target) {
  const b = resolve(base)
  const t = resolve(target)
  if (t !== b && !t.toLowerCase().startsWith(b.toLowerCase() + sep)) {
    throw new Error(`路径越界：${target} 不在 ${base} 内`)
  }
  return t
}

function assertName(name) {
  if (!NAME_RE.test(String(name || ''))) throw new Error(`非法技能名：${name}`)
  return name
}

/** 技能目录路径（条目带 dir；没有则从 SKILL.md 路径推）。 */
function dirOf(skill) {
  if (skill.dir) return skill.dir.split('/').join(sep)
  if (skill.path) return skill.path.replace(/[\\/]SKILL\.md$/i, '').split('/').join(sep)
  throw new Error(`无法确定技能目录：${skill.name}`)
}

function userSkillsDir(homes, source) {
  return source === 'agents-home（~/.agents\\skills）'
    ? join(homes.agentsHome, 'skills')
    : join(homes.dshHome, 'skills')
}

/**
 * 把插件 bundle 里的技能复制成用户技能目录里的独立副本。
 *
 * 这是「技能与插件解绑」的核心动作：复制完成后宿主从 DSH_HOME\skills 直接读到它，
 * 插件的启停、更新、甚至卸载都不再影响这份技能。来源记进 .skill-manager.json，
 * 供界面标注与重新同步。
 */
export function installBundleSkill(homes, skill) {
  assertName(skill.name)
  if (skill.source !== 'bundle') throw new Error(`只支持从插件内安装，当前来源：${skill.source}`)
  const from = dirOf(skill)
  const destRoot = join(homes.dshHome, 'skills')
  mkdirSync(destRoot, { recursive: true })
  const target = guardUnder(destRoot, join(destRoot, skill.name))
  if (existsSync(target)) throw new Error(`用户技能目录已存在同名技能：${skill.name}`)

  // 整目录复制：SKILL.md 连同随附脚本一起搬
  cpSync(from, target, { recursive: true })
  if (!existsSync(join(target, 'SKILL.md'))) {
    rmSync(target, { recursive: true, force: true })
    throw new Error('复制后缺少 SKILL.md，已回滚')
  }

  const state = readState(homes.dshHome)
  state.copies[skill.name] = {
    from: skill.bundle ?? 'unknown',
    fromDir: from.split(sep).join('/'),
    syncedHash: sourceFingerprint(from),
    at: new Date().toISOString(),
  }
  writeState(homes.dshHome, state)
  return { ok: true, moved: `${from} -> ${target}（独立副本）` }
}

/** 用插件里的最新版本覆盖已有副本（插件更新后重新同步）。 */
export function resyncBundleSkill(homes, skill) {
  assertName(skill.name)
  if (skill.source !== 'bundle') throw new Error(`只支持从插件内同步，当前来源：${skill.source}`)
  const from = dirOf(skill)
  const target = join(homes.dshHome, 'skills', skill.name)
  if (!existsSync(target)) return installBundleSkill(homes, skill)
  cpSync(from, target, { recursive: true, force: true })
  const state = readState(homes.dshHome)
  state.copies[skill.name] = {
    ...(state.copies[skill.name] ?? {}),
    from: skill.bundle ?? 'unknown',
    fromDir: from.split(sep).join('/'),
    syncedHash: sourceFingerprint(from),
    at: new Date().toISOString(),
  }
  writeState(homes.dshHome, state)
  return { ok: true, moved: `${from} -> ${target}（已覆盖同步）` }
}

/**
 * 卸载：彻底删除用户技能目录里的独立副本（只删副本，不碰原生用户技能）。
 *
 * 与「禁用」的区别：禁用是挪进 skills-disabled 可随时启用；卸载是直接删掉副本，
 * 但插件原件还在，之后可以从插件重新「启用」再装一份。
 * name 可以是单个技能名，也可以带 `plugin:` 前缀表示卸载某插件的全部副本。
 */
export function uninstallCopy(homes, name) {
  const raw = String(name ?? '')
  if (raw.startsWith('plugin:')) {
    const pluginId = raw.slice(7)
    if (!PLUGIN_RE.test(pluginId)) throw new Error(`非法插件名：${pluginId}`)
    const state = readState(homes.dshHome)
    const names = Object.entries(state.copies)
      .filter(([, info]) => info?.from === pluginId)
      .map(([skillName]) => skillName)
    const removed = []
    for (const skillName of names) {
      const target = guardUnder(join(homes.dshHome, 'skills'), join(homes.dshHome, 'skills', skillName))
      if (existsSync(target)) {
        rmSync(target, { recursive: true, force: true })
        removed.push(skillName)
      }
      delete state.copies[skillName]
    }
    writeState(homes.dshHome, state)
    if (removed.length === 0) throw new Error(`插件「${pluginId}」没有已安装的副本`)
    return { ok: true, moved: `已卸载 ${pluginId} 的 ${removed.length} 个技能副本：${removed.join('、')}` }
  }

  assertName(raw)
  const state = readState(homes.dshHome)
  const info = state.copies[raw]
  if (!info) throw new Error(`「${raw}」不是独立副本（原生用户技能请用「禁用」，不会删除文件）`)
  const target = guardUnder(join(homes.dshHome, 'skills'), join(homes.dshHome, 'skills', raw))
  if (!existsSync(target)) throw new Error(`副本目录不存在：${target}`)
  rmSync(target, { recursive: true, force: true })
  delete state.copies[raw]
  writeState(homes.dshHome, state)
  return { ok: true, moved: `已卸载副本 ${raw}（插件原件仍在，可重新启用）` }
}

/**
 * 卸载任意来源的单个技能：按来源定位根目录，整目录删除，并清掉副本记录。
 *
 * 与 uninstallCopy 的分工：那个只认状态文件里登记过的「独立副本」；这个面向
 * 界面上每一个技能 —— 原生用户技能、agents-home 技能、禁用区、隔离区都能卸载。
 * 插件原件（source=bundle 且在 node_modules 里）不允许卸载，删它等于破坏插件安装。
 */
export function uninstallSkill(homes, skill) {
  const name = assertName(skill?.name)
  const source = String(skill.source ?? '')

  let root
  if (source.startsWith('独立副本') || source.startsWith('user')) {
    root = join(homes.dshHome, 'skills')
  } else if (source.startsWith('agents-home')) {
    root = join(homes.agentsHome, 'skills')
  } else if (source.startsWith('禁用区')) {
    root = disabledDir(homes.dshHome)
  } else if (source.startsWith('隔离')) {
    root = join(homes.dshHome, '_purge-quarantine')
  } else if (source === 'bundle') {
    throw new Error(`「${name}」在插件包内，删掉会破坏插件安装。请用「启用」装成独立副本后再卸载。`)
  } else {
    throw new Error(`无法卸载：未知来源「${source}」`)
  }

  // 隔离区目录带时间戳子层，实际目录取自条目本身
  const dir = dirOf(skill)
  guardUnder(root, dir)
  if (!existsSync(dir)) throw new Error(`技能目录不存在：${dir}`)
  rmSync(dir, { recursive: true, force: true })

  // 副本记录一并清掉，避免状态文件留下孤儿条目
  const state = readState(homes.dshHome)
  if (state.copies[name]) {
    delete state.copies[name]
    writeState(homes.dshHome, state)
  }
  return { ok: true, moved: `已彻底删除 ${name}：${dir}` }
}

/**
 * 更新某插件的全部副本（用插件当前版本覆盖）。
 * 带 `plugin:` 前缀的 name 表示整组。
 */
export function updatePluginCopies(homes, name) {
  const raw = String(name ?? '')
  if (!raw.startsWith('plugin:')) throw new Error('整组更新需要 plugin: 前缀')
  const pluginId = raw.slice(7)
  if (!PLUGIN_RE.test(pluginId)) throw new Error(`非法插件名：${pluginId}`)
  const state = readState(homes.dshHome)
  const names = Object.entries(state.copies)
    .filter(([, info]) => info?.from === pluginId)
    .map(([skillName]) => skillName)
  const updated = []
  for (const skillName of names) {
    const info = state.copies[skillName]
    const from = String(info.fromDir ?? '').split('/').join(sep)
    const target = join(homes.dshHome, 'skills', skillName)
    if (!from || !existsSync(from)) continue
    guardUnder(join(homes.dshHome, 'skills'), target)
    cpSync(from, target, { recursive: true, force: true })
    state.copies[skillName].syncedHash = sourceFingerprint(from)
    state.copies[skillName].at = new Date().toISOString()
    updated.push(skillName)
  }
  writeState(homes.dshHome, state)
  if (updated.length === 0) throw new Error(`插件「${pluginId}」没有可更新的副本`)
  return { ok: true, moved: `已更新 ${pluginId} 的 ${updated.length} 个技能：${updated.join('、')}` }
}

/**
 * 落成实体副本：把 magpie 联动的 junction 换成真实目录。
 *
 * magpie 的 MCP 技能导入建的是指向 ...\magpie\skill-router\<hash>\ 的 junction。
 * 链接能用，但 magpie 重导后 hash 目录会变，旧链接就死了。落成实体副本后
 * 技能彻底本地化，magpie 之后的导入/重导都不再影响它。
 *
 * 安全边界（每一步都硬校验，防止把真实目录误删）：
 *   · lstat 必须是符号链接（junction/symlink），真实目录直接拒绝
 *   · realpath 必须落在 magpie skill-router 下，其它目标的链接拒绝
 *   · 删链接用 rmdirSync（只删 reparse point，不碰目标内容）
 *   · 复制失败自动用 symlinkSync(..., 'junction') 把链接重建回去
 *   · 来源记进 .skill-manager.json（from = 'magpie skill-router'），面板显示为独立副本
 */
export function materializeSkill(homes, skill) {
  const name = assertName(skill?.name)
  const dir = dirOf(skill)
  guardUnder(join(homes.dshHome, 'skills'), dir)
  if (!existsSync(dir)) throw new Error(`技能目录不存在：${dir}`)
  const st = lstatSync(dir)
  if (!st.isSymbolicLink()) throw new Error(`「${name}」不是链接目录（已是真实目录），无需落成实体副本`)

  let target
  try { target = realpathSync(dir) } catch (error) {
    throw new Error(`链接目标已不存在（死链接），请先删掉再从 magpie 重新导入：${error.message}`)
  }
  if (!isMagpieRouterPath(target)) {
    throw new Error(`链接目标不在 magpie skill-router 下，拒绝落成（防止误删非 magpie 目录）：${target}`)
  }

  rmdirSync(dir) // 只删 junction 本身，目标目录原样保留
  try {
    cpSync(target, dir, { recursive: true })
  } catch (error) {
    // 回滚：把 junction 重建回去，技能不丢
    try { symlinkSync(target, dir, 'junction') } catch { /* 连链接都建不回：如实上报 */ }
    throw new Error(`复制失败：${error.message}（已尝试重建 junction）`)
  }
  if (!existsSync(join(dir, 'SKILL.md'))) {
    rmSync(dir, { recursive: true, force: true })
    try { symlinkSync(target, dir, 'junction') } catch { /* 同上 */ }
    throw new Error('复制后缺少 SKILL.md，已回滚为 junction')
  }

  const state = readState(homes.dshHome)
  state.copies[name] = {
    from: 'magpie skill-router',
    fromDir: target.split(sep).join('/'),
    syncedHash: sourceFingerprint(target),
    at: new Date().toISOString(),
    materializedFromJunction: true,
  }
  writeState(homes.dshHome, state)
  return { ok: true, moved: `${dir}（junction → 实体副本，来源 ${target}）` }
}

/** 禁用任意「在用户技能目录里」的技能：整目录挪进禁用区。 */
export function disableUserSkill(homes, skill) {
  assertName(skill.name)
  const from = dirOf(skill)
  if (!existsSync(from)) throw new Error(`技能目录不存在：${from}`)
  const srcDir = userSkillsDir(homes, skill.source)
  // 独立副本 / 用户技能都在 DSH_HOME\skills 下；只有 agents-home 走另一根
  guardUnder(skill.copyOf ? join(homes.dshHome, 'skills') : srcDir, from)
  const target = guardUnder(disabledDir(homes.dshHome), join(disabledDir(homes.dshHome), skill.name))
  if (existsSync(target)) throw new Error(`禁用区已有同名技能：${skill.name}`)
  renameSync(from, target)
  return { ok: true, moved: `${from} -> ${target}` }
}

/** 启用：把禁用区的技能整目录搬回用户技能目录。 */
export function enableUserSkill(homes, skill) {
  assertName(skill.name)
  const from = guardUnder(disabledDir(homes.dshHome), join(disabledDir(homes.dshHome), skill.name))
  if (!existsSync(from)) throw new Error(`禁用区没有这个技能：${skill.name}`)
  const destDir = join(homes.dshHome, 'skills')
  mkdirSync(destDir, { recursive: true })
  const target = guardUnder(destDir, join(destDir, skill.name))
  if (existsSync(target)) throw new Error(`目标已存在同名技能：${skill.name}`)
  renameSync(from, target)
  return { ok: true, moved: `${from} -> ${target}` }
}

/** 恢复隔离区技能：整目录搬回用户技能目录。 */
export function restoreQuarantined(homes, skill) {
  assertName(skill.name)
  if (skill.source !== '隔离（dsh-purge）') throw new Error('只支持恢复隔离区技能')
  const from = dirOf(skill)
  const qRoot = join(homes.dshHome, '_purge-quarantine')
  guardUnder(qRoot, from)
  const destDir = join(homes.dshHome, 'skills')
  mkdirSync(destDir, { recursive: true })
  const target = guardUnder(destDir, join(destDir, skill.name))
  if (existsSync(target)) throw new Error(`用户技能目录已存在同名：${skill.name}`)
  renameSync(from, target)
  return { ok: true, moved: `${from} -> ${target}` }
}

export function listDisabledDir(homes) {
  const dir = disabledDir(homes.dshHome)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
}

