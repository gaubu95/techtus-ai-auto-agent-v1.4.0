// Giá trị một tab Google Sheet (mảng dòng × ô) → danh sách TC theo columnMap / tcFirstRow của dự án. Dùng chung cho import-sheet và sync-check.
import type { TC } from './read-tc';
import type { ProjectConfig } from '../../project-config';

const FIELDS = ['id', 'category', 'subCategory', 'objective', 'testData', 'preCondition', 'steps', 'expected', 'remark', 'priority', 'autoManual', 'reason'] as const;
const MERGED_FIELDS = new Set<string>(['category', 'subCategory']);

/** "B" → 1, "AA" → 26 (chỉ số cột từ 0, A = 0) */
export const colIndex = (letters: string) => [...letters.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** startRow / startCol = vị trí ô đầu tiên của `values` trên Sheet (đọc cả tab: dòng 1, cột 0) */
export function valuesToTcs(sheet: string, values: string[][], project: ProjectConfig, startRow = 1, startCol = 0): TC[] {
  const carry: Record<string, string> = {};
  const tcs: TC[] = [];
  values.forEach((cells, i) => {
    const row = startRow + i;
    if (row < project.tcFirstRow) return;
    const rec: any = { sheet, row };
    for (const f of FIELDS) {
      const col = project.columnMap[f];
      let v = col ? String(cells[colIndex(col) - startCol] ?? '').trim() : '';
      if (MERGED_FIELDS.has(f)) v = v ? (carry[f] = v) : carry[f] ?? '';
      rec[f] = v;
    }
    if (rec.id) tcs.push(rec as TC);
  });
  return tcs;
}
