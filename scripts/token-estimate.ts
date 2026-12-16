// Ước tính số token khi AI ĐỌC cùng một danh sách TC ở 3 dạng: file TC .md · cả sheet Excel (dạng CSV) · JSON của Google Sheet.
//   npm run token-estimate -- <file TC .md> <file Excel .xlsx> <tên sheet>
// Chỉ ĐỌC, không ghi file. Con số là ƯỚC TÍNH thô (không phải số token thật của Claude): mỗi ký tự ASCII ≈ 0,25 token, mỗi ký tự khác
// (tiếng Nhật, tiếng Việt có dấu…) ≈ 1 token — sai số có thể vài chục %. Dùng để SO SÁNH giữa 3 dạng, không để tính chi phí.
import fs from 'fs';
import ExcelJS from 'exceljs';

const estimate = (text: string): number => {
  let ascii = 0;
  let other = 0;
  for (const ch of text) (ch.charCodeAt(0) < 128 ? ascii++ : other++);
  return Math.round(ascii / 4 + other);
};

async function main() {
  const [mdFile, xlsxFile, sheetName] = process.argv.slice(2);
  if (!mdFile || !xlsxFile || !sheetName) throw new Error('Cách dùng: npm run token-estimate -- <file TC .md> <file Excel .xlsx> <tên sheet>');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxFile);
  const ws = wb.getWorksheet(sheetName);
  if (!ws) throw new Error(`Không có sheet "${sheetName}" trong ${xlsxFile}. Sheet có: ${wb.worksheets.map(w => w.name).join(', ')}`);

  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const cells: string[] = [];
    for (let c = 1; c <= ws.columnCount; c++) cells.push(String(row.getCell(c).text ?? ''));
    rows[n - 1] = cells;
  });
  for (let i = 0; i < rows.length; i++) rows[i] ??= [];
  const csv = rows.map(r => r.map(v => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\n');
  // Google Sheet API (values.get): hàng ngắn hơn cột cuối thì bỏ ô trống ở cuối hàng
  const values = rows.map(r => {
    const out = [...r];
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  });
  const json = JSON.stringify({ range: `'${sheetName}'!A1`, majorDimension: 'ROWS', values });
  const md = fs.readFileSync(mdFile, 'utf-8');

  const items: [string, string][] = [['TC .md (nguồn chính của framework)', md], ['Cả sheet Excel dạng CSV', csv], ['JSON của Google Sheet (values.get)', json]];
  const base = estimate(md);
  console.log(`Sheet "${sheetName}": ${ws.rowCount} dòng × ${ws.columnCount} cột trong Excel. ƯỚC TÍNH thô, sai số vài chục % — chỉ để so sánh giữa 3 dạng.\n`);
  console.log('| Dạng | Ký tự | Token ước tính | So với .md |');
  console.log('|---|---|---|---|');
  for (const [label, text] of items) {
    const t = estimate(text);
    console.log(`| ${label} | ${[...text].length} | ~${t} | ${(t / base).toFixed(2)}× |`);
  }
  console.log('\nLưu ý: .md có thêm 3 cột Priority / Auto/Manual / Lý do và ký hiệu bảng (| và <br>); Excel / Google Sheet có thêm các cột kết quả (Round). Hai dạng sau chỉ gồm ô có chữ nên không phản ánh công cụ đọc kèm định dạng.');
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
