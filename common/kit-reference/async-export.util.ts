import { type Download, type Locator, type Page, type Response, expect, test } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';
import { attachEvidence } from './evidence.util';

/**
 * async-export — click the site's file-export button and get the `Download` back, with the correct ASYNCHRONOUS timing.
 *
 * This helper is the Canonical Solution Registry entry for file export — without it every screen waits
 * in its own way.
 *
 * ─── WHY NOT CLICK THEN `waitForEvent('download')` WITH THE DEFAULT TIMEOUT ─────────────────────
 * The export button does NOT return the file immediately. Measured example: one click on a CSV export
 * button produces three phases:
 *
 *   1. `POST /<resource>/export-csv`  body `{"<ids>":[…]}` → returns a `uuid`
 *   2. `GET  /<resource>/export-csv-status/{uuid}` — **repeated many times** until the job finishes
 *   3. only then does the browser download the file
 *
 * So the gap between the click and the `download` event is as long as the server-side job runs.
 * Playwright's default timeout is not enough, and its failure mode is the costlier part: the test goes
 * red on the `waitForEvent` line with an empty timeout message, and the report reader thinks the button
 * is broken while the job is still running normally.
 *
 * ⚠️ **`waitForEvent` must be CREATED BEFORE the click**, not `await`ed after. Created after, the window
 * between the click and the listener registration is enough for a fast job to deliver the file and the
 * event falls into the gap.
 */

/** Ceiling for waiting on one export job to finish. 60s is the value in use and runs fine on real export screens. */
export const EXPORT_TIMEOUT_MS = 60_000;

/**
 * SERVER REFUSES TO OPEN THE JOB — `HTTP 200` whose body is `{"data":{"success":false,"thread_id":null}}`.
 *
 * Measured for real with a two-tab probe: the server locks
 * **PER RECORD**. Two tabs clicking the export button on the SAME record → the first tab gets
 * `success:true` with a `thread_id` and downloads the file, the second gets `success:false` + `thread_id:null`
 * and **the screen shows no message at all**; two tabs clicking on TWO different records → both
 * get `success:true`. So this is a deliberate lock while a job for that very record is running,
 * not a system-wide job quota and not an error.
 *
 * Why it must be handled in the helper and not in each spec: `fullyParallel:false` only serialises the
 * cases within the SAME file, so two different files still land on two workers and click the same record
 * (e.g. one spec exports a ZIP bundle for the whole selection, another spec exports the PDF of one row in
 * that selection → the latter goes red in parallel runs, green when run alone).
 *
 * The old failure mode was the costliest one: status code 200 so no guard catches it, the helper just sits
 * waiting for `download` for the full 60s and then goes red with an empty timeout message — exactly the trap
 * the note at the top of this file exists to block, except this time it comes from the response body
 * rather than the status code.
 */
/** How long to wait before clicking again after a refusal. The server-side job takes seconds. */
const REFUSAL_RETRY_DELAY_MS = 3_000;

/** Maximum number of re-clicks. Beyond this it is no longer a transient conflict. */
const MAX_REFUSAL_RETRIES = 3;

/** The server's verdict for one click on the export button. */
type ExportVerdict = { ok: true } | { ok: false; body: string };

/**
 * The POST that opens the export job. Identified by **method + path**, deliberately NOT pinning the endpoint
 * name: every screen has its own (`export-pdf`, `export-csv`, …) and this helper is shared by all screens.
 */
function isExportPost(res: Response): boolean {
  if (res.request().method() !== 'POST') return false;
  try {
    return /export/i.test(new URL(res.url()).pathname);
  } catch {
    return false;
  }
}

/**
 * ORIGIN of the downloaded file — returns the URL the BROWSER downloaded from, with the query stripped.
 *
 * Answers the question "how do we know for sure the file was downloaded and not content built by the test code?":
 * looking at the evidence image cannot tell, since every image is drawn by code.
 * What can tell is **where the file was downloaded from** — `download.url()` is recorded by Chromium,
 * not set by the test code. Usually it is a presigned URL pointing into the project's own S3 bucket
 * (`…/export/<type>/<file name>_<timestamp>.csv`): a string the test suite cannot
 * invent by itself, because the backend signs it.
 *
 * ⚠️ **The query MUST be stripped before attaching to the report.** The presigned URL carries `X-Amz-Security-Token` and
 * `X-Amz-Signature` — temporary credentials. They expire after ~30 seconds so the risk is low, but
 * reports are shared and archived, and there is no reason for credentials to sit in them.
 */
export function downloadOrigin(download: Download): string {
  const url = download.url();
  const cut = url.indexOf('?');
  return cut === -1 ? url : url.slice(0, cut);
}

/**
 * Click the export button and return the `Download`.
 *
 * @param page       The page under test.
 * @param trigger    The export button (CSV export button, PDF issue button, …).
 * @param opts.expectToast Toast text that MUST appear after the export finishes. **Leave empty when the screen
 *   has no toast** — measured for real: some CSV export buttons show a success toast, some PDF issue buttons
 *   show NO toast at all and only download the file. Declaring a toast text for a button with no toast
 *   turns the case red over something the product never promised.
 * @param opts.evidenceName If given, capture evidence right after the export finishes (while the toast is still visible).
 */
export async function triggerExportAndWaitForDownload(
  page: Page,
  trigger: Locator,
  opts: { expectToast?: string; evidenceName?: string } = {},
): Promise<Download> {
  const { expectToast, evidenceName } = opts;

  // CREATE BEFORE the click — see the note at the top of the file.
  const downloadPromise = page.waitForEvent('download', { timeout: EXPORT_TIMEOUT_MS });

  // A derived branch used by the `Promise.race` below. The empty `.catch()` only suppresses the
  // unhandled-rejection warning when the loop exits another way — a real error still surfaces at the `race`
  // and at the `await downloadPromise` at the end of the function.
  const downloadArrived = downloadPromise.then(() => 'download' as const);
  downloadArrived.catch(() => {});

  // ─── LISTEN FOR THE SERVER'S VERDICT ───────────────────────────────────────────────────────
  const verdicts: ExportVerdict[] = [];
  let consumed = 0;
  let notify: (() => void) | null = null;

  const onResponse = async (res: Response) => {
    if (!isExportPost(res)) return;
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return; // not JSON → this screen does not use the job/thread_id flow, conclude nothing
    }
    const success = (body as { data?: { success?: boolean } } | null)?.data?.success;
    if (typeof success !== 'boolean') return;
    verdicts.push(success ? { ok: true } : { ok: false, body: JSON.stringify(body) });
    notify?.();
  };
  page.on('response', onResponse);

  /** The NEXT unread verdict. Check the queue first, because it may have arrived before being awaited. */
  const nextVerdict = (): Promise<ExportVerdict> => {
    if (verdicts.length > consumed) return Promise.resolve(verdicts[consumed]);
    return new Promise((resolve) => {
      notify = () => {
        notify = null;
        resolve(verdicts[consumed]);
      };
    });
  };

  let download: Download;
  try {
    await trigger.click();

    for (let retries = 0; ; retries++) {
      // Wait for WHICHEVER COMES FIRST: the server's verdict, or the file itself. A screen that returns the file
      // directly (no job) never produces a verdict — the `download` branch keeps it working as before.
      const outcome = await Promise.race([nextVerdict(), downloadArrived]);
      if (outcome === 'download' || outcome.ok) break;

      consumed += 1;
      expect(
        retries,
        `The server refused to open the export job ${MAX_REFUSAL_RETRIES + 1} times in a row — response ` +
          `HTTP 200 but the body is ${outcome.body}.\nThis means an export job for the SAME record ` +
          'is still running and has not released its lock. See the note "SERVER REFUSES TO OPEN THE JOB" at the top of ' +
          '`src/utils/async-export.util.ts`.',
      ).toBeLessThan(MAX_REFUSAL_RETRIES);

      await page.waitForTimeout(REFUSAL_RETRY_DELAY_MS);
      await trigger.click();
    }

    if (expectToast) {
      await expect(
        page.locator('.Toastify__toast--success'),
        `Export success toast not shown ("${expectToast}")`,
      ).toHaveText(expectToast, { timeout: EXPORT_TIMEOUT_MS });
    }

    download = await downloadPromise;
  } finally {
    page.off('response', onResponse);
  }

  // ORIGIN trace — attached for EVERY export, not only when someone remembers. This is what answers
  // "was this file downloaded or built by code?"; see `downloadOrigin`.
  await test.info().attach(`file origin — ${download.suggestedFilename()}`, {
    body:
      `The browser downloaded this file from:\n${downloadOrigin(download)}\n\n` +
      '(This is the `download.url()` value recorded by Chromium, NOT set by the test suite. The query part ' +
      'holding the temporary S3 signature/token was stripped before writing to the report.)',
    contentType: 'text/plain',
  });

  if (evidenceName) await attachEvidence(page, evidenceName);
  return download;
}

/** One file inside a ZIP bundle. */
export type ZipEntry = { name: string; size: number };

/** Actual location of one file's data in the ZIP — used internally to both list and extract. */
type ZipRecord = ZipEntry & { method: number; compressedSize: number; localHeaderOffset: number };

const CENTRAL_SIG = 0x02014b50; // 'PK\x01\x02' — signature of an entry in the Central Directory
const EOCD_SIG = 0x06054b50; // 'PK\x05\x06' — End Of Central Directory

/**
 * Walk the **Central Directory** — the official index at the end of a ZIP file.
 *
 * More reliable than scanning each Local File Header: a local header may declare `size = 0` when the file was
 * written in streaming mode, and then the real size only lives in the Data Descriptor that follows.
 */
function readCentralDirectory(buffer: Buffer): ZipRecord[] {
  // The EOCD sits at the end of the file, followed by at most 65,535 bytes of comment.
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 0xffff); i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error('The downloaded file is not a valid ZIP: End Of Central Directory not found.');

  const total = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);

  const records: ZipRecord[] = [];
  for (let i = 0; i < total; i++) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_SIG) {
      throw new Error(`Corrupt ZIP: entry ${i + 1} in the Central Directory has a wrong signature.`);
    }
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);

    records.push({
      name: buffer.toString('utf8', offset + 46, offset + 46 + nameLen),
      size: buffer.readUInt32LE(offset + 24), // uncompressed
      compressedSize: buffer.readUInt32LE(offset + 20),
      method: buffer.readUInt16LE(offset + 10),
      localHeaderOffset: buffer.readUInt32LE(offset + 42),
    });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return records;
}

/**
 * Extract ONE file from the ZIP bundle and return its decompressed content — NOT written to disk.
 *
 * Keeps everything in memory instead of `unzip` into a temp folder: no junk left in the workspace
 * (`no-scratch-in-workspace`), no dependency on system commands, and the caller is forced to hold the real
 * content in hand — avoiding "accidentally read a stale file left over from a previous run".
 */
export function extractZipEntry(buffer: Buffer, entryName: string): Buffer {
  const record = readCentralDirectory(buffer).find((r) => r.name === entryName);
  if (!record) {
    const available = readCentralDirectory(buffer).map((r) => r.name).join(', ');
    throw new Error(`No file "${entryName}" in the ZIP bundle. The bundle contains: ${available}`);
  }

  // The `extra` part of the Local Header may be a DIFFERENT LENGTH from the one in the Central Directory, so the
  // data offset must be re-read from the Local Header itself — using the Central Directory's would be off by a few bytes.
  const lho = record.localHeaderOffset;
  const start = lho + 30 + buffer.readUInt16LE(lho + 26) + buffer.readUInt16LE(lho + 28);
  const raw = buffer.subarray(start, start + record.compressedSize);

  if (record.method === 0) return Buffer.from(raw); // stored, uncompressed
  if (record.method === 8) return inflateRawSync(raw); // deflate
  throw new Error(`Compression method ${record.method} of file "${entryName}" in the ZIP is not supported yet.`);
}

/**
 * List the files inside a ZIP bundle, read straight from the buffer — NOT extracted to disk.
 *
 * Reads the ZIP structure itself instead of pulling in a library: we only need the **name and size** of each file
 * to answer "does this bundle have exactly one file per record", not the PDF content inside. Writing to disk then
 * calling `unzip` would leave junk in the workspace (`no-scratch-in-workspace`) and depend on system commands.
 *
 * How it reads: scan the **Central Directory** at the end of the file — the official ZIP index, more reliable than
 * scanning each Local File Header (a local header may declare `size = 0` when the file was written in
 * streaming mode, and then the real size only lives in the Data Descriptor that follows).
 */
export function listZipEntries(buffer: Buffer): ZipEntry[] {
  return readCentralDirectory(buffer).map(({ name, size }) => ({ name, size }));
}

/**
 * Attach the list of files in the ZIP to the report as an IMAGE.
 *
 * Same reason as `attachCsvEvidence`: `generate-custom-report.js` only renders attachments whose
 * `contentType` starts with `image/`, so a text list will NOT show in the custom report
 * and a person opening it would see nothing about the bundle just downloaded.
 *
 * Does NOT attach the ZIP itself: a measured PDF bundle weighs a few hundred KB for a few records and grows with the
 * number of selected rows — stuffing it into every run only bloats the report while nobody opens the PDFs inside.
 */
export async function attachZipEvidence(
  page: Page,
  name: string,
  entries: ZipEntry[],
  opts: { fileName: string; sourceUrl?: string },
): Promise<void> {
  const escape = (v: string): string => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;

  const html = `
    <style>
      body { font-family: -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; margin: 24px; }
      h2 { font-size: 16px; margin: 0 0 4px; }
      p  { font-size: 12px; color: #555; margin: 0 0 16px; }
      table { border-collapse: collapse; font-size: 13px; }
      th, td { border: 1px solid #bbb; padding: 6px 10px; text-align: left; white-space: nowrap; }
      th { background: #f1f5f9; }
      tbody tr:nth-child(even) { background: #fafafa; }
      td.num { text-align: right; }
      .src { color: #166534; margin: 0 0 12px; word-break: break-all; }
    </style>
    <h2>${escape(opts.fileName)}</h2>
    ${
      opts.sourceUrl
        ? `<p class="src">⬇ The browser DOWNLOADED this bundle from: <code>${escape(opts.sourceUrl)}</code></p>`
        : ''
    }
    <p><b>${entries.length} files</b> in the ZIP bundle (the image shows the COMPLETE list)</p>
    <table>
      <thead><tr><th>#</th><th>File name</th><th>Size</th></tr></thead>
      <tbody>
        ${entries
          .map((e, i) => `<tr><td class="num">${i + 1}</td><td>${escape(e.name)}</td><td class="num">${kb(e.size)}</td></tr>`)
          .join('')}
      </tbody>
    </table>
  `;

  await test.info().attach(opts.fileName + '.txt', {
    body: entries.map((e) => `${e.name}\t${e.size}`).join('\n'),
    contentType: 'text/plain',
  });

  const preview = await page.context().newPage();
  try {
    await preview.setContent(html);
    await attachEvidence(preview, name);
  } finally {
    await preview.close();
  }
}
