// Dựng báo cáo kiểm thử dạng HTML từ số liệu của report-summary.ts (không đọc file nào khác):
//   npm run summary <dự án> -- --html   → projects/<dự án>/report/test-report-sprint-<số>.html (không có sprint thì test-report.html)
// Kết luận chỉ là ĐỀ XUẤT; tester leader quyết định (docs/go-no-go-process.md mục 5).
// Bố cục (chốt 30/10): Goal / % goal / release → 4 ô số → thanh kết quả → cây Epic > Feature > Story > task
// (mỗi tầng một <details>, mở từng tầng; Feature / Story chỉ hiện chip rủi ro khi có rủi ro) → bảng "Open bugs" (thu gọn)
// → bảng "Risk" (mở sẵn). Mọi chữ trong báo cáo viết tiếng Anh (lý do rủi ro sinh ở report-summary.ts); chỉ Goal, tên Epic / Feature / Story / task lấy nguyên từ file dự án. Không có ô ký, không có dòng độ phủ spec.

type Counts = Record<'Passed' | 'Failed' | 'Blocked' | 'Pending' | 'Not Test' | 'Chưa chạy', number>;
type OpenBug = { tc: string; key: string; severity: string; status: string; title: string };
type Screen = {
  screen: string; label?: string; sheets: string[]; status: string; done: boolean; total: number; auto: number; manual: number; results: Counts; executed: number;
  passRate: number | null; risk: string; riskReasons: string[]; group: { level: string; name: string }; hierarchy?: { epic: string; feature: string; story: string }; release?: boolean;
  bugs: { open: number; closed: number; openBySeverity: Record<string, number> }; openBugList: OpenBug[];
  failedTcs: { id: string; priority: string; objective: string; bug: string; bugStatus: string }[];
};
export type SummaryOut = {
  project: string; sprint?: string | null; generatedAt: string; goal: string | null; lastRun: { runAt: string; report: string } | null; sampleData: boolean;
  completion: { done: number; total: number; percent: number; unit?: string }; tasks?: { done: number; total: number };
  totals?: { total: number; results: Counts; executed: number; passRate: number | null; auto: number; manual: number; openBySeverity: Record<string, number> };
  release?: { unit?: string; storiesTotal: number; storiesReleased: number; released?: string[]; notReleased: string[] }; proposal: 'Pass' | 'Condition pass' | 'Failed';
  groups: { level: string; name: string; screens: string[]; risk: string }[]; screens: Screen[];
  specCoverage: { label: string; covered: number; total: number }[];
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const RISK: Record<string, { key: string; label: string }> = {
  'Cao': { key: 'high', label: 'High risk' }, 'Trung bình': { key: 'mid', label: 'Medium risk' },
  'Thấp': { key: 'lowg', label: 'Low risk' }, 'Không có rủi ro': { key: 'low', label: 'No risk' }, 'Chưa có số liệu': { key: 'none', label: 'No data' },
};
const RELEASE = {
  'Pass': { text: 'Yes', sub: 'All passed, ready to release' },
  'Condition pass': { text: 'Yes, with conditions', sub: 'Proposal: Condition pass · conditions in the "Risk" section' },
  'Failed': { text: 'Not yet', sub: 'Proposal: Failed · high risks remain' },
} as const;
const VERDICT = {
  'Pass': { key: 'low', icon: '✓', text: 'Ready to release' },
  'Condition pass': { key: 'mid', icon: '!', text: 'Release with conditions' },
  'Failed': { key: 'high', icon: '✕', text: 'Not ready to release' },
} as const;
const STATUS_KEY: Record<string, string> = { 'Done': 'low', 'In progress': 'mid', 'Chưa bắt đầu': 'none' };
const SEV: [string, string, string][] = [['High', 'high', 'High'], ['Medium', 'mid', 'Medium'], ['Low', 'low', 'Low'], ['Chưa rõ', 'none', 'Unrated']];

/** Tên dòng trong báo cáo: mục của goal (có file sprint), không có thì tên sheet đầu của màn */
const nameOf = (s: Screen) => s.label ?? s.sheets[0] ?? s.screen;
const chip = (key: string, text: string) => `<span class="chip ${key}">${esc(text)}</span>`;
const bugChips = (s: Record<string, number>) => SEV.filter(([k]) => s[k]).map(([k, c, l]) => chip(c, `${s[k]} ${l}`)).join('') || '<span class="mute">None</span>';

function stacked(r: Counts, total: number, big = false) {
  const none = r['Not Test'] + r['Chưa chạy'];
  const seg: [string, string, number][] = [['Passed', 'p', r.Passed], ['Failed', 'f', r.Failed], ['Pending / Blocked', 'w', r.Pending + r.Blocked], ['No result', 'n', none]];
  const bar = total ? `<div class="stack${big ? ' big' : ''}">${seg.filter(s => s[2]).map(([n, c, v]) => `<i class="${c}" style="flex:${v}" title="${n}: ${v}"></i>`).join('')}</div>` : '<div class="stack"></div>';
  const legend = `<div class="legend">${seg.filter(s => s[2]).map(([n, c, v]) => `<span><i class="dot ${c}"></i>${n} <b>${v}</b></span>`).join('')}</div>`;
  return bar + legend;
}

/** Lý do rủi ro cho người đọc tổng quan: bỏ mã TC, chỉ giữ số lượng ("TC failed without bug: A, B" → "2 TC failed without bug") */
function plain(reason: string) {
  const m = reason.match(/^(.*?):\s*((?:[\w-]+-\d+)(?:,\s*[\w-]+-\d+)*)$/);
  return m ? `${m[2].split(',').length} ${m[1]}` : reason;
}

/** Rút gọn lý do để hiển thị: bỏ câu "pass N% (below X%)" khi còn lý do khác; nếu chỉ có nó thì giữ "pass N%" (không kèm ngưỡng) */
function shortReasons(reasons: string[]): string[] {
  const rest = reasons.filter(r => !/^pass \d+% \(below \d+%\)$/.test(r));
  return (rest.length ? rest : reasons.map(r => r.replace(/ \(below \d+%\)$/, ''))).map(plain);
}

/** Lý do không kể lại số bug (bug được liệt kê riêng ngay bên dưới, kèm tiêu đề) */
const reasonsOf = (s: Screen) => shortReasons(s.riskReasons).filter(r => !/\bbug\b.*open$/.test(r));
/** Mỗi bug mở một dòng: mức · mã · tiêu đề · trạng thái */
const bugLines = (s: Screen) => s.openBugList.map(b => {
  const sev = SEV.find(x => x[0] === b.severity) ?? SEV[3];
  return `<div class="bug">${chip(sev[1], sev[2])}<b>${esc(b.key)}</b><span class="t">${esc(b.title)}</span><em>${esc(b.status)}</em></div>`;
}).join('');

/** Bug mở: mặc định chỉ một dòng ("1 open bug · 1 Low"), bấm mới thấy từng bug */
const bugBlock = (s: Screen) => s.openBugList.length
  ? `<details class="bgd"><summary>${s.openBugList.length} open bug${s.openBugList.length > 1 ? 's' : ''} · ${SEV.filter(x => s.bugs.openBySeverity[x[0]]).map(x => `${s.bugs.openBySeverity[x[0]]} ${x[2]}`).join(' · ')}</summary>${bugLines(s)}</details>`
  : '';

function screenRow(s: Screen) {
  const risk = RISK[s.risk] ?? RISK['Chưa có số liệu'];
  const why = s.riskReasons.length ? reasonsOf(s).join(' · ') : '';
  return `<div class="scr ${risk.key}">
<div class="c1"><b>${esc(nameOf(s))}</b><span class="sub">${s.total} TC · AUTO ${s.auto} · MANUAL ${s.manual}</span>${s.release === false ? chip('none', 'Not released') : ''}</div>
<div class="c2">${chip(STATUS_KEY[s.status] ?? 'none', s.status)}</div>
<div class="c3"><div class="num"><b>${s.results.Passed}</b>/${s.total} pass${s.passRate !== null ? ` <em>${s.passRate}%</em>` : ''}</div>${stacked(s.results, s.total).split('<div class="legend">')[0]}<div class="cnt"><span>Executed ${s.executed}/${s.total}</span><span>Fail ${s.results.Failed}</span><span>Blocked ${s.results.Blocked + s.results.Pending}</span><span>Not Test ${s.results['Not Test'] + s.results['Chưa chạy']}</span></div></div>
<div class="c4">${bugChips(s.bugs.openBySeverity)}</div>
<div class="c5">${chip(risk.key, risk.label)}</div>
${why || s.openBugList.length ? `<div class="why">${why ? `<div>${esc(why)}</div>` : ''}${bugBlock(s)}</div>` : ''}</div>`;
}

export function renderHtml(o: SummaryOut): string {
  const v = VERDICT[o.proposal];
  // Story không release (cột Release): tiến độ N/A, không tính risk / bug / số TC vào tổng
  const live = o.screens.filter(s => s.release !== false);
  const rel = o.release;
  const open = o.totals ? { ...o.totals.openBySeverity } : live.reduce((a, s) => { for (const k of Object.keys(s.bugs.openBySeverity)) a[k] = (a[k] ?? 0) + s.bugs.openBySeverity[k]; return a; }, {} as Record<string, number>);
  const openTotal = Object.values(open).reduce((a, b) => a + b, 0);
  const sum = o.totals?.results ?? live.reduce((a, s) => { (Object.keys(s.results) as (keyof Counts)[]).forEach(k => (a[k] += s.results[k])); return a; }, { Passed: 0, Failed: 0, Blocked: 0, Pending: 0, 'Not Test': 0, 'Chưa chạy': 0 } as Counts);
  const totalTc = o.totals?.total ?? live.reduce((a, s) => a + s.total, 0);
  const executed = o.totals?.executed ?? live.reduce((a, s) => a + s.executed, 0);
  const passPct = executed ? Math.round((sum.Passed / executed) * 100) : null;
  const riskCount = (k: string) => live.filter(s => s.risk === k).length;
  const storyList = new Map<string, Screen[]>();
  for (const s of live) { const h = s.hierarchy; if (h?.story) { const k = `${h.epic}\u0000${h.feature}\u0000${h.story}`; storyList.set(k, [...(storyList.get(k) ?? []), s]); } }
  const storyDone = [...storyList.values()].filter(l => l.every(s => s.done)).length;
  // Chỉ ghi mức có task (không ghi "0 high"), không ghi "no risk"; không task nào có rủi ro thì chỉ ghi "No risk"
  const riskChips = [['Cao', 'high', 'high'], ['Trung bình', 'mid', 'medium'], ['Thấp', 'lowg', 'low'], ['Chưa có số liệu', 'none', 'no data']]
    .filter(([k]) => riskCount(k)).map(([k, c, w]) => chip(c, `${riskCount(k)} ${w}`)).join('') || chip('low', 'No risk');
  const byId = new Map(o.screens.map(s => [s.screen, s]));
  const order = ['Cao', 'Trung bình', 'Chưa có số liệu', 'Thấp', 'Không có rủi ro'];
  const data = o.groups.map(g => {
    const rows = g.screens.map(id => byId.get(id)!).filter(Boolean).sort((a, b) => order.indexOf(a.risk) - order.indexOf(b.risk));
    return { g, rows, worst: rows.find(s => s.release !== false) };
  }).sort((a, b) => order.indexOf(a.worst?.risk ?? 'Chưa có số liệu') - order.indexOf(b.worst?.risk ?? 'Chưa có số liệu') || a.g.name.localeCompare(b.g.name, 'vi'));
  const head = '<div class="hd"><span>Task</span><span>Status</span><span>Progress</span><span>Open bugs</span><span>Risk</span></div>';
  const seg = (n: number, c: string, l: string) => (n ? `<i class="${c}" style="flex:${n}" title="${l}: ${n}"></i>` : '');
  // Epic không tô một màu theo task xấu nhất (nhiều Epic sẽ đỏ hết): ghi số task ở từng mức rủi ro, chỉ các mức có rủi ro
  const epicRisk = (rows: Screen[]) => {
    const parts = (['Cao', 'Trung bình', 'Thấp', 'Chưa có số liệu'] as const).map(k => [k, rows.filter(s => s.risk === k).length] as const).filter(x => x[1]);
    const word: Record<string, string> = { 'Cao': 'high', 'Trung bình': 'medium', 'Thấp': 'low', 'Chưa có số liệu': 'no data' };
    return parts.length ? parts.map(([k, n]) => chip(RISK[k].key, `${n} ${word[k]}`)).join(' ') : chip('low', 'No risk');
  };
  const groups = data.map(({ g, rows, worst }) => {
    const rk = RISK[worst?.risk ?? 'Chưa có số liệu'] ?? RISK['Chưa có số liệu'];
    const lrows = rows;
    const done = lrows.filter(s => s.done).length;
    const prog = lrows.filter(s => !s.done && s.status !== 'Chưa bắt đầu').length;
    const stories = new Map<string, Screen[]>();
    for (const s of rows) { const k = s.hierarchy?.story ? `${s.hierarchy.feature}\u0000${s.hierarchy.story}` : ''; stories.set(k, [...(stories.get(k) ?? []), s]); }
    const named = [...stories.keys()].filter(Boolean);
    const features = new Map<string, [string, Screen[]][]>();
    for (const [name, list] of stories.entries()) { const [feat, st] = name.split('\u0000'); features.set(feat ?? '', [...(features.get(feat ?? '') ?? []), [st ?? '', list]]); }
    const worstOf = (l: Screen[]) => [...l].sort((x, y) => order.indexOf(x.risk) - order.indexOf(y.risk))[0];
    // Gợi ý "nên không release" (duyệt 2/11): story có task rủi ro Cao = bug High chưa đóng, TC P1 Failed hoặc pass < 80%. Chỉ gợi ý, nhãn thật do người khai
    const suggestNo = (l: Screen[]) => { const hi = l.filter(x => x.risk === 'Cao'); if (!hi.length) return ''; const why = [...new Set(hi.flatMap(x => x.riskReasons.filter(r => /High bug open|^P1 TC failed|below 80%/.test(r)).map(r => r.replace(/^(P1 TC failed): .*/, '$1'))))].join(' · '); return chip('high', 'Suggest: not release') + `<span class="mini">${esc(why)}</span>`; };
    const tag = (l: Screen[], story = false) => { const nr = l.every(x => x.release === false); const w = worstOf(l); const r = RISK[w.risk] ?? RISK['Chưa có số liệu']; return `<span class="mini">${l.filter(x => x.done).length}/${l.length} tasks done</span>${nr ? chip('none', 'Not released') : story ? chip('low', 'Release: OK') + suggestNo(l) : ''}${w.risk === 'Không có rủi ro' ? '' : chip(r.key, r.label)}`; };
    const body = named.length
      ? [...features.entries()].map(([feat, sl]) => { const all = sl.flatMap(x => x[1]); const stl = sl.map(([st, list]) => `<details class="sty"><summary class="sth"><small>Story</small><b>${esc(st || 'No story')}</b>${tag(list, true)}</summary>${head}${list.map(screenRow).join('')}</details>`).join(''); return feat ? `<details class="fea"><summary class="feh"><small>Feature</small><b>${esc(feat)}</b>${tag(all)}</summary>${stl}</details>` : stl; }).join('')
      : head + rows.map(screenRow).join('');
    const search = [g.name, ...rows.map(nameOf), ...named.flatMap(n => n.split('\u0000'))].join(' ').toLowerCase();
    return `<details class="grp" data-risk="${rk.key}" data-n="${esc(search)}"><summary>
<div class="gh">${g.level === 'Group' ? '' : `<small>${esc(g.level)}</small>`}<h2>${esc(g.name)}</h2><span class="sub">${named.length ? `${named.length} ${named.length > 1 ? 'stories' : 'story'} · ` : ''}${rows.length} ${rows.length > 1 ? 'tasks' : 'task'}</span></div>
<div class="gp"><div class="sb">${seg(done, 'd', 'Done')}${seg(prog, 'p', 'In progress')}${seg(lrows.length - done - prog, 't', 'Not started')}</div><span class="sub">${lrows.length ? `${done}/${lrows.length} tasks done` : 'Progress N/A'}</span></div>
<div class="gk">${epicRisk(lrows)}${lrows.every(x => x.release === false) ? chip('none', 'Not released') : ''}</div></summary><div class="gb">${body}</div></details>`;
  }).join('\n');
  const keys = [...new Set(data.map(d => (RISK[d.worst?.risk ?? 'Chưa có số liệu'] ?? RISK['Chưa có số liệu']).key))];
  const chips = [['', 'All', data.length], ...keys.map(k => [k, RISK[Object.keys(RISK).find(n => RISK[n].key === k)!].label, data.filter(d => (RISK[d.worst?.risk ?? 'Chưa có số liệu'] ?? RISK['Chưa có số liệu']).key === k).length])]
    .map(([k, l, n], i) => `<button type="button" data-k="${k}" class="${i === 0 ? 'on' : ''}">${esc(l)} <b>${n}</b></button>`).join('');
  const tools = `<div class="tools"><input id="q" placeholder="Search Epic, story, task…"><div class="seg" id="rk">${chips}</div><div class="seg"><button type="button" id="openall">Expand all</button><button type="button" id="closeall">Collapse all</button></div></div>`;
  const goalList = (o.goal ?? '').split('\n').filter(Boolean);
  const goalBlock = !o.goal ? '<div class="goal mute">Goal not set</div><div class="mute" style="font-size:12.5px;margin-top:4px">Add a <code>Goal: …</code> line to knowledge/report-groups.md</div>'
    : goalList.length > 1 ? `<ul class="goal glist">${goalList.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : `<div class="goal">${esc(o.goal)}</div>`;
  const todoAll = o.screens.filter(s => s.riskReasons.length).sort((x, y) => order.indexOf(x.risk) - order.indexOf(y.risk));
  const epicOf = (s: Screen) => s.hierarchy?.epic ?? s.group.name;
  const allBugs = o.screens.flatMap(s => s.openBugList.map(b => ({ s, b })))
    .sort((x, y) => SEV.findIndex(a => a[0] === x.b.severity) - SEV.findIndex(a => a[0] === y.b.severity));
  const bugTable = allBugs.length
    ? `<table class="tb"><thead><tr><th>Backlog ID</th><th>Task</th><th>Description</th><th>Severity</th><th>Priority</th><th>Status</th><th>Assignee · due date</th></tr></thead><tbody>${allBugs.map(({ s, b }) => { const sev = SEV.find(x => x[0] === b.severity) ?? SEV[3]; return `<tr><td><b>${esc(b.key)}</b></td><td>${esc(nameOf(s))}${s.release === false ? ' ' + chip('none', 'Not released') : ''}</td><td>${esc(b.title)}</td><td>${chip(sev[1], sev[2])}</td><td class="mute">-</td><td>${esc(b.status)}</td><td class="mute">-</td></tr>`; }).join('')}</tbody></table>`
    : '<p>None.</p>';
  const riskRows = todoAll.map(s => ({ s, why: shortReasons(s.riskReasons).join(' · ') }));
  const riskTable = riskRows.length
    ? `<table class="tb"><thead><tr><th>Risk</th><th>Affected task / Epic</th><th>Level</th><th>Proposed action</th></tr></thead><tbody>${riskRows.map(({ s, why }) => { const r = RISK[s.risk] ?? RISK['Chưa có số liệu']; return `<tr><td>${esc(why)}</td><td>${esc(nameOf(s))}${s.release === false ? ' ' + chip('none', 'Not released') : ''}<div class="sub">${esc(epicOf(s))}</div></td><td>${chip(r.key, r.label)}</td><td class="mute">-</td></tr>`; }).join('')}</tbody></table>`
    : '<p>None.</p>';
  const run = o.lastRun ? `Auto run ${esc(o.lastRun.runAt.slice(0, 16).replace('T', ' '))} UTC` : 'No auto run yet';
  const date = o.generatedAt.slice(0, 10).split('-').reverse().join('/');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="light"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test Report ${esc(o.project)}</title>
<style>
:root{--ink:#0f172a;--mute:#64748b;--line:#e2e8f0;--bg:#f1f5f9;--card:#fff;
--high:#dc2626;--high-bg:#fee2e2;--mid:#d97706;--mid-bg:#fef3c7;--low:#16a34a;--low-bg:#dcfce7;--none:#64748b;--none-bg:#e2e8f0;
--p:#22c55e;--f:#ef4444;--w:#f59e0b;--n:#cbd5e1}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 -apple-system,"Segoe UI",Roboto,"Helvetica Neue",sans-serif;-webkit-font-smoothing:antialiased}
.hero{background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);color:#fff;padding:36px 0 84px}
.in{max-width:1040px;margin:0 auto;padding:0 20px}
.hero .in{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap}
.hero small{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.7;margin-bottom:6px}
.hero h1{margin:0;font-size:30px;line-height:1.15;letter-spacing:-.01em}
.hero p{margin:8px 0 0;opacity:.8;font-size:13.5px}
.tag{display:inline-block;background:#fde68a;color:#78350f;border-radius:6px;padding:2px 9px;font-size:12px;font-weight:700;margin-left:8px;vertical-align:middle;letter-spacing:0}
.verdict{display:flex;gap:14px;align-items:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:14px 20px}
.verdict .ic{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:24px;font-weight:800;flex:none}
.verdict .ic.low{background:var(--low);}.verdict .ic.mid{background:var(--w)}.verdict .ic.high{background:var(--high)}
.verdict b{display:block;font-size:19px;line-height:1.2}.verdict span{font-size:12.5px;opacity:.8}
.gr{display:grid;grid-template-columns:1.5fr 1fr 1.3fr;padding:20px 0;margin-top:-56px}.gc{padding:2px 24px;border-left:1px solid var(--line)}.gc:first-child{border-left:0}
.gl{font-size:12px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:600;margin-bottom:8px}.goal{font-size:17px;line-height:1.45;font-weight:600}.rl{margin-top:8px;line-height:1.5}.rl b{color:var(--ink,inherit)}.gs{font-size:13px;color:var(--mute);margin-top:6px}
.pct{font-size:40px;font-weight:700;letter-spacing:-.02em;line-height:1.1}.rel{display:flex;gap:14px;align-items:center}.rel b{display:block;font-size:22px;line-height:1.2}.rel span{color:var(--mute);font-size:12.5px;display:block;margin-top:2px}
.rel .vi{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:24px;font-weight:800;flex:none;color:#fff}.rel .vi.low{background:var(--low)}.rel .vi.mid{background:var(--w);color:#0b0b0b}.rel .vi.high{background:var(--high)}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:14px}
.kpi{background:var(--card);border-radius:16px;box-shadow:0 2px 10px rgba(15,23,42,.08);padding:16px 18px}
.kpi .lbl{font-size:11.5px;color:var(--mute);letter-spacing:.06em;text-transform:uppercase;font-weight:600}
.kpi .val{font-size:30px;font-weight:800;line-height:1.2;margin:4px 0 2px;letter-spacing:-.02em}.kpi .val small{font-size:13px;color:var(--mute);font-weight:500;margin-left:6px;letter-spacing:0}
.kpi .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.track{height:8px;background:#eef2f7;border-radius:6px;overflow:hidden;margin-top:10px}.track i{display:block;height:100%;background:var(--p);border-radius:6px}
.chip{display:inline-block;border-radius:999px;padding:2px 11px;font-size:12.5px;font-weight:700;white-space:nowrap}
.chip.high{background:var(--high-bg);color:#b91c1c}.chip.mid{background:var(--mid-bg);color:#92400e}.chip.low{background:var(--low-bg);color:#166534}.chip.lowg{background:#ecfccb;color:#3f6212}.chip.none{background:var(--none-bg);color:#475569}
.mute{color:#94a3b8}
.card{background:var(--card);border-radius:16px;box-shadow:0 1px 6px rgba(15,23,42,.06);padding:18px 22px;margin-top:16px}
.card h2,.sec h2{margin:0 0 10px;font-size:16px}
.stack{display:flex;height:10px;border-radius:6px;overflow:hidden;background:var(--n);gap:2px}.stack.big{height:16px}
.stack i{display:block;min-width:4px}.stack .p{background:var(--p)}.stack .f{background:var(--f)}.stack .w{background:var(--w)}.stack .n{background:var(--n)}
.legend{display:flex;gap:16px;flex-wrap:wrap;margin-top:8px;font-size:13px;color:var(--mute)}.legend b{color:var(--ink)}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}.dot.p{background:var(--p)}.dot.f{background:var(--f)}.dot.w{background:var(--w)}.dot.n{background:var(--n)}
.tools{display:flex;gap:10px;margin:28px 0 4px;flex-wrap:wrap;align-items:center}
.tools input{flex:1;min-width:180px;border:1px solid var(--line);border-radius:10px;padding:9px 14px;font-size:14px;background:#fff}
.seg{display:flex;gap:6px;flex-wrap:wrap}.seg button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:6px 14px;font-size:13px;cursor:pointer;color:var(--ink)}.seg button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.grp{margin-top:22px}.grp-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.grp-h small{font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.08em;font-weight:600}.grp-h h2{margin:0;font-size:21px;letter-spacing:-.01em}
.scr{display:grid;grid-template-columns:minmax(200px,1.6fr) 110px minmax(160px,1.4fr) 130px 150px;gap:6px 14px;align-items:center;background:var(--card);border-radius:14px;box-shadow:0 1px 6px rgba(15,23,42,.06);padding:14px 20px;margin-bottom:8px;border-left:6px solid var(--none)}
.scr.high{border-left-color:var(--high)}.scr.mid{border-left-color:var(--mid)}.scr.low{border-left-color:var(--low)}.scr.lowg{border-left-color:#a3d977}
.hd{display:grid;grid-template-columns:minmax(200px,1.6fr) 110px minmax(160px,1.4fr) 130px 150px;gap:14px;padding:0 26px 6px;font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:600}
.c1 b{display:block;font-size:16px}.sub{color:var(--mute);font-size:12.5px}
.c3 .num{font-size:13px;color:var(--mute);margin-bottom:4px}.c3 .num b{font-size:20px;color:var(--ink);letter-spacing:-.02em}.c3 .num em{font-style:normal;margin-left:6px}
.c4{display:flex;gap:5px;flex-wrap:wrap}
.why{grid-column:1/-1;font-size:13.5px;color:#475569;border-top:1px dashed var(--line);padding-top:8px;margin-top:2px}
.todo{list-style:none;margin:0;padding:0}.todo li{display:flex;gap:12px;padding:10px 12px;border-radius:10px;margin-bottom:6px;border-left:5px solid var(--none);background:#f8fafc}.todo li.high{border-left-color:var(--high)}.todo li.mid{border-left-color:var(--mid)}.todo li.low{border-left-color:var(--low)}.todo b{min-width:190px}
.sign{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:14px}.sign div{border-bottom:1.5px solid #94a3b8;padding-bottom:30px;font-size:13px;color:var(--mute)}
.foot{text-align:center;color:#94a3b8;font-size:12.5px;margin:22px 0 40px}
@media(max-width:800px){.gr{grid-template-columns:1fr;gap:16px}.gc{border-left:0;border-top:1px solid var(--line);padding-top:14px}.gc:first-child{border-top:0;padding-top:2px}.hd{display:none}.scr{grid-template-columns:1fr 1fr}.kpis{grid-template-columns:1fr 1fr}.sign{grid-template-columns:1fr}.todo li{flex-direction:column;gap:2px}}
@media(max-width:520px){.kpis{grid-template-columns:1fr}}
.glist{margin:0;padding-left:18px;font-size:15px}.glist li{margin:3px 0}
.meter{height:8px;background:#e5e9ee;border-radius:4px;overflow:hidden;margin-top:10px}.meter i{display:block;height:100%;background:#2563eb;border-radius:0 4px 4px 0}.meter.good i{background:var(--low)}
.grp{background:var(--card);border-radius:14px;box-shadow:0 1px 6px rgba(15,23,42,.06);margin-top:10px;overflow:hidden}
.grp>summary{display:grid;grid-template-columns:minmax(200px,1.4fr) minmax(180px,1fr) 170px;gap:16px;align-items:center;padding:14px 20px;cursor:pointer;list-style:none}.grp>summary::-webkit-details-marker{display:none}.grp>summary:hover{background:#fafbfd}
.gh small{display:inline;font-size:11px;color:var(--mute);text-transform:uppercase;letter-spacing:.08em;font-weight:600;margin-right:8px}.gh h2{display:inline;margin:0;font-size:17px}.gh h2:before{content:"▸ ";color:#9aa4b2;font-size:12px}.grp[open] .gh h2:before{content:"▾ "}.gh .sub{display:block;margin-left:16px}
.gp .sub{display:block;margin-top:4px}.gk{text-align:right}
.sb{display:flex;gap:2px;height:8px;border-radius:4px;overflow:hidden;background:#e5e9ee}.sb i{display:block}.sb .d{background:#16a34a}.sb .p{background:#93b4f5}.sb .t{background:#cbd5e1}
.grp[open]>summary{border-bottom:1px solid var(--line)}.gb{padding:6px 16px 14px;background:#f8fafc}
.sth{display:flex;gap:10px;align-items:center;margin:8px 4px}.sty:not([open])>.sth{margin-bottom:4px}.sth b{font-size:14.5px}
.gb .hd{padding:0 22px 4px}.gb .scr{box-shadow:none;border:1px solid var(--line);border-left-width:5px;padding:10px 16px;margin-bottom:6px;border-radius:10px}
.tools{margin:22px 0 4px}
.more-todo{margin-top:6px}.more-todo summary{cursor:pointer;color:#2563eb;font-weight:600;font-size:13.5px;margin:4px 0 10px}
.bug{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;font-size:13.5px;padding:3px 0}.bug b{font-size:13px}.bug .chip{flex:none}.bug .t{flex:1 1 240px;min-width:0}.bug b,.bug em{flex:none}.bug em{font-style:normal;color:var(--mute);font-size:12.5px}
.why .bug:first-child{margin-top:2px}.todo li>span{flex:1}
.fea{margin-top:12px}.fea>summary,.sty>summary{cursor:pointer;list-style:none}.fea>summary::-webkit-details-marker,.sty>summary::-webkit-details-marker{display:none}.fea>summary:before,.sty>summary:before{content:'▸';color:#9aa4b2;font-size:12px;width:12px;flex:none}.fea[open]>summary:before,.sty[open]>summary:before{content:'▾'}.mini{color:var(--mute);font-size:12.5px;margin-left:auto}.mini+.chip{margin-left:0}.feh{display:flex;gap:10px;align-items:center;padding:8px 6px;border-bottom:2px solid var(--line)}.feh b{font-size:16px}.feh small{font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:600}.fea .sty>summary{padding-left:14px}.cnt{font-size:12px;color:var(--mute);margin-top:6px;display:flex;flex-wrap:wrap;gap:0 10px}.cnt span{white-space:nowrap}.sth small{font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:600}
.dt>summary{cursor:pointer;list-style:none}.dt>summary::-webkit-details-marker{display:none}.dt>summary h2{display:inline;margin:0}.dt>summary h2:before{content:"▸ ";color:#9aa4b2;font-size:12px}.dt[open]>summary h2:before{content:"▾ "}.dt[open]>summary{margin-bottom:12px}
.tb{width:100%;border-collapse:collapse;font-size:13.5px}.tb th{text-align:left;font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:600;padding:6px 10px;border-bottom:1px solid var(--line)}.tb td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:top}.tb tr:last-child td{border-bottom:0}
.bgd{margin-top:4px}.bgd summary{cursor:pointer;color:#2563eb;font-weight:600;font-size:13.5px}.bgd[open] summary{margin-bottom:4px}
</style></head><body>
<header class="hero"><div class="in"><div><small>Test report</small><h1>${esc(o.project)}${o.sprint ? ` · ${esc(o.sprint)}` : ''}${o.sampleData ? '<span class="tag">SAMPLE DATA</span>' : ''}</h1><p>${date} · ${run}</p></div>
</div></header>
<main class="in">
<div class="card gr">
<div class="gc"><div class="gl">What is the goal?</div>${goalBlock}</div>
<div class="gc"><div class="gl">Goal progress</div><div class="pct">${o.completion.percent}%</div><div class="meter ${o.completion.percent === 100 ? 'good' : 'blue'}"><i style="width:${o.completion.percent}%"></i></div><div class="gs">${o.completion.done}/${o.completion.total} TCs done${rel && rel.storiesTotal ? `<div class="rl"><div><b>Release:</b> ${rel.released?.length ? esc(rel.released.join(', ')) : '-'}</div><div><b>Not release:</b> ${rel.notReleased.length ? esc(rel.notReleased.join(', ')) : '-'}</div></div>` : ''}</div></div>
<div class="gc"><div class="gl">Ready to release?</div><div class="rel"><div class="vi ${v.key}">${v.icon}</div><div><b>${RELEASE[o.proposal].text}</b><span>${RELEASE[o.proposal].sub}</span></div></div></div>
</div>
<div class="kpis">
<div class="kpi"><div class="lbl">TCs executed</div><div class="val">${executed}/${totalTc}<small>${totalTc ? Math.round((executed / totalTc) * 100) : 0}%</small></div><div class="track"><i style="width:${totalTc ? Math.round((executed / totalTc) * 100) : 0}%"></i></div></div>
<div class="kpi"><div class="lbl">Pass rate</div><div class="val">${passPct === null ? '–' : passPct + '%'}<small>${sum.Passed}/${executed} TCs executed</small></div><div class="track"><i style="width:${passPct ?? 0}%"></i></div></div>
<div class="kpi"><div class="lbl">Risk by task</div><div class="row">${riskChips}</div></div>
<div class="kpi"><div class="lbl">Open bugs</div><div class="val">${openTotal}</div><div class="row">${bugChips(open)}</div></div>
</div>
<div class="card"><h2>Results of all ${totalTc} TCs</h2>${stacked(sum, totalTc, true)}<div class="sub" style="margin-top:8px">${o.totals?.manual ?? live.reduce((a, s) => a + s.manual, 0)} manual TCs · ${o.totals?.auto ?? live.reduce((a, s) => a + s.auto, 0)} automated TCs</div></div>
${tools}
${groups}
<details class="card dt"><summary><h2>Open bugs <span class="sub">(${allBugs.length})</span></h2></summary>${bugTable}</details>
<details class="card dt" open><summary><h2>Risk <span class="sub">(${riskRows.length})</span></h2></summary>${riskTable}</details>
<p class="foot">Generated by npm run summary · data from TC files, bug files and the latest auto run</p>
</main>
<script>
let k='';const f=()=>{const q=document.getElementById('q').value.toLowerCase();document.querySelectorAll('.grp').forEach(e=>{e.style.display=(!q||e.dataset.n.includes(q))&&(!k||e.dataset.risk==k)?'':'none'})};
document.getElementById('q').addEventListener('input',f);
document.querySelectorAll('#rk button').forEach(b=>b.addEventListener('click',()=>{k=b.dataset.k;document.querySelectorAll('#rk button').forEach(x=>x.classList.toggle('on',x===b));f()}));
document.getElementById('openall').addEventListener('click',()=>document.querySelectorAll('.grp').forEach(e=>{if(e.style.display!=='none')e.querySelectorAll('details').forEach(d=>d.open=true),e.open=true}));
document.getElementById('closeall').addEventListener('click',()=>document.querySelectorAll('details.grp,details.fea,details.sty').forEach(e=>e.open=false));
</script>
</body></html>
`;
}

// Nhiều sprint trong 1 báo cáo (chốt 2/11): đầu trang là số tổng cả đợt (mỗi sheet / bug / mục đếm một lần), bên dưới mỗi sprint một khối đầy đủ như báo cáo 1 sprint
export type MultiOut = {
  project: string; generatedAt: string; sprints: SummaryOut[];
  overall: {
    completion: { done: number; total: number; percent: number };
    totals: { total: number; results: Counts; executed: number; passRate: number | null; auto: number; manual: number; openBySeverity: Record<string, number> };
    release: { released: string[]; notReleased: string[] }; proposal: 'Pass' | 'Condition pass' | 'Failed';
  };
};

export function renderMultiHtml(m: MultiOut): string {
  const pages = m.sprints.map(o => renderHtml(o));
  const css = pages[0].match(/<style>([\s\S]*?)<\/style>/)![1];
  const inner = (h: string) => h.slice(h.indexOf('<main class="in">') + '<main class="in">'.length, h.indexOf('</main>'))
    .replace(/<p class="foot">[\s\S]*?<\/p>/, '').replace(/ id="(q|rk|openall|closeall)"/g, ' data-x="$1"');
  const ov = m.overall;
  const v = VERDICT[ov.proposal];
  const date = m.generatedAt.slice(0, 10).split('-').reverse().join('/');
  const open = Object.values(ov.totals.openBySeverity).reduce((a, b) => a + b, 0);
  const goals = m.sprints.map(o => `<li><b>${esc(o.sprint)}:</b> ${esc((o.goal ?? '-').split('\n').join(' · '))}</li>`).join('');
  const sections = m.sprints.map((o, i) => `<section class="spn"><div class="spt"><small>Sprint</small><h2>${esc(o.sprint)}</h2></div>${inner(pages[i])}</section>`).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="light"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test Report ${esc(m.project)}</title>
<style>${css}
.spn{margin-top:34px;display:flex;flex-direction:column;gap:14px}.spt{display:flex;align-items:baseline;gap:10px;border-bottom:2px solid var(--line);padding-bottom:6px}.spt h2{margin:0;font-size:20px}.spt small{font-size:11.5px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:600}.glist2{margin:0;padding-left:18px;font-size:14px;line-height:1.5}
</style></head><body>
<header class="hero"><div class="in"><div><small>Test report</small><h1>${esc(m.project)} · ${m.sprints.length} sprints</h1><p>${date}</p></div></div></header>
<main class="in">
<div class="card gr">
<div class="gc"><div class="gl">What are the goals?</div><ul class="glist2">${goals}</ul></div>
<div class="gc"><div class="gl">Overall progress</div><div class="pct">${ov.completion.percent}%</div><div class="meter ${ov.completion.percent === 100 ? 'good' : 'blue'}"><i style="width:${ov.completion.percent}%"></i></div><div class="gs">${ov.completion.done}/${ov.completion.total} TCs done<div class="rl"><div><b>Release:</b> ${ov.release.released.length ? esc(ov.release.released.join(', ')) : '-'}</div><div><b>Not release:</b> ${ov.release.notReleased.length ? esc(ov.release.notReleased.join(', ')) : '-'}</div></div></div></div>
<div class="gc"><div class="gl">Ready to release?</div><div class="rel"><div class="vi ${v.key}">${v.icon}</div><div><b>${RELEASE[ov.proposal].text}</b><span>${RELEASE[ov.proposal].sub}</span></div></div></div>
</div>
<div class="kpis">
<div class="kpi"><div class="lbl">TCs executed</div><div class="val">${ov.totals.executed}/${ov.totals.total}</div></div>
<div class="kpi"><div class="lbl">Pass rate</div><div class="val">${ov.totals.passRate === null ? '–' : ov.totals.passRate + '%'}</div></div>
<div class="kpi"><div class="lbl">Open bugs</div><div class="val">${open}</div></div>
</div>
${sections}
<p class="foot">Generated by npm run summary · each sheet, bug and item is counted once in the overall numbers; an item carried over to the next sprint appears in both sprints</p>
</main>
<script>
document.querySelectorAll('.spn').forEach(sec=>{let k='';const $=x=>sec.querySelector('[data-x='+x+']');
const f=()=>{const q=$('q').value.toLowerCase();sec.querySelectorAll('.grp').forEach(e=>{e.style.display=(!q||e.dataset.n.includes(q))&&(!k||e.dataset.risk==k)?'':'none'})};
$('q').addEventListener('input',f);
sec.querySelectorAll('[data-x=rk] button').forEach(b=>b.addEventListener('click',()=>{k=b.dataset.k;sec.querySelectorAll('[data-x=rk] button').forEach(x=>x.classList.toggle('on',x===b));f()}));
$('openall').addEventListener('click',()=>sec.querySelectorAll('.grp').forEach(e=>{if(e.style.display!=='none')e.querySelectorAll('details').forEach(d=>d.open=true),e.open=true}));
$('closeall').addEventListener('click',()=>sec.querySelectorAll('details.grp,details.fea,details.sty').forEach(e=>e.open=false));
});
</script>
</body></html>
`;
}
