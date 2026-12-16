// Sinh khung script từ TC .md (skill build-script, bước C.2): npm run scaffold-script <dự án> <màn> [-- --dry-run]
// Mỗi TC AUTO chưa có test → 1 test(...) với tên test, các test.step Pre-Condition / Steps / Expected chép nguyên chữ của TC .md.
// AI chỉ còn viết phần thân từng bước. Bước chưa viết có dấu TODO(scaffold); Expected chưa viết thì ném lỗi, nên lỡ chạy cũng không Passed oan.
// File test đã có: chỉ thêm test của TC chưa có ở cuối file, test cũ giữ nguyên từng ký tự. Không có TC nào thiếu thì không ghi gì.
// Chỉ sinh cho TC có dòng trong bảng plan.md của màn; dòng còn "(đề xuất — cần xác nhận)" thì chưa sinh (rules/auto-plan.md §6). Chưa có plan.md thì sinh cho mọi TC AUTO và nhắc.
// --only <mã,mã>: chỉ sinh các TC này (chế độ cập nhật của build-script).
// --dry-run: chỉ in sẽ thêm TC nào vào file nào.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, pickProject, projectDir, tcMdPath, tcSheets } from '../project-config';
import { readTcMd, type TcRow } from '../common/tc/tc-md';
import { readTests, TODO_MARK } from './check-script';

const root = path.join(__dirname, '..');
const lines = (cell: string | undefined) => (cell ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').split(/<br\s*\/?>/i).map(l => l.trim()).filter(l => l && l !== '-');
const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Tên file test của 1 sheet: màn chỉ có 1 sheet → <màn>.spec.ts (như các dự án đang có); nhiều sheet → tên sheet viết thường, gạch ngang */
export function specFileName(screen: string, sheet: string, sheetsOfScreen: number, index: number): string {
  if (sheetsOfScreen === 1) return `${screen}.spec.ts`;
  const slug = sheet.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || `${screen}-${index + 1}`}.spec.ts`;
}

/** Mã TC trong ô đầu của 1 dòng plan: "ZZ-01-007 / 012 / 019" (viết tắt theo mã trước) và "MB-001 … 005" (khoảng) đều mở ra đủ mã */
export function planIds(cell: string): string[] {
  const out: string[] = [];
  let prefix = '', width = 0, range = false;
  for (const tok of cell.replace(/[`*]/g, '').split(/[\s,、/]+/).filter(Boolean)) {
    if (/^(…|\.\.\.|~|〜|–|-)$/.test(tok)) { range = true; continue; }
    const full = tok.match(/^(.*\D)(\d+)$/);
    const digits = full ? full[2] : /^\d+$/.test(tok) ? tok : null;
    if (!digits) { range = false; continue; }
    if (full) { prefix = full[1]; width = full[2].length; }
    else if (!prefix) continue;
    const n = Number(digits);
    const from = range && out.length ? Number(out[out.length - 1].slice(prefix.length)) + 1 : n;
    for (let k = from; k <= n; k++) out.push(`${prefix}${String(k).padStart(width, '0')}`);
    range = false;
  }
  return out;
}

/** Mã TC ở cột đầu bảng plan.md của màn, và mã có dòng còn "(đề xuất — cần xác nhận)". Chưa có plan.md → null */
export function readPlan(screen: string): { ids: Set<string>; held: Set<string> } | null {
  const file = path.join(projectDir(), 'plans', screen, 'plan.md');
  if (!fs.existsSync(file)) return null;
  const ids = new Set<string>(), held = new Set<string>();
  for (const l of fs.readFileSync(file, 'utf-8').split('\n').filter(l => l.trim().startsWith('|'))) {
    for (const id of planIds(l.split('|')[1] ?? '')) {
      ids.add(id);
      if (l.includes('đề xuất — cần xác nhận')) held.add(id);
    }
  }
  return { ids, held };
}

/** Khung 1 test cho 1 TC AUTO */
export function testBlock(tc: TcRow): string {
  const id = tc['TC ID'];
  const title = `${id} ${(tc['Objective'] ?? '').replace(/^\s*verify that\s+/i, '').trim()}`.trim();
  const pre = lines(tc['Pre-Condition']).join(' ') || '-';
  const loggedIn = /logged in/i.test(pre);
  const out = [`test(${quote(title)}, async ({ page }) => {`];
  out.push(`  await test.step(${quote(`Pre-Condition: ${pre}`)}, async () => {`);
  if (loggedIn) out.push('    await expectLoggedIn(page);');
  out.push(`    // ${TODO_MARK}: ${loggedIn ? 'kiểm phần còn lại của Pre-Condition (không còn thì xoá dòng này)' : 'kiểm chứng Pre-Condition'}`, '  });');
  lines(tc['Test Steps']).forEach((s, i) => {
    const text = /^\d+[.)]\s/.test(s) ? s : `${i + 1}. ${s}`;
    out.push(`  await test.step(${quote(text)}, async () => {`, `    // ${TODO_MARK}`, '  });');
  });
  for (const e of lines(tc['Expected'])) {
    out.push(`  await test.step(${quote(`Expected: ${e}`)}, async () => {`, `    throw new Error(${quote(`${TODO_MARK}: expect for ${id} not written yet`)});`, '  });');
  }
  out.push('});');
  return out.join('\n');
}

/** Đầu file test mới: chú thích tc / screen / plan, import dùng chung, useCleanup() */
export function fileHeader(file: string, project: string, screen: string, sheet: string, tcFile: string): string {
  const rel = (p: string) => path.relative(path.dirname(file), path.join(root, p)).split(path.sep).join('/');
  return [
    `// tc: ${path.relative(root, tcFile).split(path.sep).join('/')} — mục ${sheet}`,
    `// screen: ${sheet}`,
    `// plan: projects/${project}/plans/${screen}/plan.md`,
    `import { test, expect } from '${rel('common/test')}';`,
    `import { attachEvidence } from '${rel('common/utils/evidence')}';`,
    `import { onCleanup, useCleanup } from '${rel('common/utils/cleanup')}';`,
    `import { expectLoggedIn } from '${rel('common/utils/precondition')}';`,
    `import { testData } from '${rel('common/utils/test-data')}';`,
    '',
    'useCleanup();',
    '',
  ].join('\n');
}

export type Planned = { file: string; created: boolean; ids: string[] };
export type Report = { planned: Planned[]; held: string[]; notInPlan: string[]; noPlan: boolean };

/** Ghi khung cho 1 màn. Trả về file nào thêm TC nào (dryRun: không ghi; only: chỉ các mã này) */
export function scaffold(project: string, screen: string, dryRun = false, only?: string[]): Planned[] {
  return scaffoldReport(project, screen, dryRun, only).planned;
}

/** Như scaffold, thêm các TC chưa sinh vì plan.md: còn đề xuất (held) / không có dòng trong plan (notInPlan) */
export function scaffoldReport(project: string, screen: string, dryRun = false, only?: string[]): Report {
  const cfg = loadProjectConfig();
  const sheets = tcSheets(cfg).filter(s => s.screen === screen);
  if (!screen || !sheets.length) throw new Error(`Dự án không có màn "${screen}" trong config.json → tcSheet (có: ${[...new Set(tcSheets(cfg).map(s => s.screen).filter(Boolean))].join(', ') || 'chưa khai màn'})`);
  const specDir = path.join(projectDir(), 'tests', screen);
  const files = fs.existsSync(specDir) ? (fs.readdirSync(specDir, { recursive: true }) as string[]).filter(f => f.endsWith('.spec.ts')).map(f => path.join(specDir, f)) : [];
  const have = new Set(files.flatMap(readTests).map(t => t.id));
  const plan = readPlan(screen);
  const report: Report = { planned: [], held: [], notInPlan: [], noPlan: !plan };
  const out = report.planned;
  const names = new Set<string>();
  sheets.forEach(({ sheet }, i) => {
    const tcFile = tcMdPath(sheet, cfg);
    const missing = readTcMd(tcFile).filter(r => /^AUTO$/i.test(r['Auto/Manual'] ?? '') && !have.has(r['TC ID']) && (!only || only.includes(r['TC ID']))).filter(r => {
      if (plan?.held.has(r['TC ID'])) report.held.push(r['TC ID']);
      else if (plan && !plan.ids.has(r['TC ID'])) report.notInPlan.push(r['TC ID']);
      else return true;
      return false;
    });
    // Tên mặc định của sheet; 2 sheet ra cùng tên thì sheet sau thêm số thứ tự
    let name = specFileName(screen, sheet, sheets.length, i);
    if (names.has(name)) name = name.replace(/\.spec\.ts$/, `-${i + 1}.spec.ts`);
    names.add(name);
    if (!missing.length) return;
    // File đã có của sheet này (dòng // screen: <sheet>), không thì tên mặc định
    const own = files.find(f => fs.readFileSync(f, 'utf-8').split('\n').some(l => l.trim() === `// screen: ${sheet}`));
    const file = own ?? path.join(specDir, name);
    const created = !fs.existsSync(file);
    out.push({ file, created, ids: missing.map(r => r['TC ID']) });
    if (dryRun) return;
    const body = missing.map(testBlock).join('\n\n') + '\n';
    if (created) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${fileHeader(file, project, screen, sheet, tcFile)}${body}`);
      return;
    }
    let text = fs.readFileSync(file, 'utf-8');
    // Khung dùng expectLoggedIn: file cũ chưa import thì thêm 1 dòng import sau import cuối, các dòng khác giữ nguyên
    if (body.includes('expectLoggedIn(') && !/\bexpectLoggedIn\b[^\n]*from/.test(text)) {
      const imports = [...text.matchAll(/^import .*;$/gm)];
      const at = imports.length ? imports[imports.length - 1].index! + imports[imports.length - 1][0].length : 0;
      const line = `import { expectLoggedIn } from '${path.relative(path.dirname(file), path.join(root, 'common/utils/precondition')).split(path.sep).join('/')}';`;
      text = at ? `${text.slice(0, at)}\n${line}${text.slice(at)}` : `${line}\n${text}`;
    }
    fs.writeFileSync(file, `${text.replace(/\n*$/, '\n')}\n${body}`);
  });
  return report;
}

if (require.main === module) {
  const { args } = pickProject(process.argv.slice(2));
  const screen = args.find((a, i) => !a.startsWith('-') && args[i - 1] !== '--only') ?? '';
  const dryRun = process.argv.includes('--dry-run');
  const at = process.argv.indexOf('--only');
  const only = at > 0 ? (process.argv[at + 1] ?? '').split(',').map(s => s.trim()).filter(Boolean) : undefined;
  try {
    const name = process.env.PROJECT!;
    if (at > 0 && !only?.length) throw new Error('--only cần danh sách mã TC, vd. -- --only MB01-001,MB01-002');
    const { planned: done, held, notInPlan, noPlan } = scaffoldReport(name, screen, dryRun, only);
    if (noPlan) console.log(`⚠️ Chưa có plans/${screen}/plan.md: sinh khung cho mọi TC AUTO chưa có test. Trong build-script thì lập kế hoạch (phần B) trước.`);
    if (held.length) console.log(`Chưa sinh khung (plan.md còn "đề xuất — cần xác nhận"): ${held.join(', ')}`);
    if (notInPlan.length) console.log(`Chưa sinh khung (chưa có dòng trong plan.md): ${notInPlan.join(', ')}`);
    if (!done.length) console.log(`Màn ${screen}: không có TC nào cần thêm khung, không ghi gì.`);
    for (const d of done) console.log(`${dryRun ? 'Sẽ ' : ''}${d.created ? 'tạo' : 'thêm vào'} ${path.relative(root, d.file)}: ${d.ids.length} TC (${d.ids.join(', ')})`);
    if (done.length && !dryRun) console.log(`Tiếp theo: viết thân từng bước (chỗ có ${TODO_MARK}), rồi npm run check-script ${name} ${screen} để chắc không còn bước nào chưa viết.`);
  } catch (e) {
    console.error(`❌ ${(e as Error).message}`);
    process.exit(1);
  }
}
