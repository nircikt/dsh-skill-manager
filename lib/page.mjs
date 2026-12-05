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
    --dis-bg:#f1ecfb; --dis-fg:#6540b8; --prim:#2f6feb; --prim-fg:#fff; --danger:#d4483b;
  }
  @media (prefers-color-scheme:dark){
    :root{--bg:#15171c;--card:#1d2026;--line:#2b3038;--text:#dfe3ea;--muted:#8b94a3;
      --on-bg:#153226;--on-fg:#5ad59c;--off-bg:#33251a;--off-fg:#eda06a;
      --dis-bg:#241d3a;--dis-fg:#b79bf0;--prim:#4a86f7;--danger:#e2685c;}
  }
  *{box-sizing:border-box}
  body{margin:0;padding:22px 26px 60px;background:var(--bg);color:var(--text);
    font-family:"Segoe UI","Microsoft YaHei",system-ui,-apple-system,sans-serif;font-size:13.5px;line-height:1.55}
  h1{font-size:19px;margin:0 0 3px;font-weight:650;letter-spacing:.2px}
  .sub{font-size:11.5px;color:var(--muted);margin-bottom:18px;word-break:break-all}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:18px}
  .stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:11px 15px}
  .stat b{display:block;font-size:23px;line-height:1.15;font-weight:680}
  .stat span{font-size:11.5px;color:var(--muted)}
  .stat.on b{color:var(--on-fg)} .stat.off b{color:var(--off-fg)} .stat.dis b{color:var(--dis-fg)}
  .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
  input[type=search]{flex:1;min-width:200px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;
    background:var(--card);color:inherit;font-size:13px;outline:none}
  input[type=search]:focus{border-color:var(--prim)}
  select{padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:inherit;font-size:13px}
  button{font-family:inherit;font-size:12.5px;padding:6px 13px;border-radius:7px;border:1px solid var(--line);
    background:var(--card);color:inherit;cursor:pointer;transition:.12s}
  button:hover{border-color:var(--prim);color:var(--prim)}
  button.primary{background:var(--prim);border-color:var(--prim);color:var(--prim-fg)}
  button.primary:hover{opacity:.88;color:var(--prim-fg)}
  button.danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 40%,transparent)}
  button.danger:hover{background:var(--danger);color:#fff;border-color:var(--danger)}
  button:disabled{opacity:.4;cursor:not-allowed}
  table{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);
    border:1px solid var(--line);border-radius:11px;overflow:hidden}
  th,td{padding:9px 13px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
  tr:last-child td{border-bottom:none}
  th{font-size:11px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;
    background:color-mix(in srgb,var(--muted) 6%,transparent);white-space:nowrap}
  td.name{font-weight:600;white-space:nowrap}
  td.desc{color:var(--muted);font-size:12px;max-width:280px}
  .badge{display:inline-block;padding:1.5px 8px;border-radius:99px;font-size:11px;font-weight:650;white-space:nowrap}
  .badge.on{background:var(--on-bg);color:var(--on-fg)}
  .badge.off{background:var(--off-bg);color:var(--off-fg)}
  .badge.dis{background:var(--dis-bg);color:var(--dis-fg)}
  .src{font-size:11.5px;color:var(--muted)}
  code{font-family:ui-monospace,Consolas,monospace;font-size:11px;color:var(--muted);word-break:break-all}
  .reason{font-size:12px;color:var(--off-fg)}
  .acts{white-space:nowrap;text-align:right}
  .acts button{margin-left:5px}
  .empty{padding:26px;text-align:center;color:var(--muted);font-size:12.5px}
  #toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%) translateY(80px);
    background:#1f2430;color:#fff;padding:10px 20px;border-radius:9px;font-size:12.5px;
    box-shadow:0 8px 28px rgba(0,0,0,.28);opacity:0;transition:.26s;max-width:80vw;z-index:99}
  #toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
  #toast.err{background:#8f2f26}
  .warn{background:color-mix(in srgb,var(--off-fg) 12%,transparent);border:1px solid color-mix(in srgb,var(--off-fg) 32%,transparent);
    color:var(--off-fg);padding:9px 14px;border-radius:9px;font-size:12px;margin-bottom:13px}
  .note{font-size:11.5px;color:var(--muted);margin-top:14px;padding-top:12px;border-top:1px dashed var(--line)}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  @media (max-width:820px){.grid2{grid-template-columns:1fr}td.desc{display:none}}
</style>
</head>
<body>
<h1>Skill 管理</h1>
<div class="sub" id="meta">加载中…</div>
<div class="stats" id="stats"></div>
<div id="warn"></div>
<div class="bar">
  <input type="search" id="q" placeholder="搜索技能名 / 描述 / 原因 / 路径…">
  <select id="fStatus">
    <option value="all">全部状态</option>
    <option value="active">启用中</option>
    <option value="inactive">未启用</option>
  </select>
  <select id="fSource"><option value="all">全部来源</option></select>
  <button onclick="load(true)">刷新</button>
</div>
<table>
  <thead><tr><th>技能</th><th>状态</th><th>来源</th><th>说明 / 原因</th><th style="text-align:right">管理</th></tr></thead>
  <tbody id="rows"><tr><td colspan="5" class="empty">加载中…</td></tr></tbody>
</table>
<div class="note" id="note"></div>
<div id="toast"></div>
<script>
const $ = (id) => document.getElementById(id)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
// 面板所在路径没有尾斜杠，相对路径 'api/skills' 会被解析成根上的 /api/skills；
// 这里用绝对前缀，让页面挂在 /、/dsh-skill-manager 或 /dsh-skill-manager/ 都能用。
const API_BASE = '/dsh-skill-manager/api'
let DATA = null, busy = false

const STATUS_TEXT = { active: '启用中', inactive: '未启用' }
const BADGE_CLASS = { active: 'on', inactive: 'off' }

function toast(msg, isErr) {
  const el = $('toast')
  el.textContent = msg
  el.className = 'show' + (isErr ? ' err' : '')
  clearTimeout(toast._t)
  toast._t = setTimeout(() => { el.className = '' }, 4200)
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
  const verb = { disable: '禁用', enable: '启用', restore: '恢复到用户技能目录',
    'disable-bundle': '禁用整个 bundle', 'enable-bundle': '启用整个 bundle' }[action] || action
  const extra = action.endsWith('bundle') ? '\\n\\n这是 bundle 级操作，会影响该插件的全部技能，且需要重启 DSH 才生效。' : ''
  if (!confirm('确定要' + verb + '「' + name + '」吗？' + extra)) return
  busy = true
  try {
    const r = await fetch(API_BASE + '/action', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, name, bundle }),
    })
    const j = await r.json()
    if (!r.ok || j.ok === false) throw new Error(j.error || '操作失败')
    toast(j.note || (verb + '成功') + (j.moved ? '：' + j.moved : ''))
    await load()
  } catch (e) {
    toast('失败：' + e.message, true)
  } finally {
    busy = false
  }
}

function render() {
  const d = DATA
  $('meta').textContent = 'DSH_HOME = ' + d.homes.dshHome + '   ·   profile = ' + d.homes.profile
    + '   ·   更新于 ' + new Date(d.generatedAt).toLocaleTimeString()

  const s = d.summary
  $('stats').innerHTML =
    '<div class="stat on"><b>' + s.active + '</b><span>启用中</span></div>' +
    '<div class="stat off"><b>' + s.inactiveDisk + '</b><span>磁盘上未启用</span></div>' +
    '<div class="stat dis"><b>' + (s.disabledZone || 0) + '</b><span>禁用区（可启用）</span></div>' +
    '<div class="stat"><b>' + s.diskSkills + '</b><span>磁盘技能总数</span></div>' +
    '<div class="stat"><b>' + s.builtins + '</b><span>宿主内置</span></div>'

  $('warn').innerHTML = d.activeError
    ? '<div class="warn">⚠ 宿主会话清单读取降级（' + esc(d.activeError) + '），下方“启用中”可能偏少；管理动作不受影响。</div>'
    : ''

  // 来源筛选器选项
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
  const list = d.skills.filter(x =>
    (fs === 'all' || x.status === fs) &&
    (fsrc === 'all' || x.source === fsrc) &&
    (!q || [x.name, x.source, x.description, x.reason, x.path, x.bundle].some(v => String(v || '').toLowerCase().includes(q))))

  list.sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'active' ? -1 : 1))

  $('rows').innerHTML = list.length === 0
    ? '<tr><td colspan="5" class="empty">没有匹配的技能</td></tr>'
    : list.map(x => {
        const badgeCls = x.source === '禁用区（可启用）' ? 'dis' : (BADGE_CLASS[x.status] || 'off')
        const badgeTxt = x.source === '禁用区（可启用）' ? '已禁用' : (STATUS_TEXT[x.status] || x.status)
        const info = x.status === 'active'
          ? esc(x.description || '（无描述）')
          : '<span class="reason">' + esc(x.reason) + '</span>'
        const acts = (x.actions || []).map(a =>
          '<button class="' + (a.kind === 'danger' ? 'danger' : 'primary') + '" onclick="act(\\'' + a.action + '\\',\\'' + esc(x.name) + '\\',\\'' + esc(x.bundle || '') + '\\')">'
          + esc(a.label) + '</button>').join('')
        return '<tr>'
          + '<td class="name">' + esc(x.name) + '</td>'
          + '<td><span class="badge ' + badgeCls + '">' + badgeTxt + '</span></td>'
          + '<td><span class="src">' + esc(x.source) + '</span>'
          +   (x.bundle ? '<br><code>' + esc(x.bundle) + '</code>' : '') + '</td>'
          + '<td class="desc">' + info + (x.path ? '<br><code>' + esc(x.path) + '</code>' : '') + '</td>'
          + '<td class="acts">' + acts + '</td>'
          + '</tr>'
      }).join('')

  $('note').innerHTML = '管理动作是文件级的：'
    + '用户 / agents-home 技能整目录挪进 <code>DSH_HOME\\\\skills-disabled</code>（挪出即禁用，挪回即启用）；'
    + 'bundle 技能改 <code>cordis.patch.yml</code> 的 disabled（整 bundle 级，需重启生效）；'
    + '隔离区技能搬回用户技能目录。用户技能目录改动会被宿主文件 watcher 热发现，无需重启。'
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
