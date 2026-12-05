# dsh-skill-manager

DSH 会话技能管理面板。宿主没有 skill 管理页面：技能来自多个文件位置，加载与否由
bundle 声明 / cordis patch / purge 隔离 / frontmatter 格式等机制静默决定。本插件把
「磁盘全集」与「宿主权威清单」拼到一个页面里：

- **磁盘扫描**：`DSH_HOME\skills\`（用户技能）、profile bundle 的 `skills/`、
  `~/.agents\skills\`、`_purge-quarantine\`（dsh-purge 隔离区）
- **宿主权威清单**：`ctx.skills.list()` —— 只有真正注册进会话的技能
- **差集即未启用**，原因自动推导：bundle 未声明 / 被禁用 / 被隔离 /
  Claude Code 格式不识别 / frontmatter 缺字段

## 访问

插件加载后（desktop profile）：

- 页面：`http://127.0.0.1:49200/dsh-skill-manager`
- API：`http://127.0.0.1:49200/dsh-skill-manager/api/skills`（`?profile=<名>` 可扫其它 profile）

## 分类口径

| 状态 | 含义 |
|---|---|
| 启用中 | 出现在 `ctx.skills.list()`（会话可见、模型可调） |
| 未启用 | 磁盘上有 SKILL.md，但不在宿主清单；页面给出推导原因 |
| 内置 | app.asar 里随宿主分发的技能，静态列出，只有启用状态可查 |

## 安装（手工放置模式）

desktop profile 的插件 CLI/GUI 不可用（陷阱 #47/#51），按文件级安装：

1. 把本目录复制到 `profiles\desktop\node_modules\dsh-skill-manager\`
2. profile `package.json`：`dependencies` 加 `"dsh-skill-manager": "0.1.0"`，
   `dsh.profile.bundles` 加 `"dsh-skill-manager"`
3. 验证：`node tools\verify-manual-plugin.mjs dsh-skill-manager`
4. 宿主会在运行中自动加载（dsh-context 先例）；若无加载日志则重启应用

> 注意：pnpm-lock.yaml 未同步（本地目录包无 registry 条目）。若在 profile 里跑
> pnpm 安装/清理，本目录可能被 prune —— 重跑第 1-2 步即可恢复。

## 已知边界

- 内置技能（office 系列 / autoglm 等）在 asar 内，无法逐文件扫描，按静态清单展示
- 原因推导是启发式的：「未进入会话清单」没有宿主 API 能直接解释，分类给出的是
  最可能的 1-2 个原因 + 磁盘事实（路径/frontmatter/声明状态），足够人工定位
