// So Google Sheet (TC Full / Smoke / Regression) với MỐC lần cuối tester xác nhận file trên máy đã khớp Sheet.
// Lý do dùng mốc chứ không so thẳng với file .md: tester được sửa tay file TC .md (nguồn chính cho auto) nên .md khác Sheet chưa chắc là cũ.
// Mốc: projects/<dự án>/_auto/sheet-snapshot.json = { "<bộ>|<tab>": { "<mã TC / mã dòng>": "<dấu vân tay>" } }. Chỉ `sync-check … accept` mới ghi mốc.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { loadProjectConfig, projectDir, tcSheets } from '../../project-config';
import { getSheetLink, type SheetKind } from './sheet-link';
import { parseSheetLink, readSheetTab } from '../google/sheet-read';
import { valuesToTcs } from './sheet-tc';

type Items = Record<string, string>;
type Snap = { savedAt: string; sets: Record<string, Items> };
export type SetDiff = { key: string; label: string; link: string; added: string[]; removed: string[]; changed: string[]; baseline: boolean };
export type SyncResult = { diffs: SetDiff[]; problems: string[] };

const KIND_LABEL: Record<SheetKind, string> = { function: 'TC Full', smoke: 'Smoke', regression: 'Regression' };
const CHECKLIST_ID = /^((SMK|REG)-[A-Z0-9]+-\d+|TCs-\d+)$/;
const hash = (parts: string[]) => crypto.createHash('sha1').update(parts.map(p => p.replace(/\s+/g, ' ').trim()).join('\u0001')).digest('hex').slice(0, 12);
const snapPath = () => path.join(projectDir(), '_auto', 'sheet-snapshot.json');
const readSnap = (): Snap | undefined => (fs.existsSync(snapPath()) ? JSON.parse(fs.readFileSync(snapPath(), 'utf-8')) : undefined);

/** Checklist trên Sheet: tìm dòng tiêu đề có ô "ID", lấy các cột từ ID tới trước cột kết quả đầu tiên (Result / Tester / Note) — cột kết quả đổi sau mỗi lượt chạy nên không tính */
function checklistItems(values: string[][]): Items {
  const h = values.slice(0, 40).findIndex(r => r.some(c => /^id$/i.test(c.trim())));
  if (h < 0) throw new Error('không thấy dòng tiêu đề có ô "ID"');
  const idCol = values[h].findIndex(c => /^id$/i.test(c.trim()));
  const heads = [values[h], values[h - 1] ?? []];
  const end = Math.min(...heads.map(r => { const i = r.findIndex((c, k) => k > idCol && /^(result|tester|note)/i.test(c.trim())); return i < 0 ? Infinity : i; }), values[h].length);
  const out: Items = {};
  for (const r of values.slice(h + 1)) {
    const id = (r[idCol] ?? '').trim();
    if (CHECKLIST_ID.test(id)) out[id] = hash(r.slice(idCol + 1, end));
  }
  return out;
}

/** Đọc mọi tab đã khai của dự án đang chạy (PROJECT) trên Google Sheet */
async function collect(autoLogin: boolean): Promise<{ sets: Record<string, Items>; labels: Record<string, { label: string; link: string }>; problems: string[] }> {
  const project = loadProjectConfig();
  const sets: Record<string, Items> = {};
  const labels: Record<string, { label: string; link: string }> = {};
  const problems: string[] = [];
  const jobs: { kind: SheetKind; tab?: string }[] = [
    ...tcSheets(project).map(s => ({ kind: 'function' as const, tab: s.sheet })),
    ...(['smoke', 'regression'] as const).map(k => ({ kind: k, tab: project.checklist?.tabs?.[k] })),
  ];
  for (const { kind, tab } of jobs) {
    const link = getSheetLink(kind);
    if (!link) continue; // bộ này chưa khai link Sheet → không có gì để so
    const key = `${kind}|${tab ?? ''}`;
    if (kind !== 'function' && !tab) { problems.push(`${KIND_LABEL[kind]}: chưa khai tab trong config.json → checklist.tabs.${kind}`); continue; }
    const r = await readSheetTab(parseSheetLink(link), tab, { autoLogin });
    if (!r.ok) { problems.push(`${KIND_LABEL[kind]} · ${tab ?? 'tab đầu'}: ${r.message}`); if (r.reason === 'no-session' || r.reason === 'expired') break; continue; }
    try {
      if (kind === 'function') {
        const tcs = valuesToTcs(tab!, r.values, project);
        sets[key] = Object.fromEntries(tcs.map(t => [t.id, hash([t.category, t.subCategory, t.objective, t.testData, t.preCondition, t.steps, t.expected, t.priority, t.autoManual].map(v => v ?? ''))]));
      } else sets[key] = checklistItems(r.values);
      labels[key] = { label: `${KIND_LABEL[kind]}${tab ? ` · ${tab}` : ''}`, link };
    } catch (e) { problems.push(`${KIND_LABEL[kind]} · ${tab}: ${(e as Error).message}`); }
  }
  return { sets, labels, problems };
}

const withTimeout = <T>(p: Promise<T>, ms: number) => new Promise<T>((resolve, reject) => { const t = setTimeout(() => reject(new Error('quá thời gian chờ Google')), ms); p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); }); });

/** So Sheet hiện tại với mốc. accept = ghi mốc mới từ Sheet hiện tại (tester xác nhận file trên máy đã khớp Sheet). */
export async function syncCheck(opts: { accept?: boolean; timeoutMs?: number; autoLogin?: boolean } = {}): Promise<SyncResult> {
  const { sets, labels, problems } = await withTimeout(collect(opts.autoLogin ?? true), opts.timeoutMs ?? 60_000);
  const snap = readSnap();
  const diffs: SetDiff[] = Object.entries(sets).map(([key, now]) => {
    const old = snap?.sets[key];
    const ids = Object.keys(now);
    return {
      key, label: labels[key].label, link: labels[key].link, baseline: !old,
      added: old ? ids.filter(i => !(i in old)) : [],
      removed: old ? Object.keys(old).filter(i => !(i in now)) : [],
      changed: old ? ids.filter(i => i in old && old[i] !== now[i]) : [],
    };
  });
  if (opts.accept) {
    if (problems.length) throw new Error(`Không ghi mốc vì chưa đọc được hết: ${problems.join(' | ')}`);
    fs.mkdirSync(path.dirname(snapPath()), { recursive: true });
    fs.writeFileSync(snapPath(), JSON.stringify({ savedAt: new Date().toISOString(), sets } satisfies Snap, null, 2) + '\n');
  }
  return { diffs, problems };
}

export const hasSnapshot = () => !!readSnap();
export const snapshotPath = snapPath;
