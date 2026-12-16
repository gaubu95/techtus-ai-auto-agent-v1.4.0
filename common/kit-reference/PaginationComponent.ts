import { type Page, type Locator, expect, test } from '@playwright/test';
import { ENV } from '../config/env.config';
import { UI_CONTRACT } from '../config/ui-contract';

const PG = UI_CONTRACT.PAGINATION;
import { attachEvidence } from '../utils/evidence.util';

/** One step of the pagination walkthrough — see `PaginationComponent.verifyWalkthrough()` */
export type PaginationMove = 'next' | 'nearbyPage' | 'prev' | 'last' | 'first';

/**
 * PaginationComponent — shared component for paginated data tables.
 * Covers: row counting, navigation (Next/Prev/Page N), and the records-per-page dropdown.
 *
 * Usage in a POM:
 *   this.pagination = new PaginationComponent(page, this.tableRows, this.waitForListLoaded.bind(this));
 * If the screen has SEVERAL paginated tables (several tabs/tables rendered at once), also pass `root`
 * — the Locator of the target table's container — so the pager of another table is never picked up.
 */
export class PaginationComponent {
  readonly page: Page;

  /** Container of the pager */
  readonly container: Locator;
  /** Secondary info area (holds the record counter and the dropdown) */
  readonly infoContainer: Locator;
  /** Previous button */
  readonly prevPageButton: Locator;
  /** Next button */
  readonly nextPageButton: Locator;
  /** First button */
  readonly firstPageButton: Locator;
  /** Last button */
  readonly lastPageButton: Locator;
  /** Current page number button */
  readonly currentPageButton: Locator;
  /** Rows-limit dropdown (react-select) */
  readonly pageSizeSelect: Locator;
  /** Record counter text */
  readonly recordCounter: Locator;

  /**
   * Reference to the table holding the data (used to count rows)
   */
  readonly tableRows: Locator;
  /**
   * Waits until the table has finished loading (spinner hidden, table shown).
   * Injected from the parent POM so each screen's specific loading logic stays in sync.
   */
  readonly waitForListLoaded: () => Promise<void>;

  constructor(
    page: Page,
    tableRows: Locator,
    waitForListLoaded: () => Promise<void>,
    root?: Locator
  ) {
    this.page = page;
    this.tableRows = tableRows;
    this.waitForListLoaded = waitForListLoaded;

    const scope = root ?? page;
    this.container = scope.locator(PG.CONTAINER);
    this.infoContainer = scope.locator(PG.INFO_CONTAINER);

    this.prevPageButton = this.container.getByRole('button', { name: PG.BUTTON_NAMES.PREV });
    this.nextPageButton = this.container.getByRole('button', { name: PG.BUTTON_NAMES.NEXT });
    this.firstPageButton = this.container.getByRole('button', { name: PG.BUTTON_NAMES.FIRST });
    this.lastPageButton = this.container.getByRole('button', { name: PG.BUTTON_NAMES.LAST });
    this.currentPageButton = this.container.locator(PG.CURRENT_PAGE);

    this.pageSizeSelect = this.infoContainer.locator(PG.PAGE_SIZE_CONTROL);
    this.recordCounter = scope.getByText(PG.COUNTER_TEXT).first();
  }

  // ========== HELPERS ==========

  /** Locator of the page-number button N */
  pageNumberButton(pageNumber: number): Locator {
    return this.container.getByRole('button', {
      name: new RegExp(`^Page ${pageNumber}( is your current page)?$`),
    });
  }

  // ========== ACTIONS ==========

  /**
   * Go to page N and wait for the list to reload
   */
  async goToPage(pageNumber: number) {
    // Already on the target page → the counter will not change, so there is no need (and it is wrong) to wait for a change
    if ((await this.getCurrentPageNumber().catch(() => 0)) === pageNumber) return;
    await this.clickAndWaitForNewPage(() => this.pageNumberButton(pageNumber).click());
  }

  /**
   * Pick a RANDOM target page NEAR the current page, to test "does clicking a specific page number
   * jump to the right page".
   *
   * The pager uses WINDOWING/ELLIPSIS: it renders only a few pages around the current one + the last
   * page, like `1 2 3 … 32`. Pages in the middle (e.g. 10) have NO button to click. So the pick is
   * restricted to the CLUSTER OF PAGES ADJACENT to the current page (pages that are certainly shown and
   * clickable) — the "last page" button cut off by the `…` is skipped.
   * - Skips only when there is no adjacent page around the current one (the table has a single page).
   * - Returns the chosen page number so the spec can assert on it / record evidence.
   */
  async goToRandomPage(): Promise<number> {
    const current = await this.getCurrentPageNumber().catch(() => 1);
    const realLastPage = await this.getRealPageCount();
    // Cluster of pages adjacent to the current page (step 1) — always shown and clickable, so we never
    // jump into a page hidden behind the `…`.
    const candidates = await this.getNearbyPageNumbers(current);
    if (candidates.length === 0) {
      test.skip(true, 'Not enough data: no other page to go to.');
      return current;
    }
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    console.log(`[pagination] jump to nearby page ${target} (current: ${current}, real pages: ${realLastPage})`);
    test.info().annotations.push({ type: 'jump-page', description: `page ${target}/${realLastPage}` });
    // Record the target page + the real total page count EXPLICITLY in the report so it reads objectively.
    await test.step(`Jump to nearby page ${target} (current ${current}, of ${realLastPage} real page(s))`, async () => {
      await this.goToPage(target);
      await expect(this.currentPageButton).toHaveText(String(target), { timeout: ENV.TIMEOUT.ASSERTION });
    });
    return target;
  }

  /**
   * Pages ADJACENT to the current page that are shown and clickable (the current page itself excluded).
   * Expands outward from `current` in both directions, keeping only pages with a contiguous "Page N"
   * button (step 1) — so the last page cut off by the `…` is skipped (e.g. with `1 2 3 … 32`, around
   * page 1 it returns only [2,3]).
   */
  async getNearbyPageNumbers(current: number): Promise<number[]> {
    const visible = new Set(await this.getVisiblePageNumbers());
    const near: number[] = [];
    for (let n = current - 1; visible.has(n); n--) near.push(n);
    for (let n = current + 1; visible.has(n); n++) near.push(n);
    return near;
  }

  /**
   * Page numbers CURRENTLY shown as clickable "Page N" buttons — matches exactly the locator used to
   * click, so navigation always works (unlike getLastPageNumber, which may also count the number on the
   * "jump to last page" button).
   */
  async getVisiblePageNumbers(): Promise<number[]> {
    const labels = await this.container
      .getByRole('button', { name: /^Page \d+( is your current page)?$/ })
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent ?? ''));
    return labels
      .map((l) => {
        const m = l.match(/Page (\d+)/) ?? l.match(/(\d+)/);
        return m ? parseInt(m[1], 10) : NaN;
      })
      .filter((n) => !Number.isNaN(n));
  }

  /**
   * Click a pager button, then WAIT UNTIL THE NEW PAGE'S DATA HAS REALLY ARRIVED.
   *
   * ⚠️ Do NOT use `waitForListLoaded()` directly for a pagination action. That function waits for the
   * spinner to be `hidden`; but right after the click the request is already in flight while the spinner
   * has NOT rendered yet → `hidden` is true IMMEDIATELY → the function returns while the table still
   * shows the OLD data. This is the "waiting for the end of something that has not started yet" bug.
   * The two layers after it do not save it either: `networkidle` only gets 2s and then `.catch()`
   * swallows the error, and `waitForTimeout(500)` is a blind guess.
   *
   * Normally it stays hidden because the assert after it polls for another ~10s. With many workers and a
   * server slower than that, it breaks → REAL flakiness (seen: `getCurrentPageNumber()` was already 1 —
   * the client changes it instantly — while the counter still showed the record range of the last page).
   *
   * The reliable way: wait for the COUNTER itself to change value. It only changes once the new page's
   * data has rendered, so it depends neither on whether the spinner made it in time nor on network speed.
   * Fast → exits immediately (no time penalty); slow → waits up to 30s.
   *
   * The caller MUST make sure the action really changes the page — every `goTo*` below checks this itself
   * and returns early when already on the target page, so the counter is always expected to change.
   */
  private async clickAndWaitForNewPage(click: () => Promise<void>) {
    const before = await this.getRecordCounterText().catch(() => '');
    await click();
    if (before) {
      await expect
        .poll(() => this.getRecordCounterText().catch(() => ''), { timeout: 30_000 })
        .not.toBe(before);
    }
    await this.waitForListLoaded();
  }

  async goToNextPage() {
    await this.clickAndWaitForNewPage(() => this.nextPageButton.click());
  }

  async goToPrevPage() {
    await this.clickAndWaitForNewPage(() => this.prevPageButton.click());
  }

  async goToFirstPage() {
    // Already on page 1 → the counter will NOT change, waiting for a change would hang for nothing
    if ((await this.getCurrentPageNumber().catch(() => 0)) === 1) return;

    if (await this.firstPageButton.isVisible().catch(() => false)) {
      await this.clickAndWaitForNewPage(() => this.firstPageButton.click());
    } else {
      await this.goToPage(1);
    }
  }

  async goToLastPage() {
    const lastPage = await this.getLastPageNumber().catch(() => 0);
    // Already on the last page → the counter will NOT change
    if (lastPage && (await this.getCurrentPageNumber().catch(() => 0)) === lastPage) return;

    if (await this.lastPageButton.isVisible().catch(() => false)) {
      await this.clickAndWaitForNewPage(() => this.lastPageButton.click());
    } else {
      await this.goToPage(lastPage || (await this.getLastPageNumber()));
    }
  }

  /** The system's standard rows/page levels */
  static readonly PAGE_SIZE_OPTIONS: readonly number[] = PG.PAGE_SIZE_OPTIONS;

  /**
   * Choose the number of rows shown per page via the react-select dropdown
   */
  /**
   * Change the rows/page, and WAIT UNTIL THE TABLE HAS REALLY APPLIED the new size.
   *
   * ⚠️ The "wait for the counter to change" trick from `clickAndWaitForNewPage` does NOT work here: when
   * the total is smaller than both levels (e.g. 17 records, switching 100 → 200) the counter stays
   * `1 - 17/ 17 件` → waiting for it to change would HANG. The correct evidence for this screen is
   * ROW COUNT = min(size, total).
   *
   * Why the function must wait itself instead of leaving it to the spec: it used to just `click()` and
   * then `waitForListLoaded()` — which has the "waiting for something that has not started" race (see
   * `clickAndWaitForNewPage`). It never failed only by LUCK: every existing spec happened to
   * `expect.poll(...)` right after, so the spec's poll carried the waiting for it. A new screen written
   * by someone else will NOT know that unwritten rule → the function must guarantee it itself. Fast →
   * exits immediately, no time penalty.
   */
  async selectPageSize(size: number | string) {
    await this.pageSizeSelect.click();
    await this.page.getByRole('option', { name: String(size), exact: true }).click();
    await this.waitForListLoaded();

    // Re-read the TOTAL on every check, do not read it once and keep it: another worker may add a record
    // to this very list at that moment (e.g. total read as 4, another spec just created 1 more record, the
    // table redraws 5 rows with the counter `1 - 5/ 5 件` — the screen is correct, the test is red).
    await expect(async () => {
      const total = await this.getTotalRecordCount().catch(() => 0);
      if (total === 0) return;
      expect(await this.getRowCount(), `Row count must be = min(${size} rows/page, total ${total})`).toBe(
        Math.min(Number(size), total),
      );
    }).toPass({ timeout: 30_000 });
  }

  /**
   * Pick 1 RANDOM page-size level from the standard set and apply it.
   * The display logic is the same for every level, so 1 representative value per run is enough.
   * The chosen value is logged to the report (console + annotation) so a failure can be reproduced.
   * @returns the level just chosen, for the test to use in assertions & evidence names.
   */
  async selectRandomPageSize(): Promise<number> {
    const opts = PaginationComponent.PAGE_SIZE_OPTIONS;
    const size = opts[Math.floor(Math.random() * opts.length)];
    console.log(`[pagination] random page size selected: ${size}`);
    test.info().annotations.push({ type: 'page-size', description: String(size) });
    // Record the size level under test EXPLICITLY as its own step so the report reads objectively
    // (you see at once which page-size this run checked), instead of just "a random page size".
    await test.step(`Selected page size = ${size} ${PG.ROWS_PER_PAGE_LABEL}`, async () => {
      await this.selectPageSize(size);
    });
    return size;
  }

  /**
   * Wait for the table to "settle", then return the number of data rows.
   * The data table loads ASYNCHRONOUSLY: `waitForListLoaded()` may return BEFORE the rows have
   * rendered (spinner not shown yet / swallowed networkidle timeout) → a single read sees the empty
   * placeholder and SKIPS by mistake. So poll until rows appear; if it is still 0 when time runs out,
   * treat the table as really empty.
   */
  async waitForSettledRowCount(timeout: number = ENV.TIMEOUT.ASSERTION): Promise<number> {
    const deadline = Date.now() + timeout;
    let count = await this.getRowCount();
    while (count === 0 && Date.now() < deadline) {
      await this.page.waitForTimeout(300);
      count = await this.getRowCount();
    }
    return count;
  }

  /**
   * Automatically skip the test if the total record count is not enough to test pagination
   */
  async skipIfInsufficientRecords(minRecords: number = 10) {
    const rowCount = await this.waitForSettledRowCount();
    if (rowCount === 0) {
      await attachEvidence(this.page, 'evidence_skip_table_empty', { fullContent: false });
      test.skip(true, 'No data: the list is empty.');
      return;
    }

    if (!(await this.container.isVisible().catch(() => false))) {
      await attachEvidence(this.page, 'evidence_skip_pagination_invisible', { fullContent: false });
      test.skip(true, 'No data: the pager is not shown.');
      return;
    }

    const total = await this.getTotalRecordCount();
    if (total <= minRecords) {
      await attachEvidence(this.page, 'evidence_skip_not_enough_records', { fullContent: false });
      test.skip(true, `Not enough data: ${total} records, need more than ${minRecords} to test paging.`);
    }
  }

  // ========== EXTRACT DATA ==========

  /** Get the current number of data rows in the table (empty state ignored) */
  async getRowCount(): Promise<number> {
    const count = await this.tableRows.count();
    if (count === 1) {
      const tdCount = await this.tableRows.first().locator('td').count();
      if (tdCount <= 1) return 0; // empty-state row
    }
    return count;
  }

  /** Get the displayed record counter text (whitespace normalised) */
  async getRecordCounterText(): Promise<string> {
    const raw = await this.recordCounter.innerText();
    return raw.replace(/\s+/g, ' ').trim();
  }

  /** Get the total record count from the counter */
  async getTotalRecordCount(): Promise<number> {
    const text = await this.getRecordCounterText();
    const counter = PG.parseCounter(text);
    if (!counter) throw new Error(`Could not read the total record count from the counter: "${text}"`);
    return counter.total;
  }

  /** Get the current page number */
  async getCurrentPageNumber(): Promise<number> {
    const text = (await this.currentPageButton.innerText()).trim();
    return parseInt(text, 10);
  }

  /** Get the rows/page currently selected in the dropdown (react-select single value) */
  async getSelectedPageSize(): Promise<number> {
    const raw = await this.pageSizeSelect.locator(PG.PAGE_SIZE_VALUE).innerText();
    const size = parseInt(raw.replace(/[^\d]/g, ''), 10);
    if (Number.isNaN(size) || size <= 0) {
      throw new Error(`Could not read the selected rows/page: "${raw}"`);
    }
    return size;
  }

  /**
   * The list's REAL page count, computed from the data = ceil(total records / rows per page).
   * Used to prevent jumping to a non-existent page when the pager renders surplus buttons.
   */
  async getRealPageCount(): Promise<number> {
    const total = await this.getTotalRecordCount();
    const pageSize = await this.getSelectedPageSize();
    return Math.max(1, Math.ceil(total / pageSize));
  }

  /** Get the last page number on the pager */
  async getLastPageNumber(): Promise<number> {
    const texts = await this.container.locator(PG.PAGE_NUMBER_LINKS).allInnerTexts();
    const numbers = texts.map((t) => parseInt(t.trim(), 10)).filter((n) => !isNaN(n));
    if (numbers.length === 0) throw new Error('No page-number button found on the pager');
    return Math.max(...numbers);
  }

  // ========== ASSERTIONS ==========

  async verifyPrevPageDisabled() {
    await expect(this.prevPageButton).toHaveAttribute('aria-disabled', 'true', { timeout: ENV.TIMEOUT.ASSERTION });
  }

  async verifyTableHasData() {
    await expect.poll(async () => this.getRowCount(), { timeout: ENV.TIMEOUT.ASSERTION }).toBeGreaterThan(0);
  }

  /**
   * On the LAST PAGE: the counter's upper bound must EQUAL the total — e.g. `351 - 354/ 354 件`.
   *
   * ⚠️ FORBIDDEN to pin the total read at the start of the test and compare it here
   * (`RegExp(\`${total}/ ${total} 件$\`)`). That asserts "the total must NOT change" — something that was
   * never the goal of a pagination case, and is always wrong on shared master data: another worker
   * touching master data makes the system produce extra valid logs/records, and the total jumps mid-run.
   * (Seen: total read as 353, already 354 at assert time → real flakiness. The application worked
   *  CORRECTLY; the test simply asserted the wrong thing.)
   *
   * Comparing the RELATION between the 2 numbers CURRENTLY shown (backreference `\1`) is correct whatever
   * the total. Also do NOT use `Intl.NumberFormat`: the UI has no thousands separator
   * (`1301 - 1304/ 1304 件`), formatting gives `1,304` → permanently misses once the total is ≥ 1000.
   */
  /**
   * On PAGE 1 after changing the rows/page: the counter must be `1 - min(size, total)/ total 件`.
   *
   * ⚠️ FORBIDDEN to pin a `total` read beforehand and compare `RegExp(\`^1 - ${expectedCount}/ ${total} 件$\`)`.
   * On shared master data, another worker creating/deleting records makes the total jump mid-run →
   * real flakiness (e.g. total pinned at 61, already 62 at assert time).
   * Here we compare the RELATION between the 2 numbers CURRENTLY shown, so it holds whatever the total.
   *
   * Also do NOT use `Intl.NumberFormat`: the UI has no thousands separator.
   *
   * Returns a descriptive string (not a boolean) so that on failure the message says exactly where it is off.
   */
  async verifyPageSizeApplied(size: number) {
    await expect
      .poll(
        async () => {
          const text = await this.getRecordCounterText().catch(() => '');
          const c = PG.parseCounter(text);
          if (!c) return `counter has an invalid format: "${text}"`;
          if (c.from !== 1) return `counter must start at record 1, currently "${text}"`;
          const shown = c.to;
          const total = c.total;
          const expected = Math.min(size, total);
          return shown === expected ? 'OK' : `counter shows ${shown} rows, expected ${expected} (total ${total})`;
        },
        { timeout: 30_000 },
      )
      .toBe('OK');
  }

  async verifyOnLastPage() {
    await expect
      .poll(
        async () => {
          const c = PG.parseCounter(await this.getRecordCounterText());
          return c !== null && c.to === c.total;
        },
        { timeout: ENV.TIMEOUT.ASSERTION, message: 'Last page: the last record of the page must EQUAL the total' },
      )
      .toBe(true);
  }

  /**
   * Walk a full round of the pager buttons and check after EVERY step — **replaces the ~13 hand-copied
   * `test.step`s on each screen**.
   *
   * ─── WHY THIS FUNCTION EXISTS ──────────────────────────────────────────────────────────────
   * The "Navigate between result pages using pagination" scenario used to be hand-copied on **many
   * screens**, each copy building the same chain: choose 10 rows/page → check page 1 + Previous button
   * disabled → Next → jump to an adjacent page → Previous → Last → First, and every action split into 2
   * `test.step`s (a `When` calling just 1 line, a `Then` to assert). Result: each case was 7–13 steps
   * long, a sizeable share of all steps in the suite — for one single repeated template.
   *
   * Two costs, and the second is the dangerous one:
   *  1. A long report: the reader scrolls through 13 mechanical lines before seeing what is being checked.
   *  2. **With N copies, fixing one copy does not save the others** — exactly the rut of
   *     `waitForListLoaded` (many POMs hand-copied it, all hit the same race, patching `BaseListPage`
   *     was not enough; see `src/utils/list-wait.ts`). The most expensive pagination lesson — wait for
   *     the COUNTER to change instead of waiting for the spinner (`clickAndWaitForNewPage`) — already
   *     lived in the component, but the *checking* part was written by each screen on its own, so any
   *     copy that forgot `verifyOnLastPage` silently under-checked.
   *
   * `moves` lets a screen walk only part of the round (e.g. just `next` then `first`) while still
   * sharing this function, instead of hand-copying yet another variant.
   *
   * The whole walk sits inside ONE `test.step`, so the report shows 1 line instead of 13. When it goes
   * red it can still be pinpointed: every assert carries a message stating which step it is on and what
   * is off.
   *
   * @param options.pageSize      Rows/page set before walking (default `10`).
   * @param options.evidencePrefix Screenshot name prefix, e.g. `evidence_<screen>_<case>` → `..._page_1`, `..._page_last`.
   * @param options.moves         The steps to walk, in order. Default is the full round.
   */
  async verifyWalkthrough(options: {
    pageSize?: number | string;
    evidencePrefix: string;
    moves?: PaginationMove[];
  }): Promise<void> {
    const { pageSize = 10, evidencePrefix, moves = ['next', 'nearbyPage', 'prev', 'last', 'first'] } = options;
    const size = Number(pageSize);

    // ⚠️ **CHECK FOR ENOUGH DATA FIRST, CHANGE THE ROWS/PAGE AFTER — DO NOT SWAP THE ORDER.**
    // On an EMPTY table the pager (with its rows/page dropdown) is NOT rendered. Calling
    // `selectPageSize()` first clicks a dropdown that does not exist and hangs until the 90s test
    // timeout, instead of skipping in 2 seconds.
    // Seen: the first version put `selectPageSize()` first → the pagination case on an empty table
    // **timedOut 90s**, while its sibling case (checks first, never touches the dropdown) SKIPPED cleanly.
    // The total record count can be read from the counter at ANY page size, so checking first costs nothing.
    await this.skipIfInsufficientRecords(size);
    await this.selectPageSize(pageSize);

    await test.step(`Walk through pagination (${size} ${PG.ROWS_PER_PAGE_LABEL}): page 1 → ${moves.join(' → ')}`, async () => {
      expect(await this.getCurrentPageNumber(), 'Must start on page 1').toBe(1);
      await this.verifyPrevPageDisabled();
      await attachEvidence(this.page, `${evidencePrefix}_page_1`, { fullContent: true });

      /** The counter must start at exactly the first record of page `page` */
      const expectCounterStartsAtPage = async (page: number, label: string) => {
        const start = (page - 1) * size + 1;
        await expect
          .poll(async () => PG.parseCounter(await this.getRecordCounterText())?.from ?? null, {
            timeout: ENV.TIMEOUT.ASSERTION,
          })
          .toBe(start);
        console.log(`[pagination] ${label}: page ${page}, counter starts at ${start}`);
      };

      for (const move of moves) {
        switch (move) {
          case 'next': {
            await this.goToNextPage();
            expect(await this.getCurrentPageNumber(), 'Clicking Next must go to page 2').toBe(2);
            await expectCounterStartsAtPage(2, 'next');
            await attachEvidence(this.page, `${evidencePrefix}_page_2`, { fullContent: true });
            break;
          }
          case 'nearbyPage': {
            // `goToRandomPage()` picks an ADJACENT page that is shown (never jumps into a page hidden
            // behind the `…`) and records the target page in the report itself.
            const jumped = await this.goToRandomPage();
            expect(await this.getCurrentPageNumber(), `Must be on the page just clicked (${jumped})`).toBe(jumped);
            await expectCounterStartsAtPage(jumped, 'nearbyPage');
            await attachEvidence(this.page, `${evidencePrefix}_page_specified`, { fullContent: true });
            break;
          }
          case 'prev': {
            const before = await this.getCurrentPageNumber();
            // On page 1 there is nothing to go back to — clicking would hang in the wait-for-counter-change step.
            if (before > 1) await this.goToPrevPage();
            expect(await this.getCurrentPageNumber(), 'Clicking Previous must go back exactly 1 page').toBe(
              Math.max(1, before - 1),
            );
            await attachEvidence(this.page, `${evidencePrefix}_page_prev`, { fullContent: true });
            break;
          }
          case 'last': {
            // Click Last again if the last page MOVES while waiting: another worker may write extra records
            // to this very list (e.g. another spec writes extra records for the same subject, total 220 → 222,
            // so after clicking Last we are on page 22 while the last page is already 23).
            // `goToLastPage()` returns early when already on the last page; a broken Last button still goes red.
            await expect(async () => {
              await this.goToLastPage();
              expect(await this.getCurrentPageNumber(), 'Clicking Last must go to the last page').toBe(
                await this.getLastPageNumber(),
              );
              // The evidence for "on the last page" is the counter's upper bound EQUALLING the total — a
              // relation between 2 numbers currently shown, no number pinned.
              const counter = PG.parseCounter(await this.getRecordCounterText());
              expect(counter && counter.to === counter.total, 'The last-page counter must end at the total').toBe(true);
            }).toPass({ timeout: ENV.TIMEOUT.ASSERTION });
            await attachEvidence(this.page, `${evidencePrefix}_page_last`, { fullContent: true });
            break;
          }
          case 'first': {
            await this.goToFirstPage();
            expect(await this.getCurrentPageNumber(), 'Clicking First must return to page 1').toBe(1);
            await attachEvidence(this.page, `${evidencePrefix}_page_first`, { fullContent: true });
            break;
          }
        }
      }
    });
  }
}
