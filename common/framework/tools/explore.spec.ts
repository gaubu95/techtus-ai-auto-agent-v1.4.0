/**
 * Công cụ dùng chung — CHỤP PAGE. Không dùng AI. Nguồn: PhuNX (phunx/ai-agent common/framework/tools/explore.spec.ts),
 * chỉnh: dùng phiên đăng nhập đã lưu thay vì đăng nhập lại mỗi lần chụp (chạy qua `npm run elements explore`).
 *
 * Với mỗi page (và từng trạng thái khai báo trong projects/<dự án>/_auto/elements.config.ts), lưu vào
 * projects/<dự án>/_auto/snapshots/<RUN>/:
 *   <page>[__<trạng thái>].aria.yaml     cây accessibility (role + tên hiển thị)
 *   <page>[__<trạng thái>].network.json  request xhr/fetch, gắn nhãn theo thao tác
 *   <page>[__<trạng thái>].meta.json     URL, phiên bản app ở chân trang, thời gian tải, lỗi (nếu có)
 *
 * Chạy:  npm run elements explore [mã page]   (RUN mặc định = ngày-giờ chạy)
 *
 * Chỉ thao tác đọc (mở trang, mở dropdown/dialog). Không lưu, không gửi form.
 */
import { test, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { loadElementsConfig, pageFor, selectPages, ElementPage, PageState } from './element-config';
import { collectStableIds } from './stable-ids';

if (!process.env.PROJECT) test('explore-page: cần PROJECT=<dự án>', () => test.skip(true, 'Đặt PROJECT=<dự án> để chạy công cụ này'));
const { config, dir } = process.env.PROJECT ? loadElementsConfig() : { config: { pages: [] }, dir: '' };
const RUN = process.env.RUN ?? 'run1';
const OUT = path.join(dir, '_auto', 'snapshots', RUN);

type NetEntry = { action: string; kind: 'api' | 'other'; method: string; url: string; status: number };

function recordNetwork(page: Page, label: { current: string }, log: NetEntry[]) {
  page.on('response', (r) => {
    const type = r.request().resourceType();
    if (type !== 'xhr' && type !== 'fetch') return;
    const pathname = new URL(r.url()).pathname;
    if (pathname.startsWith('/assets/')) return;
    log.push({
      action: label.current,
      kind: pathname.startsWith('/api/') ? 'api' : 'other',
      method: r.request().method(),
      url: r.url(),
      status: r.status(),
    });
  });
}

/** Phiên bản app: tìm chuỗi dạng v1.2.3 trong vùng contentinfo (chân trang) */
async function appVersion(page: Page): Promise<string | null> {
  const footer = page.getByRole('contentinfo');
  if ((await footer.count()) === 0) return null;
  const text = await footer.first().innerText();
  return text.match(/v\d+(\.\d+)+/)?.[0] ?? null;
}

async function capture(page: Page, p: ElementPage, state: PageState | null) {
  const label = { current: 'start' };
  const network: NetEntry[] = [];
  recordNetwork(page, label, network);

  label.current = `load:${p.key}`;
  const t0 = Date.now();
  await page.goto(p.path);
  await p.ready(page).first().waitFor({ timeout: 15_000 });
  await page.waitForLoadState('networkidle');
  const loadMs = Date.now() - t0;

  let error: string | null = null;
  if (state) {
    label.current = `state:${state.key}`;
    try {
      await state.open(page);
      await state.ready(page).first().waitFor({ timeout: 10_000 });
      await page.waitForLoadState('networkidle');
    } catch (e) {
      error = `Không mở được trạng thái "${state.key}": ${(e as Error).message.split('\n')[0]}`;
    }
  }

  const name = state ? `${p.key}__${state.key}` : p.key;
  const outDir = OUT;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${name}.aria.yaml`), await page.locator('body').ariaSnapshot());
  fs.writeFileSync(path.join(outDir, `${name}.network.json`), JSON.stringify(network, null, 2));
  // Thuộc tính cố định (id không tự sinh, data-testid) — chọn làm locator chính nếu có (rules/locators.md bậc 0). Lỗi đọc không làm hỏng lần chụp.
  fs.writeFileSync(path.join(outDir, `${name}.ids.json`), JSON.stringify(await collectStableIds(page).catch(() => []), null, 2));
  const meta = {
    project: process.env.PROJECT,
    run: RUN,
    pageCode: p.code,
    page: p.key,
    state: state?.key ?? null,
    stateLabel: state?.label ?? null,
    url: page.url(),
    appVersion: await appVersion(page),
    capturedAt: new Date().toISOString(),
    loadMs,
    error,
  };
  fs.writeFileSync(path.join(outDir, `${name}.meta.json`), JSON.stringify(meta, null, 2));
  if (error) throw new Error(error);
}

for (const p of process.env.PROJECT ? selectPages(config) : []) {
  for (const state of [null, ...(p.states ?? [])]) {
    test(`${p.code} ${p.key}${state ? ` · ${state.key}` : ''}`, async ({ page, browser }) => {
      const target = await pageFor(browser, page, p);
      try {
        await capture(target.page, p, state);
      } finally {
        await target.close();
      }
    });
  }
}
