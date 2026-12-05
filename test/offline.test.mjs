/**
 * 离线测试：不监听端口、不启动服务、不依赖宿主。
 * 运行：node --test test/
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { parseSkillMd, resolveHomes, scanDisk, classify, disabledDir } from '../lib/scan.mjs'
import { disableUserSkill, enableUserSkill, toggleBundle } from '../lib/actions.mjs'

/** 造一个隔离的 DSH_HOME + profile 目录树。 */
function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'skill-mgr-'))
  const dshHome = join(root, 'dsh-home')
  const profileDir = join(dshHome, 'profiles', 'desktop')
  const skillsDir = join(dshHome, 'skills')
  mkdirSync(skillsDir, { recursive: true })
  mkdirSync(join(profileDir, 'node_modules'), { recursive: true })
  writeFileSync(
    join(profileDir, 'package.json'),
    JSON.stringify({ name: 'p', dependencies: {}, dsh: { profile: { bundles: ['bundled-pkg'] } } }),
  )
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '- id: something\n  disabled: true\n')
  // 一个用户技能（带随附文件，验证整目录移动）
  const userSkill = join(skillsDir, 'demo-skill')
  mkdirSync(join(userSkill, 'scripts'), { recursive: true })
  writeFileSync(join(userSkill, 'SKILL.md'), '---\nname: demo-skill\ndescription: 演示用\n---\n\n# body\n')
  writeFileSync(join(userSkill, 'scripts', 'run.sh'), 'echo hi\n')
  // 一个 bundle 自带的技能
  const pkgDir = join(profileDir, 'node_modules', 'bundled-pkg')
  mkdirSync(join(pkgDir, 'skills', 'bundle-skill'), { recursive: true })
  writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: 'bundled-pkg', main: 'index.mjs' }))
  writeFileSync(join(pkgDir, 'index.mjs'), "export const name = 'bundled-plugin'\n")
  writeFileSync(join(pkgDir, 'skills', 'bundle-skill', 'SKILL.md'), '---\nname: bundle-skill\ndescription: 自带\n---\n')
  const homes = { dshHome, profile: 'desktop', profileDir, agentsHome: join(root, 'agents-home') }
  return { root, homes, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

test('parseSkillMd 解析 frontmatter 与 Claude 格式标记', () => {
  const { root, cleanup } = makeFixture()
  try {
    const plain = join(root, 'a.md')
    writeFileSync(plain, '---\nname: x\ndescription: y\nwhenToUse: z\n---\nbody')
    const p1 = parseSkillMd(plain)
    assert.equal(p1.meta.name, 'x')
    assert.equal(p1.claudeFormat, false)
    const claude = join(root, 'b.md')
    writeFileSync(claude, '---\nname: c\ndescription: d\nallowed-tools: Bash\n---\n')
    assert.equal(parseSkillMd(claude).claudeFormat, true)
  } finally {
    cleanup()
  }
})

test('scanDisk 汇总用户技能与 bundle 技能', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const disk = scanDisk(homes)
    const names = disk.skills.map((s) => s.name).sort()
    assert.deepEqual(names, ['bundle-skill', 'demo-skill'])
    const user = disk.skills.find((s) => s.name === 'demo-skill')
    assert.ok(user.dir.endsWith('demo-skill'))
    assert.ok(user.path.endsWith('SKILL.md'))
    const bundled = disk.skills.find((s) => s.name === 'bundle-skill')
    assert.equal(bundled.bundle, 'bundled-pkg')
    assert.equal(bundled.pluginId, 'bundled-plugin')
    assert.equal(bundled.declared, true)
  } finally {
    cleanup()
  }
})

test('classify 标注状态与可用动作', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const disk = scanDisk(homes)
    const merged = classify(disk, [{ name: 'demo-skill', invocation: { modelInvocable: true, userInvocable: true } }])
    const active = merged.skills.find((s) => s.name === 'demo-skill')
    assert.equal(active.status, 'active')
    const inactive = merged.skills.find((s) => s.name === 'bundle-skill')
    assert.equal(inactive.status, 'inactive')
    assert.ok(inactive.actions.some((a) => a.action === 'disable-bundle'))
    assert.ok(active.actions.some((a) => a.action === 'disable'))
  } finally {
    cleanup()
  }
})

test('禁用→启用闭环：整目录移动并保留随附文件', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const skill = scanDisk(homes).skills.find((s) => s.name === 'demo-skill')
    disableUserSkill(homes, skill)

    const gone = join(homes.dshHome, 'skills', 'demo-skill')
    const parked = join(disabledDir(homes.dshHome), 'demo-skill')
    assert.equal(existsSync(gone), false, '原目录应已移走')
    assert.equal(existsSync(join(parked, 'SKILL.md')), true)
    assert.equal(existsSync(join(parked, 'scripts', 'run.sh')), true, '随附文件必须一起移动')

    const entry = scanDisk(homes).skills.find((s) => s.name === 'demo-skill')
    assert.equal(entry.source, '禁用区（可启用）')

    enableUserSkill(homes, entry)
    assert.equal(existsSync(join(gone, 'SKILL.md')), true)
    assert.equal(existsSync(join(gone, 'scripts', 'run.sh')), true)
    assert.equal(readdirSync(disabledDir(homes.dshHome)).length, 0)
  } finally {
    cleanup()
  }
})

test('toggleBundle 追加与移除 disabled 块', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const on = toggleBundle(homes, 'bundled-plugin', true)
    assert.equal(on.changed, true)
    assert.deepEqual([...scanDisk(homes).profileMeta.disabledBundleIds].includes('bundled-plugin'), true)

    const after = scanDisk(homes)
    const bundled = after.skills.find((s) => s.name === 'bundle-skill')
    const merged = classify(after, [])
    const target = merged.skills.find((s) => s.name === 'bundle-skill')
    assert.ok(target.reason.includes('disabled: true'))

    const off = toggleBundle(homes, 'bundled-plugin', false)
    assert.equal(off.changed, true)
    assert.equal([...scanDisk(homes).profileMeta.disabledBundleIds].includes('bundled-plugin'), false)
  } finally {
    cleanup()
  }
})

test('路径防逃逸：非法技能名被拒', () => {
  const { homes, cleanup } = makeFixture()
  try {
    assert.throws(() => disableUserSkill(homes, { name: '../evil', dir: '/tmp/x' }), /非法技能名/)
    assert.throws(() => toggleBundle(homes, '../x', true), /非法 bundle id/)
  } finally {
    cleanup()
  }
})

test('resolveHomes 尊重环境变量', () => {
  const h = resolveHomes({ DSH_HOME: 'C:/x/dsh', DSH_PROFILE: 'web' }, 'desktop')
  assert.equal(h.profile, 'web')
  assert.ok(h.profileDir.endsWith(join('profiles', 'web')))
})
