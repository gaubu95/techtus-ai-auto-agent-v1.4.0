// Dựng file Regression (.md) từ file delta đã duyệt (regression-sprint-N.json, schema regression-delta/1 của MCP regression-test-suite).
//   npx tsx scripts/regression-md.ts <delta.json> [-o <out.md>]
// Chỉ hỗ trợ mode "init" (sprint đầu, chưa có Regression N-1). Sprint sau (append) cần regression_tool.py ≥ 1.1 của MCP — script dừng, không đoán.
// Bảng đúng cột của template team: ID · Functions/ Screen · Category · Priority · Main case · Result on STG env Sprint N · Tester · Note
// ID = TCs-<n> liên tục trong sheet; khoá RK-<NNNN> chỉ ghi ở bảng Trace (ID | Key | Smoke | TC). Kết quả để trống (smoke-result.ts điền).
// File này KHÔNG có khối meta ẩn của regression_tool.py, nên không dùng làm "Regression N-1" cho tool đó — dựng lại từ JSON khi có bản 1.1.
import fs from 'fs';
import path from 'path';

type Item = { action: string; sheet: string; function: string; category: string; priority: string; main_case: string; trace?: { smoke?: string[]; tc?: string[] } };
type Delta = {
  schema: string; project: { name: string }; sprint: { number: number; release_date: string; env: string }; mode: string;
  cover?: { changed_by?: string; created_by?: string }; testers?: string[];
  sheets: { key: string; title: string; role: string }[]; items: Item[]; assumptions?: string[]; questions?: string[];
};

const PRIORITIES = ['High', 'Medium', 'Low'];
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
const row = (cs: string[]) => `| ${cs.map(cell).join(' | ')} |`;
const dmy = (iso: string) => iso.split('-').reverse().join('/');

function build(d: Delta): string {
  if (d.schema !== 'regression-delta/1') throw new Error(`Schema không hỗ trợ: ${d.schema}`);
  if (d.mode !== 'init') throw new Error('Chỉ hỗ trợ mode "init" (sprint đầu). Sprint sau cần regression_tool.py ≥ 1.1 của MCP (xem docs/mcp-skills-dump.md).');
  const bad = d.items.filter(i => i.action !== 'add');
  if (bad.length) throw new Error(`Mode init chỉ nhận action "add"; gặp: ${[...new Set(bad.map(i => i.action))].join(', ')}`);
  const n = d.sprint.number;
  const resultHead = `Result on STG env Sprint ${n}`;
  const out: string[] = [];
  out.push(`# Regression Test — ${d.project.name} (Sprint ${n})`, '');
  out.push(`**Release ${d.sprint.env}**: ${dmy(d.sprint.release_date)}  `);
  out.push(`**Tester**: ${(d.testers ?? []).join(', ') || '-'}  `);
  out.push(`**Created by**: ${d.cover?.created_by ?? '-'} · **Changed by**: ${d.cover?.changed_by ?? '-'}`, '');

  const bySheet = d.sheets.map(s => ({ s, items: d.items.filter(i => i.sheet === s.key) }));
  const orphan = d.items.filter(i => !d.sheets.some(s => s.key === i.sheet));
  if (orphan.length) throw new Error(`Item trỏ tới sheet không khai báo: ${orphan.map(i => i.sheet).join(', ')}`);
  const dup = new Set<string>();
  for (const { s, items } of bySheet) for (const i of items) {
    if (!PRIORITIES.includes(i.priority)) throw new Error(`Priority "${i.priority}" ngoài ${PRIORITIES.join(' / ')}`);
    if (i.main_case.length > 100 || (i.main_case.match(/->/g) ?? []).length > 3) throw new Error(`Main case quá dài / quá 3 bước: ${i.main_case}`);
    const k = `${s.key}|${i.function}|${i.category}|${i.main_case}`.toLowerCase().replace(/\s+/g, ' ');
    if (dup.has(k)) throw new Error(`Trùng workflow trong sheet ${s.title}: ${i.main_case}`);
    dup.add(k);
  }

  out.push('## Summary', '', '| Sheet | Active | +Add | ~Update | -Deprecate | High / Medium / Low |', '|---|---|---|---|---|---|');
  for (const { s, items } of bySheet) {
    const c = (p: string) => items.filter(i => i.priority === p).length;
    out.push(row([`${s.title} (mới)`, String(items.length), String(items.length), '0', '0', `${c('High')} / ${c('Medium')} / ${c('Low')}`]));
  }
  out.push('', '## Record of change', '', '| Sprint | Version | Date | Sheet | Change | By |', '|---|---|---|---|---|---|');
  for (const { s, items } of bySheet) out.push(row([`Sprint ${n}`, '1.0', dmy(d.sprint.release_date), s.title, `Create ${s.title}: +${items.length} add`, d.cover?.changed_by ?? '-']));

  let key = 0;
  for (const { s, items } of bySheet) {
    out.push('', `## ${s.title}`, '', `| ID | Functions/ Screen | Category | Priority | Main case | ${resultHead} | Tester | Note |`, '|----|----|----|----|----|----|----|----|');
    items.forEach((i, k) => out.push(row([`TCs-${k + 1}`, i.function, i.category, i.priority, i.main_case, '', '', ''])));
    out.push('', `### Trace — ${s.title}`, '', '| ID | Key | Smoke | TC |', '|----|----|----|----|');
    items.forEach((i, k) => out.push(row([`TCs-${k + 1}`, `RK-${String(++key).padStart(4, '0')}`, (i.trace?.smoke ?? []).join(', ') || '-', (i.trace?.tc ?? []).join(', ') || '-'])));
  }
  if (d.assumptions?.length) out.push('', '## Assumptions', '', ...d.assumptions.map(a => `- ${a}`));
  if (d.questions?.length) out.push('', '## Questions', '', ...d.questions.map(q => `- ${q}`));
  return out.join('\n') + '\n';
}

const args = process.argv.slice(2);
const oi = args.indexOf('-o');
const inFile = args.filter((_, i) => oi < 0 || (i !== oi && i !== oi + 1))[0];
if (!inFile) { console.error('Cách dùng: npx tsx scripts/regression-md.ts <regression-sprint-N.json> [-o <out.md>]'); process.exit(1); }
const outFile = oi >= 0 ? args[oi + 1] : inFile.replace(/\.json$/, '.md');
try {
  const d: Delta = JSON.parse(fs.readFileSync(inFile, 'utf-8'));
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, build(d));
  console.log(`Đã dựng ${outFile} (${d.items.length} dòng, ${d.sheets.length} sheet, Sprint ${d.sprint.number})`);
} catch (e) { console.error((e as Error).message); process.exit(1); }
