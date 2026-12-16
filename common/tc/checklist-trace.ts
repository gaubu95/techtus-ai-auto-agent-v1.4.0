// Cột Trace của checklist smoke / regression = ID TC gốc → tra ra (sheet, mã TC) trong projects/<dự án>/testcases/.
// Một dòng có thể có NHIỀU TC ("CC-009, CC-029") và ghi chú trong ngoặc ("CC-021 (Manual)" → ngoặc bị bỏ).
// Mã TC chỉ duy nhất trong 1 sheet (vd. CC-001 có ở cả Create Tag và Edit Tag): trùng thì phân biệt bằng cột màn / Category của dòng checklist, vẫn không phân biệt được → báo lỗi, không đoán.
import { readAllTcMd, type TcRow } from './tc-md';
import { TC_ID_PATTERN } from './tc-id';
import type { SmokeRow } from './smoke-file';

export type TracePair = { sheet: string; tc: string };
export const norm = (s: string) => s.replace(/[\s()（）]/g, '').toLowerCase();

/** Sheet TC chứa mã `id`; trùng nhiều sheet thì thu hẹp bằng cột màn / Category của dòng checklist (còn >1 = không phân biệt được) */
export function locateSheets(sheets: Map<string, TcRow[]>, id: string, r: SmokeRow): string[] {
  let hit = [...sheets.entries()].filter(([, ts]) => ts.some(t => t['TC ID'] === id)).map(([s]) => s);
  for (const hint of [r.screen, r.category]) if (hit.length > 1) {
    const by = hit.filter(s => norm(hint) && (norm(s).includes(norm(hint)) || norm(hint).includes(norm(s))));
    if (by.length) hit = by;
  }
  return hit;
}

/** Dòng checklist có đủ Trace → true (dùng Trace, không cần bảng ghép .map.json) */
export const hasTrace = (rows: SmokeRow[]) => rows.length > 0 && rows.every(r => r.trace.trim());

/** "CC-009, CC-029" → ["CC-009","CC-029"]; ghi chú trong ngoặc như "(Manual)" bị bỏ */
export const traceIds = (trace: string) => trace.replace(/[(（][^)）]*[)）]/g, ' ').split(/[,;\s]+/).filter(t => TC_ID_PATTERN.test(t));

/** Mỗi dòng → danh sách { sheet, tc }; sheet = '' nếu TC không phải AUTO (chạy tay). Lỗi dữ liệu → throw, kèm mã dòng */
export function resolveTrace(rows: SmokeRow[], warn: (m: string) => void = () => {}): Record<string, TracePair[]> {
  const sheets = readAllTcMd();
  const pairs: Record<string, TracePair[]> = {};
  for (const r of rows) {
    const ids = traceIds(r.trace);
    if (!ids.length) throw new Error(`${r.id}: cột Trace không có mã TC nào, đang là "${r.trace}"`);
    pairs[r.id] = ids.map(id => {
      const hit = locateSheets(sheets, id, r);
      if (hit.length > 1) throw new Error(`${r.id}: mã ${id} trùng ở nhiều sheet (${hit.join(', ')}) và cột màn "${r.screen}" / Category "${r.category}" không phân biệt được — nhờ người làm file sửa.`);
      if (!hit.length) throw new Error(`${r.id}: không thấy TC "${id}"${r.screen ? ` của màn "${r.screen}"` : ''} trong testcases/ của dự án ${process.env.PROJECT}.`);
      const tc = sheets.get(hit[0])!.find(t => t['TC ID'] === id)!;
      if (!/^P[12]$/.test(tc.Priority) && /^SMK-/.test(r.id)) warn(`⚠️ ${r.id}: ${id} là ${tc.Priority || 'không có Priority'} (smoke nên là P1/P2)`);
      return /^auto$/i.test(tc['Auto/Manual'] ?? '') ? { sheet: hit[0], tc: id } : { sheet: '', tc: id };
    });
  }
  return pairs;
}
