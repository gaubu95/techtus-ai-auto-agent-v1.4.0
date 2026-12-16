// Kết quả để ghi lên Google Sheet Full: MỌI TC của tab (theo TC .md, đúng thứ tự file), không chỉ các TC có dòng trong report/results.json.
// results.json chỉ có dòng "Not Test" khi lượt chạy là cả màn; lượt chạy lẻ (Smoke, lọc Priority, chạy 1 thư mục) thiếu dòng của TC không chạy,
// AI nhìn results.json thì để trống ô của các TC đó. File này đã điền sẵn: TC MANUAL và TC lượt này không chạy = "Not Test", để AI chỉ việc ghi.
import fs from 'fs';
import path from 'path';
import { loadProjectConfig, projectDir, tcMdPath, tcSheets } from '../../project-config';
import { readTcMd } from './tc-md';

export type SheetResultRow = { id: string; status: string };
export type SheetResults = { runAt: string; report: string; /** môi trường của lượt chạy (dự án nhiều môi trường), '' nếu không có */ env: string; sheets: { sheet: string; rows: SheetResultRow[] }[] };

export const sheetResultsFile = () => path.join(projectDir(), 'report', 'sheet-results.json');

/** Dựng và ghi report/sheet-results.json từ lượt chạy gần nhất; undefined nếu chưa có lượt chạy. Màn không có trong lượt chạy thì bỏ qua. */
export function buildSheetResults(): SheetResults | undefined {
  const file = path.join(projectDir(), 'report', 'results.json');
  if (!fs.existsSync(file)) return undefined;
  const run = JSON.parse(fs.readFileSync(file, 'utf-8')) as { runAt: string; report: string; testEnv?: string; rows: { screen: string; id: string; status: string }[] };
  const project = loadProjectConfig();
  const sheets: SheetResults['sheets'] = [];
  for (const { sheet } of tcSheets(project)) {
    const ran = run.rows.filter(r => r.screen === sheet);
    if (!ran.length) continue;
    const byId = new Map(ran.map(r => [r.id, r.status]));
    const ids = readTcMd(tcMdPath(sheet, project)).map(r => r['TC ID']);
    const all = [...ids, ...ran.map(r => r.id).filter(id => !ids.includes(id))];
    sheets.push({ sheet, rows: all.map(id => ({ id, status: byId.get(id) ?? 'Not Test' })) });
  }
  const out: SheetResults = { runAt: run.runAt, report: run.report, env: (run.testEnv ?? '').toUpperCase(), sheets };
  fs.writeFileSync(sheetResultsFile(), JSON.stringify(out, null, 2));
  return out;
}
