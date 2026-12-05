/** 管理页面：零依赖单文件 HTML（含内联 CSS/JS），由 HTTP 层直接吐出。 */

const PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skill 管理 · DSH</title>
<style>
  :root{
    --bg:#f7f8fa; --card:#fff; --line:#e4e7ec; --text:#1b1f26; --muted:#697586;
    --on-bg:#e7f7ef; --on-fg:#127a4a; --off-bg:#fdeee3; --off-fg:#b4521c;
    --q-bg:#f1ecfb; --q-fg:#6540b8; --prim:#2f6feb; --prim-fg:#fff; --danger:#d4483b;
  }
  @media (prefers-color-scheme:dark){
    :root{--bg:#15171c;--card:#1d2026;--line:#2b3038;--text:#dfe3ea;--muted:#8b94a3;
      --on-bg:#153226;--on-fg:#5ad59c;--off-bg:#33251a;--off-fg:#eda06a;
      --q-bg:#241d3a;--q-fg:#b79bf0;--prim:#4a86f7;--danger:#e2685c;}
  }
  *{box-sizing:border-box}
  body{margin:0;padding:20px 22px 56px;background:var(--bg);color:var(--text);
    font-family:"Segoe UI","Microsoft YaHei",system-ui,-apple-system,sans-serif;font-size:13px;line-height:1.5}
  h1{font-size:18px;margin:0 0 3px;font-weight:650}
  .sub{font-size:11px;color:var(--muted);margin-bottom:14px;word-break:break-all}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:9px;margin-bottom:14px}
  .stat{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:9px 13px;
    font-family:inherit;text-align:left;cursor:pointer;transition:.12s;color:inherit}
  .stat:hover{border-color:var(--prim)}
  .stat.is-active{border-color:var(--prim);box-shadow:inset 0 0 0 1px var(--prim)}
  .stat b{display:block;font-size:21px;line-height:1.15;font-weight:680}
  .stat span{font-size:11px;color:var(--muted)}
  .stat.on b{color:var(--on-fg)} .stat.off b{color:var(--off-fg)} .stat.q b{color:var(--q-fg)}
  .bar{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-bottom:11px}
  input[type=search]{flex:1;min-width:180px;padding:7px 11px;border:1px solid var(--line);border-radius:7px;
    background:var(--card);color:inherit;font-size:12.5px;outline:none}
  input[type=search]:focus{border-color:var(--prim)}
  select{padding:7px 9px;border:1px solid var(--line);border-radius:7px;background:var(--card);color:inherit;font-size:12.5px}
  button{font-family:inherit;font-size:12px;padding:5px 12px;border-radius:6px;border:1px solid var(--line);
    background:var(--card);color:inherit;cursor:pointer;transition:.12s;white-space:nowrap}
  button:hover:not(:disabled){border-color:var(--prim);color:var(--prim)}
  button.primary{background:var(--prim);border-color:var(--prim);color:var(--prim-fg)}
  button.primary:hover:not(:disabled){opacity:.86;color:var(--prim-fg)}
  button.danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 38%,transparent)}
  button.danger:hover:not(:disabled){background:var(--danger);color:#fff;border-color:var(--danger)}
  button:disabled{opacity:.45;cursor:not-allowed}
  table{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);
    border:1px solid var(--line);border-radius:10px;overflow:hidden}
  th,td{padding:8px 11px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
  tr:last-child td{border-bottom:none}
  th{font-size:10.5px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.4px;
    background:color-mix(in srgb,var(--muted) 6%,transparent);white-space:nowrap}
  td.name{font-weight:600;white-space:nowrap}
  .badge{display:inline-block;padding:1px 7px;border-radius:99px;font-size:10.5px;font-weight:650;white-space:nowrap}
  .badge.on{background:var(--on-bg);color:var(--on-fg)}
  .badge.off{background:var(--off-bg);color:var(--off-fg)}
  .badge.q{background:var(--q-bg);color:var(--q-fg)}
  .src{font-size:11px;color:var(--muted)}
  code{font-family:ui-monospace,Consolas,monospace;font-size:10.5px;color:var(--muted);word-break:break-all}
  .note-txt{font-size:11.5px;color:var(--muted)}
  .warn-txt{font-size:11.5px;color:var(--off-fg)}
  .acts{white-space:nowrap;text-align:right}
  .acts button{margin-left:4px}
  .empty{padding:22px;text-align:center;color:var(--muted);font-size:12px}
  #toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%) translateY(70px);
    background:#1f2430;color:#fff;padding:9px 17px;border-radius:8px;font-size:12px;
    box-shadow:0 8px 26px rgba(0,0,0,.26);opacity:0;transition:.24s;max-width:78vw;z-index:99}
  #toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
  #toast.err{background:#8f2f26}
  .warn{background:color-mix(in srgb,var(--off-fg) 12%,transparent);border:1px solid color-mix(in srgb,var(--off-fg) 30%,transparent);
    color:var(--off-fg);padding:8px 12px;border-radius:8px;font-size:11.5px;margin-bottom:11px}
  .hint{background:color-mix(in srgb,var(--prim) 8%,transparent);border:1px solid color-mix(in srgb,var(--prim) 26%,transparent);
    padding:8px 12px;border-radius:8px;font-size:11.5px;margin-bottom:11px;line-height:1.6}
  .hint b{color:var(--on-fg)}
  .hint b.warn-inline{color:var(--off-fg)}
  .restart-tag{display:inline-block;margin-left:4px;padding:0 5px;border-radius:4px;font-size:10px;
    background:color-mix(in srgb,var(--off-fg) 16%,transparent);color:var(--off-fg);font-weight:600}
  /* 自绘确认框：不依赖 window.confirm —— 面板嵌在 sandboxed iframe 里时
     confirm() 会被静默拦截并直接返回 false，动作根本发不出去。 */
  .mask{position:fixed;inset:0;background:rgba(0,0,0,.42);display:flex;align-items:center;
    justify-content:center;z-index:100;padding:20px}
  .mask[hidden]{display:none}
  .dialog{background:var(--card);border:1px solid var(--line);border-radius:11px;max-width:430px;width:100%;
    padding:18px 20px;box-shadow:0 16px 44px rgba(0,0,0,.3)}
  .dialog h3{margin:0 0 8px;font-size:14.5px;font-weight:650}
  .dialog p{margin:0 0 16px;font-size:12px;color:var(--muted);white-space:pre-line;line-height:1.65}
  .dialog .row{display:flex;justify-content:flex-end;gap:8px}
  .foot{font-size:11px;color:var(--muted);margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)}
  td.desc{max-width:300px;font-size:11.5px}
  @media (max-width:820px){td.desc{display:none}}
</style>
</head>
<body>
<h1>Skill 管理</h1>
<div class="sub" id="meta">加载中…</div>
<div class="stats" id="stats"></div>
<div id="warn"></div>
<div class="bar">
  <input type="search" id="q" placeholder="搜索技能名 / 描述 / 说明 / 路径…">
  <select id="fStatus">
    <option value="all">全部（磁盘技能）</option>
    <option value="enabled">启用中</option>
    <option value="disabled">已禁用</option>
    <option value="quarantined">隔离区</option>
    <option value="builtin">宿主内置</option>
    <option value="catalog">清单命中</option>
  </select>
  <select id="fSource"><option value="all">全部来源</option></select>
  <button onclick="load(true)" id="btnRefresh">刷新</button>
</div>
<table>
  <thead><tr><th>技能</th><th>状态</th><th>来源</th><th>说明</th><th style="text-align:right">管理</th></tr></thead>
  <tbody id="rows"><tr><td colspan="5" class="empty">加载中…</td></tr></tbody>
</table>
<div class="foot" id="foot"></div>
<div id="toast"></div>
<div class="mask" id="mask" hidden>
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlgTitle">
    <h3 id="dlgTitle">确认</h3>
    <p id="dlgDetail"></p>
    <div class="row">
      <button id="dlgCancel">取消</button>
      <button id="dlgOk" class="primary">确定</button>
    </div>
  </div>
</div>
<script>
const $ = (id) => document.getElementById(id)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
/** 压平空白并截断，用于表格里的功能简介。 */
const clip = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}
// 面板挂在 /dsh-skill-manager（无尾斜杠），必须用绝对前缀，否则相对路径会落到根上
const API_BASE = '/dsh-skill-manager/api'
let DATA = null, busy = false

const STATUS = {
  enabled:     { text: '启用中', cls: 'on'  },
  disabled:    { text: '已禁用', cls: 'off' },
  quarantined: { text: '隔离区', cls: 'q'   },
}

function toast(msg, isErr) {
  const el = $('toast')
  el.textContent = msg
  el.className = 'show' + (isErr ? ' err' : '')
  clearTimeout(toast._t)
  toast._t = setTimeout(() => { el.className = '' }, 4600)
}

/**
 * 自绘确认框。刻意不用 window.confirm：面板在 sandboxed iframe 里时，
 * confirm() 被浏览器静默忽略并返回 false，动作就永远不会发出。
 * @returns {Promise<boolean>}
 */
function askConfirm(title, detail) {
  return new Promise((resolve) => {
    const mask = $('mask')
    $('dlgTitle').textContent = title
    $('dlgDetail').textContent = detail
    const finish = (value) => {
      mask.hidden = true
      $('dlgOk').removeEventListener('click', onOk)
      $('dlgCancel').removeEventListener('click', onCancel)
      mask.removeEventListener('click', onMask)
      document.removeEventListener('keydown', onKey)
      resolve(value)
    }
    const onOk = () => finish(true)
    const onCancel = () => finish(false)
    const onMask = (e) => { if (e.target === mask) finish(false) }
    const onKey = (e) => { if (e.key === 'Escape') finish(false) }
    $('dlgOk').addEventListener('click', onOk)
    $('dlgCancel').addEventListener('click', onCancel)
    mask.addEventListener('click', onMask)
    document.addEventListener('keydown', onKey)
    mask.hidden = false
    $('dlgOk').focus()
  })
}

/** 统计卡片 = 筛选器：设定下拉值并重绘（卡片高亮在 render 里跟着走）。 */
function setFilter(filter) {
  $('fStatus').value = filter
  if (DATA) render()
}

async function load(showSpin) {
  if (showSpin) $('rows').innerHTML = '<tr><td colspan="5" class="empty">刷新中…</td></tr>'
  try {
    const r = await fetch(API_BASE + '/skills', { cache: 'no-store' })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    DATA = await r.json()
    render()
  } catch (e) {
    $('rows').innerHTML = '<tr><td colspan="5" class="empty">加载失败：' + esc(e.message) + '</td></tr>'
  }
}

async function act(action, name, bundle) {
  if (busy) return
  const isBundle = action.endsWith('bundle')
  const verb = {
    disable: '禁用', enable: '启用', restore: '恢复到用户技能目录',
    'disable-bundle': '禁用整个插件', 'enable-bundle': '启用整个插件',
  }[action] || action
  const target = isBundle ? (bundle || name) : name
  // 生效时机写进确认框：用户点之前就知道要不要重启
  const effect = isBundle
    ? '生效方式：插件级开关会写进 profile 的 cordis.patch.yml，必须重启 DSH 才生效（不会即时生效）。'
    : '生效方式：技能目录会被移动，宿主的文件监视器约 0.2–1 秒内感知，即时生效、无需重启。'
  // 注意：本文件是模板字符串，这里必须写双反斜杠 —— 单个反斜杠+n 会被模板字符串
  // 直接吃成真实换行，生成的页面 JS 就是跨行字符串字面量，整段 script 抛
  // SyntaxError: Invalid or unexpected token，随后 load is not defined，页面永远停在加载中。
  const detailText = '确定要' + verb + '这个技能吗？\\n\\n' + effect
  if (!(await askConfirm(verb + '「' + target + '」', detailText))) return

  busy = true
  const btns = document.querySelectorAll('button')
  btns.forEach(b => { b.disabled = true })
  try {
    const r = await fetch(API_BASE + '/action', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, name, bundle }),
    })
    let j = {}
    try { j = await r.json() } catch { throw new Error('服务返回了非 JSON（HTTP ' + r.status + '）') }
    if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status))
    // 成功提示同样按生效时机区分，避免用户以为插件级开关已经生效
    const tail = isBundle
      ? '（已写入 cordis.patch.yml，重启 DSH 后生效）'
      : '（已生效，宿主文件监视器会自动感知）'
    toast(verb + '成功' + tail + (j.note ? '：' + j.note : ''))
    await load()
  } catch (e) {
    toast('失败：' + e.message, true)
  } finally {
    busy = false
    document.querySelectorAll('button').forEach(b => { b.disabled = false })
  }
}

function render() {
  const d = DATA
  $('meta').textContent = d.homes.dshHome + ' · profile=' + d.homes.profile
    + ' · 更新于 ' + new Date(d.generatedAt).toLocaleTimeString()

  const s = d.summary
  // 卡片即筛选器：点一下就把下面的表格过滤到对应集合，当前选中项高亮
  const active = $('fStatus').value
  const card = (cls, num, label, filter) => {
    const on = active === filter ? ' is-active' : ''
    return '<button class="stat ' + cls + on + '" data-filter="' + filter + '" onclick="setFilter(\\'' + filter + '\\')">'
      + '<b>' + num + '</b><span>' + label + '</span></button>'
  }
  $('stats').innerHTML =
    card('on', s.enabled, '启用中', 'enabled') +
    card('off', s.disabled, '已禁用', 'disabled') +
    card('q', s.quarantined, '隔离区', 'quarantined') +
    card('', s.diskSkills, '磁盘技能', 'all') +
    card('', s.builtins, '宿主内置', 'builtin') +
    card('', s.inCatalog, '宿主清单命中', 'catalog')

  $('warn').innerHTML = (d.catalogError
      ? '<div class="warn">宿主 skills.list() 读取失败（' + esc(d.catalogError) + '）。状态判定走磁盘位置，管理动作不受影响；「清单命中」会显示 0。</div>'
      : '')
    + '<div class="hint">生效时机：<b>技能启用/禁用 / 隔离区恢复 = 即时生效</b>（宿主文件监视器约 0.2–1 秒感知，无需重启）；'
    + '<b class="warn-inline">插件级开关（禁用/启用整个插件）= 需重启 DSH</b>，因为它写的是 <code>cordis.patch.yml</code>，只在启动时装配。</div>'

  const sel = $('fSource')
  const sources = ['all', ...new Set(d.skills.map(x => x.source))]
  if (sel.dataset.built !== sources.join('|')) {
    const keep = sel.value
    sel.innerHTML = sources.map(v => '<option value="' + esc(v) + '">' + (v === 'all' ? '全部来源' : esc(v)) + '</option>').join('')
    sel.value = sources.includes(keep) ? keep : 'all'
    sel.dataset.built = sources.join('|')
  }

  const q = $('q').value.trim().toLowerCase()
  const fs = $('fStatus').value
  const fsrc = sel.value
  // 六种视图：状态三态 / 全部磁盘技能 / 宿主内置 / 宿主清单命中
  let rowsData
  if (fs === 'builtin') {
    rowsData = d.builtins.map(b => ({ ...b, source: '宿主内置（app.asar）', actions: [], description: b.note || '' }))
  } else if (fs === 'catalog') {
    rowsData = d.skills.filter(x => x.inHostCatalog)
  } else if (fs === 'enabled' || fs === 'disabled' || fs === 'quarantined') {
    rowsData = d.skills.filter(x => x.status === fs)
  } else {
    rowsData = d.skills
  }
  const order = { disabled: 0, quarantined: 1, enabled: 2 }
  const list = rowsData.filter(x =>
      (fsrc === 'all' || x.source === fsrc) &&
      (!q || [x.name, x.source, x.reason, x.description, x.path, x.bundle, x.note].some(v => String(v || '').toLowerCase().includes(q))))
    .sort((a, b) => ((order[a.status] ?? 3) - (order[b.status] ?? 3)) || a.name.localeCompare(b.name))

  $('rows').innerHTML = list.length === 0
    ? '<tr><td colspan="5" class="empty">没有匹配的技能</td></tr>'
    : list.map(x => {
        const st = STATUS[x.status] || { text: x.status, cls: 'off' }
        const acts = (x.actions || []).map(a =>
          '<button class="' + (a.kind === 'danger' ? 'danger' : 'primary') + '"'
          + ' title="' + esc(a.note || '') + '"'
          + ' onclick="act(\\'' + a.action + '\\',\\'' + esc(x.name) + '\\',\\'' + esc(x.bundle || '') + '\\')">'
          + esc(a.label) + '</button>').join('')
        // 说明列：功能简介（frontmatter description，可悬停看全文）在前，状态说明在后
        const intro = x.description
          ? '<div class="intro" title="' + esc(x.description) + '">' + esc(clip(x.description, 150)) + '</div>'
          : '<div class="intro muted">（SKILL.md 未写 description）</div>'
        const stateNote = x.reason
          ? '<div class="' + (x.reason.startsWith('⚠') ? 'warn-txt' : 'note-txt') + '">' + esc(x.reason) + '</div>'
          : ''
        const srcCell = x.bundle
          ? '<span class="src">bundle</span><br><code>' + esc(x.bundle) + '</code>'
            + '<span class="restart-tag" title="插件级开关写入 cordis.patch.yml，只在 DSH 启动时装配">需重启</span>'
          : '<span class="src">' + esc(x.source) + '</span>'
        return '<tr>'
          + '<td class="name">' + esc(x.name) + '</td>'
          + '<td><span class="badge ' + st.cls + '">' + st.text + '</span></td>'
          + '<td>' + srcCell + '</td>'
          + '<td class="desc">' + intro + stateNote
          +   (x.path ? '<div><code>' + esc(x.path) + '</code></div>' : '') + '</td>'
          + '<td class="acts">' + acts + '</td>'
          + '</tr>'
      }).join('')

  $('foot').innerHTML = '状态按技能的<b>磁盘生效位置</b>判定：在用户技能目录 / 已声明插件内 = 启用中；'
    + '在 <code>DSH_HOME\\\\skills-disabled</code> = 已禁用（可一键启用）；在 <code>_purge-quarantine</code> = 隔离区（可恢复）。'
    + '「清单命中」表示它也在宿主 <code>skills.list()</code> 的 global layer 里（用户技能目录不在该层，属正常）。'
}

$('q').addEventListener('input', () => DATA && render())
$('fStatus').addEventListener('change', () => DATA && render())
$('fSource').addEventListener('change', () => DATA && render())
load()
</script>
</body>
</html>
`

export const PAGE_HTML = PAGE
