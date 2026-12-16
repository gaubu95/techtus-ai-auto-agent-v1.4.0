// Gộp TC đã sửa trên Google Sheet vào TC .md mà KHÔNG đè phần đã viết lại / phân loại của các TC còn lại:
//   npm run tc-merge <dự án> <file .md đọc từ Sheet> <mã TC,mã TC…> [--apply]
// Bước trước: npm run import-sheet <dự án> <link Sheet> <tab> -- --out <file tạm>.md   (đọc Sheet ra file tạm, không đụng TC .md)
//             npm run sync-check <dự án>                                                (cho biết TC nào đổi trên Sheet → danh sách mã)
// Mặc định chỉ XEM (không ghi). --apply: với từng mã, ghi lại các cột gốc của TC (Category … Expected) từ file Sheet vào TC .md;
// giữ nguyên Priority / Auto/Manual / Reason / Auto test Result / Remark. TC mới (chưa có trong .md) thì thêm dòng, các cột phân loại để trống
// (cần phân loại lại). TC bị xoá trên Sheet chỉ được báo, không xoá khỏi .md.
import fs from 'fs';
import path from 'path';
import { tcMdPath, loadProjectConfig } from '../project-config';
import { readTcMd, setTcMdCell } from '../common/tc/tc-md';

const KEEP = new Set(['TC ID', 'Priority', 'Auto/Manual', 'Reason', 'Lý do', 'Auto test Result', 'Remark']);
const args = process.argv.slice(2);
const [name, srcFile, idArg] = args.filter(a => !a.startsWith('--'));
if (!name || !srcFile || !idArg) { console.error('Cách dùng: npm run tc-merge <dự án> <file .md đọc từ Sheet> <mã TC,mã TC…> [--apply]'); process.exit(1); }
process.env.PROJECT = name;
const apply = args.includes('--apply');
const ids = [...new Set(idArg.split(/[,\s]+/).filter(Boolean))];

const fromSheet = readTcMd(path.resolve(srcFile));
if (!fromSheet.length) { console.error(`Không đọc được TC nào từ ${srcFile}`); process.exit(1); }
const sheetName = path.basename(srcFile, '.md');
const target = tcMdPath(sheetName, loadProjectConfig());
if (!fs.existsSync(target)) { console.error(`Không thấy TC .md ${target} — chưa có file để gộp (dùng import-sheet bình thường).`); process.exit(1); }
const current = readTcMd(target);
const cols = Object.keys(fromSheet[0]).filter(c => !KEEP.has(c));
const sheetBy = new Map(fromSheet.map(r => [r['TC ID'], r]));
const curBy = new Map(current.map(r => [r['TC ID'], r]));

let changed = 0;
for (const id of ids) {
  const s = sheetBy.get(id), c = curBy.get(id);
  if (!s && c) { console.log(`⚠️ ${id}: không còn trên Sheet — giữ nguyên trong TC .md (xoá tay nếu đúng là đã xoá)`); continue; }
  if (!s) { console.log(`⚠️ ${id}: không thấy ở cả Sheet lẫn TC .md`); continue; }
  if (!c) {
    console.log(`+ ${id}: TC mới → thêm dòng (cần phân loại Priority / Auto/Manual)`);
    if (apply) {
      const lines = fs.readFileSync(target, 'utf-8').split('\n');
      const head = lines.find(l => l.startsWith('| TC ID'))!.split('|').slice(1, -1).map(h => h.trim());
      const row = `| ${head.map(h => (KEEP.has(h) && h !== 'TC ID' ? '' : (s[h] ?? '')).replace(/\|/g, '\\|')).join(' | ')} |`;
      const last = lines.map((l, i) => (/^\| [A-Za-z]/.test(l) && !l.startsWith('| TC ID') ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
      lines.splice(last + 1, 0, row);
      fs.writeFileSync(target, lines.join('\n'));
    }
    changed++;
    continue;
  }
  const diff = cols.filter(col => (s[col] ?? '').trim() !== (c[col] ?? '').trim());
  if (!diff.length) { console.log(`= ${id}: nội dung gốc giống TC .md, không cần gộp`); continue; }
  console.log(`~ ${id}: đổi cột ${diff.join(', ')}`);
  if (apply) for (const col of diff) setTcMdCell(target, id, col, s[col] ?? '');
  changed++;
}
console.log(apply ? `\n✓ Đã gộp ${changed} TC vào ${path.relative(process.cwd(), target)} (giữ nguyên phân loại và kết quả).` : `\nChỉ xem, chưa ghi. Thêm --apply để gộp ${changed} TC.`);
