// Kết quả hiện hành của từng TC trên Google Sheet, theo NGÀY của Round (chốt 30/10): với mỗi TC lấy ô kết quả ở Round có ngày mới nhất
// (không quá ngày kết thúc sprint); ô trống / "-" / "Not Test" thì xét Round trước đó (cùng cách `verify-bug` xác định kết quả hiện hành).
// Chỉ ĐỌC giá trị đã đọc từ Sheet (mảng dòng × ô, dòng 1 = values[0], như readSheetTab). Round = cột có tiêu đề "N回目" / "Round N"; ngày nằm trong ô tester
// ngay dưới tiêu đề ("試験者: <tên>" xuống dòng "試験日: <ngày>", xem round-header.ts); nhiều người test chung 1 cột vẫn là 1 ngày.
import { detectOrder, resolveDate, ymdNum, type DateOrder, type Ymd } from './dates';

const ROUND_TITLE = /^[0-9０-９]+\s*回目$|^Round\s*\d+$/i;
const TESTER_CELL = /試験者|試験日|Playwright|^\s*[:：]/;
const SKIP = new Set(['', '-', 'not test', 'chưa chạy']);
const KNOWN: Record<string, string> = { passed: 'Passed', failed: 'Failed', blocked: 'Blocked', pending: 'Pending', pass: 'Passed', fail: 'Failed' };

/** Giá trị ô kết quả: value = kết quả chuẩn; skip = ô trống / "-" / Not Test (xét Round trước); unknown = chữ ngoài danh sách (không tự đoán) */
export function normalizeResult(raw: string): { value?: string; skip?: boolean; unknown?: string } {
  const t = raw.trim();
  if (SKIP.has(t.toLowerCase())) return { skip: true };
  const v = KNOWN[t.toLowerCase()];
  return v ? { value: v } : { unknown: t };
}

export type SheetRound = { title: string; col: number; headerCell: string; dateText: string };
export type RoundUse = SheetRound & { date: Ymd | null; status: 'used' | 'no-date' | 'ambiguous' | 'after-until' };
export type TcResult = { id: string; row: number; value: string; round: string; date: Ymd };
export type PickOutcome = {
  rounds: RoundUse[];
  order: DateOrder | null;
  orderConflict: boolean;
  results: Map<string, TcResult>;
  /** TC có chữ lạ ở ô của Round mới nhất (không ghi kết quả cho TC đó) */
  unknown: { id: string; round: string; value: string }[];
  /** TC trong sheet có id nhưng không Round nào dùng được cho kết quả hợp lệ (bình thường với TC chưa chạy) */
  noResult: number;
};

const colName = (i: number) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Các Round của tab (nhận diện giống checkRoundHeaders: tiêu đề nằm ở các dòng trước dòng TC đầu, ô tester là ô có 試験者 / 試験日 ngay dưới tiêu đề) */
export function findSheetRounds(values: string[][], tcFirstRow: number): SheetRound[] {
  const cell = (r: number, c: number) => String(values[r - 1]?.[c] ?? '');
  const lastHeadRow = Math.max(1, tcFirstRow - 1);
  const out: SheetRound[] = [];
  for (let r = 1; r < lastHeadRow; r++) {
    for (let c = 0; c < (values[r - 1]?.length ?? 0); c++) {
      const title = cell(r, c).trim();
      if (!ROUND_TITLE.test(title)) continue;
      let tRow = 0;
      for (let rr = r + 1; rr <= lastHeadRow && !tRow; rr++) if (TESTER_CELL.test(cell(rr, c))) tRow = rr;
      const text = tRow ? cell(tRow, c) : '';
      const line = text.split(/\r?\n/).find(l => /試験日/.test(l)) ?? text;
      out.push({ title, col: c, headerCell: tRow ? `${colName(c)}${tRow}` : `${colName(c)}${r}`, dateText: line.trim() });
    }
  }
  return out.sort((a, b) => a.col - b.col);
}

/**
 * Kết quả hiện hành của mọi TC trong tab. `until` = ngày kết thúc sprint (Round sau ngày này không dùng), `order` = thứ tự ngày / tháng ép sẵn
 * (không có thì suy từ chính các ô ngày của sheet). Round không đọc được ngày, hoặc ngày nhập nhằng, bị loại và nằm trong `rounds` kèm lý do.
 */
export function pickLatestResults(values: string[][], tcFirstRow: number, idCol: number, opts: { until?: Ymd; order?: DateOrder } = {}): PickOutcome {
  const found = findSheetRounds(values, tcFirstRow);
  const det = detectOrder(found.map(r => r.dateText));
  const order = opts.order ?? det.order;
  const rounds: RoundUse[] = found.map(r => {
    const d = resolveDate(r.dateText, order);
    if (d === 'ambiguous') return { ...r, date: null, status: 'ambiguous' as const };
    if (!d) return { ...r, date: null, status: 'no-date' as const };
    if (opts.until && ymdNum(d) > ymdNum(opts.until)) return { ...r, date: d, status: 'after-until' as const };
    return { ...r, date: d, status: 'used' as const };
  });
  // Mới nhất trước: ngày giảm dần; cùng ngày thì cột bên phải (Round sau) trước
  const usable = rounds.filter(r => r.status === 'used').sort((a, b) => ymdNum(b.date!) - ymdNum(a.date!) || b.col - a.col);
  const results = new Map<string, TcResult>();
  const unknown: PickOutcome['unknown'] = [];
  let noResult = 0;
  for (let r = tcFirstRow; r <= values.length; r++) {
    const id = String(values[r - 1]?.[idCol] ?? '').trim();
    if (!id) continue;
    let done = false;
    for (const round of usable) {
      const n = normalizeResult(String(values[r - 1]?.[round.col] ?? ''));
      if (n.skip) continue;
      if (n.unknown !== undefined) unknown.push({ id, round: round.title, value: n.unknown });
      else results.set(id, { id, row: r, value: n.value!, round: round.title, date: round.date! });
      done = true;
      break;
    }
    if (!done) noResult++;
  }
  return { rounds, order, orderConflict: det.conflict, results, unknown, noResult };
}
