# dsh-skill-manager

DSH 会话技能的**管理面板**：哪些技能启用、哪些没启用、为什么没启用，并且能直接在界面上启用 / 禁用。

两种入口，同一个面板：

1. **右侧 Sidebar 的「技能管理」tab**（集成进 DSH GUI，与 dsh-context 的「上下文洞察」同级）
2. **独立网页** `http://127.0.0.1:49310/dsh-skill-manager`（tab 不便时用）

宿主没有 skill 管理界面 —— 技能来自多个文件位置，加载与否由插件声明 / purge 隔离 /
frontmatter 格式等机制**静默**决定。本插件把两边拼起来：

- **磁盘扫描**：`DSH_HOME\skills\`（用户技能 + 插件技能的独立副本）、profile 里各插件的 `skills/`、
  `~/.agents\skills\`、`_purge-quarantine\`（隔离区）、`skills-disabled\`（禁用区）
- **状态判定按磁盘生效位置**（不是宿主清单——那份清单只覆盖 global layer，见下方「为什么」）
- **每个技能独立开关**：启用 / 禁用 / 恢复 / 同步插件最新版

## magpie 联动 junction（v0.6.2）

magpie 的 MCP 技能导入会在 `DSH_HOME\skills\` 下建 junction，指向
`...\magpie\skill-router\<hash>[-slash]\<name>`。这类技能是**启用中**的
（宿主直接读 junction），面板会标来源「magpie 联动（junction）」并在说明列展示真实目标。
每个 magpie junction 带一个「落成实体副本」动作：

| 动作 | 实现 | 生效 |
|---|---|---|
| **落成实体副本** | 删 junction → `cpSync` 复制目标成真实目录 → 记入 `.skill-manager.json` | 即时；之后 magpie 重导/更新都不再影响这份技能 |
| **禁用** | 把 junction 本身挪进 `skills-disabled`（不动 magpie 源） | 即时 |

安全边界：`lstat` 必须是链接、realpath 必须落在 magpie skill-router 下才动手；
复制失败自动重建 junction 回滚。**死链接**（magpie 重导后 hash 目录变了）会单独告警，
需重新在 magpie 导入或删掉链接。

> 历史坑：旧版本扫描器只认 `entry.isDirectory()`，Windows junction 的 dirent 是
> `isDirectory=false + isSymbolicLink=true`，13 个技能被整批跳过、面板误报「未启用」。
> 0.6.2 起同时收 `isSymbolicLink()` 条目。

## 架构：技能与插件解绑（v0.3）

宿主只从 `DSH_HOME\skills\` 读取技能。插件自带的技能**不是靠插件启停控制的**，
而是作为**独立副本**装进用户技能目录——装上后宿主直接读它，插件的启停、更新、
甚至卸载都不再影响这份技能。

| 操作 | 实现 | 生效 |
|---|---|---|
| **启用**插件内技能 | 整目录复制成 `DSH_HOME\skills\<name>` | **即时**（0.2–1 秒） |
| **禁用** | 整目录移入 `DSH_HOME\skills-disabled\` | 即时 |
| **恢复**隔离区 | 从 `_purge-quarantine` 搬回用户目录 | 即时 |
| **同步插件最新版** | 用插件当前版本覆盖副本 | 即时 |

**没有任何操作需要重启 DSH。** 副本来源记在 `DSH_HOME\.skill-manager.json`，
界面上标「独立副本（来自 xxx）」；装了副本后同名插件条目不再单列。

已进入当前对话上下文的技能正文不会因禁用而消失——那段文本已经在消息里了，只影响之后能否再次读取。

## 访问

插件加载后：

```
http://127.0.0.1:49310/dsh-skill-manager
```

- API：`http://127.0.0.1:49310/dsh-skill-manager/api/skills`
- 管理动作：`POST .../api/action`，body `{ action, name, bundle? }`

> ⚠ **不要用 DSH Web GUI 的端口**（形如 `http://127.0.0.1:<GUI端口>/dsh-skill-manager`）。
> 那个端口每次启动都变，而且宿主的 webServer 对普通浏览器有 `Browser access is disabled`
> 守卫 —— 只有带 `x-dsh-desktop-renderer` 票据的渲染进程能过，外部浏览器一律 403。
> 本插件因此自带独立 HTTP 服务（只绑 127.0.0.1）。

## 管理动作

| 技能来源 | 可执行动作 | 实现方式 |
|---|---|---|
| 用户技能 / agents-home | **禁用** / **启用** | 整个技能目录挪进 / 挪出 `DSH_HOME\skills-disabled\` |
| 插件内技能（未启用） | **启用** | 整目录复制到用户技能目录成为独立副本，与插件解绑 |
| 独立副本（已启用） | **禁用** / **同步插件最新版** | 移入禁用区 / 用插件当前版本覆盖副本 |
| dsh-purge 隔离区 | **恢复到用户技能目录** | 整目录从 `_purge-quarantine\` 搬回 `DSH_HOME\skills\` |
| 宿主内置（app.asar） | —（只读） | 随宿主分发，无法逐文件管理 |

## 为什么状态不看 `ctx.skills.list()`

`@deepseek-ai/dsh-skill` 的 `SkillViewOptions.scope` 注释：**「omitted reads the global layer alone」**。
插件 ctx 调 `list({})` 只读 global layer，而用户技能目录由 filesystem provider 提供、不在该层——
实测那份清单只有 office×4 + rea×4 + 1 个诊断技能，用户技能全部缺席。拿它当「是否启用」的判据
会把在用的技能全标成未启用（0.1.4 及以前的 bug）。现在它只作附加信息「清单命中」。

## 访问

插件加载后，浏览器直接打开：

```
http://127.0.0.1:49310/dsh-skill-manager
```

- 端口用 `?port=` 无法改，但可在插件配置里设 `port`（默认 49310）
- API：`http://127.0.0.1:49310/dsh-skill-manager/api/skills`（`?profile=<名>` 扫其它 profile）

> ⚠ **不要用 DSH Web GUI 的端口**（形如 `http://127.0.0.1:<GUI端口>/dsh-skill-manager`）。
> 那个端口每次启动都变，而且宿主的 webServer 对普通浏览器有
> `Browser access is disabled` 守卫 —— 只有带 `x-dsh-desktop-renderer` 票据的渲染进程能过，
> 外部浏览器一律 403。本插件因此自带一个独立 HTTP 服务（只绑 127.0.0.1）。

## 管理动作

| 技能来源 | 可执行动作 | 实现方式 |
|---|---|---|
| 用户技能 / agents-home | **禁用** / **启用** | 整个技能目录挪进 / 挪出 `DSH_HOME\skills-disabled\`（在宿主扫描根之外） |
| 插件 bundle 自带 | **禁用整个 bundle** / **启用** | 改 profile `cordis.patch.yml` 的 `- id: <插件id>` + `disabled: true`（需重启生效） |
| dsh-purge 隔离区 | **恢复到用户技能目录** | 整目录从 `_purge-quarantine\` 搬回 `DSH_HOME\skills\` |
| 宿主内置（app.asar） | —（只读展示） | 随宿主分发，无法逐文件管理 |

**生效时机**：

- 用户技能目录的增删会被宿主文件 watcher **热发现**，无需重启（实测：挪走再挪回，
  会话技能清单立即跟随变化）
- bundle 级 disabled 改动需要**重启 DSH**才生效

## 分类口径

| 状态 | 含义 |
|---|---|
| 启用中 | 出现在 `ctx.skills.list()`（会话可见、模型可调） |
| 未启用 | 磁盘上有 SKILL.md，但不在宿主清单；页面给出推导原因 |
| 已禁用 | 被本插件挪进 `skills-disabled\`，可一键启用 |
| 隔离 | 被 dsh-purge 移走，可一键恢复 |
| 内置 | app.asar 里随宿主分发的技能，只能看状态 |

## 安装（手工放置模式）

desktop profile 的插件 CLI/GUI 安装不可用（DSH 桌面 profile 由应用独占，且跨盘安装会失败），
按文件级安装：

1. 复制本目录到 `profiles\<名字>\node_modules\dsh-skill-manager\`
2. profile `package.json`：
   - `dependencies` 加 `"dsh-skill-manager": "0.1.9"`
   - `dsh.profile.bundles` 加 `"dsh-skill-manager"`
3. 验证：`node tools\verify-manual-plugin.mjs dsh-skill-manager`（期望 10/10 PASS）
4. **重启 DSH**（client bundle 在应用启动时装配）

> pnpm-lock.yaml 未同步（本地目录包无 registry 条目）。若在 profile 里跑 pnpm 安装/清理，
> 本目录可能被 prune —— 重跑第 1-2 步即可恢复。

## 移植性：别人能用吗

**能用，但不是「双击即装」。** 逐项说清楚，避免踩坑：

| 依赖 | 情况 |
|---|---|
| 路径 | 全部从 `DSH_HOME` / `DSH_PROFILE` / `~/.agents` 推导，**无硬编码机器路径** |
| 端口 | 默认 49310，可在插件配置里改；被占用时只记一条警告，不会崩宿主 |
| `skills-disabled` 目录 | 本插件自建约定（`DSH_HOME\skills-disabled`），其它工具不认识它 |
| 宿主 API | 用到 `ctx.skills`、`ctx.slots`、`ctx.sidebarRightTabs`、`sidebar.panellist` / `main` / `sidebar.right.pane.tab` 座位 |
| 版本 | `dsh.compatibility` 声明 `>=0.2.1-rc.1 <0.3.0`，仅 **0.2.2-rc.5 实测过**；其它版本标 `unknown`，宿主会给出兼容性提示 |

**已实测的环境**：Windows + DSH 0.2.2-rc.5 + desktop profile
（这份代码就是在该环境里从零跑通的）。

**没验证过的**：其它 DSH 版本、`web` profile、Linux/macOS。
理论上前两者应该可用（同一套 slot 契约），但 `sidebar.panellist` / `main` 这些座位名
在不同 DSH 版本间可能变化——如果版本不兼容，最坏情况是**侧边栏入口不出现**
（`apply` 全链路 try/catch，不会拖垮 GUI），此时独立网页入口仍然可用。

**装之前建议**：先在目标机器确认 `DSH_HOME\skills` 存在、DSH 版本在声明范围内；
装完先跑 `verify-manual-plugin`，再重启看侧边栏有没有「技能管理」。

## 风险与边界

- **管理动作是文件操作**：移动目录 / 改 `cordis.patch.yml`。禁用区的目录不会被宿主扫描，
  所以「禁用」是真正生效的；恢复时原样搬回。
- **路径防逃逸**：技能名限定 `[a-z0-9._-]`，所有目标路径校验必须落在预期根目录内；
  客户端传来的路径不被信任（每次都重新扫描磁盘定位）。
- **bundle 级操作影响整插件**：页面会二次确认并提示需要重启。
- **内置技能不可管理**：它们在 `app.asar` 里，只能展示状态。
- **原因推导是启发式的**：宿主没有 API 解释「为什么某个技能没进清单」，页面给出的是
  最可能的 1-2 个原因 + 磁盘事实（路径 / frontmatter / 声明状态），足够人工定位。

## 已知限制

- 插件自身注册的 skill 若被 bundle 级禁用，整个插件（含面板）都会停 —— 页面此时打不开，
  需手工改回 `cordis.patch.yml`
- `skills-disabled\` 是本插件自建的目录约定，其它工具不认识它
