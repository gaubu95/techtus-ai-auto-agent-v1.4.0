// Đếm các lần chạy độc lập của 1 TC trong file report json của Playwright (dùng cho luật retest của verify-bug).
import fs from 'fs';

/** Số lần chạy độc lập tối thiểu để kết luận Verified / còn lỗi (1 lần pass sau khi fail chưa phải đã sửa — có thể chỉ là chập chờn) */
export const MIN_RUNS = 2;

const ANSI = /\u001b\[[0-9;]*m/g;

/** pass / fail đúng ở bước "Expected: …" / khác (Pre-Condition, môi trường, phiên… theo `notVerifiable`). Lần bị bỏ qua không tính. */
export function countRuns(reportJson: string, id: string, notVerifiable: RegExp) {
  const st = { pass: 0, expFail: 0, other: 0 };
  if (!fs.existsSync(reportJson)) return st;
  const hasExpectedError = (steps: any[]): boolean => steps.some(x => (x.error && /^Expected:/.test(x.title)) || hasExpectedError(x.steps ?? []));
  const walk = (suite: any) => {
    (suite.specs ?? []).filter((sp: any) => String(sp.title).startsWith(`${id} `)).forEach((sp: any) =>
      sp.tests.forEach((t: any) => t.results.forEach((r: any) => {
        if (r.status === 'skipped') return;
        if (r.status === 'passed') { st.pass++; return; }
        const msg = String(r.error?.message ?? r.status).replace(ANSI, '');
        if (hasExpectedError(r.steps ?? []) && !notVerifiable.test(msg)) st.expFail++;
        else st.other++;
      })));
    (suite.suites ?? []).forEach(walk);
  };
  walk({ suites: JSON.parse(fs.readFileSync(reportJson, 'utf-8')).suites ?? [] });
  return st;
}
