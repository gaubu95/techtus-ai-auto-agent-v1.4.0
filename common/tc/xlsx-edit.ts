// Sửa từng ô trong file Excel ở mức XML (không đọc rồi ghi lại cả file) → giữ nguyên định dạng, ô chọn, comment, hình vẽ.
// Dùng chung cho npm run fill-result (cột kết quả + Auto Note) và npm run bug (cột Link Bugs).

export const xmlEsc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const colNum = (col: string) => [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

/** Kiểu định dạng (s="…") của 1 ô; ô chưa có → undefined */
export function styleOf(xml: string, ref: string): string | undefined {
  return xml.match(new RegExp(`<c r="${ref}"(?=[\\s>/])[^>]*?\\ss="(\\d+)"`))?.[1];
}

/**
 * Ghi chữ vào 1 ô trong XML của sheet: giữ kiểu định dạng (s="…") của ô, thay nội dung bằng chữ. Ô chưa có → chèn đúng thứ tự cột.
 * style: kiểu định dạng cho ô chưa có (vd. lấy của ô bên cạnh bằng styleOf để có viền / xuống dòng giống cột kế bên).
 */
export function setCell(xml: string, ref: string, value: string, style?: string): string {
  const row = Number(ref.match(/\d+$/)![0]);
  const col = ref.replace(/\d+$/, '');
  const content = `<is><t xml:space="preserve">${xmlEsc(value)}</t></is>`;
  const cellRe = new RegExp(`<c r="${ref}"(?=[\\s>/])([^>]*?)(?:/>|>[\\s\\S]*?</c>)`);
  const m = xml.match(cellRe);
  if (m) {
    const attrs = m[1].replace(/\s+t="[^"]*"/, '');
    return xml.replace(cellRe, `<c r="${ref}"${attrs} t="inlineStr">${content}</c>`);
  }
  const rowRe = new RegExp(`<row r="${row}"(?=[\\s>/])([^>]*?)(/>|>([\\s\\S]*?)</row>)`);
  const rm = xml.match(rowRe);
  const cell = `<c r="${ref}"${style ? ` s="${style}"` : ''} t="inlineStr">${content}</c>`;
  if (!rm) throw new Error(`Sheet không có dòng ${row} (ô ${ref})`);
  if (rm[2] === '/>') return xml.replace(rowRe, `<row r="${row}"${rm[1]}>${cell}</row>`);
  // Chèn trước ô đầu tiên có cột lớn hơn
  const cells = rm[3];
  const after = [...cells.matchAll(/<c r="([A-Z]+)\d+"/g)].find(c => colNum(c[1]) > colNum(col));
  const newCells = after ? cells.slice(0, after.index) + cell + cells.slice(after.index) : cells + cell;
  return xml.replace(rowRe, `<row r="${row}"${rm[1]}>${newCells}</row>`);
}

/**
 * Kiểu định dạng giống kiểu `style` nhưng căn trái (vd. ô Auto Note lấy viền / font của ô Link Bugs, mà ô đó căn giữa).
 * Thêm 1 kiểu mới vào cuối cellXfs của styles.xml (đã có thì dùng lại). Trả về styles.xml mới + số kiểu mới.
 */
export function leftAligned(stylesXml: string, style: string): [string, string] {
  const block = stylesXml.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
  if (!block) return [stylesXml, style];
  const xfs: string[] = block[2].match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) ?? [];
  const src = xfs[Number(style)];
  if (!src) return [stylesXml, style];
  const left = /<alignment /.test(src)
    ? src.replace(/<alignment ([^>]*?)\/>/, (_, a: string) => `<alignment ${/horizontal="/.test(a) ? a.replace(/horizontal="[^"]*"/, 'horizontal="left"') : `horizontal="left" ${a}`}/>`)
    : src.replace(/\s*\/>$/, ' applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>');
  const found = xfs.indexOf(left);
  if (found >= 0) return [stylesXml, String(found)];
  const out = stylesXml.replace(block[0], `<cellXfs count="${xfs.length + 1}">${block[2]}${left}</cellXfs>`);
  return [out, String(xfs.length)];
}
/** Ô gộp chứa ô ref (vd. "P3" → "P3:P4"); không gộp → undefined */
export function mergeOf(xml: string, ref: string): string | undefined {
  const [, col, row] = ref.match(/^([A-Z]+)(\d+)$/)!;
  return [...xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].find(
    m => colNum(m[1]) <= colNum(col) && colNum(col) <= colNum(m[3]) && Number(m[2]) <= Number(row) && Number(row) <= Number(m[4]),
  )?.[0].match(/ref="([^"]+)"/)![1];
}

/** Thêm 1 ô gộp (vd. "Q3:Q4") nếu chưa có */
export function addMerge(xml: string, range: string): string {
  if (xml.includes(`<mergeCell ref="${range}"`)) return xml;
  if (!xml.includes('<mergeCells')) return xml.replace('</sheetData>', `</sheetData><mergeCells count="1"><mergeCell ref="${range}"/></mergeCells>`);
  return xml
    .replace(/<mergeCells count="(\d+)"/, (_, n) => `<mergeCells count="${Number(n) + 1}"`)
    .replace('</mergeCells>', `<mergeCell ref="${range}"/></mergeCells>`);
}

/** Đặt độ rộng 1 cột nếu sheet chưa khai độ rộng cho cột đó (cột mới thêm, vd. Auto Note) */
export function ensureColWidth(xml: string, col: string, width: number): string {
  const n = colNum(col);
  const covered = [...xml.matchAll(/<col [^>]*min="(\d+)"[^>]*max="(\d+)"/g)].some(m => Number(m[1]) <= n && n <= Number(m[2]));
  if (covered) return xml;
  const tag = `<col min="${n}" max="${n}" width="${width}" customWidth="1"/>`;
  if (xml.includes('<cols>')) {
    // Chèn đúng thứ tự cột
    const after = [...xml.matchAll(/<col [^>]*min="(\d+)"/g)].find(m => Number(m[1]) > n);
    return after ? xml.slice(0, after.index) + tag + xml.slice(after.index) : xml.replace('</cols>', `${tag}</cols>`);
  }
  return xml.replace('<sheetData', `<cols>${tag}</cols><sheetData`);
}

/** Đường dẫn XML của sheet trong file xlsx (theo tên sheet) */
export function sheetPathOf(wbXml: string, relsXml: string, name: string): string {
  const rid = wbXml.match(new RegExp(`<sheet [^>]*name="${xmlEsc(name)}"[^>]*r:id="([^"]+)"`))?.[1];
  const rel = rid && relsXml.match(new RegExp(`<Relationship [^>]*Id="${rid}"[^>]*/>`))?.[0];
  const target = rel ? rel.match(/Target="([^"]+)"/)?.[1] : undefined;
  if (!target) throw new Error(`Không tìm thấy sheet "${name}" trong file Excel`);
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
}
