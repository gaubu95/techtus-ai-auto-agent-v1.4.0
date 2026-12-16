// Dò bố cục file TC Excel để ĐỀ XUẤT tcSheet / tcFirstRow / columnMap cho config.json (người không rành kỹ thuật không tự điền được).
// Chỉ ĐỌC file (ExcelJS), không ghi gì; việc ghi vào config.json do scripts/detect-columns.ts làm sau khi tester xác nhận.
// Không dùng / không đổi read-tc.ts, bảng cột (columnMap) hay cách đọc TC — kết quả chỉ là gợi ý, readTCs vẫn đọc theo config.json như cũ.
import ExcelJS from 'exceljs';
import { TC_ID_PATTERN } from './tc-id';

export type FieldKey = 'id' | 'category' | 'subCategory' | 'objective' | 'testData' | 'preCondition' | 'steps' | 'expected' | 'remark';
/** Cột bắt buộc theo login-check: thiếu 1 trong 4 → công cụ không đọc được TC */
export const REQUIRED: FieldKey[] = ['id', 'objective', 'steps', 'expected'];

/** Tiêu đề cột (tiếng Anh + tiếng Nhật, theo mẫu file TC của team). Xét theo thứ tự này; mỗi ô tiêu đề chỉ thuộc 1 trường, mỗi trường lấy cột đầu tiên khớp từ trái sang */
const HEADERS: [FieldKey, RegExp][] = [
  ['subCategory', /sub[\s_-]*category|サブカテゴリ/i],
  ['category', /category|カテゴリ/i],
  ['id', /(^|[\s_])(code|id|no\.?|number)([\s_]|$)|tc\s*id|項番|項目番号|番号/i],
  ['preCondition', /pre[\s_-]*condition|前提|テスト条|事前/i],
  ['testData', /test[\s_-]*data|data[\s_-]*test|input[\s_-]*data|テストデータ|データテスト/i],
  ['steps', /\bsteps?\b|procedure|手順|operation|操作/i],
  ['expected', /expect|期待/i],
  ['objective', /objective|purpose|scenario|title|目的|客観|概要/i],
  ['remark', /remark|comment|note|備考/i],
];

export type SheetLayout = {
  sheet: string;
  /** Có giống bảng TC không (có dòng tiêu đề cột TC + có mã TC) */
  isTc: boolean;
  /** Lý do khi không phải bảng TC */
  reason?: string;
  headerRow?: number;
  tcFirstRow?: number;
  tcCount?: number;
  columnMap: Partial<Record<FieldKey, string>>;
  /** Cột bắt buộc không nhận ra */
  missing: FieldKey[];
};

export type Detection = {
  sheets: SheetLayout[];
  /** Bố cục chung (của đa số sheet TC) — config.json chỉ có MỘT bảng cột cho cả dự án */
  common?: { tcFirstRow: number; columnMap: Partial<Record<FieldKey, string>> };
  /** Sheet TC có bố cục khác bố cục chung (vd. thêm 1 cột) — đọc bằng bảng cột chung sẽ lệch cột */
  outliers: string[];
};

const colName = (n: number): string => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Chữ của ô: rich text → nối chữ, công thức → giá trị đã tính; ô gộp: ExcelJS trả chữ của ô gốc */
function text(cell: ExcelJS.Cell): string {
  const v = cell.value as any;
  if (v == null) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t: any) => t.text).join('');
    if ('result' in v) return String(v.result ?? '');
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return '';
    if ('error' in v) return '';
  }
  return String(v).replace(/\s+/g, ' ').trim();
}

const HEADER_SCAN_ROWS = 15;
const MAX_COLS = 40;

function detectSheet(ws: ExcelJS.Worksheet): SheetLayout {
  const base: SheetLayout = { sheet: ws.name, isTc: false, columnMap: {}, missing: [] };
  let best: { row: number; map: Partial<Record<FieldKey, string>>; hits: number } | undefined;
  for (let r = 1; r <= Math.min(HEADER_SCAN_ROWS, ws.rowCount); r++) {
    const map: Partial<Record<FieldKey, string>> = {};
    const used = new Set<number>();
    for (const [key, re] of HEADERS) {
      for (let c = 1; c <= Math.min(ws.columnCount, MAX_COLS); c++) {
        if (used.has(c)) continue;
        const t = text(ws.getCell(r, c));
        if (t && re.test(t)) { map[key] = colName(c); used.add(c); break; }
      }
    }
    const hits = Object.keys(map).length;
    if (hits >= 4 && (!best || hits > best.hits)) best = { row: r, map, hits };
  }
  if (!best) return { ...base, reason: 'không thấy dòng tiêu đề cột của bảng TC (Objective / Steps / Expected…)' };

  // Cột mã TC: theo tiêu đề; không có / không có mã hợp lệ nào bên dưới → lấy cột có nhiều mã đúng dạng nhất
  const idCount = (col: string) => { let n = 0; for (let r = best!.row + 1; r <= ws.rowCount; r++) if (TC_ID_PATTERN.test(text(ws.getCell(`${col}${r}`)))) n++; return n; };
  let idCol = best.map.id;
  if (!idCol || idCount(idCol) === 0) {
    let top = { col: '', n: 0 };
    for (let c = 1; c <= Math.min(ws.columnCount, MAX_COLS); c++) { const n = idCount(colName(c)); if (n > top.n) top = { col: colName(c), n }; }
    idCol = top.n ? top.col : undefined;
  }
  if (!idCol) return { ...base, headerRow: best.row, reason: 'có tiêu đề cột nhưng không thấy mã TC (dạng XX-123) ở cột nào' };
  best.map.id = idCol;

  let first = 0;
  let count = 0;
  for (let r = best.row + 1; r <= ws.rowCount; r++) {
    if (TC_ID_PATTERN.test(text(ws.getCell(`${idCol}${r}`)))) { if (!first) first = r; count++; }
  }
  return { sheet: ws.name, isTc: true, headerRow: best.row, tcFirstRow: first, tcCount: count, columnMap: best.map, missing: REQUIRED.filter(k => !best!.map[k]) };
}

const layoutKey = (l: SheetLayout) => JSON.stringify([l.tcFirstRow, Object.entries(l.columnMap).sort(([a], [b]) => a.localeCompare(b))]);

export async function detectLayout(file: string): Promise<Detection> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheets = wb.worksheets.map(detectSheet);
  const tc = sheets.filter(s => s.isTc);
  const groups = new Map<string, SheetLayout[]>();
  for (const s of tc) groups.set(layoutKey(s), [...(groups.get(layoutKey(s)) ?? []), s]);
  // Bố cục chung = nhóm có nhiều sheet nhất (hoà → nhóm nhiều TC nhất); nhóm thiếu cột bắt buộc không được chọn nếu còn nhóm đủ
  const ranked = [...groups.values()].sort((a, b) =>
    Number(a[0].missing.length > 0) - Number(b[0].missing.length > 0) || b.length - a.length || b.reduce((n, s) => n + (s.tcCount ?? 0), 0) - a.reduce((n, s) => n + (s.tcCount ?? 0), 0));
  const top = ranked[0];
  if (!top) return { sheets, outliers: [] };
  return {
    sheets,
    common: { tcFirstRow: top[0].tcFirstRow!, columnMap: top[0].columnMap },
    outliers: tc.filter(s => layoutKey(s) !== layoutKey(top[0])).map(s => s.sheet),
  };
}

/** Tên màn gợi ý từ tên sheet: chữ ASCII trong tên (vd. "タグ管理Tag management" → "tag-management"); tên toàn tiếng Nhật → screen-<số thứ tự>. Không trùng nhau */
export function suggestScreens(sheetNames: string[]): Record<string, string> {
  const used = new Set<string>();
  const out: Record<string, string> = {};
  sheetNames.forEach((name, i) => {
    let slug = name.replace(/[^\x20-\x7e]+/g, ' ').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug) slug = `screen-${i + 1}`;
    let s = slug;
    for (let n = 2; used.has(s); n++) s = `${slug}-${n}`;
    used.add(s);
    out[name] = s;
  });
  return out;
}
