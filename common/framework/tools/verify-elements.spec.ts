/**
 * Công cụ dùng chung — KIỂM CHỨNG LOCATOR. Không dùng AI. Nguồn: PhuNX (phunx/ai-agent common/framework/tools/verify-elements.spec.ts),
 * chỉnh: dùng phiên đăng nhập đã lưu (chạy qua `npm run elements verify`).
 *
 * Đọc mọi file kho element projects/<dự án>/_auto/elements/*.md (theo common/framework/schema/ELEMENT_SCHEMA.md),
 * mở đúng page (và đúng trạng thái nếu cột Khu vực có [mã trạng thái]) trên site thật,
 * chạy từng locator chính / dự phòng và đếm số element khớp.
 *
 * Kết quả:  OK = đúng 1 · DANH SÁCH = nhiều element, role dạng danh sách (columnheader, row, option...)
 *           NHIỀU = nhiều element, cần thu hẹp · KHÔNG THẤY = 0 · LỖI = locator viết sai
 * Báo cáo:  REPORT (mặc định projects/<dự án>/_auto/verify-report.md)
 *
 * Chạy:  npm run elements verify
 * Test không fail khi có locator hỏng — đây là báo cáo, không phải test nghiệp vụ.
 */
import { test, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { loadElementsConfig, pageFor, ElementPage } from './element-config';

if (!process.env.PROJECT) test('verify-elements: cần PROJECT=<dự án>', () => test.skip(true, 'Đặt PROJECT=<dự án> để chạy công cụ này'));
const { config, dir } = process.env.PROJECT ? loadElementsConfig() : { config: { pages: [] }, dir: '' };
const NAME = process.env.PROJECT ?? '';
const REPORT = process.env.REPORT ?? path.join(dir, '_auto', 'verify-report.md');
const LIST_ROLES = ['columnheader', 'row', 'cell', 'option', 'listitem', 'gridcell'];

type Row = { code: string; area: string; state: string | null; role: string; main: string | null; fallbacks: string[] };
type Result = { file: string; code: string; kind: 'chính' | 'dự phòng'; locator: string; result: string; count: number | null };

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

/** Lấy biểu thức locator trong ô: phần trong backtick bắt đầu bằng "page." */
function locatorOf(cell: string): string | null {
  const m = cell.match(/`(page\.[^`]+)`/);
  return m ? m[1] : null;
}

function parseRepo(file: string): { pageCode: string; rows: Row[] } {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const codeLine = lines.find((l) => /^\|\s*Mã page\s*\|/.test(l));
  if (!codeLine) throw new Error(`${file}: không tìm thấy dòng "Mã page" ở phần đầu file`);
  const pageCode = cells(codeLine)[1];
  const start = lines.findIndex((l) => /^\|\s*Mã\s*\|\s*Khu vực\s*\|/.test(l));
  if (start < 0) throw new Error(`${file}: không tìm thấy bảng element (cột "Mã | Khu vực")`);
  const rows: Row[] = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.trim().startsWith('|')) break;
    const c = cells(line);
    const state = c[1].match(/\[([a-z0-9-]+)\]\s*$/)?.[1] ?? null;
    rows.push({ code: c[0], area: c[1], state, role: c[4].replace(/`/g, ''), main: locatorOf(c[5]), fallbacks: [...c[6].matchAll(/`(page\.[^`]+)`/g)].map(m => m[1]) });
  }
  return { pageCode, rows };
}

async function evaluate(page: Page, expr: string, role: string): Promise<{ result: string; count: number | null }> {
  try {
    // Biểu thức lấy từ kho element trong repo (nội dung do team kiểm soát)
    const locator = new Function('page', `return ${expr};`)(page);
    const count: number = await locator.count();
    if (count === 1) return { result: 'OK', count };
    if (count === 0) return { result: 'KHÔNG THẤY', count };
    return { result: LIST_ROLES.includes(role) ? 'DANH SÁCH' : 'NHIỀU', count };
  } catch (e) {
    return { result: `LỖI: ${(e as Error).message.split('\n')[0]}`, count: null };
  }
}

const results: Result[] = [];
const notes: string[] = [];
const files = dir && fs.existsSync(path.join(dir, '_auto', 'elements'))
  ? fs.readdirSync(path.join(dir, '_auto', 'elements')).filter((f) => f.endsWith('.md') && !f.startsWith('_'))
  : [];

test.describe.configure({ mode: 'serial' });

for (const f of files) {
  const file = path.join(dir, '_auto', 'elements', f);
  const { pageCode, rows } = parseRepo(file);
  const p: ElementPage | undefined = config.pages.find((x) => x.code === pageCode);
  if (!p) {
    notes.push(`${f}: Mã page "${pageCode}" chưa khai báo trong elements.config.ts — bỏ qua`);
    continue;
  }
  const groups = [...new Set(rows.map((r) => r.state))];

  for (const stateKey of groups) {
    test(`${p.code} ${p.key}${stateKey ? ` · ${stateKey}` : ''}`, async ({ page: sessionPage, browser }) => {
      const target = await pageFor(browser, sessionPage, p);
      const page = target.page;
      try {
      await page.goto(p.path);
      await p.ready(page).first().waitFor({ timeout: 15_000 });
      await page.waitForLoadState('networkidle');

      if (stateKey) {
        const state = p.states?.find((s) => s.key === stateKey);
        if (!state) {
          notes.push(`${f}: trạng thái [${stateKey}] chưa khai báo trong elements.config.ts — bỏ qua ${rows.filter((r) => r.state === stateKey).length} element`);
          return;
        }
        await state.open(page);
        await state.ready(page).first().waitFor({ timeout: 10_000 });
        await page.waitForLoadState('networkidle');
      }

      for (const r of rows.filter((x) => x.state === stateKey)) {
        for (const [kind, expr] of [['chính', r.main], ...r.fallbacks.map(fb => ['dự phòng', fb] as const)] as const) {
          if (!expr) continue;
          const { result, count } = await evaluate(page, expr, r.role);
          results.push({ file: f, code: r.code, kind, locator: expr, result, count });
        }
      }
      } finally {
        await target.close();
      }
    });
  }
}

test.afterAll(() => {
  if (!process.env.PROJECT) return;
  const tally = (kind: string) => {
    const sub = results.filter((r) => r.kind === kind);
    const by = (x: string) => sub.filter((r) => r.result.startsWith(x)).length;
    return `| ${kind} | ${sub.length} | ${by('OK')} | ${by('DANH SÁCH')} | ${by('NHIỀU')} | ${by('KHÔNG THẤY')} | ${by('LỖI')} |`;
  };
  const lines = [
    `# Báo cáo kiểm chứng locator — ${NAME}`,
    '',
    `Chạy lúc: ${new Date().toISOString()} · Công cụ: \`common/framework/tools/verify-elements.spec.ts\``,
    '',
    '## Tổng',
    '',
    '| Loại | Tổng | OK | DANH SÁCH | NHIỀU | KHÔNG THẤY | LỖI |',
    '|---|---|---|---|---|---|---|',
    tally('chính'),
    tally('dự phòng'),
    '',
    '## Chi tiết',
    '',
    '| File | Mã | Loại | Kết quả | Số lượng | Locator |',
    '|---|---|---|---|---|---|',
    ...results.map((r) => `| ${r.file} | ${r.code} | ${r.kind} | ${r.result} | ${r.count ?? '—'} | \`${r.locator}\` |`),
  ];
  if (notes.length) lines.push('', '## Ghi chú', '', ...notes.map((n) => `- ${n}`));
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, lines.join('\n') + '\n');
  console.log('Đã ghi báo cáo:', REPORT);
});
