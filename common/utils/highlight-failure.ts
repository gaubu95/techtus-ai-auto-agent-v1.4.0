// Khoanh đỏ vùng bị lỗi trên ảnh bằng chứng (EVD lúc fail).
// Khi 1 step của TC lỗi lần đầu (common/test.ts gọi), lấy phần tử sai, vẽ viền đỏ quanh nó, chụp ảnh và đính kèm
// "At failure (red box)" — kèm file khoanh-do.png trong thư mục kết quả của TC (bug tool / verify-bug lấy file này làm bằng chứng).
// Phần tử sai lấy từ: (1) MarkedError do expectEach ném (đúng các dòng sai); (2) dòng "Locator: …" trong câu lỗi của expect(locator);
// (3) dòng "waiting for …" khi thao tác (click / fill…) không tìm thấy phần tử. Không có phần tử để khoanh → dải đỏ ghi rõ lý do.
// Tắt: HIGHLIGHT_FAIL=0.
import fs from 'fs';
import path from 'path';
import { test, type Locator, type Page } from '@playwright/test';
import { HIGHLIGHT_LABEL } from './failure-labels';
import { maskOptions } from './mask-evidence';

export const highlightEnabled = () => process.env.HIGHLIGHT_FAIL !== '0';

/** Lỗi mang theo đúng các phần tử sai (expectEach) để khoanh đỏ đúng dòng, không khoanh cả danh sách */
export class MarkedError extends Error {
  constructor(message: string, readonly locator: Locator, readonly indexes: number[]) {
    super(message);
    this.name = 'Error'; // báo cáo hiện "Error: …" như mọi lỗi khác; phân biệt bằng instanceof
  }
}

const strip = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');
// Chỉ dựng lại chuỗi locator dạng locator(…) / getBy…(…) / filter / nth / first / last / and / or, chặn mọi thứ khác
const SAFE = /^(?:(?:locator|getBy[A-Za-z]+|filter|nth|first|last|and|or)\([^;`]*?\)|\.)+$/;
const BAD = /=>|\$\{|\bfunction\b|\beval\b|\bimport\b|\brequire\b|\bprocess\b|\bfetch\b|constructor|\bwindow\b|\bdocument\b/;

/** Chuỗi locator trong câu lỗi của Playwright ("Locator: …" hoặc "waiting for …"); không có / không an toàn → undefined */
export function locatorFromError(message: string): string | undefined {
  const m = strip(message);
  const raw = m.match(/^\s*Locator:\s*(.+?)\s*$/m)?.[1] ?? m.match(/waiting for (.+?)\s*$/m)?.[1];
  if (!raw) return undefined;
  const s = raw.replace(/^page\./, '');
  return SAFE.test(s) && !BAD.test(s) ? s : undefined;
}

/** Ảnh lúc fail thường (test-failed-N.png) mà cạnh đó có ảnh khoanh đỏ (khoanh-do.png) → trả ảnh khoanh đỏ; không thì giữ nguyên */
export function preferRedBox(file: string): string {
  const red = path.join(path.dirname(file), 'khoanh-do.png');
  return /test-failed-\d+\.png$/.test(file) && fs.existsSync(red) ? red : file;
}

type Attach = (name: string, body: Buffer) => Promise<void>;
const defaultAttach: Attach = async (name, body) => {
  const info = test.info();
  const file = info.outputPath('khoanh-do.png');
  fs.mkdirSync(info.outputDir, { recursive: true });
  fs.writeFileSync(file, body);
  await info.attach(name, { path: file, contentType: 'image/png' });
};

/**
 * Khoanh đỏ + chụp ảnh + đính kèm. Trả về số phần tử đã khoanh (0 = chỉ có dải đỏ). `attach` chỉ để kiểm thử.
 * Không bao giờ ném lỗi: khoanh không được làm hỏng kết quả TC.
 */
export async function markFailure(page: Page, error: unknown, attach: Attach = defaultAttach): Promise<number> {
  if (!highlightEnabled() || page.isClosed()) return 0;
  try {
    const message = strip(String((error as Error)?.message ?? error));
    let loc: Locator | undefined;
    let only: number[] | undefined;
    let expr: string | undefined;
    if (error instanceof MarkedError) {
      loc = error.locator;
      only = error.indexes;
    } else {
      expr = locatorFromError(message);
      if (expr) loc = new Function('page', `return page.${expr}`)(page) as Locator;
    }
    let boxed = 0;
    let top = Infinity;
    if (loc) {
      const res = await loc
        .evaluateAll((els, idx) => {
          let n = 0;
          let t = Infinity;
          els.slice(0, 60).forEach((e, i) => {
            if (idx && !idx.includes(i)) return;
            const el = e as HTMLElement;
            el.style.outline = '3px solid #e11d48';
            el.style.outlineOffset = '2px';
            el.style.boxShadow = '0 0 0 6px rgba(225,29,72,.25)';
            n++;
            t = Math.min(t, el.getBoundingClientRect().top);
          });
          return { n, t };
        }, only ?? null)
        .catch(() => ({ n: 0, t: Infinity }));
      boxed = res.n;
      top = res.t;
      if (boxed) await loc.nth(only?.[0] ?? 0).scrollIntoViewIfNeeded().catch(() => {});
    }
    const pair = message
      .split('\n')
      .filter(l => /^\s*(Expected|Received)\b/.test(l))
      .slice(0, 2)
      .map(l => l.trim())
      .join('  ·  ');
    const text = boxed
      ? `Failing area highlighted in red (${boxed} element${boxed > 1 ? 's' : ''}). ${error instanceof MarkedError ? message.split('\n')[0] : pair}`.trim()
      : expr
        ? `Element not found: ${expr}. ${pair}`.trim()
        : 'Could not find the failing element automatically. See the screenshot and the error message.';
    await page.evaluate(
      ({ text, atBottom }) => {
        const d = document.createElement('div');
        d.setAttribute('aria-hidden', 'true');
        d.textContent = text.slice(0, 260);
        Object.assign(d.style, {
          position: 'fixed', left: '0', right: '0', zIndex: '2147483647', background: '#e11d48', color: '#fff', font: '13px/20px system-ui',
          padding: '4px 10px', pointerEvents: 'none', ...(atBottom ? { bottom: '18px' } : { top: '0' }),
        });
        document.body.appendChild(d);
      },
      // Phần tử sát mép trên → đặt dải ở đáy để không che
      { text, atBottom: boxed > 0 && top < 60 },
    );
    const body = await page.screenshot({ animations: 'disabled', caret: 'hide', ...maskOptions(page) });
    await attach(HIGHLIGHT_LABEL, body);
    return boxed;
  } catch {
    return 0;
  }
}
