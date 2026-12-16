// Kiểm Google Sheet (TC Full / Smoke / Regression) có đổi so với lần cuối tester xác nhận file trên máy đã khớp Sheet không. Chỉ ĐỌC Sheet.
//   npm run sync-check <dự án>          liệt kê bộ / TC / dòng đã thêm, sửa, xoá trên Sheet từ lần xác nhận trước
//   npm run sync-check <dự án> accept   tester đã cập nhật file trên máy theo Sheet → ghi mốc mới
// Cần đăng nhập Google một lần: npm run google login. Link Sheet của từng bộ lấy từ knowledge/project.md; tab smoke / regression từ config.json → checklist.tabs.
import { syncCheck, snapshotPath } from '../common/tc/sheet-sync';
import path from 'path';

(async () => {
  const args = process.argv.slice(2);
  const project = args.find(a => a !== 'accept' && !a.startsWith('--'));
  if (!project) throw new Error('Cách dùng: npm run sync-check <dự án> [accept]');
  process.env.PROJECT = project;
  const accept = args.includes('accept') || args.includes('--accept');
  const { diffs, problems } = await syncCheck({ accept });
  const list = (ids: string[]) => (ids.length > 10 ? `${ids.slice(0, 10).join(', ')} … (+${ids.length - 10})` : ids.join(', '));
  let stale = 0;
  for (const d of diffs) {
    if (d.baseline) { console.log(`ℹ️ ${d.label}: chưa có mốc (đọc được trên Sheet)`); continue; }
    const n = d.added.length + d.removed.length + d.changed.length;
    if (!n) { console.log(`✓ ${d.label}: Sheet không đổi từ lần xác nhận trước`); continue; }
    stale++;
    console.log(`⚠️ ${d.label}: Sheet đã đổi`);
    if (d.changed.length) console.log(`   sửa: ${list(d.changed)}`);
    if (d.added.length) console.log(`   thêm: ${list(d.added)}`);
    if (d.removed.length) console.log(`   xoá: ${list(d.removed)}`);
  }
  for (const p of problems) console.log(`✗ ${p}`);
  if (accept) { console.log(`\n✓ Đã ghi mốc ${path.relative(process.cwd(), snapshotPath())}.`); return; }
  if (diffs.some(d => d.baseline)) console.log('\nChưa có mốc: nếu file trên máy đang khớp Sheet thì chạy lại với accept để bắt đầu theo dõi.');
  if (stale) {
    console.log('\nViệc cần làm:');
    console.log(' • TC Full: sửa tay các TC trên liệt kê vào file TC .md (không import lại --force nếu đã sửa .md); chưa sửa .md thì: npm run import-sheet <dự án> <link Sheet> <tên tab> -- --force');
    console.log(' • Smoke / Regression: cập nhật file trong release/ theo Sheet, rồi npm run checklist-check <dự án> <file> accept');
    console.log(' • Xong thì: npm run sync-check <dự án> accept');
    process.exit(2);
  }
  if (problems.length) process.exit(1);
})().catch(e => { console.error(`❌ ${(e as Error).message}`); process.exit(1); });
