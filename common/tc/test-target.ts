// `<màn>` / thư mục / file test người dùng gõ sau tên dự án (npm test <dự án> <màn>) → cách khớp ĐÚNG đường dẫn đó.
// Playwright dùng tham số như regex trên đường dẫn đầy đủ của file test: `items` khớp cả `projects/my-items/tests/...` (tên dự án có chữ "items")
// → chạy nhầm mọi test của dự án. Ở đây đổi thành đường dẫn tuyệt đối (đã escape) khi nó là thư mục / file có thật trong tests/.
import fs from 'fs';
import path from 'path';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Đường dẫn tuyệt đối của `target` nếu nó là file / thư mục có thật NẰM TRONG tests/ (thử tính từ tests/, rồi từ thư mục đang chạy); không thì undefined */
export function existingTestPath(testsDir: string, target: string): string | undefined {
  const root = path.resolve(testsDir);
  for (const abs of [path.resolve(root, target), path.resolve(target)]) {
    if ((abs === root || abs.startsWith(root + path.sep)) && fs.existsSync(abs)) return abs;
  }
  return undefined;
}

/** Tham số đưa cho Playwright: đường dẫn tuyệt đối (thư mục kết thúc bằng dấu `/`, file kết thúc `$`); không phải đường dẫn thật (từ khoá…) → giữ nguyên */
export function resolveTestTarget(testsDir: string, target: string): string {
  const abs = existingTestPath(testsDir, target);
  if (!abs) return target;
  return fs.statSync(abs).isDirectory() ? `${escapeRegex(abs)}${escapeRegex(path.sep)}` : `${escapeRegex(abs)}$`;
}

/** File test `rel` (đường dẫn từ tests/) có nằm trong phạm vi `target` không. Không có target → mọi file. Target là đường dẫn thật → đúng thư mục / file đó; không thì khớp chữ trong đường dẫn TỪ tests/ (không tính tên dự án) */
export function inTestScope(testsDir: string, rel: string, target?: string): boolean {
  const scope = target?.replace(/\/+$/, '');
  if (!scope) return true;
  const abs = existingTestPath(testsDir, scope);
  const file = path.resolve(testsDir, rel);
  if (abs) return file === abs || file.startsWith(abs + path.sep);
  return rel.includes(scope);
}
