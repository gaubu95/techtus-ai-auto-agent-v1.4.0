// Che mật khẩu / token trong file chữ Playwright ghi vào report/raw/ khi TC fail (error-context.md chụp cả ô mật khẩu đang có chữ).
// Giá trị lấy từ projects/<dự án>/.env và .env.<môi trường>; thay bằng *** ngay khi lượt chạy xong. Không đụng ảnh, trace.zip.
import fs from 'fs';
import path from 'path';
import { secretsOf } from './secret-scan';

/** Số file đã che. Lỗi đọc / ghi 1 file thì bỏ qua file đó (không làm hỏng lượt chạy) */
export function maskRawSecrets(projectDir: string): number {
  const raw = path.join(projectDir, 'report', 'raw');
  if (!fs.existsSync(raw)) return 0;
  const envFiles = fs.readdirSync(projectDir).filter(f => /^\.env(\.[\w-]+)?$/.test(f) && !f.endsWith('.example'));
  const values = [...new Set(envFiles.flatMap(f => secretsOf('', path.join(projectDir, f))).filter(s => s.level === 'mật khẩu / token').map(s => s.value))]
    .sort((a, b) => b.length - a.length);
  if (!values.length) return 0;
  let masked = 0;
  for (const rel of fs.readdirSync(raw, { recursive: true }) as string[]) {
    if (!/\.(md|txt|json|log)$/i.test(rel)) continue;
    const file = path.join(raw, rel);
    try {
      const text = fs.readFileSync(file, 'utf-8');
      const out = values.reduce((t, v) => t.split(v).join('***'), text);
      if (out !== text) { fs.writeFileSync(file, out); masked++; }
    } catch { /* bỏ qua file này */ }
  }
  return masked;
}
