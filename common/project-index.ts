// Bản đồ cấu trúc của 1 dự án: projects/<dự án>/index.md (feedback buổi sharing 22/10: AI đọc 1 file này để biết màn, element, file nằm ở đâu,
// không phải liệt kê / mở thử nhiều thư mục).
// Chỉ đọc file trên máy, không đọc .env, không vào web. Nội dung không có giờ sinh nên sinh lại mà cấu trúc không đổi thì file giữ nguyên (không thành thay đổi git).
// Gọi từ: npm run index <dự án>, cuối npm run export-tc / import-sheet (TC .md mới), cuối npm run elements build, cuối npm run check-script (script mới), đầu npm test.
import fs from 'fs';
import path from 'path';
import { projectDir, projectEnvs, SHARED_SPEC_KEY, specFilesFor, specPatternsOf, tcSheets, type ProjectConfig } from '../project-config';
import { readTcMd } from './tc/tc-md';
import { TC_ID_IN_TEST_TITLE } from './tc/tc-id';

const exists = (p: string) => fs.existsSync(p);
const read = (p: string) => fs.readFileSync(p, 'utf-8');
const listFiles = (dir: string, ext: string): string[] =>
  exists(dir) ? (fs.readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith(ext)).map(f => path.join(dir, f)).sort() : [];
const code = (s: string) => `\`${s}\``;
const cell = (s: string) => s.replace(/\|/g, '\\|');

/** Tên đã import từ _auto/locators/* và _auto/pages/* trong 1 file .ts: { 'locators/member-list': ['MemberList'], 'pages/members': ['openMembers', …] } */
function autoImports(file: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const m of read(file).matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]((?:[^'"]*\/_auto|\.\.?)\/(locators|pages)\/[^'"]+)['"]/g)) {
    const key = `${m[3]}/${path.basename(m[2]).replace(/\.ts$/, '')}`;
    out.set(key, [...(out.get(key) ?? []), ...m[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)]);
  }
  return out;
}

/** Tên code và tên hiển thị (chữ trên màn, lấy từ chú thích build-elements ghi trên từng dòng: `/** <mã> <khu vực> — <tên hiển thị> / <mô tả> *\/`) của 1 file locator */
export function locatorEntries(text: string): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  let label = '';
  for (const line of text.split('\n')) {
    const c = line.match(/^\s*\/\*\*\s.*?\s—\s(.*?)(?:\s\/\s.*)?\s*\*\/\s*$/);
    if (c) { label = c[1].trim(); continue; }
    const k = line.match(/^\s{2}(\w+): \(page/);
    if (k) { out.push({ key: k[1], label }); label = ''; }
  }
  return out;
}

/** Nội dung index.md của dự án `name` (không ghi file) */
export function buildIndex(name: string): string {
  const dir = projectDir(name);
  const config: ProjectConfig = JSON.parse(read(path.join(dir, 'config.json')));
  if (!config.tcSheet) throw new Error(`projects/${name}/config.json chưa khai tcSheet (sheet TC theo màn)`);
  const rel = (p: string) => path.relative(dir, p).split(path.sep).join('/');
  const screens = [...new Set(tcSheets(config).map(s => s.screen))];
  const sub = (base: string, screen: string) => path.join(dir, base, screen);
  // Spec khai cho 1 màn: mỗi mẫu → tối đa 3 file; nhiều hơn thì ghi mẫu kèm số file; không khớp file nào thì ghi "(chưa có file)"
  const specDir = path.join(dir, 'knowledge', 'spec');
  const specCell = (patterns: string[]) => patterns.map(p => {
    const files = specFilesFor([p], specDir);
    if (!files.length) return `${code(`knowledge/spec/${p}`)} (chưa có file)`;
    return files.length <= 3 ? files.map(f => code(rel(f))).join('<br>') : `${code(`knowledge/spec/${p}`)} (${files.length} file)`;
  }).join('<br>');

  // Màn nào dùng file locator / action nào (đọc import trong file test)
  const usedBy = new Map<string, Set<string>>();
  const specsOf = new Map<string, string[]>();
  for (const screen of screens) {
    const specs = listFiles(sub('tests', screen), '.spec.ts').filter(f => screen || path.dirname(f) === path.join(dir, 'tests'));
    specsOf.set(screen, specs);
    for (const f of specs) for (const key of autoImports(f).keys()) usedBy.set(key, (usedBy.get(key) ?? new Set()).add(screen || '(chung)'));
  }

  const L: string[] = [
    `# Bản đồ dự án ${name}`,
    '',
    `> Sinh tự động bằng \`npm run index ${name}\` (tự chạy lại sau \`npm run export-tc\` / \`import-sheet\`, \`elements build\`, \`check-script\` và đầu mỗi lượt \`npm test\`). Không sửa tay.`,
    '> AI: đọc file này trước khi tìm file của dự án, rồi chỉ mở đúng file cần sửa. Đường dẫn tính từ thư mục `projects/' + name + '/`.',
    `> Nghi file cũ hoặc bị xung đột git: chạy lại \`npm run index ${name}\`, không sửa tay để gộp. Màn nào đang ở bước nào: \`npm run status ${name}\`.`,
    '',
  ];
  // Cấu trúc thư mục cũ (trước khi có _auto/): kho nằm chỗ khác nên bảng dưới sẽ báo thiếu — cảnh báo để AI không chụp lại web từ đầu
  if (!exists(path.join(dir, '_auto')) && ['elements', 'locators', 'pages', 'project.md'].some(n => exists(path.join(dir, n))))
    L.push(`> ⚠️ Dự án còn cấu trúc thư mục cũ (\`elements/\`, \`locators/\`, \`pages/\` ở cấp trên cùng): kho element có sẵn nhưng bảng dưới không thấy. Chuyển trước: \`npm run migrate-layout ${name}\`, rồi chạy lại \`npm run index ${name}\`.`, '');
  L.push(
    '## Màn',
    '',
    '| Màn | TC .md | Rà TC / kế hoạch | Script (TC có script) | Data test | Spec |',
    '|---|---|---|---|---|---|',
  );
  for (const screen of screens) {
    const sheets = tcSheets(config).filter(s => s.screen === screen).map(s => s.sheet);
    const tcFiles = sheets.map(s => path.join(sub('testcases', screen), `${s.replace(/[\\/:*?"<>|]/g, '_')}.md`));
    const tc = tcFiles.map(f => {
      if (!exists(f)) return `${code(rel(f))} (chưa xuất)`;
      const rows = readTcMd(f);
      return `${code(rel(f))} (${rows.length} TC, AUTO ${rows.filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? '')).length})`;
    });
    const plans = ['tc-review.md', 'plan.md', 'script-map.md'].map(f => path.join(sub('plans', screen), f)).filter(exists).map(f => code(rel(f)));
    const specs = specsOf.get(screen)!.map(f => {
      const ids = [...read(f).matchAll(TC_ID_IN_TEST_TITLE)].map(m => m[1]);
      return `${code(rel(f))} (${ids.length})`;
    });
    const data = listFiles(sub('testdata', screen), '.json').filter(f => screen || path.dirname(f) === path.join(dir, 'testdata')).map(f => code(rel(f)));
    L.push(`| ${cell(screen || '(chung)')} | ${tc.join('<br>')} | ${plans.join('<br>') || '—'} | ${specs.join('<br>') || '—'} | ${data.join('<br>') || '—'} | ${specCell(specPatternsOf(config, screen)) || '—'} |`);
  }

  // Thư mục màn có file nhưng chưa khai trong tcSheet: không có dòng ở bảng trên, nêu ra để AI không bỏ sót
  const known = new Set(screens.filter(Boolean));
  const orphan = ['testcases', 'plans', 'testdata', 'tests'].flatMap(base => {
    const d = path.join(dir, base);
    return exists(d) ? fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && !known.has(e.name)).map(e => e.name).sort().map(n => code(`${base}/${n}/`)) : [];
  });
  if (orphan.length) L.push('', `Thư mục màn chưa khai trong \`tcSheet\` của config.json: ${orphan.join(', ')}`);

  // Kho element: mỗi file locator sinh từ 1 file kho
  const locatorFiles = listFiles(path.join(dir, '_auto', 'locators'), '.ts');
  const pageFiles = listFiles(path.join(dir, '_auto', 'pages'), '.ts');
  const pageImports = new Map(pageFiles.map(f => [path.basename(f, '.ts'), autoImports(f)]));
  const autoFiles = ['elements.config.ts', 'verify-report.md'].map(f => path.join(dir, '_auto', f)).filter(exists);
  L.push('', '## Kho element', '', 'Sửa locator ở file kho `.md` rồi chạy `npm run elements build`; file `.ts` sinh lại, không sửa tay.' +
    (autoFiles.length ? ` Khai màn + trạng thái cần chụp / kết quả kiểm chứng locator: ${autoFiles.map(f => code(rel(f))).join(', ')}.` : ''), '',
    '| Mã page (gọi trong test) | File kho | File locator | Element | Màn dùng (test gọi thẳng) | Action dùng |', '|---|---|---|---|---|---|');
  const keyLines: string[] = [];
  for (const f of locatorFiles) {
    const base = path.basename(f, '.ts');
    const text = read(f);
    const obj = text.match(/export const (\w+)\s*=/)?.[1] ?? base;
    const entries = locatorEntries(text);
    const src = path.join(dir, '_auto', 'elements', `${base}.md`);
    const screensUsing = [...(usedBy.get(`locators/${base}`) ?? [])].sort();
    const actions = [...pageImports].filter(([, imp]) => imp.has(`locators/${base}`)).map(([p]) => `pages/${p}`).sort();
    L.push(`| ${code(obj)} | ${exists(src) ? code(rel(src)) : '(không thấy file kho)'} | ${code(rel(f))} | ${entries.length} | ${screensUsing.map(cell).join(', ') || '—'} | ${actions.join(', ') || '—'} |`);
    keyLines.push(`- ${code(obj)}: ${entries.map(e => (e.label ? `${e.key}「${e.label}」` : e.key)).join(', ')}`);
  }
  if (!locatorFiles.length) L.push('| (chưa có kho element) | | | | | |');
  if (keyLines.length) L.push('', 'Element theo page: `tên code「chữ trên màn」`. So chữ trong TC với chữ trong 「」 để biết element đã có trong kho chưa và nằm ở file nào:', '', ...keyLines);

  // Action của dự án
  L.push('', '## Action của dự án (`_auto/pages/`)', '');
  if (pageFiles.length) {
    L.push('| File | Hàm | Màn dùng |', '|---|---|---|');
    for (const f of pageFiles) {
      const fns = [...read(f).matchAll(/^export (?:async )?function (\w+)/gm)].map(m => m[1]);
      const screensUsing = [...(usedBy.get(`pages/${path.basename(f, '.ts')}`) ?? [])].sort();
      const note = path.basename(f) === 'sweep.ts' ? 'lưới an toàn: npm test tự gọi sau lượt chạy' : '—';
      L.push(`| ${code(rel(f))} | ${fns.join(', ') || '—'} | ${screensUsing.map(cell).join(', ') || note} |`);
    }
  } else L.push('Chưa có.');
  L.push('', 'Action dùng chung mọi dự án: `common/utils/` (danh mục: `docs/onboarding/02-danh-muc-action.md`).');

  // Tài liệu dự án và chỗ ghi ra khi chạy
  // Spec clone từ repo tài liệu của BA có thể hàng trăm trang: thư mục con của knowledge/spec/ chỉ ghi số file
  const specSubdirs = exists(specDir) ? fs.readdirSync(specDir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort() : [];
  const knowledge = [
    ...listFiles(path.join(dir, 'knowledge'), '.md').filter(f => !specSubdirs.some(s => f.startsWith(path.join(specDir, s) + path.sep))).map(f => code(rel(f))),
    ...specSubdirs.map(s => `${code(`knowledge/spec/${s}/`)} (${listFiles(path.join(specDir, s), '').filter(f => fs.statSync(f).isFile()).length} file)`),
  ];
  const sharedSpec = specCell(specPatternsOf(config, SHARED_SPEC_KEY));
  const bugDirs = screens.map(s => ({ s, n: listFiles(sub('bugs', s), '.md').length })).filter(x => x.n);
  const checklists = listFiles(path.join(dir, 'release'), '.md').map(f => code(rel(f)));
  const envs = projectEnvs(config);
  L.push('', '## Khác', '',
    `- Knowledge (đặc thù app, spec): ${knowledge.join(', ') || 'chưa có'}`,
    ...(sharedSpec ? [`- Spec dùng chung nhiều màn (\`spec._chung\` trong config.json, chỉ tra đúng mục cần): ${sharedSpec.replace(/<br>/g, ', ')}`] : []),
    `- Checklist Smoke / Regression: ${checklists.join(', ') || 'chưa có'}`,
    `- Cấu hình dự án: ${code('config.json')}; tài khoản: ${code('.env')} (không đọc vào file này)`,
    ...(envs.length ? [`- Môi trường: ${envs.map((e, i) => code(e) + (i ? '' : ' (mặc định)')).join(', ')}; môi trường có file ${code('.env.<môi trường>')} thì tài khoản trong file đó đè lên ${code('.env')}`] : []),
    `- Bug: ${bugDirs.map(x => `${code(x.s ? `bugs/${x.s}/` : 'bugs/')} (${x.n} file)`).join(', ') || 'chưa có'}`,
    `- Kết quả chạy: ${code('report/')} (máy sinh, không commit)`,
    '');
  return L.join('\n');
}

/** Ghi projects/<dự án>/index.md khi nội dung đổi. Trả về đường dẫn và có ghi hay không */
export function writeIndex(name: string): { file: string; changed: boolean } {
  const file = path.join(projectDir(name), 'index.md');
  const text = buildIndex(name);
  const changed = !exists(file) || read(file) !== text;
  if (changed) fs.writeFileSync(file, text);
  return { file, changed };
}
