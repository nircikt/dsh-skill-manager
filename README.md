# dsh-skill-manager

DSH 会话技能的**管理面板**：哪些技能启用、哪些没启用、为什么没启用，并且能直接在界面上启用 / 禁用。

两种入口，同一个面板：

1. **右侧 Sidebar 的「技能管理」tab**（集成进 DSH GUI，与 dsh-context 的「上下文洞察」同级）
2. **独立网页** `http://127.0.0.1:49310/dsh-skill-manager`（tab 不便时用）

宿主没有 skill 管理界面 —— 技能来自多个文件位置，加载与否由 bundle 声明 / cordis patch /
purge 隔离 / frontmatter 格式等机制**静默**决定。本插件把两边拼起来：

- **磁盘扫描**：`DSH_HOME\skills\`（用户技能）、profile bundle 的 `skills/`、
  `~/.agents\skills\`、`_purge-quarantine\`（隔离区）、`skills-disabled\`（本插件的禁用区）
- **宿主权威清单**：`ctx.skills.list()` —— 只有真正注册进会话的技能
- **差集即未启用**，原因自动推导；每条给出**可执行的管理动作**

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

desktop profile 的插件 CLI/GUI 安装不可用（KNI 陷阱 #47/#51），按文件级安装：

1. 复制本目录到 `profiles\desktop\node_modules\dsh-skill-manager\`
2. profile `package.json`：`dependencies` 加 `"dsh-skill-manager": "0.1.0"`，
   `dsh.profile.bundles` 加 `"dsh-skill-manager"`
3. 验证：`node tools\verify-manual-plugin.mjs dsh-skill-manager`（应 9/9 PASS）
4. 使插件生效：重启 DSH

> pnpm-lock.yaml 未同步（本地目录包无 registry 条目）。若在 profile 里跑 pnpm 安装/清理，
> 本目录可能被 prune —— 重跑第 1-2 步即可恢复。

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
