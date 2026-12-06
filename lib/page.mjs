/** 管理页面：零依赖单文件 HTML（Neumorphism 风格），由 HTTP 层直接吐出。 */

const PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skill 管理 · DSH</title>
<style>
  /* Neumorphism：元素与背景同色，层次只由「左上高光 + 右下暗影」一对阴影承担。
     材质规范来源 stylekit.top/zh/styles/neumorphism；配色见下方 --neu-*（绿/紫/红三色）。
     凸起用外阴影对，凹陷用 inset 对，不混用、无描边、无实色底。 */
  :root{
    /* 近纯白背景，暗影调浅保留白色高光的落差 */
    --neu-bg:#fdfdfd;
    --neu-dark:#dde2e9;
    --neu-light:#ffffff;
    --neu-text:#3d4451;
    --neu-muted:#6b7280;
    /* 绿=启用，紫=隔离/主行动，红=禁用/警示 */
    --neu-primary:#6d5dfc;
    --neu-danger:#e5484d;
    --neu-mint:#2f9e76;
    --neu-violet:#6d5dfc;
    --r-card:24px; --r-btn:16px; --r-input:16px;
    --raised:6px 6px 12px var(--neu-dark), -6px -6px 12px var(--neu-light);
    --raised-lg:8px 8px 16px var(--neu-dark), -8px -8px 16px var(--neu-light);
    --raised-sm:4px 4px 8px var(--neu-dark), -4px -4px 8px var(--neu-light);
    --raised-hover:3px 3px 6px var(--neu-dark), -3px -3px 6px var(--neu-light);
    --recessed:inset 5px 5px 10px var(--neu-dark), inset -5px -5px 10px var(--neu-light);
    --recessed-sm:inset 3px 3px 6px var(--neu-dark), inset -3px -3px 6px var(--neu-light);
  }
  *{box-sizing:border-box}
  html,body{background:var(--neu-bg)}
  body{margin:0;padding:16px 18px 44px;color:var(--neu-text);
    font-family:Inter,"Segoe UI","Microsoft YaHei",ui-sans-serif,system-ui,-apple-system,sans-serif;
    font-size:13px;line-height:1.55;-webkit-font-smoothing:antialiased}

  h1{font-size:21px;font-weight:600;letter-spacing:-.01em;margin:0 0 2px}
  .sub{font-size:11px;color:var(--neu-muted);margin-bottom:14px;word-break:break-all}

  /* ── 统计卡片：紧凑行；凸起；可点（hover 减模糊 + 上浮），选中态压成凹陷 ── */
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:10px;margin-bottom:12px}
  .stat{background:var(--neu-bg);border:none;border-radius:14px;
    padding:9px 12px;font-family:inherit;text-align:left;color:inherit;cursor:pointer;
    box-shadow:var(--raised);transition:box-shadow .2s ease-out,transform .2s ease-out}
  .stat:hover{box-shadow:var(--raised-hover);transform:translateY(-1px)}
  .stat:active{box-shadow:var(--recessed);transform:none}
  .stat.is-active{box-shadow:var(--recessed)}
  .stat b{display:block;font-size:20px;line-height:1.1;font-weight:600;letter-spacing:-.01em}
  .stat span{font-size:9.5px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--neu-muted)}
  .stat.on b{color:var(--neu-mint)}
  .stat.off b{color:var(--neu-danger)}
  .stat.q b{color:var(--neu-violet)}

  /* ── 提示条：凹陷说明 ── */
  .hint{background:var(--neu-bg);border-radius:12px;box-shadow:var(--recessed-sm);
    padding:8px 14px;font-size:11.5px;line-height:1.6;margin-bottom:12px;color:var(--neu-muted)}
  .hint b{color:var(--neu-mint);font-weight:600}
  .warn{background:var(--neu-bg);border-radius:12px;box-shadow:var(--recessed-sm);
    padding:8px 14px;font-size:11.5px;margin-bottom:10px;color:var(--neu-danger)}

  /* ── 工具条 ── */
  .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
  input[type=search]{flex:1;min-width:150px;padding:8px 13px;border:none;border-radius:12px;
    background:var(--neu-bg);color:inherit;font-family:inherit;font-size:12px;outline:none;
    box-shadow:var(--recessed-sm);transition:box-shadow .2s}
  input[type=search]::placeholder{color:var(--neu-muted)}
  input[type=search]:focus{box-shadow:inset 4px 4px 8px rgba(109,93,252,.16),inset -4px -4px 8px var(--neu-light)}
  select{padding:8px 12px;border:none;border-radius:12px;background:var(--neu-bg);
    color:inherit;font-family:inherit;font-size:12px;outline:none;box-shadow:var(--raised-sm);cursor:pointer}
  select:active{box-shadow:var(--recessed-sm)}

  button{font-family:inherit;font-size:11.5px;font-weight:500;color:var(--neu-text);
    background:var(--neu-bg);border:none;border-radius:12px;padding:6px 13px;cursor:pointer;
    box-shadow:var(--raised-sm);transition:box-shadow .18s ease-out,transform .18s ease-out}
  button:hover:not(:disabled){box-shadow:var(--raised-hover);transform:translateY(-1px)}
  button:active:not(:disabled){box-shadow:var(--recessed-sm);transform:none}
  button:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
  button:focus-visible{outline:3px solid var(--neu-primary);outline-offset:2px}
  button.primary{color:var(--neu-primary);font-weight:600}
  button.danger{color:var(--neu-danger);font-weight:600}

  /* ── 表格：data-dense —— 紧凑行距，一屏尽量多的行 ── */
  table{width:100%;border-collapse:separate;border-spacing:0;background:var(--neu-bg);
    border-radius:16px;box-shadow:var(--raised-lg);overflow:hidden;font-size:12px}
  th,td{padding:6px 11px;text-align:left;vertical-align:top;
    border-bottom:1px solid rgba(184,188,194,.28)}
  tr:last-child td{border-bottom:none}
  th{font-size:9.5px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;
    color:var(--neu-muted);white-space:nowrap;box-shadow:inset 0 -1px 0 rgba(255,255,255,.5)}
  td.name{font-weight:600;white-space:nowrap;font-size:12.5px}
  td.acts{white-space:nowrap;text-align:right}
  td.acts button{margin-left:6px;padding:5px 11px;font-size:11.5px}
  td.desc{font-size:11.5px;line-height:1.5}
  .desc div:not(:first-child){margin-top:2px}

  /* 状态徽章：凹陷 pill，颜色只用于文字 */
  .badge{display:inline-block;padding:2px 9px;border-radius:999px;background:var(--neu-bg);
    box-shadow:var(--recessed-sm);font-size:10.5px;font-weight:600;white-space:nowrap;letter-spacing:.01em}
  .badge.on{color:var(--neu-mint)}
  .badge.off{color:var(--neu-danger)}
  .badge.q{color:var(--neu-violet)}

  .intro{color:var(--neu-text);margin:0}
  .intro.muted{color:var(--neu-muted);font-style:italic}
  .note-txt{font-size:11px;color:var(--neu-muted)}
  .warn-txt{font-size:11px;color:var(--neu-danger)}
  .src{font-size:11px;color:var(--neu-muted)}
  code{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:10px;
    color:var(--neu-muted);word-break:break-all}
  .empty{padding:26px;text-align:center;color:var(--neu-muted);font-size:12px}
  /* 插件分组行：一行收起同插件的多个技能 */
  tr.grp td{padding-top:10px;padding-bottom:10px}
  .grp-title{font-weight:600;font-size:13px}
  .grp-skill{display:flex;gap:10px;align-items:baseline;line-height:1.55}
  .grp-skill:hover{background:#fbfdff}
  .grp-acts{margin-left:auto;white-space:nowrap}
  .grp-acts button{margin-left:5px;padding:3px 8px;font-size:10.5px}
  .grp-name{font-weight:600;color:var(--neu-primary);white-space:nowrap;font-size:11.5px}
  .grp-desc{color:var(--neu-muted);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .foot{font-size:11px;color:var(--neu-muted);margin-top:12px;line-height:1.7}
  .foot b{color:var(--neu-text)}

  /* ── toast：浮起的小面板 ── */
  #toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%) translateY(70px);
    background:var(--neu-bg);color:var(--neu-text);padding:11px 20px;border-radius:12px;
    box-shadow:var(--raised-lg);font-size:12px;max-width:76vw;z-index:100;
    opacity:0;transition:opacity .22s,transform .22s;pointer-events:none}
  #toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
  #toast.err{color:var(--neu-danger);font-weight:500}

  /* ── 确认框 ── */
  .mask{position:fixed;inset:0;background:rgba(224,229,236,.74);
    -webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);
    display:flex;align-items:center;justify-content:center;padding:20px;z-index:110}
  .mask[hidden]{display:none}
  .dialog{background:var(--neu-bg);border-radius:16px;box-shadow:var(--raised-lg);
    max-width:420px;width:100%;padding:22px 24px}
  .dialog h3{margin:0 0 8px;font-size:16px;font-weight:600;letter-spacing:-.01em}
  .dialog p{margin:0 0 18px;font-size:12px;color:var(--neu-muted);white-space:pre-line;line-height:1.65}
  .dialog .row{display:flex;justify-content:flex-end;gap:10px}

  @media (max-width:860px){td.desc{display:none} body{padding:14px 12px 40px}}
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
  const isGroup = name.startsWith('plugin:')
  const verb = {
    disable: '禁用', enable: '启用', restore: '恢复到用户技能目录', resync: '同步插件最新版',
    update: '更新整个插件的技能', uninstall: '卸载整个插件的技能副本',
    materialize: '落成实体副本',
  }[action] || action
  const target = name
  const detail = {
    update: '会用插件当前版本覆盖该插件的全部技能副本，即时生效。',
    uninstall: '会彻底删除该插件的全部技能副本（插件原件保留，之后可重新安装）。原生用户技能不会被删除。',
    materialize: '会把 junction 链接换成真实目录副本（内容复制自 magpie 里的源），之后 magpie 重导/更新都不再影响这份技能。即时生效。',
  }[action] || '文件操作由宿主监视器约 0.2–1 秒内感知，即时生效、无需重启。'
  if (!(await askConfirm(verb + '「' + target + '」', '确定要' + verb + '吗？\\n\\n' + detail))) return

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
    toast(verb + '成功（已生效）' + (j.note ? '：' + j.note : ''))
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
    + '<div class="hint">所有操作都<b>即时生效</b>（约 0.2–1 秒）：<b>启用</b> = 把技能装进用户技能目录（插件内技能会复制成独立副本），宿主直接读取；'
    + '<b>禁用</b> = 移出用户目录进禁用区；<b>恢复</b> = 从隔离区搬回。不再依赖插件启停，每个技能独立开关。</div>'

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
  const filtered = rowsData.filter(x =>
      (fsrc === 'all' || x.source === fsrc) &&
      (!q || [x.name, x.source, x.reason, x.description, x.path, x.bundle, x.copyOf, x.note].some(v => String(v || '').toLowerCase().includes(q))))
    .sort((a, b) => ((order[a.status] ?? 3) - (order[b.status] ?? 3)) || a.name.localeCompare(b.name))

  // ── 把同一插件的独立副本合并成一行 ──────────────────────────────
  // 组头显示插件名 + 更新/卸载，组内列出每个技能名与说明；没有 copyOf 的
  // 技能（原生用户技能 / 插件内未启用 / 隔离区）仍按单行显示。
  const groups = new Map()
  const singles = []
  for (const x of filtered) {
    if (x.copyOf) {
      const key = 'plugin:' + x.copyOf
      if (!groups.has(key)) groups.set(key, { key, plugin: x.copyOf, items: [] })
      groups.get(key).items.push(x)
    } else {
      singles.push(x)
    }
  }

  /** 一行普通技能 */
  const singleRow = (x) => {
    const st = STATUS[x.status] || { text: x.status, cls: 'off' }
    const acts = (x.actions || []).map(a =>
      '<button class="' + (a.kind === 'danger' ? 'danger' : 'primary') + '"'
      + ' title="' + esc(a.note || '') + '"'
      + ' onclick="act(\\'' + a.action + '\\',\\'' + esc(x.name) + '\\',\\'' + esc(x.bundle || '') + '\\')">'
      + esc(a.label) + '</button>').join('')
    const intro = x.description
      ? '<div class="intro" title="' + esc(x.description) + '">' + esc(clip(x.description, 150)) + '</div>'
      : '<div class="intro muted">（SKILL.md 未写 description）</div>'
    const stateNote = x.reason
      ? '<div class="' + (x.reason.startsWith('⚠') ? 'warn-txt' : 'note-txt') + '">' + esc(x.reason) + '</div>'
      : ''
    const srcCell = x.source === 'bundle'
      ? '<span class="src">bundle</span><br><code>' + esc(x.bundle) + '</code>'
      : '<span class="src">' + esc(x.source) + '</span>'
    return '<tr>'
      + '<td class="name">' + esc(x.name) + '</td>'
      + '<td><span class="badge ' + st.cls + '">' + st.text + '</span></td>'
      + '<td>' + srcCell + '</td>'
      + '<td class="desc">' + intro + stateNote
      +   (x.link ? '<div><code>' + (x.link.real ? 'junction → ' + esc(x.link.real) : '⚠ 死链接 → ' + esc(x.link.target)) + '</code></div>' : '')
      +   (x.path ? '<div><code>' + esc(x.path) + '</code></div>' : '') + '</td>'
      + '<td class="acts">' + acts + '</td>'
      + '</tr>'
  }

  /** 一行插件分组：技能名 + 说明逐条列出，组头带更新/卸载 */
  const groupRow = (g) => {
    const allOn = g.items.every((s) => s.status === 'enabled')
    const stCls = allOn ? 'on' : 'off'
    const stText = allOn ? ('启用中 · ' + g.items.length + ' 个') : ('部分停用 · ' + g.items.length + ' 个')
    const skillBtns = (s) => (s.actions || []).map((a) =>
        '<button class="' + (a.kind === 'danger' ? 'danger' : 'primary') + '"'
        + ' title="' + esc(a.note || '') + '"'
        + ' onclick="act(\\'' + a.action + '\\',\\'' + esc(s.name) + '\\')">'
        + esc(a.label) + '</button>').join('')
    const skills = g.items.map((s) => {
      const note = s.description ? clip(s.description, 150) : '（无说明）'
      return '<div class="grp-skill"><span class="grp-name">' + esc(s.name) + '</span>'
        + '<span class="grp-desc" title="' + esc(s.description || '') + '">' + esc(note) + '</span>'
        + '<span class="grp-acts">' + skillBtns(s) + '</span></div>'
    }).join('')
    const needsUpdate = g.items.some((s) => !s.upToDate)
    // 已是最新时更新按钮直接消失，不占位、不显示徽章
    const acts = (needsUpdate
      ? '<button class="primary" title="用插件当前版本覆盖全部副本" onclick="act(\\'update\\',\\'' + esc(g.key) + '\\')">更新</button>'
      : '')
      + '<button class="danger" title="彻底删除全部副本（插件原件保留，可重新安装）" onclick="act(\\'uninstall\\',\\'' + esc(g.key) + '\\')">卸载</button>'
    return '<tr class="grp">'
      + '<td class="name"><span class="grp-title">' + esc(g.plugin) + '</span></td>'
      + '<td><span class="badge ' + stCls + '">' + stText + '</span></td>'
      + '<td><span class="src">插件技能组</span></td>'
      + '<td class="desc">' + skills + '</td>'
      + '<td class="acts">' + acts + '</td>'
      + '</tr>'
  }

  const rows = [...groups.values()].sort((a, b) => a.plugin.localeCompare(b.plugin)).map(groupRow)
    .concat(singles.map(singleRow))
  $('rows').innerHTML = rows.length === 0
    ? '<tr><td colspan="5" class="empty">没有匹配的技能</td></tr>'
    : rows.join('')

  $('foot').innerHTML = '每个技能<b>独立开关</b>：启用 = 出现在 <code>DSH_HOME\\\\skills</code>（插件内技能会复制成独立副本，与插件解绑）；'
    + '禁用 = 移入 <code>DSH_HOME\\\\skills-disabled</code>；隔离 = 在 <code>_purge-quarantine</code> 待恢复。'
    + '全部操作即时生效，无需重启。点击上方的统计卡片可直接按集合筛选。'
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
