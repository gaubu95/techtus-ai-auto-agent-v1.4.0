// TC Failed của lượt chạy gần nhất: lỗi đã biết (đã có bug, đang chờ dev) hay lỗi mới / hồi quy (chỉ đọc, không ghi gì):
//   npm run known-bugs <dự án> [-- --ci]
// Thoát mã 0. Thêm --ci: có TC Failed "mới" hoặc "hồi quy?" thì mã 1 (dùng khi chạy Smoke / Regression sau mỗi lần deploy,
// để lỗi cũ đã có bug không làm đỏ cả lượt, còn lỗi mới thì vẫn báo).
import { loadProjectConfig, pickProject } from '../project-config';
import { classifyFailures, summaryLines } from '../common/tc/known-bugs';

pickProject(process.argv.slice(2));
try { loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
const { runAt, items } = classifyFailures();
if (!runAt) { console.log('Chưa có lượt chạy nào (report/results.json). Chạy npm test trước.'); process.exit(0); }
console.log(`Lượt chạy ${runAt.slice(0, 16).replace('T', ' ')} · ${items.length} TC Failed`);
summaryLines(items).forEach(l => console.log(l));
const bad = items.filter(i => i.kind === 'new' || i.kind === 'regression');
if (!items.length) console.log('  Không có TC Failed.');
else if (!bad.length) console.log('  Mọi TC Failed đều là lỗi đã biết hoặc đã có file bug.');
process.exit(process.argv.includes('--ci') && bad.length ? 1 : 0);
