// Ghi kết quả auto vào file TC Excel: npm run fill-result [<dự án>]
//   Mặc định (không khai columnMap.result; họp 15/10): ghi THẲNG vào ROUND của file TC — xem fillAutoGroup cuối file, common/tc/rounds.ts.
//   Các dòng dưới đây = cách cũ (khai columnMap.result): ghi vào BẢN COPY.
//   Đọc projects/<dự án>/report/results.json (report của lượt chạy gần nhất ghi ra — cùng status với report HTML)
//   → chép file TC Excel (TC_FILE trong projects/<dự án>/.env) sang projects/<dự án>/results/<tên file> - Auto <ngày-giờ>.xlsx
//   → ghi Passed / Failed / Blocked / Pending / Not Test vào cột columnMap.result của các màn (sheet) đã chạy,
//     ô resultHeaderCell ghi "試験者: Auto (Playwright)" + ngày chạy.
//   → cột columnMap.autoNote (cột mới chỉ có ở bản copy, tiêu đề ở ô autoNoteHeaderCell, nằm trong nhóm tiêu đề của lượt auto):
//     chỉ TC Failed / Blocked / Pending, tiếng Anh có nhãn — phân loại của Healer (report/classification.json, rules/healer.md §5)
//     nếu có, không có → note của report ([Unclear] / [Flaky] / [Blocked] / [Pending]). Passed / Not Test để trống.
// Chặn ghi nhầm từ lượt chạy lẻ: report/results.json bị ghi đè sau MỖI lượt (kể cả lượt chỉ chạy 1 TC), ghi từ lượt đó sẽ biến mọi TC còn lại
// thành "Not Test". Màn nào chỉ chạy dưới nửa số TC AUTO đã có script → từ chối, trừ khi thêm --allow-partial (vd. lượt Smoke P1 cố ý).
// Giữ lại phần do bước sau ghi vào bản copy (không mất khi chạy lại lệnh này): mã bug ở cột Link Bugs (npm run bug / verify-bug) và
// kết quả "Passed" + Auto Note "[Verified] …" do verify-bug ghi (chỉ khi chạy lại cho CÙNG lượt chạy → cùng tên file). Lượt chạy mới:
// chỉ mang Link Bugs từ bản copy gần nhất sang.
// File gốc KHÔNG bị sửa. Không ghi Evidence / Link Bugs. Cột kết quả manual (vd １回目) giữ nguyên.
// Chỉ sửa đúng các ô kết quả trong file (không đọc rồi ghi lại cả file) → giữ nguyên định dạng, ô chọn, comment, hình vẽ.
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { loadProjectConfig, projectDir, projectEnvs, tcMdPath, useRunEnv, usesRounds } from '../project-config';
import { readTCs } from '../common/tc/read-tc';
import { addMerge, ensureColWidth, leftAligned, mergeOf, setCell, sheetPathOf, styleOf } from '../common/tc/xlsx-edit';
import { countRoundTitles, detectRounds, mergeNote, pickRound, prepareRound } from '../common/tc/rounds';
import { assertNotOpen, readRoundState, writeRoundState } from '../common/tc/result-file';
import { setTcMdCell } from '../common/tc/tc-md';
import { roundHeaderText } from '../common/tc/round-header';
import { askTester } from '../common/tc/tester-name';
import { resultsFileFor } from '../common/tc/run-results';
import { scanBuffers, secretsOf } from '../common/tc/secret-scan';
import { rejectUnknownFlags } from '../common/cli-flags';
import { assertOwnTcFile } from '../common/tc/tc-file';

/** Dưới mức này (tỉ lệ TC AUTO có script đã chạy) → coi là lượt chạy lẻ */
const PARTIAL_RATIO = 0.5;
type Result = { screen: string; id: string; status: string; reason: string; note?: string };
const STATUSES = ['Passed', 'Failed', 'Blocked', 'Pending', 'Not Test'];
const pad = (n: number) => String(n).padStart(2, '0');
const AUTO_NOTE_TITLE = 'Auto Note';
const AUTO_NOTE_WIDTH = 50;
(async () => {
  rejectUnknownFlags(['allow-partial', 'new-round', 'same-round'], ['tester']);
  const argProject = process.argv.slice(2).find(a => !a.startsWith('--'));
  if (argProject) process.env.PROJECT = argProject;
  const allowPartial = process.argv.includes('--allow-partial');
  // Lượt cần ghi: report/results.json (gần nhất), hoặc RUN_ID=<giờ> → bản sao trong report/runs/ (common/tc/run-results.ts)
  const { file: resultsFile, picked } = resultsFileFor(path.join(projectDir(), 'report'));
  const runLabel = picked ? `lượt ${picked} (RUN_ID)` : 'lượt chạy gần nhất (report/results.json)';
  // Nhiều môi trường: theo môi trường của lượt chạy (results.json → testEnv), không phải môi trường mặc định
  if (fs.existsSync(resultsFile)) useRunEnv(JSON.parse(fs.readFileSync(resultsFile, 'utf-8')).testEnv, runLabel);
  const project = loadProjectConfig();
  await askTester(); // ô 試験者 của Round: hỏi tester (hoặc --tester / TESTER_NAME)
  if (!usesRounds(project)) assertOwnColumns(project);
  const col = project.columnMap.result;
  const tcFile = process.env[project.env.tcFile];
  if (!tcFile || !fs.existsSync(tcFile)) throw new Error(`Không thấy file TC Excel: ${project.env.tcFile} trong projects/${process.env.PROJECT}/.env`);
  assertOwnTcFile(tcFile, project.env.tcFile);
  if (!fs.existsSync(resultsFile)) throw new Error('Chưa có kết quả: chạy test trước (npm test …), report sẽ ghi report/results.json');
  const results: { runAt: string; env: string; report: string; rows: Result[]; summary?: { screen: string; scripted: number; ran: number }[] } = JSON.parse(fs.readFileSync(resultsFile, 'utf-8'));
  if (!results.rows.length) throw new Error(`${runLabel} (${results.runAt}, ${results.report}) không có TC nào chạy nên không ghi gì. Mở báo cáo xem lỗi (thường là đăng nhập hoặc site không vào được), sửa rồi chạy lại npm test.`);
  const runAt = new Date(results.runAt);
  if (picked) console.log(`Ghi ${runLabel} · report ${results.report}`);

  // Lượt chạy lẻ? (chỉ vài TC trong số TC AUTO đã có script) → không ghi, trừ khi --allow-partial.
  // Ghi vào Round: chỉ cập nhật TC đã chạy, TC khác giữ kết quả cũ → không cần chặn.
  const partial = (results.summary ?? []).filter(s => s.scripted > 0 && s.ran < s.scripted * PARTIAL_RATIO);
  if (partial.length && !allowPartial && !usesRounds(project)) {
    const lines = partial.map(s => `  - ${s.screen}: chỉ chạy ${s.ran} / ${s.scripted} TC AUTO có script`).join('\n');
    throw new Error(
      `Lượt chạy trong report/results.json (${results.runAt}, ${results.report}) có vẻ là lượt chạy LẺ:\n${lines}\n` +
        'Ghi từ lượt này sẽ biến các TC còn lại thành "Not Test" và đè kết quả cũ trong bản copy.\n' +
        `→ Chạy lại cả màn: npm test ${process.env.PROJECT} <màn>, rồi chạy lại lệnh này.\n` +
        '→ Nếu cố ý ghi lượt chạy một phần (vd. Smoke P1): thêm --allow-partial.',
    );
  }

  // Phân loại TC Failed của Healer — chỉ dùng khi thuộc đúng lượt chạy của results.json
  const noteCol = project.columnMap.autoNote;
  const classFile = path.join(projectDir(), 'report', 'classification.json');
  const cls: { report: string; rows: Record<string, string> } | undefined = fs.existsSync(classFile) ? JSON.parse(fs.readFileSync(classFile, 'utf-8')) : undefined;
  const classified = cls?.report === results.report ? cls.rows : {};
  const classNote = cls && cls.report !== results.report ? `⚠️ report/classification.json thuộc lượt ${cls.report}, không phải lượt này → không dùng (Healer phân loại lại sau lượt chạy cuối)` : '';
  /** Nội dung cột Auto Note: chỉ khi tester cần làm gì đó (Failed / Blocked / Pending); results.json cũ chưa có note → ghép nhãn với lý do */
  const NOTE_TAG: Record<string, string> = { Failed: '[Unclear] Not analyzed yet', Blocked: '[Blocked]', Pending: '[Pending]' };
  const noteOf = (r: Result) =>
    !NOTE_TAG[r.status] ? ''
    : (r.status === 'Failed' && classified[r.id]) || r.note || (r.status === 'Failed' ? NOTE_TAG.Failed : `${NOTE_TAG[r.status]} ${r.reason}`.trim());

  // Dòng của từng TC trong file Excel (đọc, không ghi)
  const tcs = await readTCs(tcFile, project);
  const wbRead = new ExcelJS.Workbook();
  await wbRead.xlsx.readFile(tcFile);

  const zip = await JSZip.loadAsync(fs.readFileSync(tcFile));
  const wbXml = await zip.file('xl/workbook.xml')!.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')!.async('string');
  const sheetPath = (name: string) => sheetPathOf(wbXml, relsXml, name);
  // Ô Auto Note: định dạng của ô Link Bugs cùng dòng nhưng căn trái (câu dài, đọc dễ hơn)
  let stylesXml = (await zip.file('xl/styles.xml')?.async('string')) ?? '';
  const leftOf = (style?: string) => {
    if (!style || !stylesXml) return style;
    const [out, s] = leftAligned(stylesXml, style);
    stylesXml = out;
    return s;
  };

  if (usesRounds(project)) {
    await fillAutoGroup({ project, tcFile, zip, wbXml, sheetPath, wbRead, tcs, results, runAt, noteOf, classified, classNote, leftOf, getStyles: () => stylesXml });
    // File TC nằm trong git và vừa được ghi → nhắc ngay nếu còn chứa mật khẩu / tài khoản từ .env (kể cả chuỗi ẩn), trước khi tester commit
    const leak = await scanBuffers([{ name: path.relative(process.cwd(), tcFile), read: () => fs.readFileSync(tcFile) }], secretsOf(process.env.PROJECT!, path.join(projectDir(), '.env'))).catch(() => ({ hits: [] }));
    if (leak.hits.length) console.log(`\n⚠️  File TC còn chứa giá trị bí mật từ .env (${[...new Set(leak.hits.map(h => h.name))].join(', ')}) — xoá khỏi file TC trước khi commit (kể cả chuỗi ẩn trong Excel).`);
    return;
  }

  // Bản copy đầu ra + bản copy trước đó (để giữ lại Link Bugs / kết quả verify, tránh mất khi chạy lại)
  const outDir = path.join(projectDir(), 'results');
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = `${runAt.getFullYear()}${pad(runAt.getMonth() + 1)}${pad(runAt.getDate())}-${pad(runAt.getHours())}${pad(runAt.getMinutes())}`;
  const out = path.join(outDir, `${path.basename(tcFile, '.xlsx')} - Auto ${stamp}.xlsx`);
  if (path.resolve(out) === path.resolve(tcFile)) throw new Error('Không ghi đè file TC gốc');
  const sameRun = fs.existsSync(out);
  const prevFile = sameRun
    ? out
    : fs.readdirSync(outDir).filter(f => f.endsWith('.xlsx') && !f.startsWith('~$')).map(f => path.join(outDir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  const linkCol = project.columnMap.linkBugs;
  const carry = new Map<string, { linkBugs: string; result: string; note: string }>();
  if (prevFile) {
    try {
      const wbPrev = new ExcelJS.Workbook();
      await wbPrev.xlsx.readFile(prevFile);
      for (const [screen, list] of tcs) {
        const wsPrev = wbPrev.getWorksheet(screen);
        if (!wsPrev) continue;
        for (const t of list) {
          carry.set(`${screen}|${t.id}`, {
            linkBugs: linkCol ? wsPrev.getCell(`${linkCol}${t.row}`).text.trim() : '',
            result: wsPrev.getCell(`${col}${t.row}`).text.trim(),
            note: noteCol ? wsPrev.getCell(`${noteCol}${t.row}`).text.trim() : '',
          });
        }
      }
    } catch {
      carry.clear(); // bản copy cũ đọc không được → không giữ gì, ghi mới như trước
    }
  }
  let carriedLinks = 0;
  let carriedVerified = 0;

  const screens = [...new Set(results.rows.map(r => r.screen))];
  const summary: string[] = [];
  for (const screen of screens) {
    const sheetTcs = tcs.get(screen);
    if (!sheetTcs) {
      summary.push(`- ${screen}: không phải sheet trong config (tcSheet) → bỏ qua`);
      continue;
    }
    const file = sheetPath(screen);
    let xml = await zip.file(file)!.async('string');
    const ws = wbRead.getWorksheet(screen)!;
    const counts: Record<string, number> = {};
    let overwritten = 0;
    let classifiedCount = 0;
    const missing: string[] = [];
    for (const r of results.rows.filter(x => x.screen === screen)) {
      if (!STATUSES.includes(r.status)) throw new Error(`${r.id}: status lạ "${r.status}"`);
      const tc = sheetTcs.find(t => t.id === r.id);
      if (!tc) {
        missing.push(r.id);
        continue;
      }
      const ref = `${col}${tc.row}`;
      const old = ws.getCell(ref).text.trim();
      if (old && old !== '-' && old !== r.status) overwritten++;
      xml = setCell(xml, ref, r.status);
      // Ô mới → lấy định dạng ô Link Bugs (hoặc ô kết quả) cùng dòng: viền / xuống dòng giống cột kế bên
      if (noteCol) xml = setCell(xml, `${noteCol}${tc.row}`, noteOf(r), leftOf(styleOf(xml, `${project.columnMap.linkBugs ?? col}${tc.row}`)));
      if (classified[r.id] && r.status === 'Failed') classifiedCount++;
      let finalStatus = r.status;
      const kept = carry.get(`${screen}|${r.id}`);
      if (kept) {
        // Mã bug đã ghi (npm run bug / verify-bug) — giữ lại
        if (linkCol && kept.linkBugs) { xml = setCell(xml, `${linkCol}${tc.row}`, kept.linkBugs); carriedLinks++; }
        // Kết quả verify-bug (Failed → Passed + "[Verified] …") của CÙNG lượt chạy — giữ lại, không để lượt ghi này đè về Failed
        if (sameRun && r.status === 'Failed' && kept.result === 'Passed' && kept.note.startsWith('[Verified]')) {
          xml = setCell(xml, ref, 'Passed');
          if (noteCol) xml = setCell(xml, `${noteCol}${tc.row}`, kept.note);
          finalStatus = 'Passed';
          carriedVerified++;
        }
      }
      counts[finalStatus] = (counts[finalStatus] ?? 0) + 1;
    }
    if (project.resultHeaderCell)
      xml = setCell(xml, project.resultHeaderCell, roundHeaderText(`${pad(runAt.getDate())}/${pad(runAt.getMonth() + 1)}/${runAt.getFullYear()}`));
    if (noteCol) {
      const head = project.autoNoteHeaderCell;
      if (head) {
        // Tiêu đề giống ô tiêu đề cột kế bên (Link Bugs): cùng định dạng, cùng kiểu gộp dòng (vd P3:P4 → Q3:Q4)
        const side = head.replace(/^[A-Z]+/, project.columnMap.linkBugs ?? col);
        xml = setCell(xml, head, AUTO_NOTE_TITLE, styleOf(xml, side));
        const m = mergeOf(xml, side)?.match(/^[A-Z]+(\d+):[A-Z]+(\d+)$/);
        if (m && m[1] !== m[2]) {
          for (let r = Number(m[1]) + 1; r <= Number(m[2]); r++) xml = setCell(xml, `${noteCol}${r}`, '', styleOf(xml, `${project.columnMap.linkBugs ?? col}${r}`));
          xml = addMerge(xml, `${noteCol}${m[1]}:${noteCol}${m[2]}`);
        }
        // Nhóm tiêu đề của lượt auto phía trên (vd ２回目 gộp N1:P2) → kéo sang cột Auto Note (N1:Q2): cột thuộc lượt auto, không lẫn với lượt manual
        const group = mergeOf(xml, `${col}1`)?.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
        if (group && group[3] === (project.columnMap.linkBugs ?? col)) {
          for (let r = Number(group[2]); r <= Number(group[4]); r++) xml = setCell(xml, `${noteCol}${r}`, '', styleOf(xml, `${group[3]}${r}`));
          xml = xml.replace(`<mergeCell ref="${group[0]}"`, `<mergeCell ref="${group[1]}${group[2]}:${noteCol}${group[4]}"`);
        }
      }
      xml = ensureColWidth(xml, noteCol, AUTO_NOTE_WIDTH);
    }
    zip.file(file, xml, { createFolders: false });
    const notInReport = sheetTcs.filter(t => !results.rows.some(r => r.screen === screen && r.id === t.id)).map(t => t.id);
    summary.push(
      `- ${screen}: ${STATUSES.filter(s => counts[s]).map(s => `${s} ${counts[s]}`).join(' · ')}` +
        (noteCol && counts.Failed ? ` · Auto Note: ${classifiedCount}/${counts.Failed} TC Failed đã phân loại, còn lại Unclear / Flaky` : '') +
        (overwritten ? ` · ghi đè ${overwritten} ô kết quả manual cũ của cột này (bản copy; cột chỉ giữ kết quả auto — tester chốt 08/10)` : '') +
        (missing.length ? ` · ⚠️ mã không có trong Excel: ${missing.join(', ')}` : '') +
        (notInReport.length ? ` · ⚠️ TC trong Excel không có trong report (để nguyên): ${notInReport.join(', ')}` : ''),
    );
  }
  // Excel tính lại công thức (vd sheet Test Summary đếm Passed / Failed) khi mở file
  if (stylesXml) zip.file('xl/styles.xml', stylesXml, { createFolders: false });
  zip.file('xl/workbook.xml', /<calcPr[^>]*fullCalcOnLoad/.test(wbXml) ? wbXml : wbXml.replace(/<calcPr([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>'), { createFolders: false });

  fs.writeFileSync(out, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  if (carriedLinks || carriedVerified) summary.push(`- Giữ lại từ bản copy trước (${path.basename(prevFile!)}): ${carriedLinks} mã bug (Link Bugs)${carriedVerified ? ` · ${carriedVerified} kết quả đã verify (Passed)` : ''}`);
  console.log(`Lượt chạy: ${results.runAt} (${results.env}) · report ${results.report}\nCột kết quả: ${col}${noteCol ? ` · Auto Note: ${noteCol}` : ' · chưa khai columnMap.autoNote → không ghi Auto Note'}\n${[...summary, classNote].filter(Boolean).join('\n')}\n\nFile: ${path.relative(process.cwd(), out)}`);
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});

type FillArgs = {
  project: ReturnType<typeof loadProjectConfig>;
  tcFile: string;
  zip: JSZip;
  wbXml: string;
  sheetPath: (name: string) => string;
  wbRead: ExcelJS.Workbook;
  tcs: Awaited<ReturnType<typeof readTCs>>;
  results: { runAt: string; env: string; report: string; rows: Result[]; summary?: { screen: string; scripted: number; ran: number }[] };
  runAt: Date;
  noteOf: (r: Result) => string;
  classified: Record<string, string>;
  classNote: string;
  leftOf: (s?: string) => string | undefined;
  getStyles: () => string;
};

/**
 * Dự án nhiều môi trường: môi trường không phải mặc định phải khai cột kết quả riêng (environments.<môi trường>.columnMap.result …),
 * nếu không lượt STG sẽ ghi đè kết quả QA trong cùng bộ cột.
 */
function assertOwnColumns(project: ReturnType<typeof loadProjectConfig>) {
  const envs = projectEnvs(project);
  const env = process.env.TEST_ENV;
  if (envs.length < 2 || env === envs[0]) return;
  const raw = JSON.parse(fs.readFileSync(path.join(projectDir(), 'config.json'), 'utf-8'));
  const own = raw.environments[env!]?.columnMap?.result;
  const base = raw.environments[envs[0]]?.columnMap?.result || raw.columnMap?.result;
  if (!own || own === base)
    throw new Error(`Môi trường ${env!.toUpperCase()} chưa khai bộ cột Auto riêng → ghi sẽ đè kết quả ${envs[0].toUpperCase()}.\n` +
      `   Khai trong config.json → environments.${env}.columnMap: result / autoDate / autoEvidence / linkBugs / autoNote (các cột liền nhau sau bộ Auto của ${envs[0].toUpperCase()}), resultHeaderCell nếu dùng`);
}

/**
 * Ghi vào ROUND trong file TC (mặc định khi không khai columnMap.result; họp 15/10: không tách cột Auto riêng).
 * Mỗi lượt chạy cả màn → Round trống kế tiếp (hết thì tạo Round mới chép từ Round cuối); lượt chạy lại 1 phần của cùng phiên (Healer) → cập nhật Round đang dùng
 * (nhớ ở report/round-state.json). Round cũ không bị đè. TC không chạy → "Not Test" (ô còn trống). Evidence / Link Bugs không đụng.
 * Ngày chạy → ô tiêu đề 試験者 / 試験日 của Round. Auto Note (Failed / Blocked / Pending) → cột "Note" sau Round cuối (chưa có thì tạo); phần ghi chú
 * của tester trong ô Note giữ nguyên. Cột "Auto test Result" của TC .md cập nhật cùng lúc.
 * Trước khi ghi: chặn khi file đang mở trong Excel, lưu bản dự phòng vào results/backup/ (không commit).
 * Cờ: --new-round (bắt buộc Round mới) · --same-round (bắt buộc cập nhật Round đang dùng).
 */
async function fillAutoGroup(a: FillArgs) {
  const { project, tcFile, zip, results, runAt } = a;
  const first = project.tcFirstRow;
  assertNotOpen(tcFile);
  // TC .md chỉ có 1 cột "Auto test Result" → chỉ lượt của môi trường mặc định cập nhật
  const envs = projectEnvs(project);
  const mdEnv = !envs.length || process.env.TEST_ENV === envs[0];
  const runDate = `${pad(runAt.getDate())}/${pad(runAt.getMonth() + 1)}/${runAt.getFullYear()}`;
  const header = roundHeaderText(runDate, envs.length ? process.env.TEST_ENV! : undefined);
  const forced = process.argv.includes('--new-round') ? 'new' : process.argv.includes('--same-round') ? 'latest' : undefined;
  const state = readRoundState();
  const scriptedOf = new Map((results.summary ?? []).map(s => [s.screen, s]));
  const summaryRounds = countRoundTitles(a.wbRead.worksheets.find(w => /summary/i.test(w.name)), 6);
  const screens = [...new Set(results.rows.map(r => r.screen))];
  const summary: string[] = [];
  const mdFail: string[] = [];
  let written = 0;
  for (const screen of screens) {
    const sheetTcs = a.tcs.get(screen);
    if (!sheetTcs) {
      summary.push(`- ${screen}: không phải sheet trong config (tcSheet) → bỏ qua`);
      continue;
    }
    const file = a.sheetPath(screen);
    const ws = a.wbRead.getWorksheet(screen)!;
    let xml = await zip.file(file)!.async('string');
    const rounds = detectRounds(ws, first);
    // Chưa có Round nào → prepareRound dựng Round 1 (họp 15/10); thiếu dòng tiêu đề để dựng thì báo lỗi rõ
    // Lượt chạy cả màn → Round mới; lượt chạy lại 1 phần của phiên đang làm (Healer) → Round đang dùng. Chưa nhớ Round nào → Round mới (không đè Round của manual)
    const s = scriptedOf.get(screen);
    const full = !s || s.scripted === 0 || s.ran >= s.scripted * PARTIAL_RATIO;
    const prev = state.screens[screen];
    // RUN_ID trỏ lượt cũ hơn lượt đã ghi của màn này → ghi tiếp sẽ mở Round mới bằng kết quả cũ hoặc đè kết quả mới hơn: dừng, để tester chọn Round
    if (!forced && prev && new Date(prev.runAt) > runAt) {
      summary.push(`- ${screen}: ⚠️ đã ghi lượt mới hơn (${prev.runAt}, ${prev.report}) → bỏ qua. Cố ý ghi lượt cũ này: thêm -- --same-round (đè vào Round ${prev.round}) hoặc -- --new-round`);
      continue;
    }
    let mode: 'new' | 'latest' = forced ?? (full && prev?.report !== results.report ? 'new' : 'latest');
    if (mode === 'latest' && !prev && !forced) mode = 'new';
    const picked = pickRound(rounds, mode, prev?.round);
    const prep = prepareRound(xml, ws, first, rounds, picked, a.leftOf);
    xml = prep.xml;
    const { round, noteCol } = prep;
    const did = prep.did;
    const counts: Record<string, number> = {};
    let kept = 0;
    let classifiedCount = 0;
    const missing: string[] = [];
    for (const r of results.rows.filter(x => x.screen === screen)) {
      if (!STATUSES.includes(r.status)) throw new Error(`${r.id}: status lạ "${r.status}"`);
      const tc = sheetTcs.find(t => t.id === r.id);
      if (!tc) {
        missing.push(r.id);
        continue;
      }
      const resRef = `${round.result}${tc.row}`;
      if (r.status === 'Not Test') {
        if (ws.getCell(resRef).text.trim()) kept++;
        else xml = setCell(xml, resRef, 'Not Test');
        continue;
      }
      xml = setCell(xml, resRef, r.status);
      const cur = ws.getCell(`${prep.noteReadCol}${tc.row}`).text.trim();
      const note = mergeNote(cur, a.noteOf(r));
      if (note !== cur) xml = setCell(xml, `${noteCol}${tc.row}`, note);
      if (a.classified[r.id] && r.status === 'Failed') classifiedCount++;
      counts[r.status] = (counts[r.status] ?? 0) + 1;
      if (mdEnv && !setTcMdCell(tcMdPath(screen, project), r.id, 'Auto test Result', r.status)) mdFail.push(r.id);
    }
    // TC có trong file TC mà lượt chạy không có dòng (lượt chạy lẻ, TC MANUAL): ô còn trống ghi "Not Test", không để trống. Ô đã có kết quả thì giữ nguyên.
    const inRun = new Set(results.rows.filter(x => x.screen === screen).map(x => x.id));
    for (const tc of sheetTcs) {
      if (inRun.has(tc.id)) continue;
      const ref = `${round.result}${tc.row}`;
      if (!ws.getCell(ref).text.trim()) xml = setCell(xml, ref, 'Not Test');
    }
    if (prep.headerRef) xml = setCell(xml, prep.headerRef, header);
    zip.file(file, xml, { createFolders: false });
    state.screens[screen] = { round: round.result, report: results.report, runAt: results.runAt, rounds: [...new Set([...(prev?.rounds ?? []), round.result])] };
    written++;
    const ran = STATUSES.filter(st => st !== 'Not Test' && counts[st]).map(st => `${st} ${counts[st]}`).join(' · ') || 'không TC nào chạy';
    summary.push(
      `- ${screen}: ${round.title} (cột ${round.result}) ${picked.create ? '— Round mới' : mode === 'latest' ? '— cập nhật Round đang dùng' : '— Round trống kế tiếp'}: ${ran}` +
        (counts.Failed ? ` · Auto Note: ${classifiedCount}/${counts.Failed} TC Failed đã phân loại, còn lại Unclear / Flaky` : '') +
        (kept ? ` · ${kept} TC không chạy lượt này → giữ kết quả cũ` : '') +
        (did.length ? ` · ${did.join(', ')}` : '') +
        (summaryRounds && round.index > summaryRounds ? ` · ⚠️ sheet Test Summary chỉ có ${summaryRounds} nhóm Round → Round ${round.index} chưa được đếm, thêm nhóm cột vào Test Summary` : '') +
        (missing.length ? ` · ⚠️ mã không có trong Excel: ${missing.join(', ')}` : ''),
    );
  }
  if (!written) {
    console.log(`Lượt chạy: ${results.runAt} (${results.env}) · report ${results.report}\n${summary.join('\n')}\n\nKhông màn nào được ghi → file TC giữ nguyên.`);
    return;
  }
  const styles = a.getStyles();
  if (styles) zip.file('xl/styles.xml', styles, { createFolders: false });
  // Excel tính lại công thức (vd. sheet Test Summary) khi mở file
  zip.file('xl/workbook.xml', /<calcPr[^>]*fullCalcOnLoad/.test(a.wbXml) ? a.wbXml : a.wbXml.replace(/<calcPr([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>'), { createFolders: false });

  // Bản dự phòng trước khi ghi đè file TC
  const now = new Date();
  const backupDir = path.join(projectDir(), 'results', 'backup');
  fs.mkdirSync(backupDir, { recursive: true });
  const backup = path.join(backupDir, `${path.basename(tcFile, '.xlsx')} - before ${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.xlsx`);
  fs.copyFileSync(tcFile, backup);
  fs.writeFileSync(tcFile, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  writeRoundState(state);

  console.log(
    `Lượt chạy: ${results.runAt} (${results.env}) · report ${results.report}\n` +
      [...summary, a.classNote, mdEnv ? '' : `TC .md: không cập nhật cột "Auto test Result" (chỉ lượt ${envs[0].toUpperCase()} cập nhật)`, mdFail.length ? `⚠️ Không ghi được "Auto test Result" trong TC .md: ${mdFail.join(', ')}` : ''].filter(Boolean).join('\n') +
      `\n\nFile: ${path.relative(process.cwd(), tcFile)} (đã ghi — ${project.sample ? 'dự án mẫu, đừng commit file này' : 'xem rồi commit'})\nBản dự phòng: ${path.relative(process.cwd(), backup)}`,
  );
}
