// Sinh bản đồ cấu trúc projects/<dự án>/index.md (màn, kho element, action, file nằm ở đâu) — chỉ đọc file trên máy:
//   npm run index <dự án>      (không ghi tên dự án → sinh cho mọi dự án)
// Tự chạy lại sau `npm run export-tc` / `import-sheet`, `elements build`, `check-script` và đầu `npm test`, nên thường không phải gõ tay.
import path from 'path';
import { listProjects, pickProject } from '../project-config';
import { writeIndex } from '../common/project-index';

const { explicit, args } = pickProject(process.argv.slice(2));
const unknown = args.filter(a => !a.startsWith('-'));
if (unknown.length) {
  console.error(`❌ Không có dự án "${unknown.join(' ')}" (cần thư mục projects/<tên>/ có config.json). Dự án có: ${listProjects().join(', ') || 'chưa có'}`);
  process.exit(1);
}
// Không ghi tên dự án → mọi dự án (kể cả khi .env gốc có PROJECT mặc định: sinh thêm dự án khác không hại gì, lại khớp README)
const names = explicit ? [process.env.PROJECT!] : listProjects();
let failed = false;
for (const name of names) {
  try {
    const { file, changed } = writeIndex(name);
    console.log(`${changed ? '✅ Đã ghi' : '✔ Không đổi'}: ${path.relative(process.cwd(), file)}`);
  } catch (e) {
    failed = true;
    console.error(`❌ ${name}: ${(e as Error).message}`);
  }
}
process.exit(failed ? 1 : 0);
