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

import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { disabledDir, readProfileMeta } from './scan.mjs'

const NAME_RE = /^[a-z0-9][a-z0-9._-]*$/i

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

function userSkillsDir(homes, source) {
  return source === 'agents-home（~/.agents\\skills）'
    ? join(homes.agentsHome, 'skills')
    : join(homes.dshHome, 'skills')
}

/**
 * 在磁盘上找一个技能的当前目录（各来源里第一个名字命中的）。
 * entries 是 scanDisk() 的产物。
 */
export function locateSkill(homes, entries, name) {
  const hit = entries.find((s) => s.name === name)
  if (!hit) throw new Error(`技能不存在：${name}`)
  return hit
}

/** 禁用：user / agents-home 技能整目录挪入禁用区。bundle 技能走 cordis patch。 */
export function disableUserSkill(homes, skill) {
  assertName(skill.name)
  // 移动的是技能目录（含 SKILL.md 与随附脚本），不是单个 SKILL.md 文件。
  const raw = skill.dir ?? (skill.path ? skill.path.replace(/[\\/]SKILL\.md$/i, '') : null)
  const from = raw && existsSync(raw) ? raw.split('/').join(sep) : null
  if (!from) throw new Error(`技能目录不存在：${raw ?? skill.path}`)
  const srcDir = userSkillsDir(homes, skill.source)
  guardUnder(srcDir, from)
  const target = guardUnder(disabledDir(homes.dshHome), join(disabledDir(homes.dshHome), skill.name))
  if (existsSync(target)) throw new Error(`禁用区已有同名技能：${skill.name}`)
  renameSync(from, target)
  return { ok: true, moved: `${from} -> ${target}` }
}

/** 启用：从禁用区搬回原来源目录。 */
export function enableUserSkill(homes, skill) {
  assertName(skill.name)
  const from = guardUnder(disabledDir(homes.dshHome), join(disabledDir(homes.dshHome), skill.name))
  if (!existsSync(from)) throw new Error(`禁用区没有这个技能：${skill.name}`)
  const destDir = userSkillsDir(homes, skill.restoreSource ?? 'user（DSH_HOME\\skills）')
  const target = guardUnder(destDir, join(destDir, skill.name))
  if (existsSync(target)) throw new Error(`目标已存在同名技能：${skill.name}`)
  renameSync(from, target)
  return { ok: true, moved: `${from} -> ${target}` }
}

/** 恢复隔离区技能：整目录搬回用户技能目录。 */
export function restoreQuarantined(homes, skill) {
  assertName(skill.name)
  if (skill.source !== '隔离（dsh-purge）') throw new Error('只支持恢复隔离区技能')
  const raw = skill.dir ?? (skill.path ? skill.path.replace(/[\\/]SKILL\.md$/i, '') : null)
  const from = raw.split('/').join(sep)
  const qRoot = join(homes.dshHome, '_purge-quarantine')
  guardUnder(qRoot, from)
  const destDir = join(homes.dshHome, 'skills')
  const target = guardUnder(destDir, join(destDir, skill.name))
  if (existsSync(target)) throw new Error(`用户技能目录已存在同名：${skill.name}`)
  renameSync(from, target)
  return { ok: true, moved: `${from} -> ${target}` }
}

/**
 * bundle 级启用/禁用：改 profile cordis.patch.yml。
 * disable：在文件末尾追加一个 `- id: <pluginId>` + `disabled: true` 块；
 * enable：删掉对应 id 的 disabled 块（只删本插件追加格式的块）。
 * 返回是否修改了文件。
 */
export function toggleBundle(homes, pluginId, disable) {
  if (!NAME_RE.test(String(pluginId || ''))) throw new Error(`非法 bundle id：${pluginId}`)
  const patchFile = join(homes.profileDir, 'cordis.patch.yml')
  if (!existsSync(patchFile)) throw new Error('profile cordis.patch.yml 不存在')
  const meta = readProfileMeta(homes.profileDir)
  const isDisabled = meta.disabledBundleIds.has(pluginId)
  if (disable && isDisabled) return { ok: true, changed: false, note: '已经是禁用状态' }
  if (!disable && !isDisabled) return { ok: true, changed: false, note: '本来就是启用状态' }

  const text = readFileSync(patchFile, 'utf8')
  if (disable) {
    const block = `\n- id: ${pluginId} # disabled by dsh-skill-manager ${new Date().toISOString()}\n  disabled: true\n`
    writeFileSync(patchFile, text.replace(/\n*$/, '\n') + block)
    return { ok: true, changed: true, note: `已在 cordis.patch.yml 追加 ${pluginId} 的 disabled: true` }
  }
  // enable：删掉本插件追加的 disabled 块（带标记注释的才删，不动用户手写的）
  const marker = new RegExp(`\\n- id: ${pluginId} # disabled by dsh-skill-manager[^\\n]*\\n\\s*disabled: true\\n?`, 'g')
  if (!marker.test(text)) {
    throw new Error(`「${pluginId}」的禁用块不是本插件写入的（无标记），请手工编辑 cordis.patch.yml`)
  }
  writeFileSync(patchFile, text.replace(marker, '\n'))
  return { ok: true, changed: true, note: `已移除 ${pluginId} 的 disabled 块` }
}

export function listDisabledDir(homes) {
  const dir = disabledDir(homes.dshHome)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
}

