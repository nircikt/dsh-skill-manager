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
  assert.ok(PAGE_HTML.includes('restart-tag'), '插件级操作需带「需重启」标签')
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

test('需重启标签在来源列，不在状态列（状态列只留一个徽章）', () => {
  const js = scriptOf(PAGE_HTML)
  // 状态列：只渲染一个 badge，紧接着 </td>
  assert.ok(/<td><span class="badge/.test(js), '状态列应以单个徽章开头')
  assert.ok(!/badge[^\n]*restart-tag/.test(js), '状态列不应再混入需重启标签')
  assert.ok(/srcCell[\s\S]{0,200}restart-tag/.test(js), '需重启标签应出现在来源列')
})

test('Neumorphism 设计 tokens 在位（基底同色 + 双向阴影，无描边）', () => {
  // 基底与暗影/高光
  assert.ok(PAGE_HTML.includes('#e0e5ec'), '缺基底色 #e0e5ec')
  assert.ok(PAGE_HTML.includes('#b8bcc2'), '缺暗影色 #b8bcc2')
  assert.ok(PAGE_HTML.includes('#6d5dfc'), '缺主色 #6d5dfc')
  // 凸起与凹陷两套阴影必须在场
  assert.ok(PAGE_HTML.includes('--raised:'), '缺凸起阴影变量')
  assert.ok(PAGE_HTML.includes('--recessed:'), '缺凹陷阴影变量')
  assert.ok(/inset 5px 5px 10px/.test(PAGE_HTML), '凹陷需用 inset 阴影对')
  assert.ok(/6px 6px 12px var\(--neu-dark\), -6px -6px 12px var\(--neu-light\)/.test(PAGE_HTML), '凸起需成对双向阴影')
  // 交互三态
  assert.ok(PAGE_HTML.includes('--raised-hover'), 'hover 需减小模糊')
  assert.ok(/\.stat:active\{box-shadow:var\(--recessed\)/.test(PAGE_HTML), '按下应压成凹陷')
  // 圆角与字体
  assert.ok(PAGE_HTML.includes('--r-card:24px'), '卡片圆角 24px')
  assert.ok(PAGE_HTML.includes('--r-btn:16px'), '按钮圆角 16px')
  assert.ok(PAGE_HTML.includes('Inter'), '使用 Inter 字体栈')
  // 不应有实色描边（新拟态禁止 border）
  assert.ok(!/border:\s*1px solid #/.test(PAGE_HTML), '不应出现实色描边')
})
