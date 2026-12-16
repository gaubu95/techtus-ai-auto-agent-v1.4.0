import { type Download, type Page } from '@playwright/test';
import { test } from '@playwright/test';
import { UI_CONTRACT } from '../config/ui-contract';
import { attachEvidence } from './evidence.util';

/**
 * csv-evidence — READ the site's export file and turn it into viewable evidence.
 *
 * ─── THE FILE FORMAT IS DECLARED IN `UI_CONTRACT.CSV_EXPORT`, NOT PINNED HERE ───────────────────
 * Encoding + column delimiter DIFFER per project: some projects export UTF-16LE + TAB, others export
 * UTF-8 with BOM + comma. The reading logic (the state machine below) is shared. So this file is
 * copied VERBATIM into every workspace, while the format is declared ONCE in each project's
 * `src/config/ui-contract.ts` — a new project MUST measure a real file before declaring it.
 * *(Hard-pin the format and a project with a different format has to write its own reader — and a
 * hand-written reader tends to split on EVERY comma → a cell whose text contains "," becomes 2 columns and the data after it shifts right.)*
 *
 * ─── TWO CONFIG ERRORS THAT DO NOT SHOW THEMSELVES — SO THE READER CHECKS ITSELF ────────────
 * - Wrong encoding declared: `toString()` returns garbage WITHOUT throwing → compare the real BOM with the contract.
 * - Wrong delimiter declared: the whole header line becomes 1 column → report a wrong `DELIMITER`.
 * And one PRODUCT bug no reader can undo: a cell containing the delimiter but NOT wrapped in
 * quotes → that row has extra columns. Every row must have exactly the header's column count; a mismatch throws (see
 * `assertColumnsAligned`).
 *
 * ✅ **SHARED BY EVERY SCREEN WITH AN EXPORT**.
 * This helper is in the Canonical Solution Registry (`auto-qc-agent/rules/component_registry.md`
 * → "File export (ASYNCHRONOUS export)"), paired with `src/utils/async-export.util.ts` — just import and use it,
 * no need to ask again per screen.
 *
 * ─── WHY NOT READ THE FILE WITH `readFileSync(path, 'utf8')` ─────────────────────────────────
 * An export file with a `.csv` extension is NOT necessarily CSV/UTF-8. Real measured example on an export file of another
 * project:
 *
 * | Property | Actual value |
 * |---|---|
 * | Encoding | **UTF-16 LE with BOM** (first 2 bytes `FF FE`) |
 * | Column delimiter | **TAB** (`\t`), NOT comma |
 * | Cell quoting | every cell is wrapped in a pair of `"` |
 * | Line break | `\n` |
 *
 * Reading as `utf8` yields a garbage string (`"\0\x1aO...`) WITHOUT throwing — the assertion afterwards fails
 * with a meaningless message, or worse `includes()` always returns false and the test goes red for the wrong reason.
 * That is why decoding must live in ONE place with the evidence spelled out, not scattered across specs.
 */

/** A decoded export file: header line + data rows, every cell with its `"` removed */
export type ParsedCsv = {
  /** Column names in the exact order of the file */
  header: string[];
  /** Data rows (NOT including the header line) */
  rows: string[][];
};

/** Export file format of ONE project — declared in `UI_CONTRACT.CSV_EXPORT`. */
export type CsvFormat = {
  /** Encoding by Node name: `utf16le` (with BOM `FF FE`) or `utf8` (BOM `EF BB BF` if present) */
  encoding: 'utf16le' | 'utf8';
  /** Column delimiter */
  delimiter: '\t' | ',';
};

/** Number of misaligned rows printed in the error. Fixed, so the red error is equally short for a 20- or 20,000-row file. */
const MAX_MISALIGNED_ROWS_SHOWN = 3;
/** Number of cells printed per misaligned row, and the maximum length of each cell. */
const MAX_CELLS_SHOWN = 6;
const MAX_CELL_CHARS = 30;

/**
 * Decode + split an export file.
 *
 * Accepts only a `Buffer` (not a path) so the caller is forced to hold the real content in hand —
 * avoiding "accidentally read a stale file left in the download folder".
 *
 * @param buffer Binary content of the file, from `download.createReadStream()` or `readFileSync`.
 * @param opts.format       File format. Defaults to the project's `UI_CONTRACT.CSV_EXPORT` — pass it only
 *                          when a screen exports a file in a DIFFERENT format from the site's common one.
 * @param opts.checkColumns Default `true`: every row must have exactly the header's column count. Turn it off only for a case
 *                          whose CSV-content part has moved to manual execution — there the tester opens the file
 *                          to look, the test does not judge the content.
 */
export function parseExportedCsv(
  buffer: Buffer,
  opts: { format?: CsvFormat; checkColumns?: boolean } = {},
): ParsedCsv {
  const { format = UI_CONTRACT.CSV_EXPORT, checkColumns = true } = opts;
  const { encoding, delimiter } = format;

  assertBomMatchesFormat(buffer, format);
  const text = buffer.toString(encoding).replace(/^﻿/, '');

  // Split with a STATE MACHINE, not `split('\n')`.
  //
  // ⚠️ Why lines must not be cut with `text.split(/\r?\n/)` (the old version did):
  // cells of this file are QUOTED (see the measurement table at the top of the file) so a cell can perfectly well CONTAIN a
  // line break — multi-line notes are normal in business data. A raw cut breaks one record
  // into several lines, and the `rows.length` count inflates.
  //
  // Lesson: a row-count case once went red because "the file has more rows than the record count the screen reports", while Excel opened
  // the same file with the right record count — NOT a product bug. Just a few note cells with line breaks
  // inside, and the old version counted each sub-line as a record.
  const rawRows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false; // whether the current cell is quoted
  let inQuotes = false;

  const endCell = (): void => {
    row.push(quoted ? cell : cell.trim());
    cell = '';
    quoted = false;
  };
  const endRow = (): void => {
    endCell();
    rawRows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'; // `""` inside a cell = one real quote
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch; // including `\n` — this is exactly where the old version cut wrongly
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      quoted = true;
    } else if (ch === delimiter) {
      // Only a delimiter OUTSIDE the quotes is a column boundary — the cell `"Tokyo, Japan"` keeps
      // its comma because it was already handled in the `inQuotes` branch above.
      endCell();
    } else if (ch === '\n') {
      endRow();
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) endRow();

  // Drop completely empty rows (a file ending with a newline produces one)
  const table = rawRows.filter((r) => r.some((c) => c.trim().length > 0));
  const parsed: ParsedCsv = { header: table[0] ?? [], rows: table.slice(1) };

  assertDelimiterMatchesFormat(parsed, format);
  if (checkColumns) assertColumnsAligned(parsed, buffer, format);

  return parsed;
}

/** Human-readable name of the format, used in errors and in the evidence image. */
function describeFormat({ encoding, delimiter }: CsvFormat): string {
  const enc = encoding === 'utf16le' ? 'UTF-16LE' : 'UTF-8';
  const sep = delimiter === '\t' ? 'TAB' : 'comma';
  return `${enc} · ${sep}-separated`;
}

/** The file's real BOM must match the declared encoding — declared wrong, `toString()` yields garbage without throwing. */
function assertBomMatchesFormat(buffer: Buffer, format: CsvFormat): void {
  const isUtf16LeBom = buffer[0] === 0xff && buffer[1] === 0xfe;
  const isUtf8Bom = buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf;
  const actual = isUtf16LeBom ? 'utf16le' : isUtf8Bom ? 'utf8' : null;
  if (actual !== null && actual !== format.encoding) {
    throw new Error(
      `CSV encoding mismatch: the file starts with a ${actual === 'utf16le' ? 'UTF-16LE' : 'UTF-8'} BOM, ` +
        `but UI_CONTRACT.CSV_EXPORT declares "${format.encoding}". Fix CSV_EXPORT in src/config/ui-contract.ts.`,
    );
  }
}

/** The header parses as 1 column yet that cell contains the other delimiter → `delimiter` declared wrong. */
function assertDelimiterMatchesFormat(parsed: ParsedCsv, format: CsvFormat): void {
  const other = format.delimiter === '\t' ? ',' : '\t';
  if (parsed.header.length === 1 && parsed.header[0].includes(other)) {
    throw new Error(
      `CSV delimiter mismatch: the header parsed as ONE column but it contains ` +
        `${other === '\t' ? 'TAB' : 'comma'} characters. UI_CONTRACT.CSV_EXPORT declares ` +
        `${format.delimiter === '\t' ? 'TAB' : 'comma'}. Fix CSV_EXPORT in src/config/ui-contract.ts.`,
    );
  }
}

/**
 * Every data row must have EXACTLY the header line's column count.
 *
 * A row with extra columns is almost certainly a cell containing the delimiter that the product did NOT quote — a product bug
 * no reader can undo. Keep reading and every later comparison compares the wrong columns yet may still come out green.
 *
 * The error is kept SHORT on purpose (a red report gets very long when the export file holds a lot of data): the total number
 * of misaligned rows + at most the first `MAX_MISALIGNED_ROWS_SHOWN` rows, each with at most
 * `MAX_CELLS_SHOWN` truncated cells. To see everything open the original file — the file is attached to the report right
 * here, BEFORE throwing, because specs usually only call `attachCsvEvidence` at the end of the case and this error
 * stops before that point.
 */
function assertColumnsAligned(parsed: ParsedCsv, buffer: Buffer, format: CsvFormat): void {
  const expected = parsed.header.length;
  const misaligned = parsed.rows
    .map((cells, index) => ({ dataRow: index + 1, cells }))
    .filter(({ cells }) => cells.length !== expected);
  if (misaligned.length === 0) return;

  const shorten = (value: string): string =>
    value.length > MAX_CELL_CHARS ? `${value.slice(0, MAX_CELL_CHARS)}…` : value;
  const sample = misaligned.slice(0, MAX_MISALIGNED_ROWS_SHOWN).map(({ dataRow, cells }) => {
    const shown = cells.slice(0, MAX_CELLS_SHOWN).map((c) => `"${shorten(c)}"`).join(' | ');
    const more = cells.length > MAX_CELLS_SHOWN ? ` | …(+${cells.length - MAX_CELLS_SHOWN} cells)` : '';
    return `  - data row ${dataRow}: ${cells.length} columns — ${shown}${more}`;
  });

  const attachmentName = 'original-file-with-misaligned-columns.csv';
  // `attachments.push` is the synchronous version of `attach()` — this function is synchronous so it cannot `await`.
  test.info().attachments.push({ name: attachmentName, contentType: 'text/csv', body: buffer });

  throw new Error(
    [
      `CSV column count mismatch: ${misaligned.length} of ${parsed.rows.length} data rows do not have ` +
        `the ${expected} columns of the header (${describeFormat(format)}).`,
      `Likely cause: a cell contains the delimiter but the exported file does not wrap it in quotes (product bug).`,
      `First ${sample.length} misaligned rows:`,
      ...sample,
      `Full file: see the attachment "${attachmentName}".`,
    ].join('\n'),
  );
}

/**
 * Read the content of a Playwright `Download` into a `Buffer`.
 *
 * Uses `createReadStream()` rather than `saveAs()` + `readFileSync()`: no need to pick a save location, no
 * junk file left in the workspace (`no-scratch-in-workspace`), and no dependency on `outputDir`.
 */
export async function readDownloadBuffer(download: Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/**
 * Attach the export file to the report IN TWO FORMS, because the project's two reports read different things:
 *
 *  1. **Original file** (`text/csv`) → openable/downloadable from the **Playwright HTML report**.
 *  2. **Screenshot of the content table** (decoded) → this is what actually shows in the **custom report**:
 *     `generate-custom-report.js` only renders attachments whose `contentType` starts with `image/`,
 *     so a text attachment will NOT appear there. Without step 2 a person opening the custom
 *     report would see nothing about the CSV file at all.
 *
 * The image is built in a side tab via `setContent(...)` and then closed — it does not touch the page under test.
 *
 * @param page   The page under test (only used to borrow its `context` to create the side tab).
 * @param name   Evidence name, following the convention `evidence_<screen>_<case>_<content>`.
 * @param parsed Result of `parseExportedCsv`.
 * @param buffer Original file content, to attach as-is.
 * @param opts.fileName    File name shown in the report (preferably `download.suggestedFilename()`).
 * @param opts.maxRows     Ceiling on rows drawn into the image. Default **200** — i.e. normally the image holds the WHOLE
 *                         file. It only cuts when the file is really large, and when it cuts the image heading says so.
 * @param opts.format      Format to print on the image — pass exactly what was passed to `parseExportedCsv`
 *                         (default `UI_CONTRACT.CSV_EXPORT`).
 *
 * ⚠️ **DO NOT LOWER THIS CEILING TO MAKE THE IMAGE TIDIER.** The first version only drew the first 10 rows; a person opening the evidence
 * saw fewer rows than the on-screen table and thought the CSV file was missing records, even though the assertion compared the FULL
 * row count correctly — evidence that contradicts the conclusion is broken evidence.
 * An evidence image must be readable on its own, with no one needing to explain it.
 */
export async function attachCsvEvidence(
  page: Page,
  name: string,
  parsed: ParsedCsv,
  buffer: Buffer,
  opts: { fileName: string; maxRows?: number; format?: CsvFormat },
): Promise<void> {
  const { fileName, maxRows = 200, format = UI_CONTRACT.CSV_EXPORT } = opts;

  // (1) Original file — viewable in the Playwright HTML report
  await test.info().attach(fileName, { body: buffer, contentType: 'text/csv' });

  // (2) Content table image — viewable in the custom report
  const shown = parsed.rows.slice(0, maxRows);
  const escape = (value: string): string =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const html = `
    <style>
      body { font-family: -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; margin: 24px; }
      h2 { font-size: 16px; margin: 0 0 4px; }
      p  { font-size: 12px; color: #555; margin: 0 0 16px; }
      .cut { color: #b45309; font-weight: 600; }
      table { border-collapse: collapse; font-size: 13px; }
      th, td { border: 1px solid #bbb; padding: 6px 10px; text-align: left; white-space: nowrap; }
      th { background: #f1f5f9; }
      tbody tr:nth-child(even) { background: #fafafa; }
    </style>
    <h2>${escape(fileName)}</h2>
    <p>${describeFormat(format)} · <b>${parsed.rows.length} data rows</b>
       ${
         parsed.rows.length > shown.length
           ? `<span class="cut">⚠️ the image only draws the first ${shown.length} rows — the file has all ${parsed.rows.length} rows</span>`
           : '(the image shows the COMPLETE file)'
       }</p>
    <table>
      <thead><tr>${parsed.header.map((h) => `<th>${escape(h)}</th>`).join('')}</tr></thead>
      <tbody>
        ${shown.map((row) => `<tr>${row.map((c) => `<td>${escape(c)}</td>`).join('')}</tr>`).join('')}
      </tbody>
    </table>
  `;

  const previewPage = await page.context().newPage();
  try {
    await previewPage.setContent(html);
    await attachEvidence(previewPage, name);
  } finally {
    await previewPage.close();
  }
}
