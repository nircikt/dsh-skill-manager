/** 管理页面：零依赖单文件 HTML（Neumorphism 风格），由 HTTP 层直接吐出。 */

const PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skill 管理 · DSH</title>
<style>
  /* Neumorphism：元素与背景同色，层次只由「左上高光 + 右下暗影」一对阴影承担。
     规范来源 stylekit.top/zh/styles/neumorphism —— base #e0e5ec、暗影 #b8bcc2、高光 #fff、
     主色 #6d5dfc、警示 #ff6b6b。凸起用外阴影对，凹陷用 inset 对，不混用、无描边、无实色底。 */
  :root{
    --neu-bg:#e0e5ec;
    --neu-dark:#b8bcc2;
    --neu-light:#ffffff;
    --neu-text:#3d4451;
    --neu-muted:#6b7280;
    --neu-primary:#6d5dfc;
    --neu-danger:#ff6b6b;
    --neu-mint:#2f9e76;
    --neu-violet:#6d5dfc;
    --r-card:24px; --r-btn:16px; --r-input:16px;
    --raised:6px 6px 12px var(--neu-dark), -6px -6px 12px var(--neu-light);
    --raised-lg:8px 8px 16px var(--neu-dark), -8px -8px 16px var(--neu-light);
    --raised-hover:4px 4px 8px var(--neu-dark), -4px -4px 8px var(--neu-light);
    --recessed:inset 5px 5px 10px var(--neu-dark), inset -5px -5px 10px var(--neu-light);
    --recessed-sm:inset 3px 3px 6px var(--neu-dark), inset -3px -3px 6px var(--neu-light);
  }
  *{box-sizing:border-box}
  html,body{background:var(--neu-bg)}
  body{margin:0;padding:28px 30px 60px;color:var(--neu-text);
    font-family:Inter,"Segoe UI","Microsoft YaHei",ui-sans-serif,system-ui,-apple-system,sans-serif;
    font-size:14px;line-height:1.6;-webkit-font-smoothing:antialiased}

  h1{font-size:26px;font-weight:600;letter-spacing:-.01em;margin:0 0 4px}
  .sub{font-size:12px;color:var(--neu-muted);margin-bottom:22px;word-break:break-all}

  /* ── 统计卡片：凸起；可点（hover 减模糊 + 上浮），选中态压成凹陷 ── */
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:16px;margin-bottom:18px}
  .stat{background:var(--neu-bg);border:none;border-radius:var(--r-card);
    padding:16px 18px;font-family:inherit;text-align:left;color:inherit;cursor:pointer;
    box-shadow:var(--raised);transition:box-shadow .2s ease-out,transform .2s ease-out}
  .stat:hover{box-shadow:var(--raised-hover);transform:translateY(-2px)}
  .stat:active{box-shadow:var(--recessed);transform:none}
  .stat.is-active{box-shadow:var(--recessed)}
  .stat b{display:block;font-size:28px;line-height:1.15;font-weight:600;letter-spacing:-.01em}
  .stat span{font-size:11px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--neu-muted)}
  .stat.on b{color:var(--neu-mint)}
  .stat.off b{color:var(--neu-danger)}
  .stat.q b{color:var(--neu-violet)}

  /* ── 提示条：凹陷，读起来像刻进背景的说明 ── */
  .hint{background:var(--neu-bg);border-radius:var(--r-btn);box-shadow:var(--recessed);
    padding:12px 18px;font-size:12.5px;line-height:1.7;margin-bottom:18px;color:var(--neu-muted)}
  .hint b{color:var(--neu-mint);font-weight:600}
  .hint b.warn-inline{color:var(--neu-danger)}
  .warn{background:var(--neu-bg);border-radius:var(--r-btn);box-shadow:var(--recessed);
    padding:12px 18px;font-size:12.5px;margin-bottom:14px;color:var(--neu-danger)}

  /* ── 工具条 ── */
  .bar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:18px}
  input[type=search]{flex:1;min-width:190px;padding:11px 18px;border:none;border-radius:var(--r-input);
    background:var(--neu-bg);color:inherit;font-family:inherit;font-size:13px;outline:none;
    box-shadow:var(--recessed);transition:box-shadow .2s}
  input[type=search]::placeholder{color:var(--neu-muted)}
  input[type=search]:focus{box-shadow:inset 5px 5px 10px rgba(109,93,252,.18),inset -5px -5px 10px var(--neu-light)}
  select{padding:11px 16px;border:none;border-radius:var(--r-input);background:var(--neu-bg);
    color:inherit;font-family:inherit;font-size:13px;outline:none;box-shadow:var(--raised);cursor:pointer}
  select:active{box-shadow:var(--recessed)}

  button{font-family:inherit;font-size:13px;font-weight:500;color:var(--neu-text);
    background:var(--neu-bg);border:none;border-radius:var(--r-btn);padding:9px 18px;cursor:pointer;
    box-shadow:var(--raised);transition:box-shadow .2s ease-out,transform .2s ease-out}
  button:hover:not(:disabled){box-shadow:var(--raised-hover);transform:translateY(-1px)}
  button:active:not(:disabled){box-shadow:var(--recessed);transform:none}
  button:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
  button:focus-visible{outline:3px solid var(--neu-primary);outline-offset:3px}
  button.primary{color:var(--neu-primary);font-weight:600}
  button.danger{color:var(--neu-danger);font-weight:600}

  /* ── 表格：整块凸起，行间无描边（用极浅同色分隔，不破坏材质连续） ── */
  table{width:100%;border-collapse:separate;border-spacing:0;background:var(--neu-bg);
    border-radius:var(--r-card);box-shadow:var(--raised-lg);overflow:hidden}
  th,td{padding:14px 18px;text-align:left;vertical-align:top;
    border-bottom:1px solid rgba(184,188,194,.34)}
  tr:last-child td{border-bottom:none}
  th{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;
    color:var(--neu-muted);white-space:nowrap;box-shadow:inset 0 -1px 0 rgba(255,255,255,.55)}
  td.name{font-weight:600;white-space:nowrap;font-size:13.5px}
  td.acts{white-space:nowrap;text-align:right}
  td.acts button{margin-left:8px;padding:7px 15px;font-size:12.5px}
  td.desc{font-size:12.5px}

  /* 状态徽章：凹陷 pill，颜色只用于文字（不换底色，材质才连续） */
  .badge{display:inline-block;padding:3px 12px;border-radius:999px;background:var(--neu-bg);
    box-shadow:var(--recessed-sm);font-size:11.5px;font-weight:600;white-space:nowrap;letter-spacing:.02em}
  .badge.on{color:var(--neu-mint)}
  .badge.off{color:var(--neu-danger)}
  .badge.q{color:var(--neu-violet)}

  .restart-tag{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;
    background:var(--neu-bg);box-shadow:var(--recessed-sm);
    font-size:10.5px;font-weight:600;color:var(--neu-danger);vertical-align:middle}
  .intro{color:var(--neu-text);margin-bottom:3px}
  .intro.muted{color:var(--neu-muted);font-style:italic}
  .note-txt{font-size:12px;color:var(--neu-muted)}
  .warn-txt{font-size:12px;color:var(--neu-danger)}
  .src{font-size:12px;color:var(--neu-muted)}
  code{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:10.5px;
    color:var(--neu-muted);word-break:break-all}
  .empty{padding:34px;text-align:center;color:var(--neu-muted);font-size:13px}
  .foot{font-size:12px;color:var(--neu-muted);margin-top:20px;line-height:1.8}
  .foot b{color:var(--neu-text)}

  /* ── 提示条（toast）：浮起的小面板，同样双阴影 ── */
  #toast{position:fixed;bottom:26px;left:50%;transform:translateX(-50%) translateY(80px);
    background:var(--neu-bg);color:var(--neu-text);padding:13px 24px;border-radius:var(--r-btn);
    box-shadow:var(--raised-lg);font-size:13px;max-width:76vw;z-index:100;
    opacity:0;transition:opacity .24s,transform .24s;pointer-events:none}
  #toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
  #toast.err{color:var(--neu-danger);font-weight:500}

  /* ── 确认框：遮罩 = 同色半透明 + 模糊，对话框凸起 ── */
  .mask{position:fixed;inset:0;background:rgba(224,229,236,.74);
    -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
    display:flex;align-items:center;justify-content:center;padding:24px;z-index:110}
  .mask[hidden]{display:none}
  .dialog{background:var(--neu-bg);border-radius:var(--r-card);box-shadow:var(--raised-lg);
    max-width:440px;width:100%;padding:28px 30px}
  .dialog h3{margin:0 0 10px;font-size:19px;font-weight:600;letter-spacing:-.01em}
  .dialog p{margin:0 0 22px;font-size:13px;color:var(--neu-muted);white-space:pre-line;line-height:1.7}
  .dialog .row{display:flex;justify-content:flex-end;gap:12px}

  @media (max-width:860px){td.desc{display:none} body{padding:20px 18px 48px}}
  @media (prefers-reduced-motion:reduce){*{transition:none!important}}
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
  const t = String(s ?? '').replace(/\\s+/g, ' ').trim()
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
  document.querySelectorAll('button').forEach(b => { b.disabled = true })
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
  // 卡片即筛选器：点一下就把下面的表格过滤到对应集合，当前选中项压成凹陷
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
    card('', s.inCatalog, '清单命中', 'catalog')

  $('warn').innerHTML = (d.catalogError
      ? '<div class="warn">宿主 skills.list() 读取失败（' + esc(d.catalogError) + '）。状态判定走磁盘位置，管理动作不受影响。</div>'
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
    + '点击上方的统计卡片可直接按集合筛选。'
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
