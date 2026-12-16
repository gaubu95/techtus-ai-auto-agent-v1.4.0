// Link Google Sheet của từng bộ test, lưu trong projects/<dự án>/knowledge/project.md mục "Liên kết", mỗi bộ một dòng:
//   - Google Sheet TC — function: https://docs.google.com/spreadsheets/d/…   (bộ Full)
//   - Google Sheet TC — smoke: https://…
//   - Google Sheet TC — regression: https://…
import fs from 'fs';
import path from 'path';
import { projectDir } from '../../project-config';

export type SheetKind = 'function' | 'smoke' | 'regression';
export const SHEET_URL = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+/;
const projectMd = () => path.join(projectDir(), 'knowledge', 'project.md');
const lineRe = (kind: SheetKind) => new RegExp(`^- Google Sheet TC\\s*[—–-]\\s*${kind}\\s*:\\s*(\\S*)\\s*$`, 'im');

/** Link đang ghi trong nội dung project.md (chưa kiểm là link Google Sheet) */
export function readSheetLink(text: string, kind: SheetKind): string {
  return text.match(lineRe(kind))?.[1] ?? '';
}

/** Nội dung project.md sau khi ghi link (thay dòng cũ của bộ đó, chưa có thì thêm sau dòng "Google Sheet TC" cuối cùng / cuối file) */
export function withSheetLink(text: string, kind: SheetKind, url: string): string {
  const line = `- Google Sheet TC — ${kind}: ${url}`;
  if (lineRe(kind).test(text)) return text.replace(lineRe(kind), () => line);
  const lines = text.split('\n');
  const last = lines.map((l, i) => (l.startsWith('- Google Sheet TC') ? i : -1)).filter(i => i >= 0).pop();
  if (last === undefined) return `${text.replace(/\n*$/, '\n')}${line}\n`;
  lines.splice(last + 1, 0, line);
  return lines.join('\n');
}

/** Link Sheet của bộ test (undefined = chưa khai) */
export function getSheetLink(kind: SheetKind): string | undefined {
  const f = projectMd();
  if (!fs.existsSync(f)) return undefined;
  const url = readSheetLink(fs.readFileSync(f, 'utf-8'), kind);
  return url && SHEET_URL.test(url) ? url : undefined;
}

/** Ghi link vào project.md */
export function setSheetLink(kind: SheetKind, url: string) {
  const f = projectMd();
  fs.writeFileSync(f, withSheetLink(fs.existsSync(f) ? fs.readFileSync(f, 'utf-8') : '', kind, url));
}
