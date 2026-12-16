// Kiểm Google Sheet TC sau khi ghi kết quả: ô tester của từng Round có đủ 2 dòng (試験者 + 試験日) trong cùng 1 ô không (chỉ ĐỌC):
//   npm run sheet-check <dự án> [<màn>]
// Đọc Sheet bằng phiên Google của tester (npm run google login), link Sheet Full lấy từ knowledge/project.md. Thấy lỗi thì mã 1.
// Bắt các lỗi hay gặp khi AI ghi hộ: thiếu nhãn 試験者, thiếu dòng 試験日, ngày bị ghi xuống ô dưới, Round có kết quả mà ô tester trống,
// Round do Auto ghi còn TC chưa có kết quả (TC không chạy phải là Not Test, không để trống).
import { loadProjectConfig, pickProject, tcSheets } from '../project-config';
import { getSheetLink } from '../common/tc/sheet-link';
import { parseSheetLink, readSheetTab } from '../common/google/sheet-read';
import { checkRoundHeaders } from '../common/tc/round-header';
import { colIndex } from '../common/tc/sheet-tc';

(async () => {
  const { args } = pickProject(process.argv.slice(2));
  const only = args.find(a => !a.startsWith('-'));
  let project;
  try { project = loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
  const link = getSheetLink('function');
  if (!link) { console.error(`❌ Chưa có link Google Sheet Full của dự án (knowledge/project.md, dòng "- Google Sheet TC — function: <link>").`); process.exit(1); }
  const sheets = tcSheets(project).filter(s => !only || s.screen === only);
  if (only && !sheets.length) { console.error(`❌ Dự án không có màn "${only}"`); process.exit(1); }

  let bad = 0;
  for (const s of sheets) {
    const r = await readSheetTab(parseSheetLink(link), s.sheet);
    if (!r.ok) { console.error(`❌ ${s.sheet}: ${r.message}`); process.exit(1); }
    const { rounds, issues } = checkRoundHeaders(r.values, project.tcFirstRow, project.columnMap.id ? colIndex(project.columnMap.id) : undefined);
    bad += issues.length;
    console.log(`${s.sheet}: ${rounds} Round · ${issues.length ? `${issues.length} chỗ cần sửa` : 'ô tester đúng'}`);
    issues.forEach(i => console.log(`  ${i.round} · ô ${i.cell}: ${i.problem}`));
  }
  if (bad) console.log('\nMở Sheet, sửa ô tester thành 1 ô 2 dòng: "試験者: <tên tester>" xuống dòng "試験日: <ngày>", rồi chạy lại lệnh này.');
  process.exit(bad ? 1 : 0);
})();
