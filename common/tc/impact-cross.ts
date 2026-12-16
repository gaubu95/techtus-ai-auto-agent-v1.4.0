// Gợi ý TC ở MÀN KHÁC có thể bị ảnh hưởng khi sửa 1 bug (verify bug: sửa chỗ này có làm hỏng function khác không).
// Không đọc code app. Dựa trên những gì repo đã có cho mỗi TC có script:
//   - action dùng chung (_auto/pages/*.ts) mà test gọi                      +2 mỗi action
//   - API mà kho element ghi cho page / element test dùng (chỉ đường dẫn /api/…) +2 mỗi API
//   - element (Mã page.tên code) test dùng, kể cả qua action                 +1 mỗi element
// Gợi ý TC từ 1 điểm trở lên (CROSS_MIN_SCORE), điểm cao trước.
// Tín hiệu có ở hơn 40% số test của dự án (menu, đăng nhập, API thông báo…) không giúp phân biệt → bỏ qua, giống impact cùng màn.
// Chỉ GỢI Ý, tester chốt. TC cùng màn không nằm ở đây (verify bug không gợi ý chạy lại cùng màn).
import fs from 'fs';
import path from 'path';
import { TC_ID_IN_TEST_TITLE } from './tc-id';

// Ngưỡng 1: thử trên dự án mẫu và 1 dự án thật (27/10), trung bình dưới 1 TC gợi ý / TC bug nên không nhiễu; ngưỡng 2 bỏ sót TC màn khác chỉ dùng chung 1 element (vd. nút đăng nhập)
export const CROSS_MIN_SCORE = 1;
const COMMON_SHARE = 0.4;

export type TestUse = { id: string; screen: string; file: string; elements: Set<string>; actions: Set<string>; apis: Set<string> };
export type CrossReason = { points: number; text: string };
export type CrossHit = { id: string; screen: string; file: string; score: number; reasons: CrossReason[]; via: string };

const exists = (p: string) => fs.existsSync(p);
const read = (p: string) => fs.readFileSync(p, 'utf-8');
const tsFiles = (dir: string, ext: string): string[] =>
  exists(dir) ? (fs.readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith(ext)).map(f => path.join(dir, f)).sort() : [];
const cells = (l: string) => l.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map(c => c.trim().replace(/\u0000/g, '|'));

/** Đường dẫn API trong 1 ô của kho (`GET /api/v1/x?page=1`, `` `/api/v1/plants/{id}` ``…): chỉ lấy /api/…, bỏ query, số / uuid → {id} */
export function apiPaths(text: string): string[] {
  return [...new Set([...text.matchAll(/\/api\/[^\s`'"?|,)]+/g)].map(m =>
    m[0].replace(/\/+$/, '').split('/').map(s => (/^\d+$/.test(s) || /^[0-9a-f-]{16,}$/i.test(s) ? '{id}' : s)).join('/')))].sort();
}

/** API của 1 file kho: API khi tải trang + API khi thao tác của từng element (theo Tên code) */
export function elementApis(md: string): { page: string[]; byKey: Map<string, string[]> } {
  const lines = md.split('\n').filter(l => l.startsWith('|'));
  const page = apiPaths(lines.filter(l => /^\|\s*API khi tải trang\s*\|/.test(l)).join(' '));
  const byKey = new Map<string, string[]>();
  const head = lines.map(cells).find(c => c.includes('Tên code') && c.includes('API khi thao tác'));
  if (head) {
    const iKey = head.indexOf('Tên code'), iApi = head.indexOf('API khi thao tác');
    for (const c of lines.map(cells)) {
      const key = (c[iKey] ?? '').replace(/`/g, '');
      if (!/^[a-z]\w*$/.test(key)) continue; // dòng tiêu đề, dòng ngăn cách, dòng thiếu Tên code
      const apis = apiPaths(c[iApi] ?? '');
      if (apis.length) byKey.set(key, apis);
    }
  }
  return { page, byKey };
}

/** Thân các hàm export trong file action: tên hàm → đoạn code tới dòng `}` đầu tiên ở đầu dòng */
export function actionBodies(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /^export (?:async )?function (\w+)/gm;
  for (const m of text.matchAll(re)) {
    const start = m.index!;
    const end = text.indexOf('\n}', start);
    out.set(m[1], text.slice(start, end < 0 ? undefined : end + 2));
  }
  return out;
}

/** Thân từng test có mã TC trong 1 file spec: mã TC → đoạn từ `test('<mã>` tới `test(` kế tiếp */
export function testBodies(text: string): Map<string, string> {
  const marks = [...text.matchAll(TC_ID_IN_TEST_TITLE)].map(m => ({ id: m[1], at: m.index! }));
  // Chỉ chỗ bắt đầu 1 test (có tên test), không tính test.step / test.describe / test.beforeEach bên trong
  const starts = [...text.matchAll(/^\s*test(?:\.(?:only|skip|fixme|fail))?\(\s*['"`]/gm)].map(m => m.index!);
  const out = new Map<string, string>();
  for (const { id, at } of marks) {
    const next = starts.find(s => s > at);
    out.set(id, text.slice(at, next ?? undefined));
  }
  return out;
}

/** Mọi test có mã TC của dự án ở `dir`, kèm element / action / API dùng. screens = tên thư mục màn trong tests/ ('' = file để thẳng trong tests/) */
export function collectTestUses(dir: string, screens: string[]): TestUse[] {
  // Locator: Mã page → tên file; API theo page và theo element
  const objFile = new Map<string, string>();
  const pageApis = new Map<string, string[]>();
  const keyApis = new Map<string, string[]>();
  for (const f of tsFiles(path.join(dir, '_auto', 'locators'), '.ts')) {
    const obj = read(f).match(/export const (\w+)\s*=/)?.[1];
    if (!obj) continue;
    const base = path.basename(f, '.ts');
    objFile.set(obj, base);
    const md = path.join(dir, '_auto', 'elements', `${base}.md`);
    if (!exists(md)) continue;
    const { page, byKey } = elementApis(read(md));
    pageApis.set(obj, page);
    for (const [k, a] of byKey) keyApis.set(`${obj}.${k}`, a);
  }
  const objs = [...objFile.keys()];
  // Gọi `Mã page.tên code(page)` hoặc truyền `Mã page.tên code` làm tham số đều tính
  const elementsIn = (code: string) => new Set(objs.flatMap(o => [...code.matchAll(new RegExp(`\\b${o}\\.(\\w+)`, 'g'))].map(m => `${o}.${m[1]}`)));

  // Action: tên hàm → element dùng trực tiếp + action khác gọi tới (gộp hết theo vòng lặp)
  const actions = new Map<string, { elements: Set<string>; calls: Set<string> }>();
  const bodies = new Map<string, string>();
  for (const f of tsFiles(path.join(dir, '_auto', 'pages'), '.ts')) for (const [n, b] of actionBodies(read(f))) bodies.set(n, b);
  const names = [...bodies.keys()];
  const callsIn = (code: string, self?: string) => new Set(names.filter(n => n !== self && new RegExp(`\\b${n}\\(`).test(code)));
  for (const [n, b] of bodies) actions.set(n, { elements: elementsIn(b), calls: callsIn(b, n) });
  const closure = (start: Set<string>) => {
    const seen = new Set<string>(), queue = [...start];
    while (queue.length) {
      const n = queue.pop()!;
      if (seen.has(n)) continue;
      seen.add(n);
      queue.push(...actions.get(n)!.calls);
    }
    return seen;
  };

  const out: TestUse[] = [];
  for (const screen of screens) {
    const tdir = path.join(dir, 'tests', screen);
    const files = tsFiles(tdir, '.spec.ts').filter(f => screen || path.dirname(f) === tdir);
    for (const f of files) {
      for (const [id, body] of testBodies(read(f))) {
        const acts = closure(callsIn(body));
        const elements = elementsIn(body);
        for (const a of acts) for (const e of actions.get(a)!.elements) elements.add(e);
        const apis = new Set<string>();
        for (const e of elements) {
          (keyApis.get(e) ?? []).forEach(a => apis.add(a));
          (pageApis.get(e.split('.')[0]) ?? []).forEach(a => apis.add(a));
        }
        out.push({ id, screen, file: f, elements, actions: acts, apis });
      }
    }
  }
  return out;
}

/** Tín hiệu có ở hơn 40% số test → bỏ qua (không phân biệt được) */
function commonOf(tests: TestUse[], pick: (t: TestUse) => Set<string>): Set<string> {
  const n = new Map<string, number>();
  for (const t of tests) for (const s of pick(t)) n.set(s, (n.get(s) ?? 0) + 1);
  return new Set([...n].filter(([, c]) => c / tests.length > COMMON_SHARE).map(([s]) => s));
}

/**
 * TC ở màn khác có thể bị ảnh hưởng bởi các TC bug `seedIds`. Mỗi TC lấy điểm cao nhất so với các TC bug, kèm "do TC nào".
 * Trả thêm `noScript`: TC bug không có test (MANUAL / chưa dựng) → không gợi ý được theo cách này.
 */
export function suggestCross(tests: TestUse[], seedIds: string[], minScore = CROSS_MIN_SCORE) {
  const seeds = tests.filter(t => seedIds.includes(t.id));
  const noScript = seedIds.filter(id => !seeds.some(s => s.id === id));
  const common = { a: commonOf(tests, t => t.actions), e: commonOf(tests, t => t.elements), p: commonOf(tests, t => t.apis) };
  const seedScreens = new Set(seeds.map(s => s.screen));
  const out: CrossHit[] = [];
  for (const t of tests) {
    if (seedScreens.has(t.screen) || seedIds.includes(t.id)) continue;
    let best: CrossHit | undefined;
    for (const s of seeds) {
      const shared = (a: Set<string>, b: Set<string>, skip: Set<string>) => [...a].filter(x => b.has(x) && !skip.has(x)).sort();
      const acts = shared(s.actions, t.actions, common.a), apis = shared(s.apis, t.apis, common.p), els = shared(s.elements, t.elements, common.e);
      const reasons: CrossReason[] = [];
      if (acts.length) reasons.push({ points: 2 * acts.length, text: `cùng action: ${acts.join(', ')}` });
      if (apis.length) reasons.push({ points: 2 * apis.length, text: `cùng API: ${apis.join(', ')}` });
      if (els.length) reasons.push({ points: els.length, text: `cùng element: ${els.join(', ')}` });
      const score = reasons.reduce((n, r) => n + r.points, 0);
      if (!best || score > best.score) best = { id: t.id, screen: t.screen, file: t.file, score, reasons, via: s.id };
    }
    if (best && best.score >= minScore) out.push(best);
  }
  out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, undefined, { numeric: true }));
  return { hits: out, noScript };
}
