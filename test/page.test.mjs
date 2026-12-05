/**
 * 页面正文的静态校验：不发网络、不起服务。
 *
 * 重点防一类真实事故（v0.1.7 踩过）：page.mjs 的 PAGE 是模板字符串，
 * 内联 JS 里写单个 `\n` 会被模板字符串吃成真实换行，生成跨行字符串字面量，
 * 浏览器直接抛 `SyntaxError: Invalid or unexpected token` + `load is not defined`，
 * 页面永远停在「加载中」。这里用 node 的 vm 真正编译那段脚本来拦。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

import { PAGE_HTML } from '../lib/page.mjs'

/** 抽出页面里的 <script> 正文。 */
function scriptOf(html) {
  const open = html.indexOf('<script>')
  const close = html.indexOf('</script>')
  assert.ok(open >= 0 && close > open, '页面必须含一段 <script>')
  return html.slice(open + '<script>'.length, close)
}

test('页面内联 JS 能通过语法编译（防模板字符串吃掉 \\n）', () => {
  const js = scriptOf(PAGE_HTML)
  // 只编译不执行：能编译就说明没有跨行字符串 / 非法 token 之类的问题。
  assert.doesNotThrow(() => new vm.Script(js, { filename: 'page-inline.js' }))
})

test('页面 JS 不使用原生对话框（sandboxed iframe 下会被静默拦截）', () => {
  const js = scriptOf(PAGE_HTML)
  const code = js
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n')
  const native = [...code.matchAll(/(?<![.\w])(confirm|alert|prompt)\s*\(/g)].map((m) => m[1])
  assert.deepEqual(native, [], '不得调用 window.confirm/alert/prompt')
  assert.ok(code.includes('await askConfirm('), '确认走自绘对话框')
})

test('页面包含自绘确认框的三个必要节点', () => {
  for (const id of ['mask', 'dlgOk', 'dlgCancel']) {
    assert.ok(PAGE_HTML.includes(`id="${id}"`), `缺 #${id}`)
  }
  assert.ok(PAGE_HTML.includes('function askConfirm'), '缺 askConfirm 定义')
})

test('API 走绝对前缀（页面路径无尾斜杠，相对路径会落到根上）', () => {
  assert.ok(
    PAGE_HTML.includes("API_BASE = '/dsh-skill-manager/api'"),
    'API_BASE 必须是绝对路径 /dsh-skill-manager/api',
  )
  const js = scriptOf(PAGE_HTML)
  assert.ok(!/fetch\(\s*['"]api\//.test(js), '不得出现相对路径 fetch("api/...")')
})

test('状态徽章与按钮文案覆盖三态', () => {
  for (const key of ['enabled', 'disabled', 'quarantined']) {
    assert.ok(PAGE_HTML.includes(`${key}:`), `STATUS 缺 ${key}`)
  }
  assert.ok(PAGE_HTML.includes('即时生效'), '页面需说明即时生效口径')
})

test('页面转义函数覆盖关键字符', () => {
  assert.ok(PAGE_HTML.includes('&amp;') && PAGE_HTML.includes('&lt;') && PAGE_HTML.includes('&gt;'))
})

test('统计卡片是可点筛选器，六种视图齐全', () => {
  // 卡片渲染成 button 且带 data-filter
  assert.ok(PAGE_HTML.includes('data-filter="'), '统计卡片需带 data-filter')
  assert.ok(PAGE_HTML.includes('function setFilter'), '需有 setFilter')
  assert.ok(PAGE_HTML.includes('class="stat '), '卡片复用 .stat 样式')
  assert.ok(PAGE_HTML.includes('is-active'), '当前筛选项需高亮')
  for (const v of ['enabled', 'disabled', 'quarantined', 'all', 'builtin', 'catalog']) {
    assert.ok(PAGE_HTML.includes(`value="${v}"`), `下拉缺视图 ${v}`)
  }
})

test('说明列同时展示功能简介与状态说明', () => {
  assert.ok(PAGE_HTML.includes('class="intro"'), '功能简介用 .intro')
  assert.ok(PAGE_HTML.includes('stateNote'), '状态说明单独一段')
  assert.ok(PAGE_HTML.includes('function clip') || PAGE_HTML.includes('const clip ='), '需有截断函数')
  assert.ok(PAGE_HTML.includes('未写 description'), '缺 description 时要有明确占位')
})

test('状态徽章与按钮文案覆盖三态', () => {
  for (const key of ['enabled', 'disabled', 'quarantined']) {
    assert.ok(PAGE_HTML.includes(`${key}:`), `STATUS 缺 ${key}`)
  }
  assert.ok(PAGE_HTML.includes('即时生效'), '页面需说明即时生效口径')
})

test('不再有「需重启」：架构已解绑，所有操作即时生效', () => {
  const js = scriptOf(PAGE_HTML)
  // 「需重启」作为独立标签不存在；文案里只允许「无需重启」这类否定写法
  assert.ok(!/restart-tag|disable-bundle|enable-bundle/.test(js), '不应再有需重启标签或 bundle 级操作')
  assert.ok(!/class="restart-tag"/.test(PAGE_HTML), 'CSS 与 HTML 都不应有 restart-tag')
  for (const v of ['enable', 'disable', 'restore', 'resync']) {
    // verb 映射里的 key 写法是 `enable:`，不是 `'enable':`
    assert.ok(new RegExp(`\\b${v}:\\s*'`).test(js), `按钮缺 ${v}`)
  }
  assert.ok(js.includes('即时生效'), '页面需说明即时生效')
  assert.ok(js.includes('独立副本'), '页面需说明独立副本机制')
})

test('Neumorphism 设计 tokens 在位（基底同色 + 双向阴影，无描边）', () => {
  // 基底与暗影/高光
  assert.ok(PAGE_HTML.includes('--neu-bg:#fdfdfd'), '基底应为近纯白 #fdfdfd')
  assert.ok(PAGE_HTML.includes('--neu-dark:#dde2e9'), '暗影色已调浅')
  assert.ok(PAGE_HTML.includes('--neu-primary:#6d5dfc'), '主色为紫色')
  // 凸起与凹陷两套阴影必须在场
  assert.ok(PAGE_HTML.includes('--raised:'), '缺凸起阴影变量')
  assert.ok(PAGE_HTML.includes('--recessed:'), '缺凹陷阴影变量')
  assert.ok(/inset 5px 5px 10px/.test(PAGE_HTML), '凹陷需用 inset 阴影对')
  assert.ok(/6px 6px 12px var\(--neu-dark\), -6px -6px 12px var\(--neu-light\)/.test(PAGE_HTML), '凸起需成对双向阴影')
  // 交互三态
  assert.ok(PAGE_HTML.includes('--raised-hover'), 'hover 需减小模糊')
  assert.ok(/\.stat:active\{box-shadow:var\(--recessed/.test(PAGE_HTML), '按下应压成凹陷')
  // 圆角与字体
  assert.ok(PAGE_HTML.includes('Inter'), '使用 Inter 字体栈')
  // 不应有实色描边（新拟态禁止 border）
  assert.ok(!/border:\s*1px solid #/.test(PAGE_HTML), '不应出现实色描边')
})

test('配色为绿/紫/红三色，背景近纯白', () => {
  // 绿=启用，紫=隔离与主色，红=禁用
  assert.ok(PAGE_HTML.includes('--neu-mint:#2f9e76'), '启用中应为绿色')
  assert.ok(PAGE_HTML.includes('--neu-danger:#e5484d'), '禁用应为红色 #e5484d')
  assert.ok(PAGE_HTML.includes('--neu-primary:#6d5dfc'), '主色应为紫色')
  assert.ok(PAGE_HTML.includes('--neu-violet:#6d5dfc'), '隔离区应为紫色')
  const rootBlock = PAGE_HTML.slice(PAGE_HTML.indexOf(':root{'), PAGE_HTML.indexOf('--raised:'))
  assert.ok(!rootBlock.includes('#ff9f43') && !rootBlock.includes('#ca6924'), '不应残留橙色系')
  assert.ok(PAGE_HTML.includes('--neu-bg:#fdfdfd'), '背景应接近纯白')
})

test('data-dense：行距紧凑（一屏更多行）', () => {
  // 表格行内边距远小于宽松版（14px），字号压缩到 12 级
  assert.ok(/th,td\{padding:6px 11px/.test(PAGE_HTML), '行内边距应紧凑')
  assert.ok(/table[\s\S]{0,200}font-size:12px/.test(PAGE_HTML), '表格字号应压缩到 12px')
  assert.ok(/td\.name\{[^}]*font-size:12\.5px/.test(PAGE_HTML), '名称列字号紧凑')
  assert.ok(/td\.acts button\{margin-left:6px/.test(PAGE_HTML), '操作按钮应更紧凑')
})

test('同插件技能合并成组：组头有更新/卸载，组内列出技能名与说明', () => {
  const js = scriptOf(PAGE_HTML)
  assert.ok(js.includes('groups = new Map()'), '需要分组逻辑')
  assert.ok(js.includes('groups.values()'), '需要渲染分组行')
  assert.ok(js.includes('groupRow'), '需要组行渲染函数')
  assert.ok(js.includes("'plugin:' + x.copyOf"), '按 copyOf 分组')
  assert.ok(/act\(\\'update\\'/.test(js), '组头需要更新按钮')
  assert.ok(js.includes('needsUpdate'), '组头需按 upToDate 判断更新按钮')
  // 注释里提到「已是最新」，只看代码行
  const codeOnly = js.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
  assert.ok(!codeOnly.includes('已是最新'), '已是最新时不显示徽章，更新按钮直接消失')
  assert.ok(/act\(\\'uninstall\\'/.test(js), '组头需要卸载按钮')
  assert.ok(js.includes('grp-skill') && js.includes('grp-name') && js.includes('grp-desc'), '组内要列出技能名与说明')
  assert.ok(js.includes('grp-acts'), '组内每个技能要有自己的操作按钮')
  assert.ok(PAGE_HTML.includes('.grp-acts'), '组行内按钮样式')
  assert.ok(PAGE_HTML.includes('.grp-title'), '组标题样式')
  // PAGE 是反引号模板字符串：里面有第二个反引号就会截断页面（与 v0.1.8 事故同源）。
  // 通过 vm 编译已覆盖运行时，这里再直接数源码里的反引号个数。
  const source = readFileSync(new URL('../lib/page.mjs', import.meta.url), 'utf8')
  const body = source.slice(source.indexOf('const PAGE = `') + 14, source.lastIndexOf('`\n\nexport const PAGE_HTML'))
  assert.ok(!body.includes('`'), 'PAGE 模板内不得出现反引号（会截断页面）')
})
