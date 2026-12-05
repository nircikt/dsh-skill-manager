# Changelog

## 0.1.2 — 2026-12-05

**新增右侧 Sidebar 集成**：会话面板里多一个「技能管理」tab，不再是只能开浏览器的独立页面。

### 实现方式

走与 `dsh-context` 完全相同的两阶段公开路径（不是私有 hack）：

1. `ctx.sidebarRightTabs.register({ id, kind, title, guide })` —— 注册 tab 类型
2. `ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name, key: id }, Body))` —— 注册正文
3. `ctx.slots.inject('sidebar.right.pane.tab.title', ...)` —— 注册标题

`package.json` 增加 `dsh.client`（`platform: web` + inject `ui-slots`/`ui-sidebar-right`），
client 入口为 `lib/client.js`（宿主按此固定路径发现）。

### 为什么正文用 iframe 而不是重写组件

- 面板已有完整交互（筛选 / 启用 / 禁用 / 恢复），重写等于双份维护；
- iframe 只需要一个 DOM 节点，不碰 dockkit / primitives / 会话 store 的内部结构，
  宿主升级时最不容易坏；
- client bundle 出错最容易连带整个 GUI，所以把能用上的依赖全省了（只 require `react`）。

### 安全设计

- 全链路 `try/catch`：缺 `sidebarRightTabs`、缺 `slots`、空 ctx 都安全退出，只是 tab 不出现；
- 注册中途失败会撤销已成功的部分，不留半挂状态；
- 不注册任何全局快捷键、不注入样式、不改动其它 tab。

### 测试

新增 `test/client.test.mjs`：用 `node:vm` + mock `window.__ModuleLoader__` / `ctx`，
离线验证（**不发网络、不起服务**）——bundle 能被 load、导出 `name/inject/apply`、
注册 1 个 tab（含 guide 入口）与 2 个 slot、正文渲染出指向 49310 的 iframe、
标题返回「技能管理」、以及两类异常路径不抛错。**全绿**。

### 回滚

如果 GUI 因为这个 tab 出问题（理论上不会，但先写清楚）：删掉 profile `package.json`
里 `dsh.skill-manager` 无关 —— 正确做法是移除 `dsh-skill-manager` 的 `dsh.client` 字段，
或直接从 `dsh.profile.bundles` 移除该包，重启即恢复原样。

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
