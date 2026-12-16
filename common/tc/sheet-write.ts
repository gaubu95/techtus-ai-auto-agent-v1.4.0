// Ghi kết quả lượt chạy lên Google Sheet bằng cách nhờ Claude (chế độ nền `claude -p`) dùng connector Google Sheets.
// Script Node không có connector, nên gọi Claude làm hộ — 2 pha, vì ghi lên Sheet khó hoàn tác:
//   pha 1 (KẾ HOẠCH): Claude chỉ ĐỌC Sheet, in kế hoạch ghi (tab, Round, số TC, dòng Test Summary) — chưa ghi gì
//   pha 2 (GHI): chỉ chạy sau khi tester xác nhận kế hoạch; làm đúng kế hoạch + 6 bước ở README mục "TC lưu trên Google Sheet"
import path from 'path';
import { spawnSync } from 'child_process';
import { loadProjectConfig, projectDir } from '../../project-config';
import { parseSheetLink, readSheetTab } from '../google/sheet-read';
import { buildSheetResults, sheetResultsFile } from './sheet-results';
import { checkNewRound, roundInstruction, roundLayout, type RoundLayout } from './round-layout';
import { colIndex } from './sheet-tc';

const SHEETS = 'mcp__claude_ai_Google_Sheets__';
export const READ_TOOLS = ['get_spreadsheet', 'get_values'];
export const WRITE_TOOLS = [...READ_TOOLS, 'update_values', 'update_formulas', 'update_spreadsheet', 'insert_dimension'];

export type SheetWriteJob = {
  project: string;
  /** full | smoke | regression */
  kind: string;
  link: string;
  /** Checklist .md (smoke / regression): cho biết mã TC nào thuộc bộ; '' với Full */
  checklist: string;
  /** Tên điền vào ô 試験者 (tester nhập, xem tester-name.ts) */
  tester: string;
};

/** Round mới của từng tab Full nằm ở cột nào (script tính từ Sheet đọc bằng phiên Google của tester) + nội dung tab trước khi ghi để đối chiếu sau */
export type RoundTarget = { sheet: string; layout: RoundLayout; before: string[][] };
export type RoundPlanInfo = { targets: RoundTarget[]; lines: string[] };

export async function planRounds(j: SheetWriteJob): Promise<RoundPlanInfo> {
  const info: RoundPlanInfo = { targets: [], lines: [] };
  if (j.checklist) return info; // smoke / regression: khối Sprint, không có Round
  const built = buildSheetResults();
  const sheets = built?.sheets ?? [];
  const run = built ? { runAt: built.runAt, env: built.env, tester: j.tester } : undefined;
  const project = loadProjectConfig();
  for (const s of sheets) {
    const r = await readSheetTab(parseSheetLink(j.link), s.sheet);
    if (!r.ok) { info.lines.push(`Tab "${s.sheet}": script không đọc được Sheet (${r.message}) nên chưa tính được cột của Round mới. Tự tìm Round cuối của tab, thêm Round mới ngay sau nó, TUYỆT ĐỐI không ghi vào Round có sẵn.`); continue; }
    const layout = roundLayout(r.values, project.tcFirstRow, run);
    if (!layout) { info.lines.push(`Tab "${s.sheet}": không thấy tiêu đề Round dạng "N回目" trong ${project.tcFirstRow - 1} dòng đầu. Dừng và nói "CHƯA RÕ", không đoán.`); continue; }
    info.targets.push({ sheet: s.sheet, layout, before: r.values });
    info.lines.push(roundInstruction(s.sheet, layout));
  }
  return info;
}

/** Sau khi ghi: đọc lại từng tab, cột cũ không được đổi, Round mới phải có tiêu đề + kết quả. Trả các lỗi tìm thấy (rỗng = đúng). */
export async function verifyRounds(j: SheetWriteJob, info: RoundPlanInfo): Promise<string[]> {
  const project = loadProjectConfig();
  const idCol = project.columnMap.id ? colIndex(project.columnMap.id) : undefined;
  const out: string[] = [];
  for (const t of info.targets) {
    const r = await readSheetTab(parseSheetLink(j.link), t.sheet);
    if (!r.ok) { out.push(`${t.sheet}: không đọc lại được để đối chiếu (${r.message})`); continue; }
    checkNewRound(t.before, r.values, t.layout, project.tcFirstRow, idCol).forEach(p => out.push(`${t.sheet}: ${p}`));
  }
  return out;
}

const common = (j: SheetWriteJob, info?: RoundPlanInfo) => {
  // Bộ Full: dùng file kết quả đã điền đủ mọi TC của tab (TC không chạy = Not Test); smoke / regression chỉ ghi các TC trong checklist nên vẫn dùng results.json
  const full = !j.checklist && !!buildSheetResults();
  const results = path.relative(process.cwd(), full ? sheetResultsFile() : path.join(projectDir(), 'report', 'results.json'));
  return [
    `Dự án ${j.project}, bộ test ${j.kind}. Google Sheet đích: ${j.link}`,
    full
      ? `Kết quả để ghi: ${results} (mỗi sheet = 1 tab, ĐỦ mọi TC của tab theo thứ tự file TC; TC MANUAL và TC lượt này không chạy đã là "Not Test"). Ghi đủ từng dòng: ô kết quả của TC không được để trống.`
      : `Kết quả lượt chạy gần nhất: ${results} (mỗi dòng có tên màn, mã TC, trạng thái).`,
    'Chọn Round: lần đầu Auto ghi trong ngày thì BẮT BUỘC thêm Round MỚI ngay sau Round cuối cùng của bảng (kể cả khi Round cuối đang trống, của lượt manual hay của Auto ngày khác, hoặc giữa bảng có Round trống của người khác); không ghi vào Round có sẵn. Chạy lại Auto trong CÙNG ngày và cùng môi trường thì không thêm Round: cập nhật chính Round do Auto ghi hôm đó. Cột cụ thể của từng tab nằm ở các dòng "Tab …" ngay dưới, làm đúng như vậy. Độ rộng Round mới = độ rộng Round cuối (có Sheet 2 cột kết quả + Link Bugs, có Sheet 3 cột có Evidence).',
    ...(info?.lines ?? []),
    j.checklist ? `Bộ ${j.kind} chỉ gồm các TC trong checklist ${j.checklist} (cột Trace = mã TC gốc, cột màn để phân biệt mã trùng giữa các màn); chỉ ghi các TC đó, không ghi TC khác.` : 'Ghi mọi TC có trong kết quả lượt chạy.',
    'Quy trình ghi: đọc README.md mục "TC lưu trên Google Sheet", bước 3 (6 bước nhỏ). Tab của từng màn tìm theo tên màn trong kết quả.',
    'Không hỏi lại tester (đây là chế độ nền). Chỗ nào không rõ (không thấy tab, bố cục khác mẫu, cột không trống) thì DỪNG và nói "CHƯA RÕ: <lý do>", không đoán, không ghi.',
  ].join('\n');
};

/** AI đã đọc lại ô tester của Round mới và báo khớp (dòng "XONG: ô tester khớp") */
export const testerCellConfirmed = (text: string) => /XONG:\s*ô tester khớp/.test(text);

export function claude(prompt: string, tools: string[]) {
  const r = spawnSync('claude', ['-p', prompt, '--allowedTools', ...tools.map(t => SHEETS + t), 'Read', '--max-turns', '60'], { encoding: 'utf-8', timeout: 15 * 60 * 1000 });
  if (r.error) return { ok: false, text: `Không chạy được Claude (${r.error.message}). Cài / đăng nhập Claude Code, hoặc chat với AI để ghi.` };
  return { ok: r.status === 0, text: (r.stdout || r.stderr || '').trim() };
}

/** Pha 1: chỉ đọc, trả kế hoạch ghi (văn bản) */
export function planSheetWrite(j: SheetWriteJob, info?: RoundPlanInfo) {
  return claude(`${common(j, info)}\n\nVIỆC CỦA BẠN LÚC NÀY: lập KẾ HOẠCH, TUYỆT ĐỐI KHÔNG GHI. Chỉ đọc Sheet (tiêu đề dòng 1–5, cột Round). In kế hoạch ngắn: tab nào, Round sẽ ghi vào nằm ở cột nào, thêm mới hay cập nhật Round Auto cùng ngày (đúng như đã nêu ở trên), số TC, 3 dòng ví dụ (mã TC → trạng thái), dòng Test Summary sẽ cập nhật. Nếu có "CHƯA RÕ" thì nói ở dòng đầu.`, READ_TOOLS);
}

/** Pha 2: ghi đúng kế hoạch đã được tester xác nhận */
export function writeSheet(j: SheetWriteJob, plan: string, info?: RoundPlanInfo) {
  return claude(`${common(j, info)}\n\nTester ĐÃ XÁC NHẬN kế hoạch sau, hãy ghi đúng như vậy. Ô tester của Round mới là MỘT ô duy nhất, 2 dòng trong cùng ô ngăn bằng ký tự xuống dòng: \"試験者: ${j.tester}\" (dự án nhiều môi trường: thêm tên môi trường in hoa sau tên) rồi \"試験日: <ngày chạy>\" (ngày lấy từ runAt, cùng định dạng với ô 試験日 của Round liền trước); không ghi 試験日 sang ô hoặc hàng khác. Mở và làm theo mẫu common/tc/sheet-round-template.json (mẫu Round cho tab của màn và tab Test Summary: ô gộp, giá trị header, các kiểu chép, công thức) thay vì tự nghĩ cách chép; chỉ khi bố cục Sheet khác hẳn mẫu thì dừng và nói "CHƯA RÕ" (đủ 6 bước; bước 4 chép ĐỦ định dạng: PASTE_FORMAT, PASTE_DATA_VALIDATION, PASTE_CONDITIONAL_FORMATTING, thêm mergeCells cho từng ô gộp của Round nguồn dịch sang Round mới, màu Passed/Failed theo quy tắc conditionalFormats nguồn, độ rộng cột; bước 6 ĐỌC LẠI và SO với Round liền trước, cột-với-cột: màu nền header (dòng 1–5), danh sách ô gộp (header Round gộp ngang cả nhóm 3 cột, Evidence và Link Bugs gộp dọc), conditionalFormats, dataValidation, độ rộng cột. Chỗ nào lệch thì SỬA ngay rồi đọc lại, chỉ báo xong khi hết lệch; nếu Round đã có sẵn từ trước mà định dạng lệch thì cũng sửa như vậy; làm đúng như vậy cho CẢ tab Test Summary (nhóm cột Round mới ở dòng của màn và dòng tiêu đề: chép định dạng căn giữa, viền, màu từ nhóm Round trước); không ghi dòng/tab khác):\n\n${plan}\n\nCuối cùng in: các ô / dải ô đã ghi (tab, cột, dòng đầu–cuối) và bảng so định dạng Round mới với Round trước (khớp / đã sửa / không sửa được). Không tự mở Sheet (script sẽ hỏi tester có muốn mở không).\n\nĐọc lại ô tester của Round mới trước khi báo xong: phải là MỘT ô, 2 dòng (dòng 1 \"試験者: ${j.tester}\", dòng 2 \"試験日: <ngày>\"), đủ chữ Nhật, ô ngay dưới không bị ghi thêm. Đúng thì in một dòng \"XONG: ô tester khớp\". Sai (thiếu nhãn, thiếu dòng ngày, ngày nằm ở ô khác) thì sửa rồi đọc lại; không sửa được thì nói \"CHƯA RÕ: <lý do>\" và không in dòng XONG.`, WRITE_TOOLS);
}
