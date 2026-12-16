// Đọc ngày trong ô Round của Google Sheet và trong tên sprint. Nhận 3 dạng (chốt 30/10, luôn đủ ngày / tháng / năm):
//   năm-tháng-ngày  2026-10-21 · 2026/10/21     (không nhầm được)
//   ngày/tháng/năm  21/10/2026
//   tháng/ngày/năm  10/21/2026
// Dạng có năm ở cuối mà cả hai số đầu đều ≤ 12 (vd. 03/11/2026) không phân biệt được nếu chỉ nhìn 1 ô: quyết định theo CẢ SHEET (detectOrder),
// vẫn không phân biệt được thì trả 'ambiguous', KHÔNG đoán.

export type Ymd = { y: number; m: number; d: number };
export type DateOrder = 'dmy' | 'mdy';

const YMD = /(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/;
const XXY = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/;

const valid = (y: number, m: number, d: number): Ymd | null => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? { y, m, d } : null;
};

export const ymdNum = (x: Ymd) => x.y * 10000 + x.m * 100 + x.d;
export const ymdText = (x: Ymd) => `${String(x.d).padStart(2, '0')}/${String(x.m).padStart(2, '0')}/${x.y}`;
export const ymdIso = (x: Ymd) => `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;

/** Thứ tự ngày / tháng của cả sheet, suy từ các ô ngày: có số đầu > 12 → ngày trước; số thứ hai > 12 → tháng trước.
 *  order = null khi không có ô nào quyết định (hoặc mâu thuẫn: conflict = true). Ô dạng năm đầu không tham gia. */
export function detectOrder(texts: string[]): { order: DateOrder | null; conflict: boolean } {
  let dmy = false;
  let mdy = false;
  for (const t of texts) {
    if (YMD.test(t) && !XXY.test(t)) continue;
    const m = XXY.exec(t);
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12) dmy = true;
    else if (b > 12 && a <= 12) mdy = true;
  }
  if (dmy && mdy) return { order: null, conflict: true };
  return { order: dmy ? 'dmy' : mdy ? 'mdy' : null, conflict: false };
}

/** Ngày trong 1 ô (chữ khác trong ô bị bỏ qua): Ymd, null = không có ngày hợp lệ, 'ambiguous' = có ngày nhưng không biết ngày / tháng cái nào trước */
export function resolveDate(text: string, order: DateOrder | null): Ymd | null | 'ambiguous' {
  const x = XXY.exec(text);
  if (x) {
    const a = Number(x[1]);
    const b = Number(x[2]);
    const y = Number(x[3]);
    if (a > 12) return valid(y, b, a);
    if (b > 12) return valid(y, a, b);
    if (!order) return a === b ? valid(y, a, b) : 'ambiguous';
    return order === 'dmy' ? valid(y, b, a) : valid(y, a, b);
  }
  const m = YMD.exec(text);
  return m ? valid(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

/** Ngày cuối của tên sprint, vd. "Sprint 9 (21/10/2026 – 03/11/2026)" → 03/11/2026. Tên sprint do người Việt viết nên mặc định ngày / tháng / năm;
 *  assumed = true khi phải mặc định (cả hai số ≤ 12) để người dùng thấy và sửa bằng --until. */
export function sprintEnd(label: string): { date: Ymd; assumed: boolean } | null {
  const all = [...label.matchAll(new RegExp(`${YMD.source}|${XXY.source}`, 'g'))];
  const last = all[all.length - 1];
  if (!last) return null;
  const text = last[0];
  const direct = resolveDate(text, null);
  if (direct && direct !== 'ambiguous') return { date: direct, assumed: false };
  const dmy = resolveDate(text, 'dmy');
  return dmy && dmy !== 'ambiguous' ? { date: dmy, assumed: true } : null;
}

/** Ngày đầu của tên sprint, vd. "Sprint 9 (21/10/2026 – 03/11/2026)" → 21/10/2026. Cùng cách đọc với sprintEnd. */
export function sprintStart(label: string): { date: Ymd; assumed: boolean } | null {
  const first = [...label.matchAll(new RegExp(`${YMD.source}|${XXY.source}`, 'g'))][0];
  if (!first) return null;
  const direct = resolveDate(first[0], null);
  if (direct && direct !== 'ambiguous') return { date: direct, assumed: false };
  const dmy = resolveDate(first[0], 'dmy');
  return dmy && dmy !== 'ambiguous' ? { date: dmy, assumed: true } : null;
}
