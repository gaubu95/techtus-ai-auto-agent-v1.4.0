// Biết TC nào trong TC .md đã đổi so với lần cuối script được dựng / chạy xong ("mốc"), để chỉ làm lại đúng những TC đó.
// Mốc: projects/<dự án>/_auto/tc-built.json = { savedAt, sheets: { "<sheet>": { "<mã TC>": "<dấu vân tay>" } } }. Chỉ `tc-changes … accept` mới ghi mốc.
// Dấu vân tay tính trên mọi cột trừ cột kết quả / ghi chú chờ QA (Auto test Result, Remark) — kết quả đổi sau mỗi lượt chạy, không phải TC đổi.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { projectDir } from '../../project-config';
import { readAllTcMd, type TcRow } from './tc-md';

const SKIP_COLS = new Set(['Auto test Result', 'Remark']);
type Sheets = Record<string, Record<string, string>>;
export type Change = { sheet: string; added: string[]; removed: string[]; changed: string[] };

export const baselinePath = () => path.join(projectDir(), '_auto', 'tc-built.json');

export const fingerprint = (row: TcRow) =>
  crypto.createHash('sha1')
    .update(Object.entries(row).filter(([k]) => !SKIP_COLS.has(k)).map(([k, v]) => `${k}=${v.replace(/\s+/g, ' ').trim()}`).join('\n'))
    .digest('hex').slice(0, 12);

const current = (): Sheets => {
  const out: Sheets = {};
  for (const [sheet, rows] of readAllTcMd()) out[sheet] = Object.fromEntries(rows.map(r => [r['TC ID'], fingerprint(r)]));
  return out;
};

export function readBaseline(): { savedAt: string; sheets: Sheets } | undefined {
  const f = baselinePath();
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf-8')) : undefined;
}

/** So TC .md hiện tại với mốc. `baseline: false` = chưa có mốc (không biết cái gì đổi). */
export function tcChanges(): { baseline: boolean; savedAt?: string; changes: Change[] } {
  const base = readBaseline();
  if (!base) return { baseline: false, changes: [] };
  const now = current();
  const changes: Change[] = [];
  for (const sheet of new Set([...Object.keys(now), ...Object.keys(base.sheets)])) {
    const a = base.sheets[sheet] ?? {}, b = now[sheet] ?? {};
    const c: Change = {
      sheet,
      added: Object.keys(b).filter(id => !(id in a)),
      removed: Object.keys(a).filter(id => !(id in b)),
      changed: Object.keys(b).filter(id => id in a && a[id] !== b[id]),
    };
    if (c.added.length || c.removed.length || c.changed.length) changes.push(c);
  }
  return { baseline: true, savedAt: base.savedAt, changes };
}

/** Ghi mốc = trạng thái TC .md hiện tại (gọi khi script của những TC này đã dựng / chạy xong). */
export function saveBaseline() {
  const f = baselinePath();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ savedAt: new Date().toISOString(), sheets: current() }, null, 2) + '\n');
  return f;
}
