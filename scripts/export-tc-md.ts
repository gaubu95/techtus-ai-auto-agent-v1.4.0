// Xuất file TC manual (Excel) ra file TC .md, mỗi sheet 1 file: npm run export-tc [<dự án>] [-- --force]
// Đọc theo bảng map cột trong projects/<dự án>/config.json. File Excel gốc không bị sửa.
// Kết quả: projects/<dự án>/testcases/<màn>/<tên sheet>.md (màn theo nhóm trong tcSheet) — nguyên văn Excel + Priority / Auto/Manual / Reason (lấy từ cột tag trong Excel nếu columnMap khai priority / autoManual / reason; trống thì điền khi phân loại theo
// rules/auto-tc-selection.md — skill classify-test-case của team) + Auto test Result (điền khi chạy auto).
// File TC .md là nguồn chính cho auto (tester viết lại cụ thể TC sẽ auto) → file đã có thì không ghi đè, trừ khi --force.
// --force: lưu bản cũ vào results/backup/ trước khi ghi, và báo số TC mất phân loại (Priority / Auto/Manual / Reason) / Auto test Result
// mà Excel không có (29/10: tạo lại bằng --force xoá sạch phân loại đã làm mà không báo gì).
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, projectDir, tcMdPath } from '../project-config';
import { readTcMd } from '../common/tc/tc-md';
import { readTCs } from '../common/tc/read-tc';
import { inspectSheet } from '../common/tc/tc-quality';
import { renderTcMd } from '../common/tc/tc-md-render';
import { writeIndex } from '../common/project-index';
import { rejectUnknownFlags } from '../common/cli-flags';

(async () => {
  rejectUnknownFlags(['force']);
  const args = process.argv.slice(2);
  const name = args.find(a => !a.startsWith('--'));
  if (name) process.env.PROJECT = name;
  const project = loadProjectConfig();
  const file = process.env[project.env.tcFile];
  if (!file || !fs.existsSync(file)) throw new Error(`Không tìm thấy file TC: ${project.env.tcFile}=${file ?? '(trống)'} trong projects/${process.env.PROJECT}/.env`);

  const sheets = await readTCs(file, project);
  // Chất lượng đầu vào (bước ①): báo cho tester ngay lúc xuất, không để lộ muộn ở bước phân loại. Mã TC trùng → dừng, không xuất gì.
  const blocking: string[] = [];
  const list = (ids: string[]) => (ids.length > 8 ? `${ids.slice(0, 8).join(', ')} … (+${ids.length - 8} TC)` : ids.join(', '));
  for (const [sheet, tcs] of sheets) {
    const q = inspectSheet(tcs);
    const lines = [
      q.duplicates.length && `❌ mã TC bị trùng: ${q.duplicates.join(', ')}`,
      q.oddIds.length && `⚠️ mã không đúng dạng (vd. TC-29, AD-CP01-001) → file TC .md sẽ bỏ qua dòng này: ${list(q.oddIds)} — nếu là dòng tiêu đề / tên màn thì tăng tcFirstRow trong config.json cho đúng dòng TC đầu tiên`,
      q.empty.objective.length && `⚠️ trống Objective: ${list(q.empty.objective)}`,
      q.empty.steps.length && `⚠️ trống Test Steps: ${list(q.empty.steps)}`,
      q.empty.expected.length && `⚠️ trống Expected: ${list(q.empty.expected)}`,
      q.errorCells.length && `⚠️ ô lỗi công thức (#N/A…): ${list(q.errorCells)}`,
    ].filter(Boolean) as string[];
    console.log(`Kiểm đầu vào "${sheet}": ${tcs.length} TC${lines.length ? '' : ' — không thấy vấn đề'}`);
    lines.forEach(l => console.log(`  ${l}`));
    if (q.duplicates.length) blocking.push(`${sheet}: ${q.duplicates.join(', ')}`);
  }
  if (blocking.length) throw new Error(`Mã TC bị trùng trong file Excel (sửa file Excel rồi xuất lại): ${blocking.join(' | ')}`);

  for (const [sheet, tcs] of sheets) {
    const out = tcMdPath(sheet, project);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    if (fs.existsSync(out) && !args.includes('--force')) {
      console.log(`${out} đã có → không ghi đè (thêm --force để tạo lại từ Excel, mất phần đã sửa)`);
      continue;
    }
    const old = fs.existsSync(out) ? readTcMd(out) : [];
    if (fs.existsSync(out)) {
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, '0');
      const backup = path.join(projectDir(), 'results', 'backup', `${path.basename(out, '.md')} - before ${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.md`);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(out, backup);
      console.log(`Bản cũ: ${path.relative(process.cwd(), backup)}`);
    }
    const md = renderTcMd(sheet, tcs);
    fs.writeFileSync(out, md.join('\n'));
    console.log(`${out}  (${tcs.length} TC)`);
    // Ô bản cũ có chữ mà bản mới trống (Excel không có cột đó) → báo để tester biết đã mất gì, lấy lại từ bản cũ nếu cần
    if (old.length) {
      const fresh = new Map(readTcMd(out).map(r => [r['TC ID'], r]));
      const filled = (v: string | undefined) => !!v && v.trim() !== '' && v.trim() !== '-';
      const lost = (cols: string[]) => old.filter(r => cols.some(c => filled(r[c]) && !filled(fresh.get(r['TC ID'])?.[c]))).map(r => r['TC ID']);
      const tags = lost(['Priority', 'Auto/Manual', 'Reason']);
      const results = lost(['Auto test Result']);
      if (tags.length) console.log(`  ⚠️ ${tags.length} TC mất phân loại Priority / Auto/Manual / Reason (Excel không có): ${list(tags)} → phân loại lại, hoặc chép từ bản cũ`);
      if (results.length) console.log(`  ⚠️ ${results.length} TC mất Auto test Result: ${list(results)}`);
    }
  }
  // TC .md mới → bản đồ dự án có thêm file TC (lỗi ở đây không chặn việc xuất)
  try { if (writeIndex(process.env.PROJECT!).changed) console.log(`Đã cập nhật projects/${process.env.PROJECT}/index.md`); } catch { /* chỉ là tài liệu tra cứu */ }
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
