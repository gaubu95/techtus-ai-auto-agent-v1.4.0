// Phạm vi test của 1 sprint (chốt 30/10): projects/<dự án>/knowledge/sprints/<tên>.md, mỗi sprint 1 file. Báo cáo (report-summary), đọc kết quả Sheet (sheet-results)
// và skill sprint-scope dùng chung file này. Định dạng và quy tắc: rules/report-grouping.md mục "File phạm vi sprint".
//   Sprint: Sprint 9 (21/10/2026 – 03/11/2026)
//   Goal: <nguyên văn>            (ý tiếp theo: gạch đầu dòng ngay dưới)
//   Phạm vi test:
//   <tên nhóm, vd. End user site>:
//   - <mục của goal> | <sheet A>, <sheet B> [| không release] [| <mã ticket>]   (mã ticket: ô thứ 4, hoặc lấy từ tên mục: #1025, [DIP-15])
//   Ngoài phạm vi test (chỉ dev):
//   - <mục chỉ dev>
import fs from 'fs';
import path from 'path';
import { sprintEnd, sprintStart, ymdNum, type Ymd } from './dates';

export type ScopeItem = { group: string; name: string; sheets: string[]; release: boolean; ticket?: string };
export type SprintScope = { file: string; sprint: string; goal: string | null; items: ScopeItem[]; devOnly: { group: string; name: string }[] };

/** Cột / ô "không release" của 1 mục (Hạnh 30/10: story bị quyết định không release trong sprint thì không tính risk, tiến độ N/A) */
export const notRelease = (v?: string) => /^(no|n|không|khong)\b/i.test((v ?? '').trim());

export const sprintDir = (projectDir: string) => path.join(projectDir, 'knowledge', 'sprints');

/** So tên sprint không phân biệt hoa thường, bỏ dấu, bỏ phần ngày trong ngoặc */
export const sprintKey = (s: string) => s.replace(/\(.*\)/, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Tên file từ tên sprint: "Sprint 9 (21/10 – 03/11)" → sprint-9 */
export const sprintSlug = (label: string) => label.replace(/\(.*\)/, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Sprint của báo cáo: `--sprint=<chữ tester nói>` thắng (nhận cả `--sprint 5`, npm-args đổi cờ của npm thành dạng tách rời); không có thì lấy dòng "Sprint: …" ở report-groups.md */
export function resolveSprint(projectDir: string, argv: string[] = process.argv): { sprint: string | null; label: string | null } {
  const at = argv.indexOf('--sprint');
  const arg = (argv.find(a => a.startsWith('--sprint='))?.slice('--sprint='.length) ?? (at >= 0 ? argv[at + 1] : undefined))?.trim();
  let sprint: string | null = arg || null;
  if (!sprint) {
    const f = path.join(projectDir, 'knowledge', 'report-groups.md');
    const m = fs.existsSync(f) ? fs.readFileSync(f, 'utf-8').match(/^Sprint:\s*(.+)$/im) : null;
    sprint = m ? m[1].trim() : null;
  }
  return { sprint, label: sprint ? (/^sprint\b/i.test(sprint) ? sprint : `Sprint ${sprint}`) : null };
}

/** Đọc nội dung 1 file sprint (không kiểm tên sprint) */
export function parseSprintFile(text: string, file: string): SprintScope {
  const lines = text.split(/\r?\n/);
  const sprint = lines.find(l => /^Sprint:/i.test(l))?.replace(/^Sprint:\s*/i, '').trim() ?? '';
  const goal: string[] = [];
  const items: ScopeItem[] = [];
  const devOnly: SprintScope['devOnly'] = [];
  let mode: 'goal' | 'scope' | 'dev' | null = null;
  let group = '';
  for (const l of lines) {
    if (/^Goal:/i.test(l)) { mode = 'goal'; const t = l.replace(/^Goal:\s*/i, '').trim(); if (t) goal.push(t); continue; }
    if (/^Phạm vi test\b/i.test(l)) { mode = 'scope'; group = ''; continue; }
    if (/^Ngoài phạm vi test\b/i.test(l)) { mode = 'dev'; group = ''; continue; }
    if (/^Sprint:/i.test(l)) { mode = null; continue; }
    const b = l.match(/^\s*[-*]\s+(.+)$/)?.[1].trim();
    if (!b) {
      // Dòng tiêu đề nhóm (vd. "End user site:") trong mục phạm vi / chỉ dev
      const h = l.match(/^\s*([^-*|\s][^|]*?)\s*:\s*$/)?.[1];
      if (h && (mode === 'scope' || mode === 'dev')) group = h.trim();
      continue;
    }
    if (mode === 'goal') goal.push(b);
    else if (mode === 'dev') devOnly.push({ group, name: b });
    else if (mode === 'scope') {
      const [n, sheets = '', flag = '', tk = ''] = b.split('|').map(x => x.trim());
      const ticket = tk || n.match(/(?:^|\s)(#\d+)/)?.[1] || n.match(/\[([A-Za-z]+-\d+)\]/)?.[1] || undefined;
      items.push({ group, name: n, sheets: sheets.split(/[,;]/).map(x => x.trim()).filter(Boolean), release: !notRelease(flag), ...(ticket ? { ticket } : {}) });
    }
  }
  return { file, sprint, goal: goal.length ? goal.join('\n') : null, items, devOnly };
}

/** File sprint khớp tên sprint (so bằng sprintKey); không có thư mục / file khớp → null */
export function readSprintScope(projectDir: string, label: string | null): SprintScope | null {
  const d = sprintDir(projectDir);
  if (!label || !fs.existsSync(d)) return null;
  for (const f of fs.readdirSync(d).filter(x => x.endsWith('.md')).sort()) {
    const scope = parseSprintFile(fs.readFileSync(path.join(d, f), 'utf-8'), path.join('knowledge', 'sprints', f));
    if (scope.sprint && sprintKey(scope.sprint) === sprintKey(label)) return scope;
  }
  return null;
}

/** Nội dung file sprint từ dữ liệu đã duyệt (mục cùng nhóm nằm liền nhau theo thứ tự xuất hiện) */
export function renderSprintFile(s: { sprint: string; goal?: string[]; scope: { group?: string; name: string; sheets: string[]; release?: boolean; ticket?: string }[]; devOnly?: { group?: string; name: string }[] }): string {
  const out: string[] = [`Sprint: ${s.sprint}`];
  const goal = (s.goal ?? []).filter(Boolean);
  out.push(`Goal: ${goal[0] ?? ''}`.trimEnd());
  goal.slice(1).forEach(g => out.push(`- ${g}`));
  const section = (title: string, rows: { group?: string; line: string }[]) => {
    out.push('', title);
    let cur: string | undefined;
    for (const r of rows) {
      const g = r.group?.trim() || '';
      // Mục không nhóm đứng sau mục có nhóm thì cần tiêu đề riêng, nếu không lúc đọc lại sẽ bị gộp vào nhóm trước
      if (g !== (cur ?? '')) { if (g) out.push(`${g}:`); else if (cur) out.push('Khác:'); cur = g; }
      out.push(`- ${r.line}`);
    }
  };
  section('Phạm vi test:', s.scope.map(i => ({ group: i.group, line: [i.name, i.sheets.join(', '), ...(i.release === false || i.ticket ? [i.release === false ? 'không release' : ''] : []), ...(i.ticket ? [i.ticket] : [])].join(' | ') })));
  if (s.devOnly?.length) section('Ngoài phạm vi test (chỉ dev):', s.devOnly.map(i => ({ group: i.group, line: i.name })));
  return out.join('\n') + '\n';
}

/** `--sprint` có thể là 1 hoặc nhiều sprint: `--sprint=8,9`, `--sprint="8 và 9"`, `--sprint "Sprint 8 & Sprint 9"` (dấu phẩy, &, +, "và", "and" tách các sprint) */
export function resolveSprints(projectDir: string, argv: string[] = process.argv): { labels: string[] } {
  const at = argv.indexOf('--sprint');
  const arg = (argv.find(a => a.startsWith('--sprint='))?.slice('--sprint='.length) ?? (at >= 0 ? argv[at + 1] : undefined))?.trim();
  if (!arg) { const one = resolveSprint(projectDir, argv).label; return { labels: one ? [one] : [] }; }
  const parts = arg.split(/\s*[,&+;]\s*|\s+(?:và|and)\s+/i).map(x => x.trim()).filter(Boolean);
  return { labels: parts.map(p => (/^sprint\b/i.test(p) ? p : `Sprint ${p}`)) };
}

export type SprintInfo = { label: string; file: string; start: Ymd | null; end: Ymd | null };

/** Các sprint đã có file phạm vi, theo ngày bắt đầu (không có ngày thì xếp cuối theo tên) */
export function listSprints(projectDir: string): SprintInfo[] {
  const d = sprintDir(projectDir);
  if (!fs.existsSync(d)) return [];
  const list = fs.readdirSync(d).filter(x => x.endsWith('.md')).sort().map(f => {
    const sc = parseSprintFile(fs.readFileSync(path.join(d, f), 'utf-8'), path.join('knowledge', 'sprints', f));
    return { label: sc.sprint, file: sc.file, start: sprintStart(sc.sprint)?.date ?? null, end: sprintEnd(sc.sprint)?.date ?? null };
  }).filter(x => x.label);
  return list.sort((a, b) => (a.start ? ymdNum(a.start) : Infinity) - (b.start ? ymdNum(b.start) : Infinity));
}

/** Sprint hiện tại = sprint có ngày hôm nay nằm giữa ngày bắt đầu và kết thúc; không có thì null */
export function currentSprint(list: SprintInfo[], today: Date = new Date()): SprintInfo | null {
  const t = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  return list.find(s => s.start && s.end && ymdNum(s.start) <= t && t <= ymdNum(s.end)) ?? null;
}
