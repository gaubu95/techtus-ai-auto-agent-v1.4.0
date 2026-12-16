import { type Page, type Locator, type Request, expect } from '@playwright/test';
import { ENV } from '../config/env.config';

/**
 * Types into an AUTOSAVE field (no save button — the app sends the write itself), leaves the field, waits for
 * EXACTLY the write of that typing and returns the body the app sent. Shared by every inline memo field in a
 * table (e.g. a screen with two memo fields side by side, or one memo field per row).
 *
 * ⚠️ **MUST type with the keyboard, NEVER `fill()`** *(measured for real, written for real, then restored)*:
 * `fill()` the first memo field, then move to the second, and the write sent carries only the second field — the first
 * field is NEVER saved (read back via API: the value is still null). The same actions done like a real
 * person — click the field, type keys, click the other field — make the app send EXACTLY two writes and both are saved. So
 * this is a limitation of `fill()` (it sets value through a setter, React Hook Form does not register the field as dirty),
 * NOT a product bug — do not report a bug.
 *
 * ⚠️ **Two different autosave styles — create the wait BEFORE typing and filter by BODY when `isSaveOf` is given.**
 * Some screens only save when the field loses focus. Some save BOTH while typing (debounce — stop typing and it sends) AND on
 * leaving the field, on the same endpoint (measured for real: 2 `PUT`s for one typing). Filtering
 * by URL may catch the debounce write carrying a HALF-TYPED sentence — the case stays green if it only checks HTTP 200.
 * So a save-while-typing screen MUST pass `isSaveOf` to accept only the write carrying the full target content.
 *
 * @param opts.endpoint URL of the write
 * @param opts.method method of the write (default `PUT`)
 * @param opts.isSaveOf extra filter on the request (usually the body) — mandatory for save-while-typing fields
 * @param opts.nextFocus element clicked to make the current field lose focus; if omitted, `blur()` is used
 */
export async function typeIntoAutosaveField<TPayload = unknown>(
  page: Page,
  cell: Locator,
  text: string,
  opts: {
    endpoint: RegExp;
    method?: string;
    isSaveOf?: (request: Request) => boolean;
    nextFocus?: Locator;
  },
): Promise<TPayload> {
  const method = opts.method ?? 'PUT';
  const savePromise = page.waitForResponse(
    (res) =>
      opts.endpoint.test(res.url()) &&
      res.request().method() === method &&
      (opts.isSaveOf ? opts.isSaveOf(res.request()) : true),
    { timeout: ENV.TIMEOUT.NAVIGATION },
  );

  await cell.click();
  await cell.press('ControlOrMeta+a');
  if (text === '') {
    // Return the field to EMPTY: delete the selection. `type('')` fires no event, so the app would not save.
    await cell.press('Backspace');
  } else {
    await page.keyboard.type(text);
  }

  if (opts.nextFocus) await opts.nextFocus.click();
  else await cell.blur();

  const response = await savePromise;
  // Use `ok()`, NOT `status() < 400`: the numeric threshold also accepts the 3xx range, i.e. a redirect
  // response would still count as "saved" (`rules/workflow_standards.md` → Network Interception Assertion).
  expect(response.ok(), `Autosave write returned HTTP ${response.status()} — not a successful response`).toBeTruthy();
  return JSON.parse(response.request().postData() ?? '{}') as TPayload;
}
