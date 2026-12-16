// Kiểm chất lượng dữ liệu đọc từ file TC Excel (bước ①) — dùng chung cho readTCs (chặn lỗi nặng) và npm run export-tc (báo cáo).
import type { TC } from './read-tc';
import { TC_ID_PATTERN } from './tc-id';

const ERROR_TEXT = /^#(N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)/;
/** Mã TC đúng dạng của file TC .md (readTcMd chỉ nhận dòng có mã hợp lệ) — định nghĩa ở tc-id.ts */
export { TC_ID_PATTERN };

export type SheetIssues = {
  /** Mã TC xuất hiện từ 2 lần trở lên */
  duplicates: string[];
  /** Mã TC không đúng dạng (vd. TC-29, AD-CP01-001): dòng tiêu đề, tên màn, "Total"… — file TC .md sẽ bỏ qua các dòng này */
  oddIds: string[];
  /** TC trống Objective / Steps / Expected */
  empty: { objective: string[]; steps: string[]; expected: string[] };
  /** TC có ô chứa giá trị lỗi công thức (#N/A, #REF!…) — "mã TC: tên trường" */
  errorCells: string[];
};

export function inspectSheet(tcs: TC[]): SheetIssues {
  const ids = tcs.map(t => t.id);
  const FIELDS = ['objective', 'steps', 'expected', 'preCondition', 'testData'] as const;
  return {
    duplicates: [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))],
    oddIds: ids.filter(id => !TC_ID_PATTERN.test(id)),
    empty: {
      objective: tcs.filter(t => !t.objective).map(t => t.id),
      steps: tcs.filter(t => !t.steps).map(t => t.id),
      expected: tcs.filter(t => !t.expected).map(t => t.id),
    },
    errorCells: tcs.flatMap(t => FIELDS.filter(f => ERROR_TEXT.test(t[f].trim())).map(f => `${t.id}: ${f}`)),
  };
}

/**
 * Nghi cột bị lệch (vd. ai đó chèn / xoá cột trong Excel mà bảng map cột trong config.json không đổi):
 * từ 5 TC trở lên mà hơn nửa số TC trống Objective HOẶC hơn nửa trống Expected → ném lỗi, không đọc tiếp.
 * (Một TC thiếu Steps là chuyện thường nên Steps không dùng để kết luận.)
 * Bỏ qua kiểm tra này (biết chắc file đúng): đặt biến môi trường SKIP_TC_CHECK=1.
 */
export function assertColumnsNotShifted(sheet: string, tcs: TC[], columnMap: Record<string, string>) {
  if (process.env.SKIP_TC_CHECK === '1' || tcs.length < 5) return;
  const noObjective = tcs.filter(t => !t.objective).length;
  const noExpected = tcs.filter(t => !t.expected).length;
  if (noObjective / tcs.length > 0.5 || noExpected / tcs.length > 0.5) {
    throw new Error(
      `Sheet "${sheet}": ${noObjective}/${tcs.length} TC trống Objective, ${noExpected}/${tcs.length} TC trống Expected — nghi bảng map cột trong config.json ` +
        `(columnMap: objective=${columnMap.objective}, expected=${columnMap.expected}, tcFirstRow) không còn khớp file Excel (có ai chèn / xoá cột hoặc dòng không?). ` +
        'Sửa columnMap / tcFirstRow rồi chạy lại; nếu chắc file đúng thì đặt SKIP_TC_CHECK=1.',
    );
  }
}
