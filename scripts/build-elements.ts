// Sinh module locator từ kho element: npm run elements build [<dự án>]
// projects/<dự án>/_auto/elements/<màn>.md  →  projects/<dự án>/_auto/locators/<màn>.ts  (export const <MÃ PAGE> = { editNameInput: (page) => …, … } — tên lấy từ cột "Tên code")
// Element "phụ thuộc dữ liệu (mẫu: <giá trị>)" → hàm nhận thêm `value`, thay giá trị mẫu trong locator.
// Không sửa tay file sinh ra — sửa kho rồi chạy lại lệnh này.
import fs from 'fs';
import path from 'path';
import { projectDir } from '../project-config';
import { AUTO_ID } from '../common/framework/tools/stable-ids';
import { writeIndex } from '../common/project-index';

const project = process.argv[2] ?? process.env.PROJECT;
if (!project) throw new Error('Thiếu tên dự án');
const srcDir = path.join(projectDir(project), '_auto', 'elements');
const outDir = path.join(projectDir(project), '_auto', 'locators');
fs.mkdirSync(outDir, { recursive: true });

const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
const locatorOf = (c: string) => c.match(/`(page\.[^`]+)`/)?.[1] ?? null;
// Locator theo mã cố định (id / data-testid …): có mã ổn định thì bắt bằng mã; không có mã hoặc mã không ổn định (tự sinh) thì dùng các loại locator khác như bình thường (rules/locators.md)
const idBased = (loc: string) => /getByTestId\(|locator\(\s*(['"`])\s*#|\[\s*(id|data-testid|data-test|data-cy)\s*[~|^$*]?=/.test(loc);
/** Giá trị id trong locator dạng #id / [id="…"] (null nếu không phải id) — dùng kiểm id tự sinh */
const idValue = (loc: string) => loc.match(/locator\(\s*(['"`])\s*#([^'"`\s.:\[>+~,]+)/)?.[2] ?? loc.match(/\[\s*id\s*=\s*['"]([^'"]+)['"]/)?.[1] ?? null;
const locatorsOf = (c: string) => [...c.matchAll(/`(page\.[^`]+)`/g)].map(m => m[1]);
const idWithoutFallback: string[] = [];

// Trùng giữa các màn (feedback Leader): mã page phải khác nhau giữa các file; cùng locator ở ≥ 2 page (không phải common) → nhắc xem có nên chuyển vào common.md
const pageCodeFile = new Map<string, string>();
const locatorSeen = new Map<string, { file: string; code: string }>();
const duplicateWarnings: string[] = [];

for (const f of fs.readdirSync(srcDir).filter(f => f.endsWith('.md') && !f.startsWith('_'))) {
  const lines = fs.readFileSync(path.join(srcDir, f), 'utf-8').split('\n');
  const pageCode = cells(lines.find(l => /^\|\s*Mã page\s*\|/.test(l))!)[1];
  const other = pageCodeFile.get(pageCode);
  if (other) throw new Error(`Mã page "${pageCode}" trùng giữa ${other} và ${f} — mỗi file element phải có mã page riêng (mã element bắt đầu bằng mã page, trùng sẽ lẫn giữa các màn)`);
  pageCodeFile.set(pageCode, f);
  const seenCodes = new Set<string>();
  const seenKeys = new Map<string, string>();
  const start = lines.findIndex(l => /^\|\s*Mã\s*\|\s*Khu vực\s*\|/.test(l));
  const out = [
    `// SINH TỰ ĐỘNG từ projects/${project}/_auto/elements/${f} — không sửa tay (npm run elements build).`,
    "import type { Page } from '@playwright/test';",
    '',
    `export const ${pageCode} = {`,
  ];
  let n = 0;
  for (const l of lines.slice(start + 2)) {
    if (!l.trim().startsWith('|')) break;
    const [code, area, jp, vi, , main, fallbackCell, , , note, name] = cells(l);
    const mainLoc = locatorOf(main);
    let loc = mainLoc;
    if (mainLoc && !/đã bỏ/.test(note) && idBased(mainLoc)) {
      const id = idValue(mainLoc);
      if (id && AUTO_ID.test(id)) throw new Error(`${f} ${code}: id "${id}" trông như id tự sinh (đổi sau mỗi lần build) — không dùng làm locator chính; dùng locator khác (getByRole / getByLabel / getByText …) theo rules/locators.md`);
      // Một element có thể có nhiều locator dự phòng: ghi cạnh nhau trong cột "Locator dự phòng", nối bằng .or() — mã còn thì dùng mã, mã đổi / mất thì tìm bằng các locator còn lại
      const fbs = locatorsOf(fallbackCell);
      if (!fbs.length) idWithoutFallback.push(`${f} ${code}`);
      else loc = fbs.reduce((acc, fb) => `${acc}.or(${fb})`, mainLoc);
    }
    if (!loc || /đã bỏ/.test(note)) continue;
    // Tên dùng trong test = cột "Tên code" (vd editNameInput); mã TG-xx giữ trong chú thích
    const key = name?.replace(/`/g, '');
    if (!key || !/^[a-z][A-Za-z0-9]*$/.test(key)) throw new Error(`${f} ${code}: thiếu / sai cột "Tên code" (camelCase, vd editNameInput)`);
    if (seenCodes.has(code)) throw new Error(`${f}: mã element "${code}" xuất hiện 2 lần — mã phải duy nhất trong file`);
    seenCodes.add(code);
    if (seenKeys.has(key)) throw new Error(`${f}: Tên code "${key}" trùng giữa ${seenKeys.get(key)} và ${code} — đặt tên khác (test gọi ${pageCode}.${key})`);
    seenKeys.set(key, code);
    if (pageCode !== 'Common' && !/\(riêng màn\)/.test(note)) { // Ghi chú có "(riêng màn)" = cùng locator nhưng thuộc UI riêng của màn (vd popup riêng) → không cảnh báo
      const first = locatorSeen.get(loc);
      if (first && first.file !== f) duplicateWarnings.push(`${first.file} ${first.code} và ${f} ${code} dùng chung 1 locator → nếu đã verify trên cả 2 màn thì chuyển vào common.md (rules/elements.md)`);
      else if (!first) locatorSeen.set(loc, { file: f, code });
    }
    const sample = note.match(/phụ thuộc dữ liệu \(mẫu: ([^)]+)\)/)?.[1];
    out.push(`  /** ${code} ${area} — ${jp} / ${vi}${sample ? ' (phụ thuộc dữ liệu)' : ''} */`);
    if (sample) {
      // '… <mẫu> …'  →  `… ${value} …`
      const expr = loc.replace(/'([^']*)'/g, (m, s: string) => (s.includes(sample) ? '`' + s.split(sample).join('${value}') + '`' : m));
      out.push(`  ${key}: (page: Page, value: string) => ${expr},`);
    } else out.push(`  ${key}: (page: Page) => ${loc},`);
    n++;
  }
  out.push('};', '');
  const dest = path.join(outDir, f.replace(/\.md$/, '.ts'));
  fs.writeFileSync(dest, out.join('\n'));
  console.log(`${dest}  (${n} element)`);
}
// Gọn: mỗi loại 1 dòng tóm tắt (đủ chi tiết ở rules/elements.md và rules/locators.md), không liệt kê từng element
if (duplicateWarnings.length) console.log(`\n⚠️  ${duplicateWarnings.length} element có cùng locator ở ≥ 2 màn (vd. ${duplicateWarnings[0].split(' dùng chung')[0]}) → chuyển vào common.md, hoặc ghi "(riêng màn)" ở Ghi chú nếu thuộc UI riêng — rules/elements.md.`);
if (idWithoutFallback.length) console.log(`\nℹ️  ${idWithoutFallback.length} element dùng id / data-testid làm locator chính mà chưa có dự phòng (vd. ${idWithoutFallback[0]}) — nên thêm 1 locator khác — rules/locators.md.`);
// Bản đồ dự án (index.md) liệt kê kho element → sinh lại cùng lúc để không lệch với file locator vừa ghi
try {
  if (writeIndex(project).changed) console.log(`\nĐã cập nhật projects/${project}/index.md`);
} catch (e) { console.log(`\n⚠️  Chưa cập nhật được projects/${project}/index.md: ${(e as Error).message}`); }
