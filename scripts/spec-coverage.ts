// Yêu cầu nào trong spec chưa thấy TC nào nhắc tới (chỉ đọc, không ghi gì):
//   npm run spec-coverage <dự án> [<màn>] [-- --strict]
// Mỗi dòng gạch đầu dòng trong spec (knowledge/spec/*.md, hoặc file khai ở config.json → spec của màn) là 1 yêu cầu. Từ mỗi yêu cầu lấy các "mốc":
// câu trong dấu nháy kép (thông báo lỗi…), tên trong [ngoặc vuông] (nút, ô nhập), chữ in đậm, đường dẫn {Domain}/…. Mỗi mốc được tìm trong chữ của mọi TC
// (Objective, Pre-Condition, Test Data, Steps, Expected): thấy hết = đủ; thấy một phần = liệt kê mốc chưa thấy; không thấy mốc nào = chưa thấy TC.
// Yêu cầu không có mốc nào thì không so được, chỉ đếm. So chữ nên chỉ để gợi ý cho bước rà TC ("Spec có, TC thiếu"): người xem quyết có thiếu TC thật không.
// --strict: còn yêu cầu thiếu mốc thì mã 1.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, specFilesOf, tcMdPath, tcSheets } from '../project-config';
import { readTcMd, type TcRow } from '../common/tc/tc-md';

export type Requirement = { section: string; text: string; anchors: string[] };

const clean = (s: string) => s.replace(/[​-‍﻿]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

/** Mốc của 1 yêu cầu: "…", “…”, [ … ], **…**, {Domain}/… */
export function anchorsOf(line: string): string[] {
  const found = [
    ...[...line.matchAll(/"([^"]{3,})"|“([^”]{3,})”/g)].map(m => m[1] ?? m[2]),
    ...[...line.matchAll(/\[([^\]]{2,})\]/g)].map(m => m[1]),
    ...[...line.matchAll(/\*\*([^*]{2,})\*\*/g)].map(m => m[1]),
    ...[...line.matchAll(/\{Domain\}(\/[\w\-/]+)/g)].map(m => m[1]),
  ].map(clean).filter(a => a && !/\b[xyn]\b/.test(a)); // bỏ mốc là mẫu chữ ("Page X of Y") vì TC luôn ghi số thật
  return [...new Set(found)];
}

/** Các yêu cầu (gạch đầu dòng hoặc đánh số) của 1 file spec; dòng thụt vào ngay sau thì nối vào yêu cầu trước */
export function readRequirements(file: string): Requirement[] {
  const out: Requirement[] = [];
  let section = path.basename(file);
  for (const raw of fs.readFileSync(file, 'utf-8').split('\n')) {
    const h = raw.match(/^#{1,6}\s+(.*)$/);
    if (h) { section = h[1].trim(); continue; }
    const b = raw.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (b) out.push({ section, text: b[2].trim(), anchors: [] });
    else if (/^\s{2,}\S/.test(raw) && out.length) out[out.length - 1].text += ` ${raw.trim()}`;
  }
  out.forEach(r => (r.anchors = anchorsOf(r.text)));
  return out;
}

/** Mốc của yêu cầu đã thấy / chưa thấy trong chữ của mọi TC */
export function matchAnchors(req: Requirement, rows: TcRow[]): { found: string[]; missing: string[] } {
  const text = clean(rows.map(r => ['Objective', 'Pre-Condition', 'Test Data', 'Test Steps', 'Expected'].map(c => r[c] ?? '').join(' ')).join(' '));
  return { found: req.anchors.filter(a => text.includes(a)), missing: req.anchors.filter(a => !text.includes(a)) };
}

if (require.main === module) {
  const { args } = pickProject(process.argv.slice(2));
  const only = args.find(a => !a.startsWith('-'));
  const strict = process.argv.includes('--strict');
  let project;
  try { project = loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
  const screens = [...new Set(tcSheets(project).map(s => s.screen))].filter(s => !only || s === only);
  if (only && !screens.length) { console.error(`❌ Dự án không có màn "${only}"`); process.exit(1); }
  const specDir = path.join(projectDir(), 'knowledge', 'spec');
  const tcRows = (list: string[]) => tcSheets(project).filter(s => list.includes(s.screen)).flatMap(s => readTcMd(tcMdPath(s.sheet, project)));
  // Màn nào khai spec riêng (config.json → spec) thì so spec đó với TC của màn đó; còn lại, spec chung của dự án so với TC của mọi màn còn lại
  // Spec dùng chung ("_chung": entities, message list…) không so ở đây: không phải yêu cầu riêng của màn nào
  const groups: { label: string; files: string[]; rows: TcRow[] }[] = screens.filter(s => specFilesOf(project, s).length).map(s => ({ label: `Màn ${s}`, files: specFilesOf(project, s).filter(f => f.endsWith('.md')), rows: tcRows([s]) }));
  const shared = screens.filter(s => !specFilesOf(project, s).length);
  const sharedFiles = fs.existsSync(specDir) ? fs.readdirSync(specDir).filter(f => f.endsWith('.md')).map(f => path.join(specDir, f)).filter(f => !groups.some(g => g.files.includes(f))) : [];
  if (shared.length) groups.push({ label: only ? `Màn ${only}` : 'Spec chung của dự án', files: sharedFiles, rows: tcRows(shared) });
  let missingTotal = 0;
  for (const g of groups) {
    if (!g.files.length) { console.log(`${g.label}: chưa có file spec trong knowledge/spec/`); continue; }
    if (!g.rows.length) { console.log(`${g.label}: chưa có TC .md để so`); continue; }
    const reqs = g.files.flatMap(f => (fs.existsSync(f) ? readRequirements(f) : []));
    const withAnchors = reqs.filter(r => r.anchors.length).map(r => ({ r, ...matchAnchors(r, g.rows) }));
    if (!withAnchors.length) { console.log(`${g.label}: spec không có chữ trong dấu nháy hoặc [ngoặc vuông] để so (spec dạng văn xuôi hoặc viết khác ngôn ngữ với TC), lệnh này chưa áp dụng được. Để AI đọc spec như cũ.`); continue; }
    const gaps = withAnchors.filter(x => x.missing.length);
    missingTotal += gaps.length;
    console.log(`${g.label}: ${withAnchors.length - gaps.length}/${withAnchors.length} yêu cầu trong spec đủ mốc trong TC${reqs.length - withAnchors.length ? ` · ${reqs.length - withAnchors.length} yêu cầu không có mốc để so (bỏ qua)` : ''}`);
    gaps.forEach(({ r, found, missing }) => {
      const short = r.text.length > 110 ? `${r.text.slice(0, 110)}…` : r.text;
      console.log(`  ${found.length ? `mới thấy ${found.length}/${r.anchors.length} mốc` : 'chưa thấy TC'} · [${r.section}] ${short}`);
      console.log(`      chưa thấy: ${missing.map(m => `"${m}"`).join(', ')}`);
    });
  }
  if (missingTotal) console.log('\nLệnh này chỉ so chữ, chưa chắc TC thiếu. Xem từng dòng, thiếu thật thì đưa vào bảng "TC cần sửa" (spec có, TC thiếu).');
  process.exit(strict && missingTotal ? 1 : 0);
}
