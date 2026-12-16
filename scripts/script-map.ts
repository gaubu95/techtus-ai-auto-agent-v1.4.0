// Bảng ghép bước TC → script (plans/<màn>/script-map.md) sinh từ file test: npm run script-map <dự án> <màn> [-- --dry-run]
// Đọc thân từng bước đánh số trong test.step rồi xếp loại ghép:
//   gọi hàm của pages/ hoặc page.goto → thao tác chung · thao tác với element của kho (click, fill…) → element
//   chỉ chờ (waitFor, waitForLoadState…) hoặc chỉ có expect → quan sát · chỉ bấm phím (keyboard.press / .press(), không có thao tác element) → phím · pendingTC → thiếu element
//   test có pendingTC: bước trống thân không ghi (TC nằm ở dòng "TC chờ") · có comment `// bổ sung: <lý do>` → bổ sung (đặt ở bước thêm vào, ở Pre-Condition hay chỗ dọn data đều được)
//   test.step không đánh số, không phải Pre-Condition / Expected → bổ sung (chưa có comment thì ghi chú báo chưa ghi lý do)
//   còn dấu TODO(scaffold) → chưa viết · không xếp được → chưa rõ (AI xem lại bước đó)
// Chỉ ghi phần nằm giữa 2 dòng đánh dấu <!-- script-map --> … <!-- /script-map -->; phần ngoài (ghi chú, Nhật ký duyệt) giữ nguyên.
// File viết tay từ trước (không có dấu) thì không ghi đè, chỉ in bảng ra màn hình.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, tcMdPath, tcSheets } from '../project-config';
import { readTcMd } from '../common/tc/tc-md';
import { TC_ID_IN_TEST_TITLE } from '../common/tc/tc-id';
import { readTests, TODO_MARK } from './check-script';

export const KINDS = ['thao tác chung', 'element', 'quan sát', 'phím', 'bổ sung', 'thiếu element'] as const;
export type Kind = typeof KINDS[number] | 'chưa viết' | 'chưa rõ';
export type MapRow = { id: string; step: string; kind: Kind; uses: string; note: string };

export const START = '<!-- script-map: sinh bằng npm run script-map, phần giữa 2 dòng này ghi lại mỗi lần chạy -->';
export const END = '<!-- /script-map -->';

const root = path.join(__dirname, '..');
const ACTION = /\.(click|dblclick|fill|clear|check|uncheck|selectOption|setInputFiles|type|pressSequentially|hover|focus|dragTo|tap)\(/;
const WAIT = /\.(waitFor|waitForLoadState|waitForURL|waitForResponse)\(|waitForListSettled\(/;

/** Vị trí dấu } đóng của dấu { ở `open`, bỏ qua chuỗi, template và comment */
export function closeBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); if (i < 0) return -1; continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2) + 1; if (i <= 0) return -1; continue; }
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) {
        if (text[i] === '\\') i++;
        else if (c === '`' && text[i] === '$' && text[i + 1] === '{') i = closeBrace(text, i + 1);
      }
      continue;
    }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

/** Tên được import từ file có đường dẫn khớp `dir` (pages/ hoặc locators/) */
function importedFrom(text: string, dir: RegExp): string[] {
  return [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)].filter(m => dir.test(m[2])).flatMap(m => m[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop()!).filter(Boolean));
}

const STEP_OPEN = /test\.step\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*async\s*\([^)]*\)\s*=>\s*\{/g;
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const noteOf = (body: string) => body.match(/\/\/\s*bổ sung:\s*([^\n]*)/i)?.[1].trim();

/** Xếp loại 1 bước đánh số theo thân của nó */
export function classify(body: string, pageFns: string[], locators: string[]): { kind: Kind; uses: string } {
  const code = stripComments(body);
  const uses = [
    ...locators.flatMap(l => [...code.matchAll(new RegExp(`\\b${l}\\.(\\w+)\\(`, 'g'))].map(m => `${l}.${m[1]}`)),
    ...pageFns.filter(f => new RegExp(`\\b${f}\\(`).test(code)),
    ...(/page\.goto\(/.test(code) ? ['page.goto'] : []),
    ...(/keyboard\.press\(/.test(code) ? ['keyboard.press'] : []),
  ];
  const list = [...new Set(uses)].join(', ');
  if (body.includes(TODO_MARK)) return { kind: 'chưa viết', uses: list };
  if (/\bpendingTC\(/.test(code)) return { kind: 'thiếu element', uses: list };
  if (noteOf(body) !== undefined) return { kind: 'bổ sung', uses: list };
  if (pageFns.some(f => new RegExp(`\\b${f}\\(`).test(code)) || /page\.goto\(/.test(code)) return { kind: 'thao tác chung', uses: list };
  // Gõ vào ô rồi Tab / Enter để rời ô vẫn là thao tác với element; chỉ bấm phím mới là `phím` (bảng ghép viết tay xếp như vậy)
  if (ACTION.test(code)) return { kind: 'element', uses: list };
  if (/keyboard\.press\(|\.press\(/.test(code)) return { kind: 'phím', uses: list };
  // Bước chỉ chờ, hoặc chỉ có expect (script cũ dùng expect thay cho chờ) → quan sát
  if (WAIT.test(code) || /\bexpect\(/.test(code)) return { kind: 'quan sát', uses: list };
  return { kind: 'chưa rõ', uses: list };
}

/** Các dòng bảng ghép của 1 file test */
export function mapFile(file: string): MapRow[] {
  const text = fs.readFileSync(file, 'utf-8');
  const pageFns = importedFrom(text, /(^|\/)pages\//);
  const locators = importedFrom(text, /(^|\/)locators\//);
  const starts = [...text.matchAll(TC_ID_IN_TEST_TITLE)].map(m => ({ id: m[1], at: m.index! }));
  const rows: MapRow[] = [];
  starts.forEach((s, i) => {
    const block = text.slice(s.at, starts[i + 1]?.at ?? text.length);
    // TC chờ BA / FE (pendingTC): bước sau chỗ chờ để trống thân → không ghi thành `chưa rõ` (TC đã có ở dòng "TC chờ"); bước có code vẫn ghi
    const pending = /\bpendingTC\(/.test(stripComments(block));
    const inSteps: [number, number][] = [];
    for (const m of block.matchAll(STEP_OPEN)) {
      const open = m.index! + m[0].length - 1;
      const close = closeBrace(block, open);
      const body = block.slice(open + 1, close < 0 ? block.length : close);
      inSteps.push([open, close]);
      const title = m[2].replace(/\\(['"`\\])/g, '$1'); // bỏ dấu thoát của chuỗi trong code, bảng ghi đúng chữ của TC
      const note = noteOf(body);
      if (/^\d+[.)]\s/.test(title)) {
        const c = classify(body, pageFns, locators);
        if (pending && c.kind === 'chưa rõ') continue;
        rows.push({ id: s.id, step: title, kind: c.kind, uses: c.uses, note: note ?? '' });
      } else if (note !== undefined) {
        // Pre-Condition / Expected có phần thêm vào ngoài TC
        rows.push({ id: s.id, step: title.split(':')[0], kind: 'bổ sung', uses: classify(body, pageFns, locators).uses, note });
      } else if (!/^(pre-condition|expected)\b/i.test(title)) {
        // Bước không đánh số, không phải Pre-Condition / Expected = bước thêm ngoài TC, quên comment vẫn phải hiện để tester xem
        rows.push({ id: s.id, step: title, kind: 'bổ sung', uses: classify(body, pageFns, locators).uses, note: 'bước không có trong TC, chưa ghi lý do' });
      }
    }
    // comment bổ sung nằm ngoài mọi test.step (vd. onCleanup)
    for (const m of block.matchAll(/\/\/\s*bổ sung:\s*([^\n]*)/gi)) {
      if (!inSteps.some(([a, b]) => m.index! > a && m.index! < b)) rows.push({ id: s.id, step: '—', kind: 'bổ sung', uses: '', note: m[1].trim() });
    }
  });
  return rows;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** Phần tự sinh của script-map.md cho 1 màn */
export function buildMap(project: string, screen: string): { text: string; rows: MapRow[] } {
  const cfg = loadProjectConfig();
  const sheets = tcSheets(cfg).filter(s => s.screen === screen);
  if (!screen || !sheets.length) throw new Error(`Dự án không có màn "${screen}" trong config.json → tcSheet`);
  const specDir = path.join(projectDir(), 'tests', screen);
  const files = fs.existsSync(specDir) ? (fs.readdirSync(specDir, { recursive: true }) as string[]).filter(f => f.endsWith('.spec.ts')).sort().map(f => path.join(specDir, f)) : [];
  const rows = files.flatMap(mapFile);
  const tests = files.flatMap(readTests);
  const auto = sheets.flatMap(s => readTcMd(tcMdPath(s.sheet, cfg))).filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? '')).map(r => r['TC ID']);
  const scripted = new Set(tests.map(t => t.id));
  const counted = rows.filter(r => (KINDS as readonly string[]).includes(r.kind));
  const pct = (n: number) => counted.length ? `${Math.round(1000 * n / counted.length) / 10}%` : '0%';
  const count = (k: string) => rows.filter(r => r.kind === k).length;
  const extra = count('bổ sung') + count('thiếu element');
  const out = [
    START,
    `Script: ${files.map(f => `\`${path.relative(root, f).split(path.sep).join('/')}\``).join(', ') || '(chưa có file test)'} · Locator lấy từ kho element.`,
    '',
    '## Số liệu',
    '',
    '| Loại ghép | Số bước | % |',
    '|---|---|---|',
    ...KINDS.map(k => `| \`${k}\` | ${count(k)} | ${pct(count(k))} |`),
    `| **Tổng** | **${counted.length}** | |`,
    '',
    `- % bước \`bổ sung\` + \`thiếu element\`: ${pct(extra)} (${count('bổ sung')} bổ sung, ${count('thiếu element')} thiếu element).`,
    `- TC đã có script: ${auto.filter(id => scripted.has(id)).length} / ${auto.length} TC AUTO${auto.some(id => !scripted.has(id)) ? ` (chưa có: ${auto.filter(id => !scripted.has(id)).join(', ')})` : ''}.`,
  ];
  // TC chờ BA / FE (pendingTC ở bất kỳ đâu trong test): có test nhưng chưa có bước để ghép
  const pending = tests.filter(t => t.pending).map(t => t.id);
  if (pending.length) out.push(`- TC chờ BA / FE (pendingTC): ${pending.join(', ')}.`);
  const todo = rows.filter(r => r.kind === 'chưa viết' || r.kind === 'chưa rõ');
  if (todo.length) out.push(`- Còn ${todo.length} bước chưa viết / chưa xếp được loại: ${[...new Set(todo.map(r => r.id))].join(', ')} (xem cột Loại ghép).`);
  out.push('', '## Bảng ghép', '', '| Mã TC | Bước trong TC | Loại ghép | Script dùng | Ghi chú |', '|---|---|---|---|---|');
  out.push(...rows.map(r => `| ${r.id} | ${cell(r.step)} | \`${r.kind}\` | ${cell(r.uses)} | ${cell(r.note)} |`));
  out.push(END);
  return { text: out.join('\n'), rows };
}

/** Ghi vào script-map.md. 'skipped' = file viết tay (không có dấu), không đụng */
export function writeMap(project: string, screen: string, dryRun = false): { file: string; result: 'created' | 'updated' | 'unchanged' | 'skipped' | 'dry-run'; text: string } {
  const file = path.join(projectDir(), 'plans', screen, 'script-map.md');
  const { text } = buildMap(project, screen);
  if (dryRun) return { file, result: 'dry-run', text };
  if (!fs.existsSync(file)) {
    const sheets = tcSheets(loadProjectConfig()).filter(s => s.screen === screen).map(s => s.sheet).join(', ');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `# Bảng ghép bước TC → script — ${sheets}\n\n${text}\n\n## Nhật ký duyệt\n`);
    return { file, result: 'created', text };
  }
  const old = fs.readFileSync(file, 'utf-8');
  const a = old.indexOf(START), b = old.indexOf(END);
  if (a < 0 || b < a) return { file, result: 'skipped', text };
  const next = `${old.slice(0, a)}${text}${old.slice(b + END.length)}`;
  if (next === old) return { file, result: 'unchanged', text };
  fs.writeFileSync(file, next);
  return { file, result: 'updated', text };
}

if (require.main === module) {
  const { args } = pickProject(process.argv.slice(2));
  const screen = args.find(a => !a.startsWith('-')) ?? '';
  try {
    const r = writeMap(process.env.PROJECT!, screen, process.argv.includes('--dry-run'));
    const rel = path.relative(root, r.file);
    if (r.result === 'dry-run') console.log(r.text);
    else if (r.result === 'skipped') console.log(`${rel} là bảng viết tay (không có dòng ${START.slice(0, 18)}…), không ghi đè. Bảng sinh từ script:\n\n${r.text}`);
    else console.log(`${r.result === 'created' ? 'Đã tạo' : r.result === 'updated' ? 'Đã cập nhật' : 'Không đổi'} ${rel}`);
    const left = r.text.match(/Còn \d+ bước chưa viết[^\n]*/)?.[0];
    if (left && r.result !== 'dry-run' && r.result !== 'skipped') console.log(`⚠️ ${left}`); // 2 trường hợp kia đã in cả bảng
  } catch (e) {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  }
}
