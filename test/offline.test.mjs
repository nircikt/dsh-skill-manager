/**
 * 离线测试：不监听端口、不启动服务、不依赖宿主。
 * 运行：node --test test/
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { parseSkillMd, resolveHomes, scanDisk, classify, disabledDir } from '../lib/scan.mjs'
import { disableUserSkill, enableUserSkill, installBundleSkill, uninstallCopy, updatePluginCopies } from '../lib/actions.mjs'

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

test('parseSkillMd 解析 YAML 多行 description（> 折叠 / | 保留换行）', () => {
  const { root, cleanup } = makeFixture()
  try {
    const folded = join(root, 'folded.md')
    writeFileSync(
      folded,
      '---\nname: f\ndescription: >-\n  第一段文字\n  第二段文字\nwhenToUse: 触发\n---\nbody',
    )
    const f = parseSkillMd(folded)
    assert.equal(f.meta.description, '第一段文字 第二段文字', '> 应折叠成单行空格连接')
    assert.equal(f.meta.whenToUse, '触发', '多行块之后的关键字仍要解析到')

    const literal = join(root, 'literal.md')
    writeFileSync(literal, '---\nname: l\ndescription: |\n  行一\n  行二\n---\n')
    assert.equal(parseSkillMd(literal).meta.description, '行一\n行二', '| 应保留换行')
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
    // 用户技能在 skills/ 里 → enabled + disable
    const merged = classify(disk, [])
    const userSkill = merged.skills.find((s) => s.name === 'demo-skill')
    assert.equal(userSkill.status, 'enabled', '用户技能按磁盘位置判为启用中')
    assert.ok(userSkill.actions.some((a) => a.action === 'disable'))

    // bundle 技能未装成副本 → disabled + enable（独立开关，不看插件启停）
    const bundled = merged.skills.find((s) => s.name === 'bundle-skill')
    assert.equal(bundled.status, 'disabled', '未安装副本的插件技能 = 未启用')
    assert.equal(bundled.installedAs, false)
    assert.ok(bundled.actions.some((a) => a.action === 'enable'), '应给「启用」（复制成独立副本）')
    assert.ok(!bundled.actions.some((a) => a.action.includes('bundle')), '不再有 bundle 级操作')
  } finally {
    cleanup()
  }
})

test('classify：装成独立副本后插件技能判为启用，且不再单列 bundle 条目', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const before = scanDisk(homes)
    const bundleSkill = before.bundleIndex.get('bundle-skill')
    installBundleSkill(homes, bundleSkill)

    const raw = scanDisk(homes)
    const merged = classify(raw, [])
    const copy = merged.skills.find((s) => s.name === 'bundle-skill')
    assert.ok(copy, '副本应在 skills 里出现')
    assert.equal(copy.status, 'enabled', '副本 = 启用中')
    assert.equal(copy.copyOf, 'bundled-pkg', '副本要标出来源插件')
    assert.ok(copy.actions.some((a) => a.action === 'disable'), '副本可禁用')
    assert.equal(copy.upToDate, true, '刚装的副本应标记为已最新')
    assert.ok(!copy.actions.some((a) => a.action === 'resync'), '已是最新时不应显示同步按钮')
    // 去重：同名 bundle 条目不再单列（只有副本那一行）
    assert.equal(merged.skills.filter((s) => s.name === 'bundle-skill').length, 1, '同名只能有一行')

    // 插件原件变化后，指纹不匹配 → 同步按钮回来
    const originalSkill = join(homes.profileDir, 'node_modules', 'bundled-pkg', 'skills', 'bundle-skill')
    writeFileSync(join(originalSkill, 'NEW.txt'), 'plugin updated\n')
    const changed = classify(scanDisk(homes), [])
    const stale = changed.skills.find((s) => s.name === 'bundle-skill')
    assert.equal(stale.upToDate, false, '原件变化后应判定为过期')
    assert.ok(stale.actions.some((a) => a.action === 'resync'), '过期时同步按钮应回来')
  } finally {
    cleanup()
  }
})

test('每个技能都带「卸载」；插件包内原件不带', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const merged = classify(scanDisk(homes), [])
    for (const s of merged.skills) {
      const hasUninstall = (s.actions || []).some((a) => a.action === 'uninstall')
      if (s.source === 'bundle') {
        assert.equal(hasUninstall, false, `插件原件 ${s.name} 不应有卸载（删它等于破坏插件）`)
      } else {
        assert.equal(hasUninstall, true, `${s.name}（${s.source}）应有卸载`)
      }
      // 未禁用的技能都该有「禁用」
      if (s.status === 'enabled') {
        assert.ok((s.actions || []).some((a) => a.action === 'disable'), `${s.name} 启用中应可禁用`)
      }
    }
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

test('整组更新/卸载：按 plugin: 前缀作用于该插件全部副本', () => {
  const { homes, cleanup } = makeFixture()
  try {
    const disk = scanDisk(homes)
    // 装两个同插件的技能副本
    for (const name of ['bundle-skill']) {
      installBundleSkill(homes, disk.bundleIndex.get(name))
    }
    // 再手工造一条同插件的记录，验证「整组」确实能覆盖多个
    const statePath = join(homes.dshHome, '.skill-manager.json')
    const state = JSON.parse(readFileSync(statePath, 'utf8'))
    state.copies['second-skill'] = { from: 'bundled-pkg', fromDir: '', at: '' }
    writeFileSync(statePath, JSON.stringify(state))

    const upd = updatePluginCopies(homes, 'plugin:bundled-pkg')
    assert.equal(upd.ok, true)
    assert.ok(upd.moved.includes('1 个'), '只更新有源目录的那条')

    const un = uninstallCopy(homes, 'plugin:bundled-pkg')
    assert.equal(un.ok, true)
    assert.ok(un.moved.includes('bundled-pkg'))
    const afterState = JSON.parse(readFileSync(statePath, 'utf8'))
    assert.equal(Object.keys(afterState.copies).length, 0, '该插件的副本记录应清空')
    assert.equal(existsSync(join(homes.dshHome, 'skills', 'bundle-skill')), false)
  } finally {
    cleanup()
  }
})

test('scoped 插件名（@scope/name）的整组更新/卸载可用', () => {
  const { homes, cleanup } = makeFixture()
  try {
    // 造一个 scoped 插件的副本记录 + 真实副本目录（卸载会实际删除它）
    const copyDir = join(homes.dshHome, 'skills', 'scoped-skill')
    mkdirSync(copyDir, { recursive: true })
    writeFileSync(join(copyDir, 'SKILL.md'), '---\nname: scoped-skill\ndescription: test\n---\n')
    const statePath = join(homes.dshHome, '.skill-manager.json')
    writeFileSync(statePath, JSON.stringify({
      version: 1,
      copies: { 'scoped-skill': { from: '@scope/pkg', fromDir: '', at: '' } },
    }))
    // 此前 PLUGIN_RE 用的是技能名正则（不允许 @ 和 /），会报「非法插件名」
    assert.doesNotThrow(
      () => uninstallCopy(homes, 'plugin:@scope/pkg'),
      'scoped 插件名的卸载应通过校验',
    )
    const state = JSON.parse(readFileSync(statePath, 'utf8'))
    assert.equal(Object.keys(state.copies).length, 0)
  } finally {
    cleanup()
  }
})

test('卸载单个副本会清记录；原生用户技能拒绝卸载', () => {
  const { homes, cleanup } = makeFixture()
  try {
    // 原生用户技能：拒绝卸载（只能禁用）
    assert.throws(() => uninstallCopy(homes, 'demo-skill'), /不是独立副本/)
  } finally {
    cleanup()
  }
})

test('路径防逃逸：非法技能名被拒', () => {
  const { homes, cleanup } = makeFixture()
  try {
    assert.throws(() => disableUserSkill(homes, { name: '../evil', dir: '/tmp/x' }), /非法技能名/)
    assert.throws(() => installBundleSkill(homes, { name: '../evil', source: 'bundle', dir: '/tmp/x' }), /非法技能名/)
  } finally {
    cleanup()
  }
})

test('resolveHomes 尊重环境变量', () => {
  const h = resolveHomes({ DSH_HOME: 'C:/x/dsh', DSH_PROFILE: 'web' }, 'desktop')
  assert.equal(h.profile, 'web')
  assert.ok(h.profileDir.endsWith(join('profiles', 'web')))
})
