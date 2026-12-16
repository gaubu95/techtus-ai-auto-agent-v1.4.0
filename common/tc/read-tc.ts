import ExcelJS from 'exceljs';
import { tcSheets, type ProjectConfig } from '../../project-config';
import { assertColumnsNotShifted } from './tc-quality';
import { assertExcelFile, assertOwnTcFile } from './tc-file';

/** 1 TC đọc từ file TC manual theo bảng map cột (columnMap) trong config dự án. */
export type TC = {
  sheet: string;
  row: number;
  id: string;
  category: string;
  subCategory: string;
  objective: string;
  testData: string;
  preCondition: string;
  steps: string;
  expected: string;
  remark: string;
  /** Tag phân loại đã có sẵn trong file TC (P1–P4 / AUTO|MANUAL / lý do) — chỉ khi columnMap khai priority / autoManual / reason; trống = chưa phân loại */
  priority?: string;
  autoManual?: string;
  reason?: string;
};

const FIELDS = ['id', 'category', 'subCategory', 'objective', 'testData', 'preCondition', 'steps', 'expected', 'remark', 'priority', 'autoManual', 'reason'] as const;
/** Cột bị gộp ô trong file TC: ô trống = giống dòng phía trên. Cột khác: ô trống = không có. */
const MERGED_FIELDS = new Set(['category', 'subCategory']);

/** Giá trị hiển thị của ô: công thức → giá trị đã tính, rich text → nối chữ. */
function text(cell: ExcelJS.Cell): string {
  const v = cell.value as any;
  if (v == null) return '';
  if (typeof v === 'object') {
    if ('error' in v) return String(v.error ?? ''); // ô lỗi công thức (#N/A…): hiện đúng mã lỗi thay vì "[object Object]"
    if ('result' in v) return String((v.result && typeof v.result === 'object' && 'error' in v.result ? v.result.error : v.result) ?? '');
    if ('richText' in v) return v.richText.map((t: any) => t.text).join('');
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v);
}

/** Đọc TC của 1 sheet. Dòng không có mã TC (tiêu đề, tên màn) bị bỏ qua. File gốc không bị sửa. */
export async function readTCs(file: string, project: ProjectConfig): Promise<Map<string, TC[]>> {
  assertExcelFile(file);
  assertOwnTcFile(file);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheets = tcSheets(project).map(s => s.sheet);
  const out = new Map<string, TC[]>();
  for (const name of sheets) {
    const ws = wb.getWorksheet(name);
    if (!ws) throw new Error(`Không có sheet "${name}" trong ${file}. Các sheet có trong file: ${wb.worksheets.map(w => `"${w.name}"`).join(', ')} → sửa tcSheet trong projects/${process.env.PROJECT}/config.json cho đúng tên`);
    const carry: Record<string, string> = {};
    const tcs: TC[] = [];
    for (let r = project.tcFirstRow; r <= ws.rowCount; r++) {
      const rec: any = { sheet: name, row: r };
      for (const f of FIELDS) {
        const col = project.columnMap[f];
        let v = col ? text(ws.getCell(`${col}${r}`)).trim() : '';
        if (MERGED_FIELDS.has(f)) v = v ? (carry[f] = v) : carry[f] ?? '';
        rec[f] = v;
      }
      if (rec.id) tcs.push(rec as TC);
    }
    assertColumnsNotShifted(name, tcs, project.columnMap);
    out.set(name, tcs);
  }
  return out;
}
