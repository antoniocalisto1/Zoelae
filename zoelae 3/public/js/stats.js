// The owner's Stats page. Only accounts listed in ADMIN_EMAILS see the menu item, and the server
// answers 404 to anyone else. Totals only: nothing here shows anyone's works, prices or clients.
import { $, $$, esc } from './format.js';
import { api, ApiError } from './api.js';

const PERIODS = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '12 months']];
const METRICS = [
  ['visitors', 'Visits', 'Distinct browsers per day, counted without cookies'],
  ['views', 'Page views', 'Every page opened'],
  ['signups', 'Sign-ups', 'New accounts'],
  ['works', 'Works added', 'By hand, from a folder or a spreadsheet']
];
const PAGE_NAMES = { front: 'Front page', app: 'Sign-in and app', shared: 'Shared links (viewer)', privacy: 'Privacy', terms: 'Terms' };
const TYPE_NAMES = { collector: 'Collectors', artist: 'Artists', gallery: 'Galleries', unset: 'No type chosen' };

let period = 30;
let metric = 'visitors';
let data = null;
let resizeBound = false;

const n = (v) => Number(v || 0).toLocaleString('en-GB');
const fileSize = (b) => {
  const v = Number(b || 0);
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(1)} GB`;
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.round(v / 1024)} KB`;
};
const day = (iso, opts = { day: 'numeric', month: 'short' }) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });

export async function renderStats() {
  $('#main').innerHTML = `<section class="stats-page">
    <div class="page-head">
      <div>
        <h1>Stats</h1>
        <p>Totals for the whole site. Nobody's works, prices or clients are visible here.</p>
      </div>
      <div class="status-tabs st-periods" role="group" aria-label="Period">
        ${PERIODS.map(([d, l]) => `<button type="button" data-days="${d}" class="${d === period ? 'on' : ''}" aria-pressed="${d === period}">${l}</button>`).join('')}
      </div>
    </div>
    <div id="statsBody"><div class="imp-busy"><span class="spinner"></span> Counting…</div></div>
  </section>`;
  $$('[data-days]').forEach(b => { b.onclick = () => { period = Number(b.dataset.days); renderStats(); }; });

  try {
    data = await api.get(`/api/admin/stats?days=${period}`);
  } catch (ex) {
    $('#statsBody').innerHTML = `<div class="empty"><h3>Stats aren't available</h3><p>${esc(ex instanceof ApiError && ex.status === 404
      ? 'This account isn’t listed in ADMIN_EMAILS on the server.' : 'The figures couldn’t be loaded. Try again in a moment.')}</p></div>`;
    return;
  }
  paint();
  if (!resizeBound) {
    resizeBound = true;
    let t = null;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if ($('#statsChart')) drawChart(); }, 120); });
  }
}

function paint() {
  const p = data.period, t = data.totals;
  const sinceLabel = day(data.since, { day: 'numeric', month: 'long', year: 'numeric' });
  $('#statsBody').innerHTML = `
    <p class="st-since">Since ${esc(sinceLabel)} · days counted in UTC · updated ${esc(new Date(data.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}</p>

    <div class="stats">
      <div class="stat"><div class="k">Visits</div><div class="v">${n(p.visits)}</div></div>
      <div class="stat"><div class="k">Page views</div><div class="v">${n(p.pageViews)}</div></div>
      <div class="stat"><div class="k">Sign-ups</div><div class="v">${n(p.signups)}</div></div>
      <div class="stat"><div class="k">Works added</div><div class="v">${n(p.worksAdded)}</div></div>
      <div class="stat"><div class="k">Active accounts</div><div class="v">${n(t.active30)} <small>· 30 days</small></div></div>
    </div>

    <section class="st-chart-card" aria-labelledby="chartTitle">
      <div class="st-chart-head">
        <div>
          <h2 id="chartTitle"></h2>
          <p id="chartNote"></p>
        </div>
        <div class="status-tabs st-metrics" role="group" aria-label="What to chart">
          ${METRICS.map(([k, l]) => `<button type="button" data-metric="${k}" class="${k === metric ? 'on' : ''}" aria-pressed="${k === metric}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="st-chart" id="statsChart"></div>
      <details class="st-table-toggle"><summary>Show as a table</summary><div id="chartTable"></div></details>
    </section>

    <div class="st-grid">
      ${block('Accounts', `
        <table class="st-table"><thead><tr><th>Type</th><th class="num">All</th><th class="num">New</th><th class="num">Active, 30 days</th></tr></thead><tbody>
          ${data.accounts.map(a => `<tr><td>${esc(TYPE_NAMES[a.type] || a.type)}</td><td class="num">${n(a.total)}</td><td class="num">${n(a.new)}</td><td class="num">${n(a.active30)}</td></tr>`).join('')}
          <tr class="sum"><td>All accounts</td><td class="num">${n(t.accounts)}</td><td class="num">${n(p.signups)}</td><td class="num">${n(t.active30)}</td></tr>
        </tbody></table>
        <p class="st-foot">Active means used the site in that time. ${n(t.active7)} ${t.active7 === 1 ? 'was' : 'were'} active in the last 7 days.</p>`)}

      ${block('Works', `
        <table class="st-table"><tbody>
          ${row('Added by hand', p.worksBySource.form)}
          ${row('Added from a folder of photographs', p.worksBySource.folder)}
          ${row('Imported from a spreadsheet', p.worksBySource.sheet)}
          ${p.worksBySource.cli ? row('Bulk-imported on the server', p.worksBySource.cli) : ''}
          ${p.worksBySource.earlier ? row('Added before counting began', p.worksBySource.earlier) : ''}
        </tbody></table>
        <table class="st-table st-after"><tbody>
          ${row('All works on the site', t.works, 'sum')}
          ${row('Waiting for their details', t.waiting)}
          ${row('In a collection', t.inCollection)}
          ${row('For sale', t.forSale)}
          ${row('Sold', t.sold)}
          ${row('Photographs', t.images)}
          ${row('Documents', t.documents)}
        </tbody></table>`, 'in this period')}

      ${block('Sharing and email', `
        <table class="st-table"><tbody>
          ${row('Shared links created', p.linksCreated)}
          ${row('Shared links opened', p.linkOpens)}
          ${row('Wrong passcodes', p.wrongPasscodes)}
          ${row('Works sent to clients', p.clientEmails)}
          ${p.clientEmailsFailed ? row('… of which failed to send', p.clientEmailsFailed) : ''}
          ${row('Password resets asked for', p.passwordResets)}
          ${row('Reports generated', p.reports)}
        </tbody></table>
        <table class="st-table st-after"><tbody>
          ${row('Shared links open right now', t.sharedLinksLive, 'sum')}
          ${row('Clients kept by galleries and artists', t.clients)}
        </tbody></table>`, 'in this period')}

      ${block('Pages', data.pages.length ? `
        <table class="st-table"><thead><tr><th>Page</th><th class="num">Views</th><th class="num">Visits</th></tr></thead><tbody>
          ${data.pages.map(pg => `<tr><td>${esc(PAGE_NAMES[pg.page] || pg.page)}</td><td class="num">${n(pg.views)}</td><td class="num">${n(pg.visitors)}</td></tr>`).join('')}
        </tbody></table>
        <p class="st-foot">A visit is one browser on one day. Search engines, link previews and your own visits aren't counted.</p>`
        : '<p class="st-foot">No page views in this period yet. Your own visits aren’t counted.</p>')}

      ${block('Storage', storageHtml(data.storage))}
    </div>`;

  $$('[data-metric]').forEach(b => { b.onclick = () => { metric = b.dataset.metric; $$('[data-metric]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); drawChart(); }; });
  drawChart();
}

const block = (title, body, note = '') => `<section class="st-block"><h2>${esc(title)}${note ? ` <small>${esc(note)}</small>` : ''}</h2>${body}</section>`;
const row = (label, value, cls = '') => `<tr class="${cls}"><td>${esc(label)}</td><td class="num">${n(value)}</td></tr>`;

function storageHtml(s) {
  const used = s.uploadsBytes + s.databaseBytes;
  const vol = s.volume;
  const meter = vol && vol.totalBytes ? (() => {
    const takenOnDisk = vol.totalBytes - vol.freeBytes;
    const pct = Math.min(100, Math.round((takenOnDisk / vol.totalBytes) * 100));
    return `<div class="st-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Volume used">
        <span style="width:${pct}%"></span></div>
      <p class="st-foot">${pct}% of the volume used: ${esc(fileSize(takenOnDisk))} of ${esc(fileSize(vol.totalBytes))}, ${esc(fileSize(vol.freeBytes))} free.${pct >= 80 ? ' <b>Time to make room:</b> a bigger plan, or moving photos to separate file storage.' : ''}</p>`;
  })() : '';
  return `<table class="st-table"><tbody>
      <tr><td>Photographs and documents</td><td class="num">${esc(fileSize(s.uploadsBytes))} <small>· ${n(s.uploadsFiles)} files</small></td></tr>
      <tr><td>Database</td><td class="num">${esc(fileSize(s.databaseBytes))}</td></tr>
      <tr class="sum"><td>Zoelae's own data</td><td class="num">${esc(fileSize(used))}</td></tr>
    </tbody></table>${meter}`;
}

/* ---------- the chart: one measure, bars per day (per week over twelve months) ---------- */

function bins() {
  const daily = data.daily;
  if (data.days <= 90) return daily.map(d => ({ label: day(d.day), long: day(d.day, { weekday: 'short', day: 'numeric', month: 'long' }), value: d[metric] }));
  const out = [];
  for (let i = 0; i < daily.length; i += 7) {
    const chunk = daily.slice(i, i + 7);
    out.push({ label: day(chunk[0].day), long: `Week of ${day(chunk[0].day, { day: 'numeric', month: 'long' })}`, value: chunk.reduce((s, d) => s + d[metric], 0) });
  }
  return out;
}

/** 0, then two or three round steps up to just above the largest value. */
function ticks(max) {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(m => m * pow).find(s => s >= raw) || raw;
  const out = [];
  for (let v = 0; v <= max + step * 0.001; v += step) out.push(Math.round(v));
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out;
}

function drawChart() {
  const el = $('#statsChart');
  if (!el || !data) return;
  const [, title, note] = METRICS.find(m => m[0] === metric);
  const items = bins();
  const total = items.reduce((s, b) => s + b.value, 0);
  $('#chartTitle').textContent = `${title} ${data.days > 90 ? 'per week' : 'per day'}`;
  $('#chartNote').textContent = `${note}. ${n(total)} in total.`;

  const W = Math.max(280, el.clientWidth), H = 230;
  const pad = { l: 40, r: 8, t: 12, b: 28 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const max = Math.max(...items.map(b => b.value), 0);
  const tk = ticks(max);
  const top = tk[tk.length - 1] || 1;
  const slot = iw / items.length;
  const gap = slot > 6 ? 2 : 0;
  const bw = Math.max(1, slot - gap);
  const y = (v) => pad.t + ih - (v / top) * ih;
  const labelEvery = Math.max(1, Math.ceil(items.length / Math.max(2, Math.floor(iw / 70))));

  const grid = tk.map(v => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" class="st-grid-line${v === 0 ? ' base' : ''}"/>
    <text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end" class="st-axis">${n(v)}</text>`).join('');
  const bars = items.map((b, i) => {
    const x = pad.l + i * slot + gap / 2;
    const h = (b.value / top) * ih;
    return `<rect x="${x}" y="${y(b.value)}" width="${bw}" height="${Math.max(0, h)}" class="st-bar"/>
      <rect x="${pad.l + i * slot}" y="${pad.t}" width="${slot}" height="${ih}" class="st-hit" data-i="${i}" tabindex="${items.length <= 31 ? 0 : -1}"
        aria-label="${esc(b.long)}: ${n(b.value)}"/>`;
  }).join('');
  const labels = items.map((b, i) => (i % labelEvery === 0 || i === items.length - 1) && !(i !== items.length - 1 && items.length - 1 - i < labelEvery / 2)
    ? `<text x="${i === items.length - 1 ? W - pad.r : i === 0 ? pad.l : pad.l + i * slot + slot / 2}" y="${H - 8}"
        text-anchor="${i === items.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}" class="st-axis">${esc(b.label)}</text>` : '').join('');

  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: ${n(total)} in total">
      ${grid}${bars}${labels}</svg>
    <div class="st-tip" id="statsTip" hidden></div>
    ${total === 0 ? '<p class="st-empty">Nothing yet in this period.</p>' : ''}`;

  const tip = $('#statsTip');
  const show = (target) => {
    const b = items[Number(target.dataset.i)];
    tip.innerHTML = `<span>${esc(b.long)}</span><b>${n(b.value)}</b>`;
    tip.hidden = false;
    const r = target.getBoundingClientRect(), host = el.getBoundingClientRect();
    const left = Math.min(Math.max(r.left - host.left + r.width / 2, 70), host.width - 70);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(0, y(b.value) - 12)}px`;
    target.previousElementSibling.classList.add('on');
  };
  const hide = (target) => { tip.hidden = true; target.previousElementSibling.classList.remove('on'); };
  el.querySelectorAll('.st-hit').forEach(h => {
    h.addEventListener('pointerenter', () => show(h));
    h.addEventListener('pointerleave', () => hide(h));
    h.addEventListener('focus', () => show(h));
    h.addEventListener('blur', () => hide(h));
  });

  $('#chartTable').innerHTML = `<table class="st-table"><thead><tr><th>${data.days > 90 ? 'Week' : 'Day'}</th><th class="num">${esc(title)}</th></tr></thead><tbody>
    ${items.slice().reverse().map(b => `<tr><td>${esc(b.long)}</td><td class="num">${n(b.value)}</td></tr>`).join('')}</tbody></table>`;
}
