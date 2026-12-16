// Chạy lặp (npm run flaky): tóm tắt mỗi TC → Ổn định PASS / Ổn định FAIL / Flaky (chập chờn)
import fs from 'fs';
import { isEnvError } from '../utils/env-error';

export const REPEAT = 3;

/**
 * Bảng chập chờn từ kết quả chạy lặp (report json): mỗi TC → số lần pass / số lần tính được.
 * Lần fail do môi trường (QA chặn 403 / "Not Accessible", mạng) KHÔNG tính vào kết luận — đếm riêng.
 */
export function flakySummary(jsonFile: string): string[] {
  type G = { pass: number; runs: number; env: number; session: number; errors: string[] };
  const res: Record<string, G> = {};
  const walk = (suite: any) => {
    suite.suites?.forEach(walk);
    for (const spec of suite.specs ?? []) {
      if (/^(Đăng nhập mới|Kiểm tra phiên đã lưu|seed)$/.test(spec.title)) continue;
      for (const t of spec.tests ?? []) for (const r of t.results ?? []) {
        if (r.status === 'skipped') continue;
        const g = (res[spec.title] ??= { pass: 0, runs: 0, env: 0, session: 0, errors: [] });
        const msg = String(r.error?.message ?? r.status).replace(/\u001b\[[0-9;]*m/g, '');
        // Quá giờ thì r.error chỉ là "Test timeout"; lỗi thật (vd. trang "Not Accessible") nằm trong r.errors
        const all = (r.errors ?? []).map((e: any) => String(e.message ?? '')).join('\n') + '\n' + msg;
        if (r.status !== 'passed' && isEnvError(all, r.attachments?.find((a: any) => a.name === 'error-context')?.path)) {
          g.env++;
          // Chỉ đổi cách GỌI TÊN (không đổi cách tính): mất phiên là lỗi script / thứ tự TC (vd. TC Logout dùng chung phiên), không phải QA chặn / mạng
          if (/phiên đăng nhập hết hạn|chưa đăng nhập/.test(all)) g.session++;
          continue;
        }
        g.runs++;
        if (r.status === 'passed') g.pass++;
        else g.errors.push(msg.split('\n').find((l: string) => l.trim()) ?? r.status);
      }
    }
  };
  walk(JSON.parse(fs.readFileSync(jsonFile, 'utf-8')));
  const verdict = (g: G) =>
    g.runs < 2 ? 'Chưa đủ lần chạy (môi trường chặn) — chạy lại' : g.pass === g.runs ? 'Ổn định PASS' : g.pass === 0 ? 'Ổn định FAIL' : 'Flaky (chập chờn)';
  const rows = Object.entries(res);
  const count = (v: string) => rows.filter(([, g]) => verdict(g).startsWith(v)).length;
  const envTotal = rows.reduce((n, [, g]) => n + g.env, 0);
  const sessionTotal = rows.reduce((n, [, g]) => n + g.session, 0);
  const blockTotal = envTotal - sessionTotal;
  return [
    `# Chạy lặp ${REPEAT} lần — ${new Date().toLocaleString('vi-VN')}`,
    '',
    `Ổn định PASS: ${count('Ổn định PASS')} · Ổn định FAIL: ${count('Ổn định FAIL')} · Flaky: ${count('Flaky')} · Chưa đủ lần chạy: ${count('Chưa đủ')}` +
      (blockTotal ? ` · ${blockTotal} lần fail do môi trường (QA chặn / mạng) — không tính` : '') +
      (sessionTotal ? ` · ${sessionTotal} lần MẤT PHIÊN đăng nhập — không tính; thường do script (vd. TC Logout / đổi mật khẩu làm hết hiệu lực phiên dùng chung) chứ không phải QA chặn / mạng → xem cột Lỗi, sửa script` : ''),
    '',
    'Flaky (chập chờn) = lúc pass lúc fail → KHÔNG phải nghi bug; sửa script (chờ, data, thứ tự) rồi mới đưa vào regression. Ghi vào Excel: Failed (template không có Flaky). Ổn định FAIL → phân loại theo rules/healer.md.',
    '',
    '| TC | Pass / lần tính | Fail do môi trường (gồm mất phiên) | Kết luận | Lỗi (lần fail đầu) |',
    '|---|---|---|---|---|',
    ...rows.map(([t, g]) => `| ${t} | ${g.pass}/${g.runs} | ${g.env || '-'} | ${verdict(g)} | ${(g.errors[0] ?? '').replace(/\|/g, '\\|')} |`),
  ];
}

