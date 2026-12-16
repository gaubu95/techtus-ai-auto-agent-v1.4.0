// Round mới của Google Sheet phải nằm ở cột nào, tính bằng code (không để AI tự chọn) — rồi đối chiếu Sheet sau khi ghi.
// Lý do: AI đọc luật "thêm Round mới ở cuối" nhưng vẫn từng ghi đè vào Round có sẵn (cột lần 2) vì luật chỉ là chữ trong prompt.
// values = mảng dòng × ô của 1 tab như readSheetTab (CSV: ô gộp chỉ có giá trị ở ô đầu); dòng 1 = values[0].
import { colName } from './round-header';

const TITLE = /^\s*\d+\s*回目\s*$/;
const LINK_BUGS = /Link\s*Bugs/i;

export type RoundSpan = { title: string; start: number; end: number };
/** newStart / newTitle: chỗ Round mới nếu thêm. reuse: Round cuối là Round do Auto ghi cùng ngày (cùng môi trường) → chạy lại thì cập nhật Round đó, không thêm. target: cột đầu của Round sẽ ghi. */
export type RoundLayout = { rounds: RoundSpan[]; width: number; newStart: number; newTitle: string; reuse: boolean; target: number };

const headRows = (values: string[][], tcFirstRow: number) => values.slice(0, Math.max(1, tcFirstRow - 1));

/** Các Round của tab (cột đầu / cuối từng Round) và chỗ Round mới. undefined nếu không thấy tiêu đề "N回目" nào. */
export function roundLayout(values: string[][], tcFirstRow: number, run?: { runAt: string; env?: string; tester: string }): RoundLayout | undefined {
  const head = headRows(values, tcFirstRow);
  const cell = (r: number, c: number) => String(head[r]?.[c] ?? '');
  const maxCol = Math.max(0, ...head.map(r => r.length));
  const starts: { title: string; c: number }[] = [];
  for (let c = 0; c < maxCol; c++) {
    for (let r = 0; r < head.length; r++) if (TITLE.test(cell(r, c))) { starts.push({ title: cell(r, c).trim(), c }); break; }
  }
  if (!starts.length) return undefined;
  const rounds: RoundSpan[] = [];
  starts.forEach((s, i) => {
    let end: number;
    if (starts[i + 1]) end = starts[i + 1].c - 1;
    else {
      // Round cuối: đến cột "Link Bugs" (trong 6 cột kể từ tiêu đề); không thấy thì lấy độ rộng Round liền trước, chưa có thì 3 cột
      let link = -1;
      for (let c = s.c; c <= Math.min(maxCol - 1, s.c + 5) && link < 0; c++) if (head.some((_, r) => LINK_BUGS.test(cell(r, c)))) link = c;
      const prev = rounds[i - 1];
      end = link >= 0 ? link : s.c + (prev ? prev.end - prev.start : 2);
    }
    rounds.push({ title: s.title, start: s.c, end });
  });
  const last = rounds[rounds.length - 1];
  const num = Number(last.title.match(/\d+/)![0]);
  const reuse = !!run && lastRoundIsAutoOf(head.map((_, r) => cell(r, last.start)).join('\n'), run.runAt, run.env ?? '', run.tester);
  return { rounds, width: last.end - last.start + 1, newStart: last.end + 1, newTitle: last.title.replace(/\d+/, String(num + 1)), reuse, target: reuse ? last.start : last.end + 1 };
}

const ymd = (s: string) => {
  const m = s.match(/(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/) ?? s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return undefined;
  const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  return `${Number(y)}-${Number(mo)}-${Number(d)}`;
};

/** Ô tester của Round (các ô tiêu đề ở cột đầu Round, gộp lại) đúng là do lượt này ghi: cùng tên tester, cùng ngày chạy, cùng môi trường? */
export function lastRoundIsAutoOf(testerText: string, runAt: string, env: string, tester: string): boolean {
  const d = new Date(runAt);
  if (isNaN(d.getTime())) return false;
  if (ymd(testerText) !== `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`) return false;
  const line = testerText.split(/\r?\n/).map(l => l.trim()).find(l => /^試験者\s*[:：]/.test(l));
  if (!line) return false;
  const name = line.replace(/^試験者\s*[:：]\s*/, '').trim().toLowerCase();
  return name === `${tester}${env ? ` ${env}` : ''}`.trim().toLowerCase();
}

const range = (a: number, b: number) => `${colName(a)}–${colName(b)}`;

/** Câu đưa vào prompt: Round mới ở cột nào, cột nào cấm ghi */
export function roundInstruction(sheet: string, l: RoundLayout): string {
  const last = l.rounds[l.rounds.length - 1];
  const to = (s: number) => range(s, s + l.width - 1);
  const head = `Tab "${sheet}": đã có ${l.rounds.length} Round, Round cuối ("${last.title}") chiếm cột ${range(last.start, last.end)} (${l.width} cột).`;
  if (l.reuse) {
    return `${head} Round cuối này do Auto ghi trong CÙNG ngày và môi trường với lượt chạy này, nên chạy lại thì CẬP NHẬT nó, không thêm Round: ghi vào cột ${to(last.start)}. Chỉ ghi đè ô của TC có kết quả khác "Not Test" trong lượt chạy này; TC "Not Test" thì chỉ ghi khi ô đang trống (giữ kết quả của lần chạy trước trong ngày). Không đổi tiêu đề Round. TUYỆT ĐỐI không ghi vào cột nào từ A đến ${colName(last.start - 1)}.`;
  }
  return `${head} Round MỚI ("${l.newTitle}") phải nằm ở cột ${to(l.newStart)}, cùng độ rộng ${l.width} cột như Round cuối (không theo mẫu 3 cột nếu Sheet này khác); chèn ${l.width} cột mới ngay sau cột ${colName(last.end)} (insert_dimension) nếu bên phải còn dữ liệu. Round cuối không phải Round do Auto ghi hôm nay, nên TUYỆT ĐỐI không ghi vào cột nào từ A đến ${colName(last.end)}: đó là các lần test trước, kể cả khi Round cuối còn trống hoặc do Auto ghi ngày khác.`;
}

/** Đối chiếu tab trước / sau khi ghi: cột cũ không được đổi, Round mới phải có tiêu đề và kết quả cho từng TC. Trả danh sách lỗi (rỗng = đúng). */
export function checkNewRound(before: string[][], after: string[][], l: RoundLayout, tcFirstRow: number, idCol?: number): string[] {
  const problems: string[] = [];
  const at = (v: string[][], r: number, c: number) => String(v[r]?.[c] ?? '').trim();
  const changed: string[] = [];
  for (let r = 0; r < before.length; r++) for (let c = 0; c < l.target; c++) if (at(before, r, c) !== at(after, r, c)) changed.push(`${colName(c)}${r + 1}`);
  if (changed.length) problems.push(`${changed.length} ô ở cột cũ (A–${colName(l.target - 1)}) đã bị đổi so với trước khi ghi: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ', …' : ''}`);
  const head = headRows(after, tcFirstRow);
  if (!l.reuse && !head.some((_, r) => TITLE.test(at(after, r, l.target)))) problems.push(`không thấy tiêu đề Round mới ("${l.newTitle}") ở cột ${colName(l.target)}`);
  if (idCol !== undefined) {
    const blank: string[] = [];
    for (let r = tcFirstRow - 1; r < after.length; r++) if (at(after, r, idCol) && !at(after, r, l.target)) blank.push(at(after, r, idCol));
    if (blank.length) problems.push(`${blank.length} TC chưa có kết quả ở Round vừa ghi: ${blank.slice(0, 6).join(', ')}${blank.length > 6 ? ', …' : ''}`);
  }
  return problems;
}
