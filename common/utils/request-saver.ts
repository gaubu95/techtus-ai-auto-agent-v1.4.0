import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import type { BrowserContext, Route } from '@playwright/test';

/**
 * Giảm request gửi lên môi trường test (rules/tc-to-test.md §9) — dùng chung mọi dự án, gắn ở common/test.ts.
 * Lý do (đo 13/10): mỗi TC chạy trong trình duyệt sạch → tải lại ~30–60 file js / css + tải trước mọi link menu
 * → ~45–90 request / TC → server test (WAF) chặn 403 khoảng 15 phút, kể cả khi chạy 1 luồng.
 *
 * 1. File tĩnh (js / css / font / ảnh) mà server cho phép giữ lâu (cache-control `immutable` hoặc max-age ≥ 1 ngày):
 *    tải 1 lần, lưu ở máy (thư mục tạm), các TC / lượt chạy sau lấy từ máy — không gửi lên server nữa.
 *    File kiểu này có tên kèm mã băm nội dung (vd. Next.js `/_next/static/…`) → nội dung không đổi, dùng lại an toàn.
 *    Mỗi TC vẫn chạy trong trình duyệt sạch (cookie, bộ nhớ trang riêng) — chỉ dùng chung file tĩnh.
 * 2. Request "tải trước" (prefetch: header `Next-Router-Prefetch`, `Purpose: prefetch`, `Sec-Purpose: prefetch`) → bỏ.
 *    Bấm link thật thì app vẫn tải bình thường (request không có header prefetch).
 * Tắt khi cần so sánh / điều tra: SAVE_REQUESTS=0 npm test …
 */
const DIR = path.join(os.tmpdir(), 'pw-static-cache');
const LONG_CACHE = /immutable|max-age=(\d{5,})/;
const CACHEABLE = new Set(['script', 'stylesheet', 'font', 'image']);

type Entry = { status: number; headers: Record<string, string>; file: string };
const mem = new Map<string, Entry>();

/** Số request đã tiết kiệm trong tiến trình này (để in / ghi report nếu cần) */
export const saved = { fromCache: 0, prefetchSkipped: 0, sentToServer: 0 };
// SAVE_REQUESTS_LOG=1 → in số liệu khi tiến trình chạy test kết thúc (đo hiệu quả)
if (process.env.SAVE_REQUESTS_LOG) process.on('exit', () => console.error(`[request-saver] gửi lên server ${saved.sentToServer} · lấy từ máy ${saved.fromCache} · bỏ tải trước ${saved.prefetchSkipped}`));

function load(key: string): Entry | undefined {
  if (mem.has(key)) return mem.get(key);
  const meta = path.join(DIR, `${key}.json`);
  if (!fs.existsSync(meta)) return undefined;
  const e = JSON.parse(fs.readFileSync(meta, 'utf-8')) as Entry;
  if (!fs.existsSync(e.file)) return undefined;
  mem.set(key, e);
  return e;
}

export async function saveRequests(context: BrowserContext) {
  if (process.env.SAVE_REQUESTS === '0') return;
  fs.mkdirSync(DIR, { recursive: true });
  // Test kết thúc (hoặc trang / context đóng) khi 1 request tải file tĩnh còn đang bay → route.fetch / fulfill ném "Test ended" / "closed".
  // Lỗi đó không phải của TC (14/10: 5 TC chỉ kiểm giá trị ô fail vì logo.png) → bỏ qua; lỗi khác vẫn ném lên như cũ.
  const endedError = (e: unknown) => /Test ended|has been closed|Target page, context or browser|Route is already handled/i.test(String((e as Error)?.message ?? e));
  await context.route('**/*', async route => {
    try {
      await handle(route);
    } catch (e) {
      if (!endedError(e)) throw e;
    }
  });
}

async function handle(route: Route) {
  const req = route.request();
  const h = req.headers();
  if (h['next-router-prefetch'] === '1' || h['purpose'] === 'prefetch' || (h['sec-purpose'] ?? '').startsWith('prefetch')) {
    saved.prefetchSkipped++;
    return route.abort();
  }
  if (req.method() !== 'GET' || !CACHEABLE.has(req.resourceType())) {
    saved.sentToServer++;
    return route.fallback();
  }

  const key = crypto.createHash('sha1').update(req.url()).digest('hex');
  const hit = load(key);
  if (hit) {
    saved.fromCache++;
    return route.fulfill({ status: hit.status, headers: hit.headers, body: fs.readFileSync(hit.file) });
  }
  saved.sentToServer++;
  const res = await route.fetch();
  const headers = res.headers();
  if (res.status() === 200 && LONG_CACHE.test(headers['cache-control'] ?? '')) {
    const body = await res.body();
    const file = path.join(DIR, `${key}.bin`);
    fs.writeFileSync(file, body);
    const e: Entry = { status: 200, headers, file };
    fs.writeFileSync(path.join(DIR, `${key}.json`), JSON.stringify(e));
    mem.set(key, e);
    return route.fulfill({ response: res, body });
  }
  return route.fulfill({ response: res });
}
