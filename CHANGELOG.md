# Changelog

## 0.6.2 — 2026-12-06

**识别 magpie MCP 技能导入建的 junction，不再把它们误判成「未启用」。**

### 现象（2026-12-06 实测定案）

在 magpie 上导入技能后，dsh 技能管理面板突然把 rea×4 / modlens /
install-dsh-image-gen 等 6 个技能全标成「已禁用 / 未启用」。

### 真身

magpie 的技能导入在 `DSH_HOME\skills\` 下把 13 个技能换成 **junction**，
指向 `...\magpie\skill-router\<hash>[-slash]\<name>`（真实路径常落在别的盘，
实测 `D:\...\0\01-magpie\skill-router\...`）。

Windows 上 junction 的 `Dirent` 是 `isDirectory=false` + `isSymbolicLink=true`。
`lib/scan.mjs` 的 `scanRootSkillsDir()` 只认 `entry.isDirectory()`，于是 13 个
junction 全部被跳过 —— 磁盘全集里没它们，classify 自然判成未启用。
Node 实测（v24.21.0）：

```
link-skill isDirectory=false isSymbolicLink=true lstat.isSymbolicLink=true readlink=... real=...
```

**技能本体一直没坏，是扫描器看不见链接形态。**

### 修复

- `scanRootSkillsDir()` 同时收 `isSymbolicLink()` 条目；`readLinkInfo()` 用
  `lstat/readlink/realpath` 记录链接信息与真实目标。
- `isMagpieRouterPath()` 判据：realpath 小写后同时含 `magpie` 与 `skill-router`
  —— magpie 配置根在机器间会漂（`~\.config\magpie` / `D:\0\01-magpie` 都认）。
- `classify()` 新分支：magpie junction = **enabled**，reason 说明是联动链接，
  并给出「落成实体副本」动作（死链接单独告警）。
- `materializeSkill()`（actions.mjs）：`lstat` 必须是链接 + realpath 必须落在
  magpie skill-router 下才动手；`rmdirSync` 只删 junction 不碰目标；
  `cpSync` 复制成实体副本；任一步失败自动 `symlinkSync(..., 'junction')`
  回滚，技能不丢。来源记进 `.skill-manager.json`（`from: magpie skill-router`）。
- 面板说明列展示 `junction → <真实目标>` 或死链接告警；确认框补 materialize 文案。

### 实测数据

修复前：`{"enabled":1,"disabled":6,"diskSkills":7,...}`
修复后（junction 识别 + 落成实体副本）：`{"enabled":14,"disabled":0,"diskSkills":14,...}`

测试 27 → 31 例全绿（新增 4 例 junction 专项：识别 / realpath / 分类 /
落成+回滚保护）：

```
node --test test/offline.test.mjs test/client.test.mjs test/page.test.mjs test/junction.test.mjs
ℹ tests 31   ℹ pass 31   ℹ fail 0
```

## 0.6.1 — 2026-12-05

**插件分组行内每个技能补上自己的「禁用 / 卸载」。**

0.6.0 的组卡只渲染了技能名和说明，组内没带按钮（只有组头有「更新 / 卸载」），
导致 modlens、rea-kit 这类分组里每个技能看不到禁用按钮。现在每个技能行内
都带自己的 actions（禁用 / 卸载，过期的副本还有同步）。实测：

```
@liustack/modlens:  modlens [禁用/卸载]
dsh-plugin-rea-kit: rea-android [禁用/卸载] rea-native [禁用/卸载]
                    rea-triage [禁用/卸载] rea-web [禁用/卸载]
```

组内按钮用小号样式贴右，hover 有浅底。测试锁定，27 例全绿，10/10。

## 0.6.0 — 2026-12-05

**所有技能都加「卸载」；禁用色改红。**

### ① 每个技能都能卸载

原来只有独立副本和插件分组有「卸载」，原生用户技能只有「禁用」。现在 `uninstallSkill`
按来源定位根目录，任意技能都能彻底删除：

| 来源 | 按钮 | 卸载目标 |
|---|---|---|
| 用户技能 / agents-home | 禁用 · **卸载** | `DSH_HOME\skills` 或 `~/.agents\skills` |
| 独立副本 | 禁用 · **卸载**（+同步，过期时） | `DSH_HOME\skills` |
| 禁用区 | 启用 · **卸载** | `skills-disabled` |
| 隔离区 | 恢复 · **卸载** | `_purge-quarantine`（含时间戳子层） |
| 插件包内原件 | 启用（**不给卸载**） | 删它等于破坏插件安装 |

卸载会清掉副本状态记录，避免孤儿条目。路径仍走 `guardUnder` 防逃逸。
临时目录端到端验证：原生技能禁用→卸载、隔离区技能卸载，目录均正确删除。

### ② 禁用色改红

`--neu-danger: #ff9f43 → #e5484d`（Radix red 9，浅底上对比度足够）。
绿色启用、紫色隔离/主色、近白背景 `#fdfdfd` 不变。

### ③ 测试

27 例全绿（新增：每个技能都带卸载、插件原件不带卸载、配色断言改红），宿主验收 10/10。

## 0.5.6 — 2026-12-05

禁用/警示橙改为**艳丽浅橙 `#ff9f43`**（`#ca6924` 太暗），其余配色与材质不变。

## 0.5.5 — 2026-12-05

禁用/警示橙改为琥珀色 `#CA6924`（RGB 202,105,36，取自用户给的色卡）。
事后反馈偏暗，已由 0.5.6 取代。

## 0.5.4 — 2026-12-05

禁用/警示橙加深：`#e08a3c → #dd6b1c`（接近参考图的南瓜橙），其余配色与材质不变。

## 0.5.3 — 2026-12-05

**配色改回绿/紫/橙三色：绿色启用、紫色隔离与主色、橙色禁用。**

全橙搭配视觉上不好看，回到三色分工：

| 变量 | 值 | 用途 |
|---|---|---|
| `--neu-mint` | `#2f9e76` 绿 | 启用中 |
| `--neu-violet` | `#6d5dfc` 紫 | 隔离区（不变） |
| `--neu-primary` | `#6d5dfc` 紫 | 主行动 / 组名（不变） |
| `--neu-danger` | `#e08a3c` 橙 | 禁用 / 警示 |

背景 `#fdfdfd` 与暗影 `#dde2e9` 保持。测试同步改为绿/紫/橙断言，26 例全绿，10/10。

## 0.5.2 — 2026-12-05

**配色改橙色系深浅搭配，背景再调白。**

参考新拟态橙色圆环的视觉，把原来的绿/红状态色全部换成橙色家族：

| 变量 | 旧 | 新 | 用途 |
|---|---|---|---|
| `--neu-mint` | `#2f9e76` 绿 | `#c85d13` 深橙 | 启用中 |
| `--neu-danger` | `#ff6b6b` 红 | `#e89552` 浅橙 | 禁用/警示 |
| `--neu-violet` | `#6d5dfc` 紫 | `#e08a3c` 中橙 | 隔离区 |
| `--neu-primary` | `#6d5dfc` 紫 | `#d9691c` 深橙 | 主行动/组名 |
| `--neu-bg` | `#fafbfc` | `#fdfdfd` 近纯白 | 背景 |
| `--neu-dark` | `#cbd2dd` | `#dde2e9` 更浅 | 暗影（保留白色高光落差） |

材质规则（双向阴影、24/16px 圆角、无描边、hover 减模糊）全部不变。
加了测试锁定配色（防回退到绿/红），26 例全绿，10/10。

## 0.5.1 — 2026-12-05

**修 scoped 插件名的更新/卸载；去掉「已是最新」徽章；背景再调白。**

### ① scoped 插件名的更新/卸载（真 bug）

`@liustack/modlens` 这类带 scope 的插件，界面上有「更新/卸载」按钮但点了报
`非法插件名`：整组操作的 id 校验错用了技能名正则（只允许 `[a-z0-9._-]`，不允许 `@` 和 `/`）。
新增独立的 `PLUGIN_RE = /^(?:@scope\/)?name$/`，实测整组更新/卸载对 `@liustack/modlens`
都正常，加了回归测试。

### ② 已是最新时不再显示徽章

组头在全员 `upToDate` 时「更新」按钮直接消失，不留「已是最新」占位。

### ③ 背景调白

`--neu-bg: #f5f7fa → #fafbfc`，暗影 `#cbd2dd → #d8dee7`，保持白色高光仍有落差。

### 其它

彻底卸载了重名的 `install-dsh-image-gen` 副本（删除禁用区副本 + 清状态记录，
插件原件保留）；`hindsight-*` 两份重名技能此前已禁用。

25 例全绿，宿主验收 10/10。

## 0.5.0 — 2026-12-05

**「更新」后按钮自动消失；背景改白系；消除重名技能。**

### ① 版本指纹：更新后不再有更新按钮

给每个副本记录插件原件的**内容指纹**（`sourceFingerprint`：目录内所有文件的内容 sha256）：

- 安装 / 同步 / 整组更新时，把当前原件指纹写进 `syncedHash`
- 扫描时若 `syncedHash === 原件当前指纹` → `upToDate = true` → **不生成 resync 按钮**
- 插件升级后指纹变化 → 按钮自动回来
- 组头的「更新」在组内全部 `upToDate` 时替换成「已是最新」徽章

实测：rea-kit 组 4 个副本原本 `upToDate=false`（旧数据无指纹），点一次整组更新后
4 个全变 `true`，按钮只剩「禁用」；未更新的 modlens / image-gen 仍显示更新按钮。

### ② 背景改白系（其余新拟态不动）

`--neu-bg: #e0e5ec → #f5f7fa`、暗影 `#b8bcc2 → #cbd2dd`，高光保持白色、
双向阴影/圆角/材质规则全部保留。用极浅灰白而非纯白，是为了让白色高光仍有可见落差——
纯白背景会把新拟物的高光吃掉，只剩一侧暗影。

### ③ 消除重名技能

`hindsight-coding-agent` 与 `hindsight-coding-agent-setup` 在用户目录与插件目录
各有一份（之前从隔离区恢复导致）。把用户目录那两份禁用（移入 `skills-disabled`，
可逆），会话列表里的重名消失。注意这两份是原生技能不是副本，所以走「禁用」而非「卸载」。

### 测试

24 例全绿（新增断言：刚装的副本 `upToDate=true` 且无 resync 按钮；改动插件原件后
指纹失配、按钮回来）。宿主验收 10/10。

## 0.4.0 — 2026-12-05

**同插件技能合并成一行；新增「更新」「卸载」。**

### 分组展示

同一个插件装出来的多个技能副本（如 rea-kit 的 `rea-android` / `rea-native` /
`rea-triage` / `rea-web`）不再各占一行，合并成一张组卡：

| 列 | 内容 |
|---|---|
| 技能 | 插件名（如 `dsh-plugin-rea-kit`） |
| 状态 | `启用中 · 4 个` / `部分停用 · 4 个` |
| 来源 | 插件技能组 |
| 说明 | **4 个技能名 + 各自的功能简介逐条列出** |
| 管理 | **更新** / **卸载**（作用于整组） |

没有 `copyOf` 的技能（原生用户技能、插件内未启用的、隔离区的）仍按单行显示。
真实数据验证：rea-kit 组合成一行，4 条说明分别为 107/75/89/82 字。

### 新动作

| 动作 | name | 实现 | 与旧动作的区别 |
|---|---|---|---|
| `update` | `plugin:<id>` | 用插件当前版本覆盖该插件**全部**副本 | 原来 `resync` 只能单个；单行仍保留 resync 按钮 |
| `uninstall` | `plugin:<id>` 或单个技能名 | **彻底删除副本目录**，清掉状态记录 | 「禁用」是移进禁用区可恢复；卸载是删除，但插件原件在，可重新安装 |

安全防护：`uninstall` 只接受状态文件里登记过的副本；原生用户技能直接拒绝
（错误信息提示改用「禁用」），不会误删用户数据。整组操作的 `plugin:` 前缀走独立校验。

### 顺手修

`PAGE` 模板字符串里又出现一次内嵌反引号（`` `启用中 · ${n} 个` ``）——和 v0.1.8 事故同源，
`node --check` 立刻抓到。改成字符串拼接，并给测试加了一条：**PAGE 模板内不得出现反引号**。

### 测试

24 例全绿（新增：整组更新/卸载、原生技能拒绝卸载、分组渲染与反引号检查）。
宿主验收 10/10。

## 0.3.0 — 2026-12-05

**架构变更：技能与插件彻底解绑，每个技能独立开关；UI 与 data-dense 结合。**

### ① 技能不再跟插件绑定

旧模型：`rea_*` 这类插件自带技能只能随插件启停（`cordis.patch.yml` 的 disabled），
要重启 DSH，而且一关就是整个插件的 4 个技能全没了。

新模型：**技能是独立实体，宿主只从 `DSH_HOME\skills\` 读**。

| 操作 | 实现 | 生效 |
|---|---|---|
| 启用插件内技能 | 整目录**复制**成 `DSH_HOME\skills\<name>` 独立副本 | **即时**（host 文件监视器 0.2–1 秒） |
| 禁用 | 整目录移入 `DSH_HOME\skills-disabled\` | 即时 |
| 恢复隔离区 | 从 `_purge-quarantine` 搬回用户目录 | 即时 |
| 同步插件最新版 | 用插件当前版本覆盖副本 | 即时 |

副本来源记在 `DSH_HOME\.skill-manager.json`，界面标「独立副本（来自 xxx）」并多一个
「同步插件最新版」按钮。装了副本后同名 bundle 条目**不再单列**（避免同一技能两行）。
删除了 `toggleBundle` 与所有「需重启」提示——没有任何操作需要重启。

实测：真实环境把 `rea-triage` 装成副本 → 状态变 enabled、标出来源、按钮变
「禁用 / 同步插件最新版」，随后清理复原。判定结果 6 启用 + 6 未启用 + 0 隔离。

### ② UI 与 data-dense 结合

保留 Neumorphism 材质（同色基底 + 双向阴影、无描边），压到紧凑密度：

- 行内边距 14px → **6px**，表格字号 14px → **12px**，名称列 12.5px
- 统计卡 padding 16px → 9px、字号 28 → 20、圆角 24 → 14
- 输入框/按钮/徽章同步缩小，操作按钮 margin 8 → 6
- 一屏能多看到近一倍的行，仍保持凸起/凹陷的材质语言

### ③ 测试

新增/改写：插件技能未装副本 → disabled + 「启用」；装成副本 → enabled + 来源标注 +
「禁用 / 同步」、且同名只一行；不再有 bundle 级操作与「需重启」标签；data-dense 参数。
21 例全绿，宿主验收 10/10。

## 0.2.0 — 2026-12-05

**界面整体改为 Neumorphism（新拟物派）风格。**

设计 tokens 取自 [stylekit.top/zh/styles/neumorphism](https://www.stylekit.top/zh/styles/neumorphism)：

| Token | 值 | 用途 |
|---|---|---|
| base | `#e0e5ec` | 页面与所有元素的**共同底色**（不允许元素换色） |
| shadow dark | `#b8bcc2` | 右下暗影 |
| highlight | `#ffffff` | 左上高光 |
| primary | `#6d5dfc` | 主行动 / 选区 / 隔离区 |
| danger | `#ff6b6b` | 禁用 / 警示 |
| mint | `#2f9e76` | 启用中 |
| 圆角 | 卡片 24px / 按钮 16px / 输入 16px / pill 999px | |
| 字体 | Inter，权重 400/500/600，body 14px/1.6 | |

材质规则（照规范执行）：

- **凸起** = `6px 6px 12px #b8bcc2, -6px -6px 12px #fff`（统计卡、表格、按钮、对话框、toast）
- **凹陷** = `inset 5px 5px 10px #b8bcc2, inset -5px -5px 10px #fff`（输入框、徽章、提示条、选中态）
- **hover** = 阴影模糊减半 + 上浮 1–2px（模拟手靠近遮光）
- **按下 / 选中** = 整对翻成 inset，位移归零
- 无描边、无实色填充、无强对比；层次只由阴影承担
- 状态颜色只染**文字**，不换底色，保证材质连续
- 去掉暗色模式：新拟物在深色背景上没有可用光源（规范明确不允许）

结构上顺手优化：工具条改为凹陷输入 + 凸起下拉；表格整块凸起、行间用极浅同色分隔线；
确认框遮罩用同色半透明 + 6px 模糊，对话框凸起；toast 也是浮起的小面板。
加了 `prefers-reduced-motion` 关过渡。

### 测试

新增一条断言锁定设计 tokens（基底/暗影/主色、两套阴影必须成对、hover 减模糊、
按下转 inset、24/16px 圆角、Inter 字体栈、**不得出现实色描边**），防止以后被改回普通扁平样式。
20 例全绿，宿主验收 10/10。

## 0.1.9 — 2026-12-05

**界面整理：统计卡片可点筛选、状态列只留一个徽章、每个技能显示功能简介。**

### ① 状态列回归简洁

之前 bundle 行的状态列叠了三个东西——`启用中` + `清单命中` + `需重启`，一列里三个标签，
既挤又像三种状态。现在：

| 列 | 内容 |
|---|---|
| 状态 | **只有一个徽章**（启用中 / 已禁用 / 隔离区） |
| 来源 | `bundle` + 插件名 + 橙色小标「需重启」（仅插件行）；用户技能显示目录来源 |
| 说明 | 功能简介在前，状态说明在后 |

「清单命中」不再做成徽章（它只是「这条也在宿主 global layer 清单里」的附加信息），
但可通过统计卡片一键筛出来。

### ② 统计卡片 = 筛选器

六个数字卡全部可点，点谁就把表格过滤到那一集合，当前项高亮描边：

| 卡片 | 过滤 |
|---|---|
| 启用中 / 已禁用 / 隔离区 | 三态 |
| 磁盘技能 | 全部（不过滤） |
| 宿主内置 | 只看 app.asar 内置技能（按下拉里的 builtin 视图渲染） |
| 宿主清单命中 | 只看 `inHostCatalog` 为真的 |

下拉框也同步加了「宿主内置」「清单命中」两项，两处等价。

### ③ 说明列显示功能简介

之前有状态说明就把 `description` 挤掉了，等于看不到「这个技能是干什么的」。
现在**两段都显示**：功能简介（压平空白、截 150 字、悬停看全文）+ 状态说明；缺 description
时明确写「（SKILL.md 未写 description）」而不是留空。

### 顺带修：YAML 多行 description 解析

`autoglm-browser-agent` 的 frontmatter 写的是 `description: >-` 加两段缩进正文，
旧解析器只取第一行 → 界面上简介显示成 `>-`。现在支持 `>`（折叠）/ `|`（保留换行）
两种 YAML 块标量，该技能简介恢复为完整的 189 字。实测 13 个技能**全部有简介，0 个为空**。

### 测试

19 例全绿（新增：多行 frontmatter 折叠/保留、卡片筛选器与六视图、说明列双段结构、
需重启标签位置）。宿主验收 10/10 PASS。

## 0.1.8 — 2026-12-05

**修「技能加载不出来」：页面内联 JS 有语法错误，整段脚本没执行。**

### 现象

宿主日志（renderer 控制台）：

```
Uncaught SyntaxError: Invalid or unexpected token
Uncaught ReferenceError: load is not defined
```

页面永远停在「加载中…」，表格里什么都没有。

### 根因（两层，都是模板字符串的坑）

`lib/page.mjs` 的 `PAGE` 是一段**反引号模板字符串**，里面嵌着页面的内联 JS。

1. **单个 `\n` 被模板字符串吃掉**：0.1.7 改成自绘确认框时写了
   `'确定要…吗？\n\n' + effect` —— 这里的 `\n` 在模板字符串里被解析成**真实换行**，
   生成的页面 JS 就变成跨行字符串字面量 → `SyntaxError: Invalid or unexpected token`
   → 整段 script 不执行 → `load` 未定义 → 卡在「加载中」。
   （此前几版用的是 `\\n`，改新版时手滑写成了单反斜杠。）
2. **注释里的反引号提前终止模板字符串**：修第 1 条时我加了段注释，里面写了
   反引号包裹的 `load is not defined`，反引号直接结束 `PAGE` 模板字符串，
   变成 `page.mjs` 自身的语法错误（`node --check` 立刻报 `Unexpected identifier 'load'`）。

### 修复

- 输出用双反斜杠（页面 JS 里才是 `\n`），并把原因写进注释防手滑；
- 注释里不再出现反引号。

### 补的防线（这次事故的正面价值）

新增 `test/page.test.mjs`（6 例），用 `node:vm` **真正编译**页面里那段内联 JS：

- 内联 JS 必须能通过语法编译 —— 这类「模板字符串吃掉转义符」的错以后会在离线测试直接红；
- 页面不得调用 `confirm/alert/prompt`（sandboxed iframe 会静默拦截）；
- 自绘对话框三个必要节点齐备；
- API 必须是绝对前缀（防相对路径落到根上）；
- 三态徽章、「需重启」标签、即时生效说明存在；
- 转义函数覆盖关键字符。

测试总数 9 → **15**，全绿；宿主验收 10/10 PASS。

## 0.1.7 — 2026-12-05

**修「点了没反应」的真凶：`confirm()` 在 sandboxed iframe 里被静默拦截。**

### 现象

侧边栏 tab 里点「恢复到用户技能目录」，什么都没发生——没有确认框、没有 toast、技能还在隔离区。

### 根因

面板嵌在 iframe 里，`client.js` 的 sandbox 声明是：

```
sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
```

**缺 `allow-modals`**。这个策略下浏览器会**静默忽略** `window.confirm()` 并让它直接返回
`false` —— 于是 `if (!confirm(...)) return` 立刻退出，请求根本没发出去。
独立网页（不在 iframe 里）是正常的，只有侧边栏 tab 里坏，所以特别难察觉。

实测证据（同一时刻直接 POST 接口）：`{"ok":true,"moved":"..._purge-quarantine\\...\\hindsight-coding-agent-setup
-> ...skills\\hindsight-coding-agent-setup"}`，且该技能当场出现在会话可用技能列表里 ——
接口和实时性都是好的，问题只在前端那一步被拦。

### 修复（双保险）

1. **面板改用自绘确认框** `askConfirm()`：遮罩 + 对话框 + 确定/取消，返回 Promise。
   不依赖任何浏览器原生对话框，sandbox 策略再怎么收紧都不影响。
   ESC / 点遮罩 = 取消，打开即聚焦「确定」。
2. iframe sandbox 补上 `allow-modals`（为将来可能出现的原生对话框留退路）。

### 验证

- 提取页面 JS 区段、剔除注释后扫描：`confirm(` / `alert(` / `prompt(` 出现 **0 次**，
  `await askConfirm(` 1 处
- 页面结构断言：`#mask` 对话框、`#dlgOk`、`askConfirm` 定义与调用、需重启标签、生效时机提示、
  API 绝对路径 —— 全 PASS
- 单测 9/9 绿；宿主验收 10/10 PASS

## 0.1.6 — 2026-12-05

**把「生效时机」做进界面，并补齐可移植性声明。**

### 界面：不用点开就知道要不要重启

| 位置 | 提示 |
|---|---|
| 页面常驻提示条 | 「技能启用/禁用 / 隔离区恢复 = 即时生效（约 0.2–1 秒）；**插件级开关 = 需重启 DSH**」 |
| 状态徽章旁 | 所有插件 bundle 技能带一个小标签「**需重启**」（hover 说明它写的是 `cordis.patch.yml`） |
| 确认框 | 按动作类型给出不同文案：目录移动类说「即时生效、无需重启」，插件级说「必须重启 DSH 才生效」 |
| 成功 toast | 插件级追加「已写入 cordis.patch.yml，重启 DSH 后生效」；目录类追加「已生效，宿主文件监视器会自动感知」 |

### 可移植性：补 `dsh.compatibility`

之前 `engines.dsh` 写的是 `>=0.1.7-rc.2`，那个范围是拍脑袋的，与真实依赖（`dsh.client`
+ `sidebar.panellist` / `main` 座位）不符。现改为与 dsh-purge 同款声明：

```json
"compatibility": {
  "dsh": ">=0.2.1-rc.1 <0.3.0",
  "profiles": ["desktop", "web"],
  "dshReleases": { "0.2.1-rc.5": "unknown", "0.2.2-rc.1~rc.3": "unknown", "0.2.2-rc.5": "compatible" }
}
```

只有 **0.2.2-rc.5 是实测过的**，其它标 `unknown` —— 宿主会自己提示兼容性，
而不是让用户装完才发现不行。README 也补了「移植性」一节，说清哪些验证过、
哪些没验证，以及版本不兼容时的最坏情况（侧边栏入口不出现，独立网页仍可用，不会拖垮 GUI）。

## 0.1.5 — 2026-12-05

**状态判定改为按磁盘生效位置，按钮跟着状态走。**

### 用户看到的问题

面板把一堆**明明在用的**技能标成「未启用」，而且给的是「禁用」按钮——点了只会更未启用，
所以看起来「点了没反应」。

### 根因：拿 `skills.list()` 做差集是错的

`@deepseek-ai/dsh-skill` 的 `SkillViewOptions` 注释写得很清楚：

```
/** Viewing scope (the calling agent); omitted reads the global layer alone. */
```

插件 ctx 调 `list({})` 不带 scope，**只读 global layer**。而用户技能目录
（`skills/`、`~/.agents/skills`）由 filesystem provider 提供，**根本不在 global layer 里**——
实测该调用只返回 office ×4 + rea ×4 + 1 个诊断技能，6 个用户技能全部缺席。
拿它做「未启用」判据，等于把「不在这层」误读成「没启用」。

### 新判定：看磁盘位置

| 磁盘位置 | 状态 | 按钮 |
|---|---|---|
| 用户技能目录 / `~/.agents/skills` | **启用中** | 禁用 |
| 插件 bundle 内，且已声明、未 disabled | **启用中** | 禁用整个 `<插件>` |
| 插件 bundle 内，但未声明或被 disabled | **已禁用** | **启用整个** `<插件>` |
| `DSH_HOME\skills-disabled\` | **已禁用** | **启用** |
| `_purge-quarantine\` | **隔离区** | 恢复到用户技能目录 |
| 宿主内置（asar） | 启用中 | —（只读） |

`list()` 结果降级为附加信息：命中的标一个小字「·清单命中」，不再参与「启用/未启用」判断；
它读失败也只是顶部提示，不影响任何管理动作。

### 顺带修的交互

- 按钮按状态互斥生成（启用中的只有「禁用」，已禁用的只有「启用」），不会再出现
  「未启用却让你禁用」的矛盾
- 操作执行期间**禁用所有按钮**防重复提交；失败会把真实原因 toast 出来（含非 JSON 响应）
- 状态排序：已禁用 → 隔离区 → 启用中，需要处理的排前面
- 表格底部写明判定口径，避免再被「清单命中=0」误导

### 验证

离线 `buildPayload` 打真实 DSH_HOME：**11 启用中 + 2 隔离区 + 0 已禁用**，
逐一核对按钮正确（用户技能→「禁用」、bundle→「禁用整个 …」、隔离→「恢复」）。
单测扩到 9 例（新增「bundle 未声明 → 已禁用 + 启用整个」与「用户技能不在 global layer
仍判启用」两条），全绿。

## 0.1.4 — 2026-12-05

**修 client 启动即崩的根因：Cordis 作用域代理不允许读取未 inject 的属性。**

### 现象

宿主日志（`web boot: warning: 1 entry did not activate`）：

```
Error: cannot get property "slots" without inject
    at new apply (dsh-app://app/plugins/??dsh-skill-manager/client.js...
```

GUI 左侧栏一切正常，就是没有「技能管理」—— client bundle 被宿主加载了，
但 `apply()` 第一行就抛错，整个入口没激活。

### 根因

Cordis 的 `ctx` 是一个 Proxy：**没有声明 `inject` 的属性直接读会抛错**。
上一版为了「兜底」在 `apply()` 开头写了 `const topSlots = ctx.slots` ——
`slots` 不在声明里，直接读 → 抛错 → `apply` 失败 → 入口消失。
（离线测试用的是普通对象 mock，读任意属性都返回 undefined，所以没暴露；
真实宿主的 Proxy 行为只有真机日志能体现。）

### 修复

删掉顶层 `ctx.slots` 访问。所有服务一律经 `ctx.inject([...])` 的注入作用域拿：

- `registerPanelEntry`：`inject(['slots'])`，作用域里取 `slots`
- `registerSidebarTab`：`inject(['sidebarRightTabs'])`，作用域里取 `sidebarRightTabs`
  和 `slots`（宿主作用域带着常见服务，dsh-context 在同款作用域里直接读 `e.slots`
  即证）；作用域里真没有 `slots` 时跳过 tab 正文——主入口（左侧 + main 面板）不受影响

### 测试加强

`test/client.test.mjs` 的 ctx 改成 **Proxy 模拟真实 Cordis**：未 inject 的属性访问
一律抛 `cannot get property X without inject`。这样「偷偷读 ctx 属性」的回归会在
离线测试直接红。另断言 `main.key === panellist.id`、tab 类型 + 2 slot、iframe 渲染、
4 条异常路径安全退出。**8/8 全绿**。

## 0.1.3 — 2026-12-05

**修两个「界面看不到 / 加载不出来」的真 bug。**

### ① 页面 JSON 解析失败（`Unexpected token '<'`）

页面挂在 `/dsh-skill-manager`（**没有尾斜杠**），前端却用相对路径 `fetch('api/skills')` ——
浏览器把它解析成根上的 `/api/skills`，而服务端对未知路径兜底返回了 HTML 页面，
于是 `JSON.parse` 收到 `<!doctype html>` 直接抛错。

两处都修：

- 前端用绝对前缀 `API_BASE = '/dsh-skill-manager/api'`，页面挂在 `/`、`/dsh-skill-manager`
  或 `/dsh-skill-manager/` 都能用；
- 服务端未知路径改为 **404 + JSON**（列出可用路由），不再拿 HTML 掩盖真问题。

### ② GUI 左侧看不到入口

上一版只注册了 `sidebarRightTabs` + `sidebar.right.pane.tab`（右侧边栏 tab），
而 DSH 左侧导航列表是**另一个 slot**：`sidebar.panellist`（图标项）配 `main`（中央面板），
两者按 **id 与 key 相同**配对。缺了这对，左侧自然什么都不出现。

现在三处都注册（与 dsh-context 完全同一条公开路径）：

| 注册 | slot / 服务 | 作用 |
|---|---|---|
| ① | `sidebar.panellist`（id=`dsh-skill-manager`, order=40, label=`技能管理`） | 左侧导航图标项 |
| ② | `main`（key=`dsh-skill-manager`） | 点左侧项后中央区域的面板 |
| ③ | `sidebarRightTabs` + `sidebar.right.pane.tab(.title)` | 右侧边栏的 tab（补充入口） |

另修一处健壮性问题：`sidebarRightTabs` 的作用域里不保证带 `slots`，正文注册现在
优先用作用域、拿不到则回退到顶层 `ctx.slots`。

### 测试

`test/client.test.mjs` 重写为覆盖新结构：断言 `main.key === panellist.id`、
1 个 tab 类型 + 2 个 tab slot、正文渲染出指向 49310 的 iframe、图标是 svg、
标题为「技能管理」，以及 4 条异常路径（空 ctx / `{}` / 服务全缺 / `slots` 抛错）
全部安全退出。**8/8 全绿**（7 服务端 + 1 client）。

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
