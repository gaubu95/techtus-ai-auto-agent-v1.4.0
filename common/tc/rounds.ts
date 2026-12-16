// Ghi kết quả auto vào ROUND của template (họp 15/10: không tách cột Auto riêng — auto thay bước manual, mỗi lần chạy = 1 Round, không đè Round cũ).
// Round = nhóm cột có tiêu đề "N回目" / "Round N" (kết quả · Evidence · Link Bugs…) ở các dòng tiêu đề. Auto Note ghi vào cột "Note" sau Round cuối.
// Chỉ ĐỌC bằng ExcelJS (ws) + trả về XML đã sửa từng ô (cùng cách với fill-result: giữ nguyên định dạng, ô chọn, comment, hình vẽ).
import type ExcelJS from 'exceljs';
import { addMerge, ensureColWidth, setCell, styleOf } from './xlsx-edit';

export type Round = {
  /** Thứ tự trong sheet, từ 1 */
  index: number;
  title: string;
  /** Chữ cột đầu = cột kết quả */
  result: string;
  evidence?: string;
  link?: string;
  start: number;
  end: number;
  /** Đã có kết quả (manual hoặc auto) ở cột kết quả */
  used: boolean;
};

const ROUND_TITLE = /^\s*(?:[0-9０-９]+\s*回目|round\s*\d+)/i;
const NOTE_TITLE = /^(?:auto\s*)?note$/i;
const hasRow = (xml: string, r: number) => new RegExp(`<row r="${r}"(?=[\\s>/])`).test(xml);
const NOTE_WIDTH = 50;
const COL_WIDTH = 14;

export const colNum = (col: string) => [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const colName = (n: number): string => (n > 26 ? colName(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));

type Merge = { c1: number; r1: number; c2: number; r2: number };
const mergesOf = (ws: ExcelJS.Worksheet): Merge[] =>
  ((ws.model as unknown as { merges?: string[] }).merges ?? []).map(m => {
    const [, a, b, c, d] = m.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/)!;
    return { c1: colNum(a), r1: Number(b), c2: colNum(c), r2: Number(d) };
  });

/** Chữ của ô; ô gộp: chỉ ô gốc có chữ (ô còn lại '') */
function textAt(ws: ExcelJS.Worksheet, row: number, col: number): string {
  const c = ws.getCell(row, col);
  if (c.isMerged && c.master.address !== c.address) return '';
  return c.text.trim();
}

const headRowsOf = (tcFirstRow: number) => Array.from({ length: tcFirstRow - 1 }, (_, i) => i + 1);
const maxCol = (ws: ExcelJS.Worksheet) => Math.max(ws.columnCount, 1);

/** Các Round của sheet theo thứ tự cột */
export function detectRounds(ws: ExcelJS.Worksheet, tcFirstRow: number): Round[] {
  const heads = headRowsOf(tcFirstRow);
  const merges = mergesOf(ws);
  const found: { col: number; row: number; title: string }[] = [];
  for (let col = 1; col <= maxCol(ws); col++)
    for (const row of heads) {
      const t = textAt(ws, row, col);
      if (t && ROUND_TITLE.test(t)) found.push({ col, row, title: t });
    }
  found.sort((a, b) => a.col - b.col);
  return found.map((f, i) => {
    const m = merges.find(x => x.c1 === f.col && x.r1 === f.row && x.c2 > x.c1);
    let end = f.col;
    if (m) end = m.c2;
    else {
      const next = found[i + 1]?.col ?? maxCol(ws) + 1;
      while (end + 1 < next && heads.some(r => textAt(ws, r, end + 1))) end++;
    }
    let evidence: string | undefined;
    let link: string | undefined;
    for (let c = f.col; c <= end; c++)
      for (const r of heads) {
        const t = textAt(ws, r, c);
        if (/evidence/i.test(t)) evidence ??= colName(c);
        if (/link\s*bugs?/i.test(t)) link ??= colName(c);
      }
    let used = false;
    for (let r = tcFirstRow; r <= ws.rowCount && !used; r++) {
      const v = ws.getCell(r, f.col).text.trim();
      if (v && v !== '-') used = true;
    }
    return { index: i + 1, title: f.title, result: colName(f.col), evidence, link, start: f.col, end, used };
  });
}

/** Cột Note đứng sau (không nằm trong) các Round — tiêu đề "Note" / "Auto Note". Không có → undefined */
export function detectNoteColumn(ws: ExcelJS.Worksheet, tcFirstRow: number, rounds: Round[]): string | undefined {
  if (!rounds.length) return undefined;
  const heads = headRowsOf(tcFirstRow);
  for (let c = rounds[0].start + 1; c <= maxCol(ws); c++) {
    if (rounds.some(r => r.start <= c && c <= r.end)) continue;
    if (heads.some(r => NOTE_TITLE.test(textAt(ws, r, c)))) return colName(c);
  }
  return undefined;
}

/** Cột cuối cùng có chữ ở các dòng tiêu đề (kể cả ô gộp) — Round / Note mới nối vào sau cột này */
export function lastHeaderCol(ws: ExcelJS.Worksheet, tcFirstRow: number): number {
  const heads = headRowsOf(tcFirstRow);
  let last = 0;
  for (let c = 1; c <= maxCol(ws); c++) if (heads.some(r => textAt(ws, r, c))) last = c;
  for (const m of mergesOf(ws)) if (m.r2 <= tcFirstRow - 1) last = Math.max(last, m.c2);
  return last;
}

/** Ô tiêu đề "試験者 / 試験日" của Round (nằm trên cột kết quả) — chưa có → undefined */
export function headerCellOf(ws: ExcelJS.Worksheet, tcFirstRow: number, r: Round): string | undefined {
  const row = headRowsOf(tcFirstRow).find(x => /試験者|試験日/.test(textAt(ws, x, r.start)));
  return row ? `${r.result}${row}` : undefined;
}

/**
 * Chọn Round để ghi.
 *  'new'    → Round trống đầu tiên đứng sau Round cuối đã dùng (không có Round dùng rồi → Round trống đầu tiên); hết → cần tạo mới
 *  'latest' → Round `keep` (cột đầu, lấy từ round-state) nếu còn; không thì Round cuối đã dùng; không có → như 'new'
 */
export function pickRound(rounds: Round[], mode: 'new' | 'latest', keep?: string): { round?: Round; create: boolean } {
  if (mode === 'latest') {
    const kept = keep ? rounds.find(r => r.result === keep) : undefined;
    if (kept) return { round: kept, create: false };
    const lastUsed = [...rounds].reverse().find(r => r.used);
    if (lastUsed) return { round: lastUsed, create: false };
  }
  const lastUsedIdx = rounds.reduce((n, r) => (r.used ? r.index : n), 0);
  const free = rounds.find(r => !r.used && r.index > lastUsedIdx);
  return free ? { round: free, create: false } : { create: true };
}

/** "１回目" → "２回目", "2回目" → "3回目", "Round 2" → "Round 3"; không nhận ra → thêm số thứ tự cuối */
function nextTitle(title: string, index: number): string {
  const full = '０１２３４５６７８９';
  if (/[０-９]/.test(title)) return title.replace(/[０-９]+/, [...String(index)].map(d => full[Number(d)]).join(''));
  if (/\d/.test(title)) return title.replace(/\d+/, String(index));
  return `${title} ${index}`;
}

/**
 * Tạo Round mới ngay sau cột `afterCol`: chép tiêu đề + gộp ô + định dạng của Round mẫu (Round cuối), ô dữ liệu trống cùng định dạng.
 * Trả XML mới + Round mới.
 */
export function createRound(xml: string, ws: ExcelJS.Worksheet, tcFirstRow: number, tpl: Round, afterCol: number): [string, Round] {
  const heads = headRowsOf(tcFirstRow);
  const start = afterCol + 1;
  const width = tpl.end - tpl.start + 1;
  const offset = start - tpl.start;
  const title = nextTitle(tpl.title, tpl.index + 1);
  for (const r of heads.filter(x => hasRow(xml, x)))
    for (let c = tpl.start; c <= tpl.end; c++) {
      const v = textAt(ws, r, c);
      xml = setCell(xml, `${colName(c + offset)}${r}`, v === tpl.title ? title : /試験者|試験日/.test(v) ? '試験者:\n試験日:' : v, styleOf(xml, `${colName(c)}${r}`));
    }
  for (const m of mergesOf(ws))
    if (m.r2 <= tcFirstRow - 1 && m.c1 >= tpl.start && m.c2 <= tpl.end) xml = addMerge(xml, `${colName(m.c1 + offset)}${m.r1}:${colName(m.c2 + offset)}${m.r2}`);
  for (let r = tcFirstRow; r <= ws.rowCount; r++) {
    if (!new RegExp(`<row r="${r}"(?=[\\s>/])`).test(xml)) continue;
    for (let c = tpl.start; c <= tpl.end; c++) xml = setCell(xml, `${colName(c + offset)}${r}`, '', styleOf(xml, `${colName(c)}${r}`));
  }
  for (let c = start; c < start + width; c++) xml = ensureColWidth(xml, colName(c), COL_WIDTH);
  // Ô chọn (danh sách Passed / Failed…) của cột kết quả Round mẫu → thêm cột kết quả của Round mới, cùng dòng
  const resCol = colName(start);
  xml = xml.replace(/(<dataValidation\b[^>]*?\bsqref=")([^"]+)(")/g, (all, a: string, sqref: string, z: string) => {
    const mine = sqref.split(' ').filter(rg => rg.match(/^([A-Z]+)/)?.[1] === tpl.result && rg.match(/:([A-Z]+)/)?.[1] === tpl.result);
    return mine.length ? `${a}${sqref} ${mine.map(rg => rg.replaceAll(tpl.result, resCol)).join(' ')}${z}` : all;
  });
  const shift = (col?: string) => (col ? colName(colNum(col) + offset) : undefined);
  return [xml, { index: tpl.index + 1, title, result: colName(start), evidence: shift(tpl.evidence), link: shift(tpl.link), start, end: start + width - 1, used: false }];
}

/** Ghi chữ vào ô VÀ ép ô dùng đúng kiểu `style` (setCell giữ kiểu cũ nếu ô đã có) — Round 1 phải cùng màu / viền với cột cuối của bảng TC */
function setCellStyled(xml: string, ref: string, text: string, style?: string): string {
  xml = setCell(xml, ref, text, style);
  if (!style) return xml;
  return xml.replace(new RegExp(`(<c r="${ref}"(?=[\\s>/]))([^>]*?)(\\ss="\\d+")?([^>]*>)`), (_m, a: string, b: string, _old: string | undefined, c: string) => `${a}${b} s="${style}"${c}`);
}

/**
 * Sheet CHƯA có Round nào (họp 15/10: "chưa có Round thì ghi Round 1"): dựng Round 1 từ đầu ngay sau cột cuối của bảng TC (`afterCol`) + cột Note ngay sau đó.
 * Bố cục như template công ty: dòng 1 tên Round "１回目" (gộp 3 cột, tới trước dòng nhãn) · dòng (tcFirstRow−3) nhãn Result / Evidence / Link Bugs
 * · dòng (tcFirstRow−2) ô 試験者 / 試験日 (ghi sau) · Evidence / Link Bugs / Note gộp 2 dòng nhãn+tester. Định dạng chép từ cột cuối của bảng TC.
 * Cần ≥ 4 dòng tiêu đề (tcFirstRow ≥ 5) và các dòng đó có trong file; thiếu → lỗi rõ để tester thêm Round vào template.
 */
export function createFirstRound(xml: string, ws: ExcelJS.Worksheet, tcFirstRow: number, afterCol: number): [string, Round, string] {
  const lbl = tcFirstRow - 3 >= 2 ? tcFirstRow - 3 : 2;
  const hdr = lbl + 1;
  if (tcFirstRow < 5) throw new Error(`Sheet chưa có Round và chỉ có ${tcFirstRow - 1} dòng tiêu đề (cần ≥ 4 để tự tạo Round 1) → thêm nhóm cột "１回目" vào template file TC`);
  const need = [1, lbl, hdr];
  const miss = need.filter(r => !hasRow(xml, r));
  if (miss.length) throw new Error(`Sheet chưa có Round và thiếu dòng tiêu đề ${miss.join(', ')} trong file → thêm nhóm cột "１回目" vào template file TC`);
  const start = afterCol + 1;
  const res = colName(start);
  const evi = colName(start + 1);
  const link = colName(start + 2);
  const note = colName(start + 3);
  const title = '１回目';
  const put = (xml0: string, col: string, row: number, text: string, srcRow = row) => setCellStyled(xml0, `${col}${row}`, text, styleOf(xml0, `${colName(afterCol)}${srcRow}`) ?? styleOf(xml0, `${colName(afterCol)}${hdr}`));
  for (const c of [res, evi, link]) xml = put(xml, c, 1, c === res ? title : '');
  xml = addMerge(xml, `${res}1:${link}${lbl - 1}`);
  for (let r = 2; r < lbl; r++) for (const c of [res, evi, link]) xml = put(xml, c, r, '');
  xml = put(xml, res, lbl, 'Result', lbl);
  xml = put(xml, evi, lbl, 'Evidence', lbl);
  xml = put(xml, link, lbl, 'Link Bugs', lbl);
  xml = put(xml, note, lbl, 'Note', lbl);
  for (const c of [res, evi, link, note]) xml = put(xml, c, hdr, c === res ? '試験者:\n試験日:' : '', hdr);
  for (const c of [evi, link, note]) xml = addMerge(xml, `${c}${lbl}:${c}${hdr}`);
  // Mọi dòng tiêu đề còn lại (vd. dòng tên màn hình): ô trống cùng kiểu với cột cuối của bảng TC, để Round liền mạch về màu / viền
  const done = new Set([1, ...Array.from({ length: Math.max(0, lbl - 2) }, (_, i) => i + 2), lbl, hdr]);
  for (let r = 1; r < tcFirstRow; r++) {
    if (!hasRow(xml, r)) continue;
    const st = styleOf(xml, `${colName(afterCol)}${r}`);
    for (const c of [res, evi, link, note]) {
      if (done.has(r) && c !== note) continue;
      if (done.has(r) && (r === lbl || r === hdr)) continue;
      xml = setCellStyled(xml, `${c}${r}`, '', st);
    }
  }
  for (let r = tcFirstRow; r <= ws.rowCount; r++) {
    if (!hasRow(xml, r)) continue;
    for (const c of [res, evi, link, note]) xml = setCellStyled(xml, `${c}${r}`, '', styleOf(xml, `${colName(afterCol)}${r}`));
  }
  for (const c of [res, evi, link]) xml = ensureColWidth(xml, c, COL_WIDTH);
  xml = ensureColWidth(xml, note, NOTE_WIDTH);
  return [xml, { index: 1, title, result: res, evidence: evi, link, start, end: start + 2, used: false }, note];
}

/**
 * Tạo cột "Note" ở cột `col` (sau Round cuối): tiêu đề / gộp ô / định dạng chép từ cột Link Bugs của Round mẫu (không có → cột kết quả), căn trái.
 * Trả XML mới.
 */
export function createNoteColumn(xml: string, ws: ExcelJS.Worksheet, tcFirstRow: number, tpl: Round, col: number, leftOf: (s?: string) => string | undefined): string {
  const heads = headRowsOf(tcFirstRow);
  const src = tpl.link ?? tpl.result;
  const name = colName(col);
  for (const r of heads.filter(x => hasRow(xml, x))) xml = setCell(xml, `${name}${r}`, textAt(ws, r, colNum(src)) ? 'Note' : '', styleOf(xml, `${src}${r}`));
  for (const m of mergesOf(ws)) if (m.r2 <= tcFirstRow - 1 && m.c1 === colNum(src) && m.c2 === colNum(src)) xml = addMerge(xml, `${name}${m.r1}:${name}${m.r2}`);
  for (let r = tcFirstRow; r <= ws.rowCount; r++) {
    if (!new RegExp(`<row r="${r}"(?=[\\s>/])`).test(xml)) continue;
    xml = setCell(xml, `${name}${r}`, '', leftOf(styleOf(xml, `${src}${r}`)));
  }
  return ensureColWidth(xml, name, NOTE_WIDTH);
}

/**
 * Auto Note của 1 TC: dòng đầu có nhãn "[…]" là phần của auto (ghi đè khi chạy lại), phần còn lại của ô là ghi chú của tester — giữ nguyên.
 * note rỗng (TC Passed) → bỏ dòng auto cũ.
 */
export function mergeNote(existing: string, note: string): string {
  const lines = existing.split('\n');
  const auto = /^\[[^\]\n]+\]/.test(lines[0] ?? '');
  const rest = auto ? lines.slice(1) : existing ? lines : [];
  const one = note.replace(/\s*\n\s*/g, ' ').trim();
  return [...(one ? [one] : []), ...rest].join('\n');
}

/** Số nhóm Round (tiêu đề "N回目") trong các dòng đầu của 1 sheet — dùng cho sheet Test Summary (không có sheet → 0) */
export function countRoundTitles(ws: ExcelJS.Worksheet | undefined, rows: number): number {
  if (!ws) return 0;
  let n = 0;
  for (let c = 1; c <= maxCol(ws); c++) if (headRowsOf(rows + 1).some(r => ROUND_TITLE.test(textAt(ws, r, c)))) n++;
  return n;
}

/** Bỏ 1 ô gộp (vd. "Q3:Q4") khỏi XML của sheet */
function dropMerge(xml: string, range: string): string {
  if (!xml.includes(`<mergeCell ref="${range}"`)) return xml;
  return xml.replace(`<mergeCell ref="${range}"/>`, '').replace(/<mergeCells count="(\d+)"/, (_, n) => `<mergeCells count="${Number(n) - 1}"`);
}

/**
 * Dời cả cột `from` sang cột `to` (to > from): chữ, định dạng, ô gộp 1 cột, độ rộng; cột `from` bị xoá sạch ô để Round mới ghi vào.
 * Dùng khi cột Note đang nằm ngay sau Round cuối mà phải chèn Round mới vào chỗ đó (Note luôn đứng sau tất cả Round).
 */
function moveColumn(xml: string, ws: ExcelJS.Worksheet, from: number, to: number): string {
  const f = colName(from);
  const t = colName(to);
  const cellRe = new RegExp(`<c r="${f}(\\d+)"(?=[\\s>/])[^>]*?(?:/>|>[\\s\\S]*?</c>)`, 'g');
  const rows = [...xml.matchAll(cellRe)].map(m => Number(m[1]));
  for (const r of rows) xml = setCell(xml, `${t}${r}`, textAt(ws, r, from), styleOf(xml, `${f}${r}`));
  xml = xml.replace(cellRe, '');
  for (const m of mergesOf(ws))
    if (m.c1 === from && m.c2 === from) {
      xml = dropMerge(xml, `${f}${m.r1}:${f}${m.r2}`);
      xml = addMerge(xml, `${t}${m.r1}:${t}${m.r2}`);
    }
  const width = xml.match(new RegExp(`<col [^>]*?min="${from}" max="${from}"[^>]*?width="([\\d.]+)"`))?.[1];
  if (width) {
    xml = xml.replace(new RegExp(`<col [^>]*?min="${from}" max="${from}"[^>]*?/>`), '');
    xml = ensureColWidth(xml, t, Number(width));
  }
  return xml;
}

export type Prepared = { xml: string; round: Round; created: boolean; noteCol: string; noteReadCol: string; headerRef?: string; did: string[] };

/**
 * Chuẩn bị Round để ghi (đã chọn bằng pickRound): tạo Round mới nếu cần (cột Note đứng cuối thì dời sang phải), bảo đảm có cột Note sau Round cuối,
 * tìm ô tiêu đề 試験者 / 試験日. noteReadCol = cột Note CŨ để đọc ghi chú hiện có (khác noteCol khi vừa dời Note).
 */
export function prepareRound(xml: string, ws: ExcelJS.Worksheet, tcFirstRow: number, rounds: Round[], picked: { round?: Round; create: boolean }, leftOf: (s?: string) => string | undefined): Prepared {
  const did: string[] = [];
  if (!rounds.length) {
    // Chưa có Round nào → dựng Round 1 + cột Note ngay sau bảng TC
    const afterCol = lastHeaderCol(ws, tcFirstRow);
    const [xml1, round, noteCol] = createFirstRound(xml, ws, tcFirstRow, afterCol);
    did.push(`sheet chưa có Round → tạo ${round.title} (cột ${round.result}) + cột Note (${noteCol})`);
    return { xml: xml1, round, created: true, noteCol, noteReadCol: noteCol, headerRef: `${round.result}${tcFirstRow - 3 >= 2 ? tcFirstRow - 2 : 3}`, did };
  }
  const tpl = rounds[rounds.length - 1];
  let round = picked.round!;
  let afterCol = lastHeaderCol(ws, tcFirstRow);
  const oldNote = detectNoteColumn(ws, tcFirstRow, rounds);
  let noteCol = oldNote;
  if (picked.create) {
    const moveNote = oldNote !== undefined && colNum(oldNote) === afterCol && colNum(oldNote) > tpl.end;
    const width = tpl.end - tpl.start + 1;
    if (moveNote) {
      const from = colNum(oldNote!);
      xml = moveColumn(xml, ws, from, from + width);
      noteCol = colName(from + width);
      afterCol = from - 1;
      did.push(`dời cột Note ${oldNote} → ${noteCol}`);
    }
    [xml, round] = createRound(xml, ws, tcFirstRow, tpl, afterCol);
    did.unshift(`tạo ${round.title}`);
    afterCol = moveNote ? colNum(noteCol!) : round.end;
  }
  if (!noteCol) {
    xml = createNoteColumn(xml, ws, tcFirstRow, tpl, afterCol + 1, leftOf);
    noteCol = colName(afterCol + 1);
    did.push(`tạo cột Note (${noteCol})`);
  }
  const hdrRow = headerCellOf(ws, tcFirstRow, picked.create ? tpl : round)?.match(/\d+$/)?.[0];
  return { xml, round, created: picked.create, noteCol, noteReadCol: oldNote ?? noteCol, headerRef: hdrRow ? `${round.result}${hdrRow}` : undefined, did };
}
