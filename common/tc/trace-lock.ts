// "Mốc" của checklist Smoke / Regression: mỗi TC trong cột Trace được ghi lại dấu vân tay (Auto/Manual + nội dung TC) lúc tester duyệt checklist.
// Sau này TC gốc bị sửa nội dung, đổi AUTO ↔ MANUAL hoặc mất → so với mốc, báo dòng checklist nào cần rà lại (Trace không tự cập nhật).
// File mốc nằm cạnh checklist: <tên checklist>.trace-lock.json. Chỉ `npm run checklist-check … accept` mới ghi / cập nhật mốc (chạy test chỉ đọc).
import fs from 'fs';
import crypto from 'crypto';
import { readAllTcMd, type TcRow } from './tc-md';
import { traceIds, locateSheets } from './checklist-trace';
import type { SmokeRow } from './smoke-file';

type Entry = { hash: string; auto: boolean };
type Lock = { version: 1; savedAt: string; tcs: Record<string, Entry> };
export type TraceIssue = { rows: string[]; tc: string; kind: 'missing' | 'to-manual' | 'to-auto' | 'changed' | 'new'; detail: string };

// Cột kết quả / ghi chú đổi sau mỗi lượt chạy — không phải nội dung TC
const RESULT_COL = /result|remark|note|tester|date|round|evidence|evd|link/i;
const isAuto = (t: TcRow) => /^auto$/i.test(t['Auto/Manual'] ?? '');
const fingerprint = (t: TcRow): Entry => ({
  auto: isAuto(t),
  hash: crypto.createHash('sha1').update(Object.entries(t).filter(([k]) => !RESULT_COL.test(k) || k === 'TC ID').map(([k, v]) => `${k}=${v}`).join('\n')).digest('hex').slice(0, 12),
});

export const lockPathOf = (checklist: string) => checklist.replace(/\.md$/, '') + '.trace-lock.json';

/** "<sheet>|<mã TC>" → dấu vân tay hiện tại (hoặc undefined nếu TC không còn); rows = các dòng checklist trỏ tới TC đó */
function current(rows: SmokeRow[]) {
  const sheets = readAllTcMd();
  const out = new Map<string, { entry?: Entry; rows: string[]; tc: string }>();
  for (const r of rows) for (const id of traceIds(r.trace)) {
    const hit = locateSheets(sheets, id, r);
    const key = hit.length === 1 ? `${hit[0]}|${id}` : `?|${id}`; // không thấy / không phân biệt được → để resolveTrace báo lỗi riêng
    const cur = out.get(key) ?? { rows: [], tc: id, entry: hit.length === 1 ? fingerprint(sheets.get(hit[0])!.find(t => t['TC ID'] === id)!) : undefined };
    cur.rows.push(r.id);
    out.set(key, cur);
  }
  return out;
}

export function saveTraceLock(checklist: string, rows: SmokeRow[]): number {
  const tcs: Record<string, Entry> = {};
  for (const [k, v] of current(rows)) if (v.entry) tcs[k] = v.entry;
  const lock: Lock = { version: 1, savedAt: new Date().toISOString(), tcs };
  fs.writeFileSync(lockPathOf(checklist), JSON.stringify(lock, null, 2) + '\n');
  return Object.keys(tcs).length;
}

/** null = chưa có mốc (checklist chưa từng được tester xác nhận bằng accept) */
export function checkTraceLock(checklist: string, rows: SmokeRow[]): TraceIssue[] | null {
  const file = lockPathOf(checklist);
  if (!fs.existsSync(file)) return null;
  const lock: Lock = JSON.parse(fs.readFileSync(file, 'utf-8'));
  const issues: TraceIssue[] = [];
  const cur = current(rows);
  for (const [k, v] of cur) {
    const old = lock.tcs[k];
    if (!v.entry) issues.push({ rows: v.rows, tc: v.tc, kind: 'missing', detail: 'không còn TC này (hoặc mã trùng ở nhiều màn) trong file TC' });
    else if (!old) issues.push({ rows: v.rows, tc: v.tc, kind: 'new', detail: 'dòng/TC mới so với lần xác nhận trước' });
    else if (old.auto && !v.entry.auto) issues.push({ rows: v.rows, tc: v.tc, kind: 'to-manual', detail: 'đã đổi từ AUTO sang MANUAL → dòng này sẽ không còn chạy tự động' });
    else if (!old.auto && v.entry.auto) issues.push({ rows: v.rows, tc: v.tc, kind: 'to-auto', detail: 'đã đổi từ MANUAL sang AUTO → có thể chạy tự động, xem lại dòng checklist' });
    else if (old.hash !== v.entry.hash) issues.push({ rows: v.rows, tc: v.tc, kind: 'changed', detail: 'nội dung TC đã sửa sau lần xác nhận → rà lại Main case của dòng checklist' });
  }
  for (const k of Object.keys(lock.tcs)) if (!cur.has(k)) issues.push({ rows: [], tc: k.split('|')[1], kind: 'missing', detail: 'TC từng nằm trong checklist nhưng nay không còn trong cột Trace' });
  return issues;
}

export function printTraceIssues(issues: TraceIssue[], log: (m: string) => void = console.warn) {
  for (const i of issues) log(`⚠️ ${i.rows.length ? i.rows.join(', ') + ' · ' : ''}${i.tc}: ${i.detail}`);
}
