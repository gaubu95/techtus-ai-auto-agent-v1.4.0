// Kiểm checklist Smoke / Regression còn khớp file TC không (Trace không tự cập nhật khi TC đổi).
//   npm run checklist-check <dự án> <file checklist>            so với mốc đã xác nhận: liệt kê dòng cần rà (TC đổi nội dung / AUTO↔MANUAL / mất)
//   npm run checklist-check <dự án> <file checklist> accept   tester đã rà xong (hoặc checklist mới duyệt) → ghi mốc mới
// Chạy test (npm test / smoke-result) cũng tự in cảnh báo này nếu đã có mốc; không có mốc thì nhắc chạy accept.
import path from 'path';
import fs from 'fs';
import { readSmoke } from '../common/tc/smoke-file';
import { hasTrace } from '../common/tc/checklist-trace';
import { checkTraceLock, saveTraceLock, printTraceIssues, lockPathOf } from '../common/tc/trace-lock';

const [project, fileArg] = process.argv.slice(2).filter(a => a !== 'accept');
if (!project || !fileArg) { console.error('Cách dùng: npm run checklist-check <dự án> <file checklist> [accept]'); process.exit(1); }
process.env.PROJECT = project;
const file = path.resolve(fileArg);
if (!fs.existsSync(file)) { console.error(`❌ Không thấy file: ${file}`); process.exit(1); }
const rows = readSmoke(file);
if (!hasTrace(rows)) { console.error('❌ File chưa có cột / bảng Trace đủ mọi dòng — không kiểm được.'); process.exit(1); }

if (process.argv.includes('accept') || process.argv.includes('--accept')) {
  console.log(`✓ Đã ghi mốc ${path.relative(process.cwd(), lockPathOf(file))} (${saveTraceLock(file, rows)} TC). Lần sau TC đổi sẽ được báo.`);
} else {
  const issues = checkTraceLock(file, rows);
  if (!issues) { console.log('Chưa có mốc: checklist chưa từng được xác nhận. Rà xong thì chạy lại với accept.'); process.exit(0); }
  if (!issues.length) console.log('✓ Checklist còn khớp file TC (không TC nào đổi từ lần xác nhận trước).');
  else {
    console.log(`Có ${issues.length} chỗ cần rà:`);
    printTraceIssues(issues, console.log);
    console.log('\nSửa checklist (hoặc nhờ AI/MCP dựng lại phần đổi) rồi chạy lại với accept để ghi mốc mới.');
    process.exit(2);
  }
}
