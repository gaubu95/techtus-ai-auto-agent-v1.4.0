// Quét giá trị bí mật (từ projects/<dự án>/.env) trong file sắp vào git — dùng cho cảnh báo của login-check (bước ⓪) và fill-result (bước ⑨) — không có lệnh riêng.
// Chỉ trả về ĐƯỜNG DẪN + TÊN biến, không bao giờ trả giá trị. Đọc cả bên trong .xlsx / .docx / .pptx (kể cả chuỗi ẩn không hiện ở ô nào).
// Giới hạn: tài khoản ngắn (< 8 ký tự, không có @) bị bỏ qua vì trùng chữ thường gặp (vd "admin"); không quét lịch sử git; không đọc ảnh / file nhị phân khác.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import JSZip from 'jszip';

export type SecretTarget = { name: string; value: string; level: 'mật khẩu / token' | 'tài khoản'; project: string };
export type SecretHit = { file: string; name: string; level: string; project: string };

const SECRET_NAME = /pass|pwd|secret|token|key/i;
const ACCOUNT_NAME = /user|mail|account|login|auth/i;
const ZIPPED = /\.(xlsx|xlsm|docx|pptx)$/i;
const SKIP = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|mp4|webm)$/i;
const MAX_BYTES = 30 * 1024 * 1024;

/** Thư mục gốc của git (nơi `git ls-files` trả đường dẫn tương đối) */
export const gitTop = (cwd: string) => execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();

const unescapeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function parseEnv(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of fs.readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

/** Các giá trị đủ dài / đúng dạng trong .env của 1 dự án để đem đi so */
export function secretsOf(project: string, envFile: string): SecretTarget[] {
  if (!fs.existsSync(envFile)) return [];
  const out: SecretTarget[] = [];
  for (const [name, value] of Object.entries(parseEnv(envFile))) {
    if (!value) continue;
    if (SECRET_NAME.test(name) && value.length >= 4) out.push({ name, value, level: 'mật khẩu / token', project });
    else if (ACCOUNT_NAME.test(name) && (value.includes('@') || value.length >= 8)) out.push({ name, value, level: 'tài khoản', project });
  }
  return out;
}

/** Đọc nội dung dạng chữ của file / blob; null = không đọc được (ảnh, nhị phân) */
export async function textOf(name: string, buf: Buffer): Promise<string | null> {
  if (SKIP.test(name) || buf.length > MAX_BYTES) return null;
  if (ZIPPED.test(name)) {
    const zip = await JSZip.loadAsync(buf);
    const parts: string[] = [];
    for (const n of Object.keys(zip.files)) if (/\.(xml|rels|txt|json)$/i.test(n)) parts.push(unescapeXml(await zip.file(n)!.async('string')));
    return parts.join('\n');
  }
  return buf.includes(0) ? null : buf.toString('utf-8');
}

export async function scanBuffers(items: { name: string; read: () => Buffer }[], targets: SecretTarget[]): Promise<{ hits: SecretHit[]; skipped: number }> {
  const hits: SecretHit[] = [];
  let skipped = 0;
  for (const it of items) {
    let text: string | null;
    try {
      text = await textOf(it.name, it.read());
    } catch {
      text = null;
    }
    if (text === null) {
      skipped++;
      continue;
    }
    for (const t of targets) if (text.includes(t.value)) hits.push({ file: it.name, name: t.name, level: t.level, project: t.project });
  }
  return { hits, skipped };
}

/** File của 1 thư mục dự án sẽ vào git: đã theo dõi + chưa theo dõi, trừ file .gitignore */
export function projectFiles(dir: string): string[] {
  const top = gitTop(dir);
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', dir], { cwd: top, maxBuffer: 64 * 1024 * 1024 }).toString().split('\0').filter(Boolean);
  return [...new Set(listed)].map(f => path.join(top, f)).filter(f => fs.existsSync(f) && fs.statSync(f).isFile());
}

/** Mục nằm ở thư mục gốc dự án mà khung chuẩn không có (vd file Excel / CSV / spec để lung tung) — nơi bí mật hay lọt vào */
/** File / thư mục chuẩn ở thư mục gốc dự án (khung của new-project + file máy sinh như index.md). Dùng chung cho login-check và new-project */
export const STANDARD_TOP = new Set(['.env', '.env.example', '.auth', 'config.json', 'index.md', 'knowledge', 'testcases', '_auto', 'plans', 'testdata', 'tests', 'bugs', 'release', 'report', 'results', 'test-results', '_explore', '.DS_Store']);
/** `.env.<môi trường>` (tài khoản của môi trường khác) và mẫu `.env.<môi trường>.example` sinh bởi new-project khi dự án nhiều môi trường: đúng chỗ, không phải file lạ (.gitignore: `.env.*` bị bỏ qua, `.env.*.example` được commit) */
const ENV_FILE = /^\.env\.[A-Za-z0-9_-]+(\.example)?$/;
export function strayTopLevel(dir: string): string[] {
  return fs.readdirSync(dir).filter(n => !STANDARD_TOP.has(n) && !ENV_FILE.test(n));
}

/** Quét mọi file của 1 dự án (sẽ vào git) với .env của chính dự án đó; đường dẫn trả về tương đối so với thư mục đang chạy */
export async function scanProject(project: string, dir: string): Promise<{ hits: SecretHit[]; files: number }> {
  const targets = secretsOf(project, path.join(dir, '.env'));
  if (!targets.length) return { hits: [], files: 0 };
  const files = projectFiles(dir);
  const { hits } = await scanBuffers(files.map(f => ({ name: path.relative(process.cwd(), f), read: () => fs.readFileSync(f) })), targets);
  return { hits, files: files.length };
}
