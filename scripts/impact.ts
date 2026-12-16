// Gợi ý TC cần chạy lại / cần cập nhật khi logic hoặc spec đổi (chỉ đọc TC .md, không ghi gì).
//   npm run impact <dự án> <TC-ID,TC-ID,...>        biết mã TC → gợi ý thêm TC cùng màn có thể bị ảnh hưởng   vd. npm run impact demo-members MB02-001,MB02-002
//                                                    + mục "Màn khác": TC màn khác dùng chung action / API / element (common/tc/impact-cross.ts, verify-bug Bước 2b)
//   npm run impact <dự án> -- --spec "<cụm>; <cụm>"    chỉ biết chỗ spec đổi → tìm TC liên quan theo chữ trong TC  vd. npm run impact demo-members -- --spec "Member name; 100 characters"
// Cụm từ cho --spec phải là chữ có trong TC .md (tiếng Anh / Nhật), không phải tiếng Việt. Chỉ GỢI Ý — tester chốt.
import fs from 'fs';
import path from 'path';
import { projectDir, tcSheets } from '../project-config';
import { readAllTcMd } from '../common/tc/tc-md';
import { IMPACT_KEYWORDS, MIN_SCORE, searchBySpec, suggestImpact } from '../common/tc/impact';
import { collectTestUses, suggestCross } from '../common/tc/impact-cross';

const argv = process.argv.slice(2);
const si = argv.indexOf('--spec');
const specText = si >= 0 ? argv[si + 1] ?? '' : '';
const rest = argv.filter((_, i) => i !== si && i !== si + 1 || si < 0).filter(a => !a.startsWith('--'));
const [name, idArg] = rest;
if (!name || (!idArg && !specText)) {
  console.error('Cách dùng:\n  npm run impact <dự án> <TC-ID,TC-ID,...>\n  npm run impact <dự án> -- --spec "<cụm từ>; <cụm từ>"');
  process.exit(1);
}
process.env.PROJECT = name;

const sheets = readAllTcMd();
if (!sheets.size) {
  console.error(`Không thấy file TC .md trong projects/${name}/testcases/ — xuất TC trước (npm run export-tc ${name}).`);
  process.exit(1);
}
const oneLine = (s: string, n = 110) => s.replace(/<br\s*\/?>/gi, ' ').slice(0, n);

if (specText) {
  const terms = specText.split(/[;,\n]+/).map(s => s.trim()).filter(Boolean);
  let any = false;
  for (const [sheet, rows] of sheets) {
    const hits = searchBySpec(rows, terms);
    console.log(`\n## ${sheet} — tìm theo: ${terms.join(' | ')}`);
    if (!hits.length) { console.log('Không TC nào khớp.'); continue; }
    any = true;
    console.log(`Có ${hits.length} TC liên quan (khớp tên phần tử / mục tiêu / bước trong TC):\n`);
    for (const h of hits) {
      const tag = h.autoManual === 'MANUAL' ? ' [MANUAL]' : '';
      console.log(`- ${h.id} · ${h.score} điểm · ${h.priority || '-'} · ${h.autoManual || '-'}${tag} · ${h.category}`);
      console.log(`    ${oneLine(h.objective)}`);
      console.log(`    khớp: ${h.terms.join(', ')}`);
    }
  }
  if (!any) {
    console.log('\nKhông cụm nào khớp. Các Category có trong TC (dùng làm cụm tìm):');
    for (const [sheet, rows] of sheets) console.log(`  ${sheet}: ${[...new Set(rows.map(r => r['Category']).filter(Boolean))].join(' · ')}`);
  }
  console.log('\nĐây chỉ là gợi ý để biết TC nào cần cập nhật. Auto không sửa TC.');
  process.exit(0);
}

const ids = [...new Set(idArg.split(/[,\s]+/).map(s => s.trim()).filter(Boolean))];
const cfgFile = path.join(projectDir(), 'config.json');
const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf-8')) : {};
const extra: string[] = cfg.impactKeywords ?? [];
const keywords = [...IMPACT_KEYWORDS, ...extra];

const found = [...sheets.entries()].filter(([, rows]) => rows.some(r => ids.includes(r['TC ID'])));
const notFound = ids.filter(id => !found.some(([, rows]) => rows.some(r => r['TC ID'] === id)));
if (notFound.length) console.log(`⚠️ Không thấy trong TC .md: ${notFound.join(', ')}`);
if (!found.length) process.exit(1);

for (const [sheet, rows] of found) {
  const { suggestions, seeds } = suggestImpact(rows, ids, keywords);
  console.log(`\n## ${sheet} — chạy lại: ${seeds.join(', ')}`);
  if (!suggestions.length) {
    console.log(`Không có TC nào đạt ${MIN_SCORE} điểm trở lên → không gợi ý thêm.`);
    continue;
  }
  console.log(`Gợi ý thêm ${suggestions.length} TC (từ ${MIN_SCORE} điểm trở lên):\n`);
  for (const s of suggestions) {
    const tag = s.autoManual === 'MANUAL' ? ' [MANUAL — chỉ nhắc, không chạy tự động]' : '';
    console.log(`- ${s.id} · ${s.score} điểm · ${s.priority || '-'} · ${s.autoManual || '-'}${tag}`);
    console.log(`    ${oneLine(s.objective)}`);
    console.log(`    vì (so với ${s.via}): ${s.reasons.map(r => `${r.text} (+${r.points})`).join('; ')}`);
  }
}
// Màn khác: sửa bug ở màn này có làm hỏng function khác không (verify-bug Bước 2b). Chỉ TC đã có script.
if (cfg.tcSheet) {
  const tests = collectTestUses(projectDir(), [...new Set(tcSheets(cfg).map(s => s.screen))]);
  const { hits, noScript } = suggestCross(tests, ids);
  const objective = (id: string) => [...sheets.values()].flat().find(r => r['TC ID'] === id)?.['Objective'] ?? '';
  console.log(`\n## Màn khác — dùng chung action / API / element với: ${ids.filter(id => !noScript.includes(id)).join(', ') || '(không TC nào có script)'}`);
  if (noScript.length) console.log(`(Không xét được ${noScript.join(', ')}: chưa có script — TC MANUAL hoặc chưa dựng)`);
  if (!hits.length) console.log('Không thấy TC màn khác dùng chung action / API / element (đã bỏ tín hiệu chung của gần cả dự án như menu, đăng nhập).');
  for (const h of hits) {
    console.log(`- ${h.id} · ${h.score} điểm · màn ${h.screen || '(chung)'}`);
    console.log(`    ${oneLine(objective(h.id))}`);
    console.log(`    vì (so với ${h.via}): ${h.reasons.map(r => `${r.text} (+${r.points})`).join('; ')}`);
  }
}
console.log('\nĐây chỉ là gợi ý. Tester chốt danh sách TC cần chạy lại.');
