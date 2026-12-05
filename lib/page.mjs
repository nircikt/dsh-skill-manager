/** 管理页面：零依赖单文件 HTML，直接由 webServer 路由吐出。 */

const PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DSH Skill 管理面板</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", "Microsoft YaHei", system-ui, sans-serif; margin: 0; padding: 24px; background: #f5f6f8; color: #1c1e21; }
  @media (prefers-color-scheme: dark) { body { background: #16181d; color: #d6d9de; } }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { font-size: 12px; opacity: .65; margin-bottom: 16px; word-break: break-all; }
  .cards { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
  .card { background: #fff; border: 1px solid #e2e5ea; border-radius: 10px; padding: 12px 18px; min-width: 130px; }
  @media (prefers-color-scheme: dark) { .card { background: #1f2228; border-color: #2e323a; } }
  .card b { font-size: 22px; display: block; }
  .card span { font-size: 12px; opacity: .7; }
  .card.ok b { color: #1a9c5d; } .card.bad b { color: #d4622a; } .card.info b { color: #3b74d6; }
  input { padding: 8px 12px; border-radius: 8px; border: 1px solid #c9ced6; font-size: 13px; width: 260px; background: inherit; color: inherit; }
  button { padding: 8px 14px; border-radius: 8px; border: 1px solid #c9ced6; cursor: pointer; font-size: 13px; background: inherit; color: inherit; margin-left: 8px; }
  table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e2e5ea; border-radius: 10px; overflow: hidden; margin-bottom: 20px; }
  @media (prefers-color-scheme: dark) { table { background: #1f2228; border-color: #2e323a; } }
  th, td { text-align: left; padding: 8px 12px; font-size: 13px; border-bottom: 1px solid #eceef2; vertical-align: top; }
  @media (prefers-color-scheme: dark) { th, td { border-bottom-color: #2a2e36; } }
  th { font-size: 12px; opacity: .6; font-weight: 600; white-space: nowrap; }
  tr:last-child td { border-bottom: none; }
  .tag { display: inline-block; padding: 2px 8px; border-radius: 99px; font-size: 11px; font-weight: 600; white-space: nowrap; }
  .tag.on { background: #e1f5ec; color: #17804c; } .tag.off { background: #fdeade; color: #b5511f; } .tag.q { background: #efe7fb; color: #6a3db8; }
  @media (prefers-color-scheme: dark) { .tag.on { background: #173a2a; color: #5ad59c; } .tag.off { background: #3c2a17; color: #f0a06a; } .tag.q { background: #2b2140; color: #b79bf0; } }
  code { font-size: 11px; opacity: .8; word-break: break-all; }
  .muted { opacity: .55; font-size: 12px; }
  h2 { font-size: 15px; margin: 22px 0 8px; }
  .err { background: #fdecec; color: #a33; padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 12px; }
  @media (prefers-color-scheme: dark) { .err { background: #3a2020; color: #ef9a9a; } }
</style>
</head>
<body>
<h1>DSH Skill 管理面板</h1>
<div class="sub" id="meta">加载中…</div>
<div class="cards" id="cards"></div>
<div style="margin-bottom:16px"><input id="q" placeholder="按名称 / 来源 / 描述过滤…"><button onclick="load()">刷新</button></div>
<div id="err"></div>
<h2>未启用（磁盘上有，会话里没有）</h2>
<table id="inactive"><thead><tr><th>技能</th><th>状态</th><th>原因</th><th>来源</th><th>描述</th><th>路径</th></tr></thead><tbody></tbody></table>
<h2>启用中（宿主会话清单）</h2>
<table id="active"><thead><tr><th>技能</th><th>来源</th><th>provider</th><th>模型可调</th><th>用户可调</th><th>描述</th></tr></thead><tbody></tbody></table>
<h2>宿主内置（app.asar，磁盘不可见）</h2>
<table id="builtins"><thead><tr><th>技能</th><th>状态</th><th>说明</th></tr></thead><tbody></tbody></table>
<h2>Profile 声明与禁用</h2>
<table id="profile"><thead><tr><th>项</th><th>值</th></tr></thead><tbody></tbody></table>
<script>
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tag = (cls, text) => '<span class="tag ' + cls + '">' + esc(text) + '</span>';
let DATA = null;
async function load() {
  try {
    const r = await fetch('/dsh-skill-manager/api/skills?profile=' + (new URLSearchParams(location.search).get('profile') || ''));
    DATA = await r.json();
    render();
  } catch (e) { document.getElementById('err').textContent = '加载失败: ' + e.message; }
}
function render() {
  const d = DATA;
  document.getElementById('meta').textContent = 'DSH_HOME=' + d.homes.dshHome + ' · profile=' + d.homes.profile + ' · 生成于 ' + d.generatedAt;
  document.getElementById('cards').innerHTML =
    '<div class="card ok"><b>' + d.summary.active + '</b><span>启用中</span></div>' +
    '<div class="card bad"><b>' + d.summary.inactiveDisk + '</b><span>磁盘上未启用</span></div>' +
    '<div class="card info"><b>' + d.summary.diskSkills + '</b><span>磁盘扫描总数</span></div>' +
    '<div class="card info"><b>' + d.summary.builtins + '</b><span>内置技能</span></div>';
  document.getElementById('err').textContent = d.activeError ? ('⚠ 宿主清单读取降级: ' + d.activeError) : '';
  const q = document.getElementById('q').value.trim().toLowerCase();
  const hit = (s) => !q || [s.name, s.source, s.description, s.reason, s.bundle, s.path].some(v => String(v || '').toLowerCase().includes(q));
  const tbody = (id, rows) => document.getElementById(id).querySelector('tbody').innerHTML = rows;
  const inact = d.skills.filter(s => s.status !== 'active' && hit(s));
  tbody('#inactive tbody', inact.length === 0 ? '<tr><td colspan="6" class="muted">没有未启用的技能 🎉</td></tr>' :
    inact.map(s => '<tr><td><b>' + esc(s.name) + '</b></td><td>' + tag('off', '未启用') + '</td><td>' + esc(s.reason) +
      '</td><td>' + esc(s.source) + (s.bundle ? '<br><code>bundle: ' + esc(s.bundle) + '</code>' : '') + '</td><td class="muted">' + esc((s.description || '').slice(0, 80)) +
      '</td><td><code>' + esc(s.path) + '</code></td></tr>').join(''));
  const act = d.skills.filter(s => s.status === 'active' && hit(s));
  const actB = d.builtins.filter(s => s.status === 'active' && hit(s));
  tbody('#active tbody', act.length + actB.length === 0 ? '<tr><td colspan="6" class="muted">无</td></tr>' :
    act.map(s => '<tr><td><b>' + esc(s.name) + '</b></td><td>' + tag('on', esc(s.source)) + '</td><td class="muted">' + esc(s.provider || s.bundle || '') +
      '</td><td>' + (s.modelInvocable === false ? tag('off', '否') : tag('on', '是')) + '</td><td>' + (s.userInvocable === false ? tag('off', '否') : tag('on', '是')) +
      '</td><td class="muted">' + esc((s.description || '').slice(0, 90)) + '</td></tr>').join('') +
    actB.map(s => '<tr><td><b>' + esc(s.name) + '</b></td><td>' + tag('on', '内置 app.asar') + '</td><td class="muted">—</td><td>' + tag('on', '是') + '</td><td>' + tag('on', '是') + '</td><td class="muted">' + esc(s.note) + '</td></tr>').join(''));
  tbody('#builtins tbody', d.builtins.map(s => '<tr><td><b>' + esc(s.name) + '</b></td><td>' + (s.status === 'active' ? tag('on', '启用') : tag('off', '未见于清单')) + '</td><td class="muted">' + esc(s.note) + '</td></tr>').join(''));
  const p = d.profile;
  tbody('#profile tbody',
    '<tr><td>声明的 bundles</td><td>' + esc(p.bundles.join('、')) + '</td></tr>' +
    '<tr><td>禁用的 bundle id</td><td>' + (p.disabledBundleIds.length ? tag('off', esc(p.disabledBundleIds.join('、'))) : '<span class="muted">无</span>') + '</td></tr>' +
    (p.patchIssues.length ? '<tr><td>patch 解析问题</td><td>' + esc(p.patchIssues.join('；')) + '</td></tr>' : ''));
}
document.getElementById('q').addEventListener('input', () => DATA && render());
load();
</script>
</body>
</html>
`

export const PAGE_HTML = PAGE
