/**
 * magpie MCP 技能导入建的 junction 专项测试。
 *
 * 回归场景（2026-12-06）：magpie 在 DSH_HOME\skills\ 下把 13 个技能换成
 * junction，指向 ...\magpie\skill-router\<hash>\<name>。旧扫描器用
 * `entry.isDirectory()` 判断，而 Windows 上 junction 的 dirent 是
 * isDirectory=false + isSymbolicLink=true，于是 13 个技能全被跳过，
 * 面板把它们误判成「未启用」。本测试钉死：junction 能扫到、判定为 enabled、
 * 提供落成实体副本动作、执行后确实变成真实目录。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { isMagpieRouterPath, readLinkInfo, scanDisk, classify } from '../lib/scan.mjs'
import { materializeSkill } from '../lib/actions.mjs'

/** 造一个 DSH_HOME + 一个假的 magpie skill-router 源目录。 */
function makeJunctionFixture() {
  const root = mkdtempSync(join(tmpdir(), 'skill-mgr-junction-'))
  const dshHome = join(root, 'dsh-home')
  const skillsDir = join(dshHome, 'skills')
  const profileDir = join(dshHome, 'profiles', 'desktop')
  // 路径里带 magpie / skill-router —— isMagpieRouterPath 的判据
  const routerSrc = join(root, 'magpie', 'skill-router', 'abc123', 'rea-web')
  mkdirSync(skillsDir, { recursive: true })
  mkdirSync(join(profileDir, 'node_modules'), { recursive: true })
  mkdirSync(routerSrc, { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ name: 'p', dependencies: {}, dsh: { profile: { bundles: [] } } }))
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '')
  writeFileSync(join(routerSrc, 'SKILL.md'), '---\nname: rea-web\ndescription: 测试用 magpie 联动技能\n---\n\n# body\n')

  const linkPath = join(skillsDir, 'rea-web')
  // Windows junction；非 Windows 退化为 dir symlink，语义一致
  symlinkSync(routerSrc, linkPath, 'junction')

  const homes = { dshHome, profile: 'desktop', profileDir, agentsHome: join(root, 'agents-home') }
  return {
    root,
    homes,
    linkPath,
    routerSrc,
    cleanup() {
      try { rmdirSync(linkPath) } catch { /* 测试可能已删 */ }
      rmSync(root, { recursive: true, force: true })
    },
  }
}

test('isMagpieRouterPath 只认 magpie skill-router 路径', () => {
  assert.equal(isMagpieRouterPath('C:\\Users\\x\\.config\\magpie\\skill-router\\abc\\rea-web'), true)
  assert.equal(isMagpieRouterPath('D:\\0\\01-magpie\\skill-router\\abc-slash\\rea-web'), true)
  assert.equal(isMagpieRouterPath('D:\\some\\other\\skills\\rea-web'), false)
  assert.equal(isMagpieRouterPath(''), false)
})

test('readLinkInfo 识别 junction 并记录真实目标', () => {
  const { linkPath, routerSrc, cleanup } = makeJunctionFixture()
  try {
    const st = lstatSync(linkPath)
    assert.equal(st.isSymbolicLink(), true, 'lstat 必须报告为符号链接')
    const info = readLinkInfo(linkPath)
    assert.ok(info, 'junction 必须有链接信息')
    assert.equal(info.kind, 'junction')
    assert.equal(info.magpieRouter, true)
    // realpath 去掉了 junction 外壳，指向源目录
    assert.equal(info.real.toLowerCase(), routerSrc.toLowerCase())
  } finally {
    cleanup()
  }
})

test('scanDisk + classify：magpie junction 被扫到并判为启用（回归洞）', () => {
  const { homes, cleanup } = makeJunctionFixture()
  try {
    const disk = scanDisk(homes)
    const skill = disk.skills.find((s) => s.name === 'rea-web')
    assert.ok(skill, 'junction 形态的技能必须出现在磁盘全集里（旧版这里为 undefined）')
    assert.equal(skill.magpieLink, true)
    assert.equal(skill.source, 'magpie 联动（junction）')

    classify(disk, [])
    assert.equal(skill.status, 'enabled')
    assert.match(skill.reason, /magpie/)
    const mat = skill.actions.find((a) => a.action === 'materialize')
    assert.ok(mat, '必须提供「落成实体副本」动作')
    assert.equal(disk.summary, undefined) // summary 在 buildPayload 里算，这里只测扫描分类
  } finally {
    cleanup()
  }
})

test('materializeSkill：junction → 实体副本，并写回来源记录（含回滚保护）', () => {
  const { homes, linkPath, routerSrc, cleanup } = makeJunctionFixture()
  try {
    const disk = scanDisk(homes)
    const skill = disk.skills.find((s) => s.name === 'rea-web')
    classify(disk, [])

    const result = materializeSkill(homes, skill)
    assert.equal(result.ok, true)

    // 链接已变成真实目录
    const st = lstatSync(linkPath)
    assert.equal(st.isSymbolicLink(), false, '落成后不能再是链接')
    assert.equal(existsSync(join(linkPath, 'SKILL.md')), true)
    assert.equal(existsSync(join(routerSrc, 'SKILL.md')), true, 'magpie 源目录内容不能被动过')

    // 来源写进 state
    const state = JSON.parse(readFileSync(join(homes.dshHome, '.skill-manager.json'), 'utf8'))
    assert.equal(state.copies['rea-web'].from, 'magpie skill-router')
    assert.equal(state.copies['rea-web'].materializedFromJunction, true)

    // 二次执行应拒绝（已经不是链接了）
    const disk2 = scanDisk(homes)
    const skill2 = disk2.skills.find((s) => s.name === 'rea-web')
    assert.throws(() => materializeSkill(homes, skill2), /不是链接目录/)
  } finally {
    cleanup()
  }
})
