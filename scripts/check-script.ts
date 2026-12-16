// Script có khớp TC .md không (chỉ đọc, không chạy trình duyệt; chỉ cập nhật bản đồ projects/<dự án>/index.md vì skill build-script chạy lệnh này ngay sau khi viết script):
//   npm run check-script <dự án> [<màn>] [-- --strict]
// Với mỗi TC AUTO: có test tên bắt đầu bằng mã TC không; các bước `N. …` trong test.step có đúng Steps của TC không;
// các dòng `Expected: …` có đúng Expected của TC không. Test không có TC AUTO tương ứng cũng được liệt kê.
// Test còn bước khung chưa viết (dấu TODO(scaffold) của npm run scaffold-script) cũng được liệt kê.
// Expected dạng "… under / below the <X> field" mà test chưa gọi expectBelow (common/utils/expect-below.ts) → nhắc kiểm vị trí, không chỉ kiểm chữ có hiện.
// Chỉ so chữ (bỏ khác biệt khoảng trắng, hoa thường, dấu chấm cuối, kiểu nháy), nên chỗ lệch là để tester xem lại, chưa chắc script sai.
// Thoát mã 0; thêm --strict thì có chỗ lệch là mã 1. Bước `Pre-Condition: …` chỉ kiểm có hay không (script thường ghép chữ từ biến).
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, tcMdPath, tcSheets } from '../project-config';
import { readTcMd, type TcRow } from '../common/tc/tc-md';
import { TC_ID_IN_TEST_TITLE } from '../common/tc/tc-id';
import { writeIndex } from '../common/project-index';

const STEP_LITERAL = /test\.step\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;

/** Dấu của phần khung do npm run scaffold-script sinh mà chưa viết thân; lệnh này báo test nào còn dấu */
export const TODO_MARK = 'TODO(scaffold)';

/** Chữ để so: bỏ ký tự rộng 0 (file TC từ Excel / Sheet hay lẫn vào), bỏ số thứ tự đầu dòng, khoảng trắng thừa, dấu chấm cuối, đổi nháy cong thành nháy thẳng, không phân biệt hoa thường */
export const norm = (s: string) =>
  s.replace(/[\u200b-\u200d\ufeff]/g, '').replace(/^\s*\d+[.)]\s*/, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\\(['"`])/g, '$1').replace(/\s+/g, ' ').trim().replace(/[.。]$/, '').toLowerCase();

const cellLines = (cell: string | undefined) => (cell ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').split(/<br\s*\/?>/i).map(l => l.trim()).filter(l => l && l !== '-');

export type ScriptTest = { id: string; file: string; steps: string[]; expected: string[]; hasPre: boolean; pending: boolean; todo?: boolean; below?: boolean };

/** Hai chữ có khớp nhau không: chỗ script ghép từ biến (`${…}`) khớp với bất kỳ chữ nào của TC */
const same = (tc: string, script: string) => {
  const a = norm(tc);
  const b = norm(script);
  if (!b.includes('${')) return a === b;
  return new RegExp(`^${b.split(/\$\{[^}]*\}/).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`).test(a);
};

/** Các test trong 1 file .spec.ts: mỗi test bắt đầu ở `test('<mã TC> …` và kéo tới test kế tiếp */
export function readTests(file: string): ScriptTest[] {
  const text = fs.readFileSync(file, 'utf-8');
  const starts = [...text.matchAll(TC_ID_IN_TEST_TITLE)].map(m => ({ id: m[1], at: m.index! }));
  return starts.map((s, i) => {
    const block = text.slice(s.at, starts[i + 1]?.at ?? text.length);
    const titles = [...block.matchAll(STEP_LITERAL)].map(m => m[2]);
    return {
      id: s.id, file,
      steps: titles.filter(t => /^\d+[.)]\s/.test(t)),
      expected: titles.filter(t => /^Expected:/i.test(t)).map(t => t.replace(/^Expected:\s*/i, '')),
      hasPre: /test\.step\(\s*[`'"]Pre-Condition:/i.test(block),
      pending: /\b(pendingTC|skipTC)\(|test\.(skip|fixme)\(/.test(block),
      todo: block.includes(TODO_MARK),
      below: /\bexpectBelow\(/.test(block),
    };
  });
}

export type Finding = { id: string; kind: 'no-script' | 'orphan' | 'steps' | 'expected' | 'pre' | 'todo' | 'below'; text: string };

/** Expected nói vị trí dưới 1 ô ("displayed under the New password field", "below the …", "dưới ô …", "…欄の下に…") */
export const UNDER_FIELD = /\b(under|below)\s+(the\s+)?\S.*\b(field|textbox|box|input)\b|(bên )?dưới (ô|trường)|(欄|フィールド|入力欄)の下/i;

/** So 1 TC AUTO với test của nó */
export function compare(tc: TcRow, t: ScriptTest): Finding[] {
  const out: Finding[] = [];
  const id = tc['TC ID'];
  if (t.todo) out.push({ id, kind: 'todo', text: `còn bước chưa viết thân (dấu ${TODO_MARK} của scaffold-script)` });
  if (t.pending) return out; // TC chờ (pendingTC / skip): chưa có bước nào để so
  const tcSteps = cellLines(tc['Test Steps']);
  if (tcSteps.length !== t.steps.length) out.push({ id, kind: 'steps', text: `TC có ${tcSteps.length} bước, script có ${t.steps.length} bước đánh số` });
  tcSteps.forEach((s, i) => {
    if (t.steps[i] !== undefined && !same(s, t.steps[i])) out.push({ id, kind: 'steps', text: `bước ${i + 1} khác chữ — TC: "${s.replace(/^\s*\d+[.)]\s*/, '')}" · script: "${t.steps[i].replace(/^\d+[.)]\s*/, '')}"` });
  });
  const tcExpected = cellLines(tc['Expected']);
  if (tcExpected.length && !t.expected.length) out.push({ id, kind: 'expected', text: 'script không có bước "Expected: …"' });
  else tcExpected.filter(e => !t.expected.some(x => same(e, x) || norm(x).includes(norm(e)) || norm(e).includes(norm(x)))).forEach(e =>
    out.push({ id, kind: 'expected', text: `Expected của TC không thấy trong script: "${e}"` }));
  if (!t.hasPre) out.push({ id, kind: 'pre', text: 'script không có bước "Pre-Condition: …"' });
  if (!t.below && tcExpected.some(e => UNDER_FIELD.test(e))) out.push({ id, kind: 'below', text: 'Expected ghi vị trí "under / below … field" mà script chưa kiểm vị trí (dùng expectBelow trong common/utils/expect-below.ts)' });
  return out;
}

if (require.main === module) {
  const { args } = pickProject(process.argv.slice(2));
  const only = args.find(a => !a.startsWith('-'));
  const strict = process.argv.includes('--strict');
  let project;
  try { project = loadProjectConfig(); } catch (e) { console.error(`❌ ${(e as Error).message}`); process.exit(1); }
  const dir = projectDir();
  const screens = [...new Set(tcSheets(project).map(s => s.screen))].filter(s => !only || s === only);
  if (only && !screens.length) { console.error(`❌ Dự án không có màn "${only}"`); process.exit(1); }

  let total = 0;
  for (const screen of screens) {
    const rows = tcSheets(project).filter(s => s.screen === screen).flatMap(s => readTcMd(tcMdPath(s.sheet, project)));
    const auto = rows.filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? ''));
    const specDir = path.join(dir, 'tests', screen);
    const files = fs.existsSync(specDir) ? (fs.readdirSync(specDir, { recursive: true }) as string[]).filter(f => f.endsWith('.spec.ts')).map(f => path.join(specDir, f)) : [];
    const tests = new Map(files.flatMap(readTests).map(t => [t.id, t]));
    const findings: Finding[] = [];
    for (const tc of auto) {
      const t = tests.get(tc['TC ID']);
      if (!t) findings.push({ id: tc['TC ID'], kind: 'no-script', text: 'TC AUTO chưa có test (tên test phải bắt đầu bằng mã TC)' });
      else findings.push(...compare(tc, t));
    }
    const autoIds = new Set(auto.map(r => r['TC ID']));
    for (const t of tests.values()) if (!autoIds.has(t.id)) findings.push({ id: t.id, kind: 'orphan', text: `test không có TC AUTO tương ứng trong TC .md (${path.basename(t.file)})` });
    total += findings.length;

    console.log(`Màn ${screen || '(chung)'}: ${auto.length} TC AUTO · ${tests.size} test · ${findings.length ? `${findings.length} chỗ cần xem` : 'khớp'}`);
    findings.forEach(f => console.log(`  ${f.id}  ${f.text}`));
  }
  if (total) console.log(`\nLệnh này chỉ so chữ, chưa chắc script sai. Xem từng dòng: sửa script cho đúng TC, hoặc báo tester sửa TC (Expected luôn theo TC).`);
  // Script vừa viết → bản đồ dự án có thêm file test (lỗi ở đây không đổi kết quả so khớp)
  try { if (writeIndex(process.env.PROJECT!).changed) console.log(`Đã cập nhật projects/${process.env.PROJECT}/index.md`); } catch { /* chỉ là tài liệu tra cứu */ }
  process.exit(strict && total ? 1 : 0);
}
