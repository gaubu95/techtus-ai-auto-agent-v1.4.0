// Câu lỗi tự viết trong script của dự án (throw new Error, mô tả expectEach…) hiện nguyên văn ở mục Error của báo cáo và dải đỏ trên ảnh lỗi,
// nên quy ước viết tiếng Anh (rules/report-evidence.md). Hàm này tìm các dòng còn tiếng Việt để run-tc nhắc trước khi chạy (chỉ nhắc, không chặn).
import fs from 'fs';
import path from 'path';

const VIET = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const CALL = /\b(throw new Error|expectEach|new MarkedError|pendingTC)\s*\(/;
const SKIP_DIRS = new Set(['node_modules', 'report', 'results', 'test-results', 'snapshots', 'locators', '.auth']);

export function vietnameseErrorLines(projectDir: string): { file: string; line: number }[] {
  const hits: { file: string; line: number }[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name)); continue; }
      if (!e.name.endsWith('.ts')) continue;
      const file = path.join(dir, e.name);
      fs.readFileSync(file, 'utf-8').split('\n').forEach((l, i) => {
        const t = l.trim();
        if (t.startsWith('//') || t.startsWith('*')) return;
        if (CALL.test(l) && VIET.test(l)) hits.push({ file: path.relative(process.cwd(), file), line: i + 1 });
      });
    }
  };
  if (fs.existsSync(projectDir)) walk(projectDir);
  return hits;
}
