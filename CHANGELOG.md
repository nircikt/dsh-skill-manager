# Changelog

## 0.1.1 — 2026-12-05

**从「只读面板」升级为「可管理」**，并修掉两个会把技能目录搞坏的 bug。

### 新增：真实管理动作

| 技能来源 | 动作 | 实现 |
|---|---|---|
| 用户技能 / agents-home | 禁用 / 启用 | 整目录挪进 / 挪出 `DSH_HOME\skills-disabled\` |
| bundle 自带技能 | 禁用 / 启用整个 bundle | 改 profile `cordis.patch.yml` 的 disabled 块（本插件追加的块带标记，只删自己写的） |
| dsh-purge 隔离区 | 恢复到用户技能目录 | 整目录搬回 `DSH_HOME\skills\` |

页面新增操作列、二次确认、操作后自动刷新；API 新增 `POST /dsh-skill-manager/api/action`。

### 修复

- **禁用时移的是 SKILL.md 而不是技能目录**（严重）：`disableUserSkill` 用 `skill.path`
  （指向 `SKILL.md` 文件）做 `renameSync`，结果把单个文件改名成禁用区里一个**同名的无扩展名文件**，
  技能目录留下空壳 → 技能从清单消失且无法正常恢复。现在条目带 `dir` 字段，移动的是整个目录
  （含 `scripts/` 等随附文件）；测试用带 `scripts/run.sh` 的 fixture 锁死这条。
- **`disabledDir()` 签名不一致**：`scan.mjs` 内按 `dshHome` 取值，`actions.mjs` 里却按 `homes`
  传参，导致禁用区路径算错（`homes.dshHome` 被当成对象拼进路径）。统一为 `disabledDir(dshHome)`。

### 访问方式修正（重要）

README 上一版写的 `http://127.0.0.1:<GUI端口>/dsh-skill-manager` **打不开**，两个原因叠加：

1. DSH Web GUI 端口每次启动都会变（49200 → 53634 → 50513…），写死在文档里必然失效；
2. 宿主 webServer 对普通浏览器有 `Browser access is disabled` 守卫，只放行带
   `x-dsh-desktop-renderer` 票据的渲染进程，外部浏览器一律 403。

现在明确使用插件自带的独立服务：`http://127.0.0.1:49310/dsh-skill-manager`（只绑 127.0.0.1）。

### 测试

新增 `test/offline.test.mjs`（7 例，`node --test test/offline.test.mjs`，**全绿**）：
frontmatter 解析、Claude 格式标记、磁盘汇总、状态与动作标注、禁用→启用整目录闭环
（校验随附文件）、cordis.patch 追加/移除、路径防逃逸（`../evil` 被拒）、环境变量解析。
全部用 `mkdtemp` 造隔离 fixture，不碰真实 DSH_HOME、不监听端口。

## 0.1.0 — 2026-12-05

首个版本：磁盘扫描（用户技能 / bundle / agents-home / purge 隔离区）+ 宿主
`ctx.skills.list()` 差集，页面展示启用与未启用、推导未加载原因，独立 HTTP 服务。
