// Đọc / ghi file TC Excel kết quả auto.
//   Mặc định (không khai columnMap.result): kết quả nằm ở ROUND của chính file TC (TC_FILE) — common/tc/rounds.ts.
//   Khai columnMap.result (cách cũ): bản copy projects/<dự án>/results/*.xlsx (tạo bằng npm run fill-result).
// Dùng cho npm run fill-result / bug / verify-bug. Ghi từng ô ở mức XML (giống fill-result / bug): giữ nguyên định dạng, ô chọn, comment, hình vẽ.
// Không bao giờ ghi vào cột kết quả manual: chỉ ghi cột kết quả / Link Bugs của Round auto và cột Note (cách cũ: các cột auto khai trong columnMap).
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { projectDir, tcSheets, usesRounds, type ProjectConfig } from '../../project-config';
import { leftAligned, setCell, sheetPathOf } from './xlsx-edit';
import { detectRounds, mergeNote, pickRound, prepareRound } from './rounds';
import { assertOwnTcFile } from './tc-file';

/** roundCol / linkCol: chỉ khi dự án ghi vào Round — cột kết quả + cột Link Bugs của Round chứa kết quả hiện hành của TC */
export type ResultRow = { sheet: string; id: string; row: number; status: string; linkBugs: string; roundCol?: string; linkCol?: string };

/** Round auto đã ghi cho từng sheet (fill-result / verify-bug ghi): lượt đang dùng + danh sách cột kết quả của mọi Round auto */
export type RoundState = { screens: Record<string, { round: string; report: string; runAt: string; rounds: string[] }> };
const roundStateFile = () => path.join(projectDir(), 'report', 'round-state.json');
export const readRoundState = (): RoundState => (fs.existsSync(roundStateFile()) ? JSON.parse(fs.readFileSync(roundStateFile(), 'utf-8')) : { screens: {} });
export function writeRoundState(state: RoundState): void {
  fs.mkdirSync(path.dirname(roundStateFile()), { recursive: true });
  fs.writeFileSync(roundStateFile(), JSON.stringify(state, null, 2));
}

/** File TC Excel của dự án đang chạy (TC_FILE trong projects/<dự án>/.env) */
export function tcFileOf(project: ProjectConfig): string {
  const f = process.env[project.env.tcFile];
  if (!f || !fs.existsSync(f)) throw new Error(`Không thấy file TC Excel: ${project.env.tcFile} trong projects/${process.env.PROJECT}/.env`);
  assertOwnTcFile(f, project.env.tcFile);
  return f;
}

/** File Excel đang mở trong Excel (có file khoá ~$…) → dừng, tránh ghi đè lẫn nhau / mất dữ liệu */
export function assertNotOpen(file: string): void {
  const lock = path.join(path.dirname(file), `~$${path.basename(file)}`);
  if (fs.existsSync(lock)) throw new Error(`File đang mở trong Excel: ${path.basename(file)} → đóng file rồi chạy lại`);
}

/** Bản copy kết quả mới nhất trong results/ (cách cũ, theo giờ sửa file); chưa có → undefined */
export function latestResultCopy(): string | undefined {
  const dir = path.join(projectDir(), 'results');
  if (!fs.existsSync(dir)) return undefined;
  return fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.xlsx') && !f.startsWith('~$'))
    .map(f => path.join(dir, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
}

/** File chứa kết quả auto: dự án ghi vào Round → chính file TC; cách cũ → bản copy mới nhất trong results/ (chưa có → undefined) */
export function resultFile(project: ProjectConfig): string | undefined {
  return usesRounds(project) ? tcFileOf(project) : latestResultCopy();
}

/** Mỗi TC của các sheet trong tcSheet: dòng, kết quả auto (columnMap.result), Link Bugs (columnMap.linkBugs) */
export async function readResultRows(file: string, project: ProjectConfig): Promise<ResultRow[]> {
  if (usesRounds(project)) return readRoundRows(file, project);
  const idCol = project.columnMap.id;
  const resCol = project.columnMap.result;
  const linkCol = project.columnMap.linkBugs;
  if (!resCol) throw new Error('Chưa khai columnMap.result trong config.json');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const rows: ResultRow[] = [];
  for (const { sheet } of tcSheets(project)) {
    const ws = wb.getWorksheet(sheet);
    if (!ws) continue;
    for (let r = project.tcFirstRow; r <= ws.rowCount; r++) {
      const id = ws.getCell(`${idCol}${r}`).text.trim();
      if (!id) continue;
      rows.push({ sheet, id, row: r, status: ws.getCell(`${resCol}${r}`).text.trim(), linkBugs: linkCol ? ws.getCell(`${linkCol}${r}`).text.trim() : '' });
    }
  }
  return rows;
}

/** Ghi 1 ô auto (cột cấu hình `column` = 'result' | 'autoDate' | 'linkBugs' | 'autoNote') của 1 TC. Chỉ ghi vào file kết quả của dự án (resultFile). */
export async function writeResultCell(file: string, project: ProjectConfig, sheet: string, row: number, column: 'result' | 'autoDate' | 'linkBugs' | 'autoNote', value: string, at?: { col: string }): Promise<void> {
  const allowed = usesRounds(project) ? path.resolve(tcFileOf(project)) : path.resolve(projectDir(), 'results') + path.sep;
  const ok = usesRounds(project) ? path.resolve(file) === allowed : path.resolve(file).startsWith(allowed);
  if (!ok) throw new Error(`Chỉ được ghi vào file kết quả của dự án (${usesRounds(project) ? 'file TC' : 'bản copy trong results/'}), không phải ${file}`);
  assertNotOpen(file);
  if (usesRounds(project) && !at) throw new Error(`Dự án ghi vào Round: phải chỉ rõ cột của Round (at.col) khi ghi ${column}`);
  const col = at?.col ?? project.columnMap[column];
  if (!col) throw new Error(`Chưa khai columnMap.${column} trong config.json`);
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const wbXml = await zip.file('xl/workbook.xml')!.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')!.async('string');
  const sheetFile = sheetPathOf(wbXml, relsXml, sheet);
  zip.file(sheetFile, setCell(await zip.file(sheetFile)!.async('string'), `${col}${row}`, value), { createFolders: false });
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}


/**
 * Dự án ghi vào Round: với mỗi TC lấy kết quả HIỆN HÀNH = ô kết quả của Round auto mới nhất có kết quả khác trống / "-" / "Not Test"
 * (Round auto = Round do fill-result / verify-bug ghi, nhớ ở report/round-state.json; Round manual không tính). Link Bugs lấy ở cùng Round.
 * Không có kết quả nào → status = "Not Test" nếu Round auto mới nhất ghi "Not Test", không thì trống.
 */
async function readRoundRows(file: string, project: ProjectConfig): Promise<ResultRow[]> {
  const idCol = project.columnMap.id;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const state = readRoundState();
  const rows: ResultRow[] = [];
  for (const { sheet } of tcSheets(project)) {
    const ws = wb.getWorksheet(sheet);
    if (!ws) continue;
    const auto = detectRounds(ws, project.tcFirstRow).filter(r => (state.screens[sheet]?.rounds ?? []).includes(r.result)).reverse();
    for (let r = project.tcFirstRow; r <= ws.rowCount; r++) {
      const id = ws.getCell(`${idCol}${r}`).text.trim();
      if (!id) continue;
      const hit = auto.find(rd => { const v = ws.getCell(`${rd.result}${r}`).text.trim(); return v && v !== '-' && v !== 'Not Test'; });
      const rd = hit ?? auto.find(x => ws.getCell(`${x.result}${r}`).text.trim()) ?? auto[0];
      rows.push({
        sheet, id, row: r, roundCol: rd?.result, linkCol: rd?.link,
        status: rd ? ws.getCell(`${rd.result}${r}`).text.trim() : '',
        linkBugs: rd?.link ? ws.getCell(`${rd.link}${r}`).text.trim() : '',
      });
    }
  }
  return rows;
}

/**
 * Mở 1 Round MỚI trong sheet (cho verify-bug: kết quả verify ghi sang Round mới, không đè Round cũ): Round trống kế tiếp hoặc tạo mới,
 * bảo đảm có cột Note sau Round cuối, ghi ô tiêu đề 試験者 / 試験日 = header, ghi nhớ vào round-state. Trả cột kết quả / Link Bugs / Note.
 */
export async function openNewRound(file: string, project: ProjectConfig, sheet: string, header: string): Promise<{ title: string; result: string; link?: string; noteCol: string }> {
  assertNotOpen(file);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet(sheet);
  if (!ws) throw new Error(`Không có sheet "${sheet}" trong ${file}`);
  const rounds = detectRounds(ws, project.tcFirstRow);
  if (!rounds.length) throw new Error(`${sheet}: không thấy Round nào (tiêu đề dạng "１回目" / "Round 1") ở các dòng tiêu đề`);
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const wbXml = await zip.file('xl/workbook.xml')!.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')!.async('string');
  const sheetFile = sheetPathOf(wbXml, relsXml, sheet);
  let stylesXml = (await zip.file('xl/styles.xml')?.async('string')) ?? '';
  const leftOf = (style?: string) => {
    if (!style || !stylesXml) return style;
    const [out, st] = leftAligned(stylesXml, style);
    stylesXml = out;
    return st;
  };
  const prep = prepareRound(await zip.file(sheetFile)!.async('string'), ws, project.tcFirstRow, rounds, pickRound(rounds, 'new'), leftOf);
  zip.file(sheetFile, prep.headerRef ? setCell(prep.xml, prep.headerRef, header) : prep.xml, { createFolders: false });
  if (stylesXml) zip.file('xl/styles.xml', stylesXml, { createFolders: false });
  zip.file('xl/workbook.xml', /<calcPr[^>]*fullCalcOnLoad/.test(wbXml) ? wbXml : wbXml.replace(/<calcPr([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>'), { createFolders: false });
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  const state = readRoundState();
  const prev = state.screens[sheet];
  state.screens[sheet] = { round: prep.round.result, report: prev?.report ?? 'verify', runAt: new Date().toISOString(), rounds: [...new Set([...(prev?.rounds ?? []), prep.round.result])] };
  writeRoundState(state);
  return { title: prep.round.title, result: prep.round.result, link: prep.round.link, noteCol: prep.noteCol };
}

/** Ghi Auto Note của 1 TC vào cột Note: dòng đầu có nhãn "[…]" của auto được thay, ghi chú của tester giữ nguyên (mergeNote) */
export async function writeNoteCell(file: string, sheet: string, noteCol: string, row: number, note: string): Promise<void> {
  assertNotOpen(file);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const cur = wb.getWorksheet(sheet)?.getCell(`${noteCol}${row}`).text.trim() ?? '';
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const wbXml = await zip.file('xl/workbook.xml')!.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')!.async('string');
  const sheetFile = sheetPathOf(wbXml, relsXml, sheet);
  zip.file(sheetFile, setCell(await zip.file(sheetFile)!.async('string'), `${noteCol}${row}`, mergeNote(cur, note)), { createFolders: false });
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}
