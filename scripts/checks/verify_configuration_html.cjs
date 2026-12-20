// Execute the actual generated application with a minimal DOM/Plotly adapter.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const html = fs.readFileSync(path.join(root, '_build/帕累托交互图.html'), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function createNode(tag, opts = {}) {
  const node = {
    tagName: String(tag || 'div').toLowerCase(),
    value: opts.value || '',
    checked: opts.checked ?? true,
    clientWidth: opts.clientWidth ?? 1400,
    clientHeight: opts.clientHeight ?? 800,
    children: [],
    _textContent: '',
    _rawInnerHTML: null,
    addEventListener() {},
    appendChild(child) {
      this._rawInnerHTML = null;
      this.children.push(child);
      if (this.tagName === 'select' && !this.value && child.value != null) this.value = child.value;
      return child;
    },
    replaceChildren(...nodes) {
      this._rawInnerHTML = null;
      this.children = [...nodes];
      if (this.tagName === 'select') this.value = nodes[0]?.value ?? '';
    },
    get textContent() {
      return this.children.length ? this.children.map(c => c.textContent).join('') : this._textContent;
    },
    set textContent(v) {
      this._rawInnerHTML = null;
      this.children = [];
      this._textContent = v == null ? '' : String(v);
    },
    get innerHTML() {
      if (this._rawInnerHTML !== null) return this._rawInnerHTML;
      if (!this.children.length) return escHtml(this._textContent);
      return this.children.map(c => {
        const attrs = c.tagName === 'option' && c.value !== '' ? ` value="${escHtml(c.value)}"` : '';
        return `<${c.tagName}${attrs}>${c.innerHTML}</${c.tagName}>`;
      }).join('');
    },
    set innerHTML(v) {
      this.children = [];
      this._textContent = '';
      this._rawInnerHTML = String(v);
    },
  };
  return node;
}
const elements = new Map();
function element(id) {
  if (!elements.has(id)) {
    const tag = ({board:'select', effort:'select', tier:'select', configuration:'select', labels:'select'})[id] || 'div';
    elements.set(id, createNode(tag, {
      value: ({tier:'full', configuration:'all', labels:'front'})[id] || '',
    }));
  }
  return elements.get(id);
}
let render;
const context = vm.createContext({
  document: {getElementById:element, createElement:tag=>createNode(tag)},
  window: {addEventListener() {}}, setTimeout, clearTimeout,
  Plotly: {react: (id,traces,layout) => { render = {traces,layout}; }},
});
vm.runInContext(script, context);
const summary = JSON.parse(fs.readFileSync(path.join(root,'derived/points.json')));
const links = JSON.parse(fs.readFileSync(path.join(root,'derived/benchmark-points.json')));
for (const board of Object.keys(summary.boards)) {
  element('board').value = board;
  for (const view of ['all','summary']) {
    element('configuration').value = view;
    vm.runInContext('draw()', context);
    assert(render.layout.title.text.includes('参考'));
    const hover = render.traces.flatMap(t=>t.hovertemplate||[]).join('\n');
    const loc=s=>String(s).replaceAll("[vendor self-report]","[厂商自报]").replaceAll("[AA estimate]","[AA 估计值]");
    const esc=s=>loc(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const expected = (view==='all' ? links.filter(c=>c.board===board).map(c=>c.variant)
      : summary.points.map(p=>p[board+'__variant']).filter(Boolean));
    for(const label of new Set(expected)) assert(hover.includes(esc(label)), `${board} ${view} missing ${label}`);
    assert(hover.includes('quota-measurement effort'));
    assert(hover.includes('来源任务成本（非订阅）'));
    for (const t of render.traces) for(const n of (t.x||[])) assert(n===null || Number.isFinite(n));
  }
  element('metered').checked = false;
  vm.runInContext('draw()', context);
  assert(!render.traces.some(t=>t.name==='按量 API'));
  element('metered').checked = true;
}
assert(html.includes('<option value="all">全部配置'));
// Effort selection restricts summary view to configurations at that level.
element('board').value = 'terminal_bench_4';
element('configuration').value = 'summary';
element('effort').value = 'high';
vm.runInContext('draw()', context);
{
  const hover = render.traces.flatMap(t=>t.hovertemplate||[]).join('\n');
  assert(hover.includes('Grok Build - Grok 4.6 (high)'), 'high effort keeps Grok 4.6');
  assert(!hover.includes('Claude Code - Opus 5 (max)'), 'high effort drops max-only models');
}
element('effort').value = '';
// Regression check: untrusted HTML in dataset fields must not reach DOM or hovertemplate unescaped.
{
  const RAW_MARKER = '<b data-marker="1">marker</b>';
  const PAYLOAD = '">' + RAW_MARKER;
  const ESCAPED_MARKER = escHtml(RAW_MARKER);
  const board = 'terminal_bench_4';
  element('board').value = board;
  element('configuration').value = 'summary';
  element('effort').value = 'best';
  vm.runInContext(`(() => {
    const board = ${JSON.stringify(board)};
    const yk = board + '__score';
    const payload = ${JSON.stringify(PAYLOAD)};
    const top = DATA.points
      .filter(p => p[yk] != null && (p.real_usd_per_mtok > 0 || p.unmetered))
      .sort((a, b) => b[yk] - a[yk] || a.real_usd_per_mtok - b.real_usd_per_mtok)[0];
    top.confidence = payload;
    top.note = payload;
    top[board + '__reasoning_effort'] = payload;
    top[board + '__mapping_kind'] = payload;
    const cfg = DATA.configuration_points.find(c => c.board === board);
    cfg.reasoning_effort = payload;
    syncEffortOptions();
    draw();
  })()`, context);
  const effortEl = element('effort');
  const frontDetailsEl = element('front-details');
  const hoverAll = render.traces.flatMap(t => t.hovertemplate || []).join('\n');
  assert(!effortEl.innerHTML.includes(RAW_MARKER), 'effort selector must not contain raw HTML');
  assert(!frontDetailsEl.innerHTML.includes(RAW_MARKER), 'front-details must not contain raw HTML');
  assert(!hoverAll.includes(RAW_MARKER), 'hovertemplate must not contain raw HTML');
  assert(effortEl.innerHTML.includes(ESCAPED_MARKER), 'effort selector should preserve escaped text');
  assert(frontDetailsEl.innerHTML.includes(ESCAPED_MARKER), 'front-details should preserve escaped text');
  assert(hoverAll.includes(ESCAPED_MARKER), 'hovertemplate should preserve escaped text');
}
console.log(`PASS: all ${Object.keys(summary.boards).length} boards render every configuration and summary; mapping/cost details, effort filter, API toggle and HTML escaping verified`);
