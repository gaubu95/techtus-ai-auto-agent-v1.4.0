// Lọc TC theo Priority (cột Priority của file TC .md) khi chạy: npm test → menu Priority, hoặc PRIORITY=P1 npm test …
import fs from 'fs';
import path from 'path';
import { projectDir, tcMdPath } from '../../project-config';
import { readTcMd, readAllTcMd } from './tc-md';
import { inTestScope } from './test-target';
import { readSmoke } from './smoke-file';
import { hasTrace, resolveTrace } from './checklist-trace';

/** File .spec.ts trong tests/ (đường dẫn tương đối) */
function specFiles(dir: string, base = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? specFiles(path.join(dir, e.name), base) : e.name.endsWith('.spec.ts') ? [path.relative(base, path.join(dir, e.name))] : [],
  );
}

export type PriorityPlan = {
  /** Biểu thức --grep; undefined = không lọc */
  grep?: string;
  /** TC AUTO có Priority đã chọn và có trong file test → sẽ chạy */
  run: string[];
  /** TC có Priority đã chọn nhưng đánh MANUAL → không auto */
  manual: string[];
  /** TC AUTO có Priority đã chọn nhưng chưa thấy mã trong file test của màn đó (chưa có script) — dạng `mã (file test)` */
  noScript: string[];
  /** File test không có dòng `// screen:` → không lọc được theo Priority, bị loại khỏi lượt này (seed.spec.ts bỏ qua) */
  skippedFiles: string[];
};

/**
 * Lọc theo Priority → --grep. Mỗi file test thuộc 1 màn (dòng `// screen:` đầu file) → lấy mã TC có Priority đã chọn
 * trong đúng file TC .md của màn đó (các màn có thể trùng mã TC). Chỉ lấy TC AUTO (cột Auto/Manual; file .md cũ không có cột này thì không lọc)
 * và có mã trong file test. Giữ bước đăng nhập đầu lượt.
 * `target` = file / thư mục test đang chạy (nếu có): chỉ xét file test nằm trong đó, để cảnh báo `skippedFiles` không lan sang màn khác.
 */
export function priorityPlan(priority: string, target?: string): PriorityPlan {
  const wanted = priority.split(',').map(p => p.trim().toUpperCase()).filter(Boolean);
  const plan: PriorityPlan = { run: [], manual: [], noScript: [], skippedFiles: [] };
  if (!wanted.length) return plan;
  const testsDir = path.join(projectDir(), 'tests');
  const files = specFiles(testsDir).filter(f => inTestScope(testsDir, f, target));
  const parts = files.flatMap(f => {
    const text = fs.readFileSync(path.join(testsDir, f), 'utf-8');
    const screen = text.match(/^\/\/ screen:\s*(.+)$/m)?.[1].trim();
    if (!screen) { if (path.basename(f) !== 'seed.spec.ts') plan.skippedFiles.push(f); return []; }
    const rows = readTcMd(tcMdPath(screen)).filter(r => wanted.includes(r['Priority']));
    const ids: string[] = [];
    for (const r of rows) {
      const id = r['TC ID'];
      if (/^manual$/i.test(r['Auto/Manual'] ?? '')) plan.manual.push(id);
      else if (new RegExp(`\\b${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) { ids.push(id); plan.run.push(id); }
      else plan.noScript.push(`${id} (${path.basename(f, '.spec.ts')})`); // mã có thể trùng giữa các màn → ghi kèm file test
    }
    const esc = path.basename(f).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return ids.length ? [`${esc}.*\\b(${ids.join('|')})\\b`] : [];
  });
  if (!parts.length) {
    throw new Error(
      `Không có TC AUTO nào Priority ${wanted.join(', ')} có script để chạy` +
      `${plan.manual.length ? ` — ${plan.manual.length} TC cùng Priority là MANUAL (${plan.manual.join(', ')})` : ''}` +
      `${plan.noScript.length ? ` — ${plan.noScript.length} TC AUTO chưa có script (${plan.noScript.join(', ')})` : ''}` +
      `${plan.skippedFiles.length ? ` — file test thiếu dòng "// screen:" nên không lọc được: ${plan.skippedFiles.join(', ')}` : ''}`,
    );
  }
  plan.grep = [...parts, 'Đăng nhập mới', 'Kiểm tra phiên đã lưu'].join('|');
  return plan;
}

/** Như priorityPlan nhưng chỉ trả biểu thức --grep (giữ cho nơi gọi cũ) */
export function priorityGrep(priority: string, target?: string): string | undefined {
  return priorityPlan(priority, target).grep;
}

// ---------- Lọc theo Smoke checklist (bảng ghép .map.json của scripts/smoke-result.ts) ----------

export type SmokePlan = PriorityPlan & {
  /** Dòng checklist không có TC auto (sheet để trống) → chạy tay */
  byHand: string[];
  /** TC trong bảng ghép không còn là AUTO trong file TC .md, hoặc không thấy TC đó — dạng `mã (sheet)` */
  notAuto: string[];
  /** Màn (sheet) trong bảng ghép chưa có file test nào khai `// screen:` đúng màn đó */
  noSpecFile: string[];
};

const smokeMapOf = (file: string) => (file.endsWith('.map.json') ? file : file.replace(/\.md$/, '') + '.map.json');

export type ChecklistKind = 'smoke' | 'regression';

/**
 * Checklist .md của dự án đang chạy: projects/<dự án>/release/*smoke*.md / *regression*.md (đường dẫn tuyệt đối).
 * `ready` = chạy được ngay: có cột Trace, hoặc (smoke cũ) đã có bảng ghép .map.json được duyệt.
 */
export function findChecklists(kind: ChecklistKind): { file: string; ready: boolean }[] {
  const dir = path.join(projectDir(), 'release');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.md') && new RegExp(kind, 'i').test(f)).sort().map(f => {
    const file = path.join(dir, f);
    let ready = false;
    try { ready = hasTrace(readSmoke(file)); } catch { /* chưa có bảng checklist trong file → xét bảng ghép bên dưới */ }
    const map = smokeMapOf(file);
    if (!ready && fs.existsSync(map)) {
      try { ready = JSON.parse(fs.readFileSync(map, 'utf-8')).approved === true; } catch { /* bảng ghép hỏng → chưa chạy được */ }
    }
    return { file, ready };
  });
}

/**
 * Lọc theo checklist (Smoke hoặc Regression) → --grep: chỉ chạy các TC nằm trong checklist.
 * Cặp "mã dòng → sheet + mã TC" lấy từ cột Trace của file .md; file cũ chưa có Trace thì lấy từ bảng ghép `.map.json` đã duyệt.
 * Cùng cách ghép màn với priorityPlan (dòng `// screen:` của file test = tên sheet), nên cùng mã TC ở màn khác không bị lẫn.
 * Không còn TC nào để chạy → báo lỗi nêu lý do (không chạy rỗng).
 * `smokeFile` = file checklist .md hoặc file .map.json; `target` = file / thư mục test đang chạy (nếu có), như priorityPlan.
 */
export function smokePlan(smokeFile: string, target?: string): SmokePlan {
  const mdFile = path.resolve(smokeFile.replace(/\.map\.json$/, '.md'));
  let pairsObj: Record<string, { sheet?: string; tc?: string }[]>; // mỗi dòng checklist có thể có nhiều TC (Trace "CC-009, CC-029")
  let rowsMd: ReturnType<typeof readSmoke> = [];
  try { rowsMd = fs.existsSync(mdFile) ? readSmoke(mdFile) : []; } catch { /* file .md chưa có bảng checklist → dùng bảng ghép .map.json (cách cũ) */ }
  if (hasTrace(rowsMd)) {
    pairsObj = resolveTrace(rowsMd);
  } else {
    const mapFile = path.resolve(smokeMapOf(smokeFile));
    if (!fs.existsSync(mapFile)) throw new Error(`File checklist chưa có cột Trace và chưa có bảng ghép: ${path.relative(process.cwd(), mapFile)} — chạy: npm run smoke-result ${process.env.PROJECT} <file> --propose, xem / sửa rồi --approve`);
    const map: { approved?: boolean; pairs?: Record<string, { sheet?: string; tc?: string }> } = JSON.parse(fs.readFileSync(mapFile, 'utf-8'));
    if (map.approved !== true) throw new Error(`Bảng ghép chưa được duyệt (${path.basename(mapFile)}): xem file rồi chạy npm run smoke-result ${process.env.PROJECT} <file> --approve`);
    pairsObj = Object.fromEntries(Object.entries(map.pairs ?? {}).map(([k, v]) => [k, [v]]));
  }

  const plan: SmokePlan = { run: [], manual: [], noScript: [], skippedFiles: [], byHand: [], notAuto: [], noSpecFile: [] };
  const testsDir = path.join(projectDir(), 'tests');
  const specs = specFiles(testsDir).filter(f => inTestScope(testsDir, f, target)).map(f => {
    const text = fs.readFileSync(path.join(testsDir, f), 'utf-8');
    return { f, text, screen: text.match(/^\/\/ screen:\s*(.+)$/m)?.[1].trim() };
  });
  for (const s of specs) if (!s.screen && path.basename(s.f) !== 'seed.spec.ts') plan.skippedFiles.push(s.f);

  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const idsByFile = new Map<string, string[]>();
  const seen = new Set<string>();
  const allTc = readAllTcMd(); // tên sheet (= tên file .md, ở mọi thư mục màn) → dòng TC
  const flat = Object.entries(pairsObj).flatMap(([smkId, ps]) => {
    // Dòng chỉ có TC chạy tay → byHand; dòng lẫn TC auto + tay: TC tay bỏ qua (kết quả dòng chỉ tính theo TC auto)
    if (!ps.some(p => (p?.sheet ?? '').trim() && (p?.tc ?? '').trim())) plan.byHand.push(smkId);
    return ps.map(p => [smkId, p] as const);
  });
  for (const [, p] of flat) {
    const sheet = (p?.sheet ?? '').trim();
    const tc = (p?.tc ?? '').trim();
    if (!sheet || !tc) continue;
    const key = `${sheet}\u0000${tc}`;
    if (seen.has(key)) continue; // 2 dòng smoke ghép cùng 1 TC → chạy 1 lần
    seen.add(key);
    const files = specs.filter(s => s.screen === sheet);
    if (!files.length) { if (!plan.noSpecFile.includes(sheet)) plan.noSpecFile.push(sheet); continue; }
    const row = (allTc.get(sheet) ?? []).find(r => r['TC ID'] === tc);
    if (!row || /^manual$/i.test(row['Auto/Manual'] ?? '')) { plan.notAuto.push(`${tc} (${sheet})`); continue; }
    const file = files.find(s => new RegExp(`\\b${esc(tc)}\\b`).test(s.text));
    if (!file) { plan.noScript.push(`${tc} (${sheet})`); continue; }
    idsByFile.set(file.f, [...(idsByFile.get(file.f) ?? []), tc]);
    plan.run.push(tc);
  }
  if (!idsByFile.size) {
    throw new Error(
      `Không có TC nào trong smoke checklist chạy được` +
      `${plan.byHand.length ? ` — ${plan.byHand.length} dòng chạy tay (${plan.byHand.join(', ')})` : ''}` +
      `${plan.notAuto.length ? ` — không còn là AUTO: ${plan.notAuto.join(', ')}` : ''}` +
      `${plan.noScript.length ? ` — AUTO chưa có script: ${plan.noScript.join(', ')}` : ''}` +
      `${plan.noSpecFile.length ? ` — chưa có file test cho màn: ${plan.noSpecFile.join(', ')}` : ''}`,
    );
  }
  const parts = [...idsByFile].map(([f, ids]) => `${esc(path.basename(f))}.*\\b(${ids.join('|')})\\b`);
  plan.grep = [...parts, 'Đăng nhập mới', 'Kiểm tra phiên đã lưu'].join('|');
  return plan;
}
