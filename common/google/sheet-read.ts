// Đọc Google Sheet bằng phiên đăng nhập Google của tester (npm run google login) — không API key, không OAuth client.
// Chỉ ĐỌC (xuất CSV một tab). Ghi kết quả lên Sheet vẫn làm qua AI + connector (README mục "TC lưu trên Google Sheet").
// Ô gộp: Google chỉ trả giá trị ở ô đầu → ô còn lại rỗng (giống connector; Category / Sub-Category tự điền tiếp ở import-sheet).
import fs from 'fs';
import { request } from '@playwright/test';
import { GOOGLE_SESSION, autoLoginAllowed, googleLogin } from './google-login';

export { GOOGLE_SESSION };

export type SheetRef = { id: string; gid?: string };

/** Lấy mã Sheet (và gid của tab nếu link có #gid=…) từ link hoặc từ chính mã */
export function parseSheetLink(link: string): SheetRef {
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(link) ?? /^([A-Za-z0-9_-]{20,})$/.exec(link.trim());
  if (!m) throw new Error(`Không nhận ra link Google Sheet: ${link}`);
  const gid = /[#&?]gid=(\d+)/.exec(link)?.[1];
  return { id: m[1], gid };
}

/** CSV (RFC 4180: ô có dấu ngoặc kép, xuống dòng trong ô, "" = 1 dấu ") → mảng dòng × ô */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export type ReadResult = { ok: true; values: string[][]; tab: string } | { ok: false; reason: 'no-session' | 'expired' | 'denied' | 'not-found' | 'other'; message: string };

const fail = (reason: Extract<ReadResult, { ok: false }>['reason'], message: string): ReadResult => ({ ok: false, reason, message });
const BASE = (id: string) => `https://docs.google.com/spreadsheets/d/${id}`;

/**
 * Đọc 1 tab (theo tên, hoặc gid của link, hoặc tab đầu nếu không nói).
 * Xuất CSV theo gid của tab (giữ nguyên SỐ DÒNG — dòng trống không bị bỏ như cách gviz); tên tab → gid lấy từ trang htmlview.
 */
export async function readSheetTab(ref: SheetRef, tab?: string, opts: { autoLogin?: boolean } = {}): Promise<ReadResult> {
  const r = await readOnce(ref, tab);
  // Chưa có phiên / phiên hết hạn: mở Chrome cho tester đăng nhập, rồi đọc lại 1 lần (mỗi lần chạy lệnh chỉ hỏi đăng nhập 1 lần)
  if (!r.ok && (r.reason === 'no-session' || r.reason === 'expired') && (opts.autoLogin ?? true) && autoLoginAllowed() && !loginTried) {
    loginTried = true;
    console.log(`${r.message.replace(/: chạy.*$/, '')} — mở Chrome để bạn đăng nhập (dùng tài khoản được chia sẻ Sheet, vd. tài khoản công ty).`);
    try { await googleLogin(); } catch (e) { return fail(r.reason, `Đăng nhập Google chưa xong (${(e as Error).message.split('\n')[0]}). Chạy lại lệnh hoặc \`npm run google login\`.`); }
    return readOnce(ref, tab);
  }
  return r;
}

let loginTried = false;

async function readOnce(ref: SheetRef, tab?: string): Promise<ReadResult> {
  if (!fs.existsSync(GOOGLE_SESSION)) return fail('no-session', 'Chưa đăng nhập Google: chạy `npm run google login` trước.');
  const ctx = await request.newContext({ storageState: GOOGLE_SESSION });
  try {
    let gid = ref.gid;
    let tabName = tab ?? '';
    if (tab || !gid) {
      const h = await ctx.get(`${BASE(ref.id)}/htmlview`, { failOnStatusCode: false });
      if (h.status() === 404) return fail('not-found', 'Không thấy Sheet (kiểm tra lại link).');
      if (h.status() === 401 || h.status() === 403) return fail('denied', 'Tài khoản Google đã đăng nhập chưa được chia sẻ Sheet này (xin quyền xem với người quản lý Sheet).');
      const html = await h.text();
      const tabs = [...html.matchAll(/items\.push\(\{name:\s*"((?:[^"\\]|\\.)*)"[^}]*?gid:\s*"(\d+)"/g)].map(m => ({ name: JSON.parse(`"${m[1]}"`) as string, gid: m[2] }));
      if (!tabs.length) return fail('expired', 'Google không cho xem Sheet (phiên hết hạn hoặc chưa được chia sẻ): chạy lại `npm run google login`, kiểm tra quyền Sheet.');
      const hit = tab ? tabs.find(t => t.name === tab) ?? tabs.find(t => t.name.replace(/\s/g, '') === tab.replace(/\s/g, '')) : tabs[0];
      if (!hit) return fail('not-found', `Không thấy tab "${tab}". Các tab có: ${tabs.slice(0, 12).map(t => t.name).join(' · ')}${tabs.length > 12 ? ' …' : ''}`);
      gid = hit.gid;
      tabName = hit.name;
    }
    const res = await ctx.get(`${BASE(ref.id)}/export?format=csv&gid=${gid}`, { failOnStatusCode: false });
    const status = res.status();
    if (status === 401 || status === 403) return fail('denied', 'Tài khoản Google đã đăng nhập chưa được chia sẻ Sheet này (xin quyền xem với người quản lý Sheet).');
    if (status === 404) return fail('not-found', 'Không thấy Sheet / tab (kiểm tra lại link).');
    if (status !== 200) return fail('other', `Google trả mã ${status}.`);
    if ((res.headers()['content-type'] ?? '').includes('text/html')) return fail('expired', 'Phiên Google hết hạn: chạy lại `npm run google login`.');
    return { ok: true, values: parseCsv(await res.text()), tab: tabName };
  } finally {
    await ctx.dispose();
  }
}
