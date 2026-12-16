// Chuyển dự án tạo theo cấu trúc cũ sang cấu trúc mới: npm run migrate-layout <dự án> [-- --apply]
//   Phần máy lo vào _auto/ (elements, locators, pages, snapshots, elements.config.ts, verify-report.md);
//   phần ngữ cảnh vào knowledge/ (project.md, knowledge.md → site.md, spec/).
//   Không cờ: chỉ xem trước, không đổi gì. --apply: sao lưu vào _backup-layout/<dự án>-<giờ>/ rồi mới chuyển,
//   sửa đường dẫn import trong file .ts của dự án và chữ đường dẫn cũ trong knowledge/ và plans/.
//   Gặp thư mục đích đã có nội dung thì dừng, không ghi đè. Chạy lại khi đã chuyển xong thì không làm gì.
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const name = args.find(a => !a.startsWith('--'));
const apply = args.includes('--apply');
if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
  console.error('Dùng: npm run migrate-layout <dự án> [-- --apply]');
  process.exit(1);
}
const dir = path.join(root, 'projects', name);
if (!fs.existsSync(path.join(dir, 'config.json'))) {
  console.error(`❌ Không thấy projects/${name}/config.json`);
  process.exit(1);
}

const MOVES: [string, string][] = [
  ['elements', '_auto/elements'],
  ['locators', '_auto/locators'],
  ['pages', '_auto/pages'],
  ['snapshots', '_auto/snapshots'],
  ['elements.config.ts', '_auto/elements.config.ts'],
  ['verify-report.md', '_auto/verify-report.md'],
  ['project.md', 'knowledge/project.md'],
  ['knowledge.md', 'knowledge/site.md'],
  ['spec', 'knowledge/spec'],
];
// Không quét nội dung, không sao lưu: sinh lại được, hoặc chứa bí mật không liên quan tới việc chuyển
const SKIP = new Set(['node_modules', 'report', 'results', 'test-results', 'snapshots', '.auth']);

const exists = (p: string) => fs.existsSync(p);
const isEmptyDir = (p: string) => fs.statSync(p).isDirectory() && fs.readdirSync(p).length === 0;
const posix = (p: string) => p.split(path.sep).join('/');
const fromDir = (p: string) => posix(path.relative(dir, p));

/** Đường dẫn tuyệt đối cũ → mới (đường dẫn không nằm trong phần bị chuyển thì giữ nguyên) */
function newPath(abs: string): string {
  const r = fromDir(abs);
  if (r.startsWith('..')) return abs;
  for (const [from, to] of MOVES) {
    if (r === from) return path.join(dir, to);
    if (r.startsWith(from + '/')) return path.join(dir, to, r.slice(from.length + 1));
  }
  return abs;
}

function walk(d: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(path.join(d, e.name), out); }
    else out.push(path.join(d, e.name));
  }
  return out;
}

// 1. Việc cần chuyển và xung đột
const todo = MOVES.filter(([from]) => exists(path.join(dir, from)));
if (!todo.length) {
  console.log(`✅ projects/${name} đã ở cấu trúc mới, không có gì để chuyển.`);
  process.exit(0);
}
const conflicts: string[] = [];
const emptyDest: string[] = [];
for (const [from, to] of todo) {
  const dest = path.join(dir, to);
  if (!exists(dest)) continue;
  if (isEmptyDir(dest)) emptyDest.push(dest);
  else conflicts.push(`${from} → ${to}: ${to} đã có nội dung`);
}

// 2. Nội dung cần sửa, tính trên cây cũ
const importRe = /(\bfrom\s*|\brequire\(\s*|\bimport\(\s*)(['"])(\.{1,2}\/[^'"]*|\.{1,2})\2/g;
const tsEdits: { newFile: string; text: string; count: number }[] = [];
const mdEdits: { newFile: string; text: string }[] = [];
const MD_RULES: [RegExp, string][] = [
  [new RegExp(`projects/${name}/knowledge\\.md`, 'g'), `projects/${name}/knowledge/site.md`],
  [new RegExp(`projects/${name}/project\\.md`, 'g'), `projects/${name}/knowledge/project.md`],
  [new RegExp(`projects/${name}/(elements|locators|pages|snapshots)/`, 'g'), `projects/${name}/_auto/$1/`],
  [new RegExp(`projects/${name}/spec/`, 'g'), `projects/${name}/knowledge/spec/`],
];
for (const oldFile of walk(dir)) {
  const newFile = newPath(oldFile);
  const r = fromDir(oldFile);
  const text = fs.readFileSync(oldFile, 'utf-8');
  if (oldFile.endsWith('.ts')) {
    let count = 0;
    let out = text.replace(importRe, (m, pre: string, q: string, spec: string) => {
      const target = path.resolve(path.dirname(oldFile), spec);
      const targetNew = newPath(target);
      if (targetNew === target && path.dirname(newFile) === path.dirname(oldFile)) return m;
      let s = posix(path.relative(path.dirname(newFile), targetNew));
      if (!s.startsWith('.')) s = './' + s;
      if (s === spec) return m;
      count++;
      return `${pre}${q}${s}${q}`;
    });
    // Dòng đầu file locators sinh tự động ghi đường dẫn kho element
    if (r.startsWith('locators/')) {
      const o2 = out.replace(`projects/${name}/elements/`, `projects/${name}/_auto/elements/`);
      if (o2 !== out) { out = o2; count++; }
    }
    if (out !== text) tsEdits.push({ newFile, text: out, count });
  } else if (oldFile.endsWith('.md') && (r === 'project.md' || r === 'knowledge.md' || r.startsWith('plans/') || r.startsWith('knowledge/'))) {
    let out = text;
    for (const [re, to] of MD_RULES) out = out.replace(re, to);
    if (out !== text) mdEdits.push({ newFile, text: out });
  }
}

// 3. In kế hoạch
const countFiles = (p: string) => (fs.statSync(p).isDirectory() ? `${walk(p).length} file` : '1 file');
console.log(`Dự án ${name}: chuyển sang cấu trúc mới (_auto/ và knowledge/).${apply ? '' : ' Đang xem trước, chưa đổi gì.'}\n`);
console.log('Di chuyển:');
for (const [from, to] of todo) console.log(`  ${from} → ${to}   (${countFiles(path.join(dir, from))})`);
console.log(`\nSửa đường dẫn import: ${tsEdits.length} file .ts`);
tsEdits.slice(0, 12).forEach(e => console.log(`  ${fromDir(e.newFile)}  (${e.count} chỗ)`));
if (tsEdits.length > 12) console.log(`  … và ${tsEdits.length - 12} file nữa`);
console.log(`Sửa chữ đường dẫn cũ trong ghi chú: ${mdEdits.length} file .md`);
if (conflicts.length) {
  console.log('\n❌ Dừng vì xung đột, không ghi đè. Gộp tay hai bên rồi chạy lại:');
  conflicts.forEach(c => console.log(`  - ${c}`));
  process.exit(1);
}
if (!apply) {
  console.log(`\nChuyển thật: npm run migrate-layout ${name} -- --apply\nTrước khi đổi, công cụ sao lưu vào _backup-layout/${name}-<giờ>/ (không chép .env, .auth, report, results, snapshots).`);
  process.exit(0);
}

// 4. Sao lưu rồi chuyển
const d = new Date();
const p2 = (n: number) => String(n).padStart(2, '0');
const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
const backup = path.join(root, '_backup-layout', `${name}-${stamp}`);
fs.cpSync(dir, backup, {
  recursive: true,
  filter: src => {
    const top = fromDir(src).split('/')[0];
    return !(SKIP.has(top) || top === '.env' || top.startsWith('.env.'));
  },
});
emptyDest.forEach(p => fs.rmdirSync(p));
for (const [from, to] of todo) {
  const dest = path.join(dir, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(path.join(dir, from), dest);
}
for (const e of [...tsEdits, ...mdEdits]) fs.writeFileSync(e.newFile, e.text);
console.log(`\n✅ Đã chuyển projects/${name}. Bản sao lưu: ${posix(path.relative(root, backup))}/`);
console.log(`Kiểm tiếp: npm run typecheck · npm run elements build ${name} (sinh lại locator, kết quả nên giống cũ).`);
console.log(`Muốn quay lại: xoá _auto/ và knowledge/ vừa tạo trong projects/${name}/, rồi chép các mục trong bản sao lưu về.`);
