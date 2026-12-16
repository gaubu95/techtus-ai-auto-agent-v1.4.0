// Kết quả từng lượt chạy. report/results.json luôn là lượt GẦN NHẤT (status, known-bugs, verify-bug… đọc file này).
// Reporter lưu thêm bản sao report/runs/results-<yyyymmdd-hhmmss>.json cho mỗi lượt, để fill-result / smoke-result ghi được
// một lượt cũ hơn — vd. Healer chạy lại 1 TC đè results.json trước khi kịp ghi lượt cả màn: không phải chạy lại cả màn nữa.
// Chọn lượt: RUN_ID=<yyyymmdd-hhmmss> = giờ trong tên report HTML của lượt đó (hoặc phần đầu đủ phân biệt, vd. 20261023-1015). Dùng biến môi trường, không dùng cờ,
// vì `npm run` nuốt cờ đứng trước `--`.
import fs from 'fs';
import path from 'path';

/** Giữ tối đa chừng này lượt trong report/runs/ (cũ nhất bị xoá) */
const KEEP = 30;

const runsDir = (reportDir: string) => path.join(reportDir, 'runs');

/** Lưu bản sao kết quả của lượt vào report/runs/ và dọn bớt lượt cũ. `id` = giờ trong tên report HTML (yyyymmdd-hhmmss) để tester đối chiếu được */
export function archiveRun(reportDir: string, content: string, id: string): void {
  const dir = runsDir(reportDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `results-${id}.json`), content);
  const all = listRuns(reportDir);
  for (const id of all.slice(0, Math.max(0, all.length - KEEP))) fs.rmSync(path.join(dir, `results-${id}.json`), { force: true });
}

/** Mã các lượt đã lưu, cũ → mới */
export function listRuns(reportDir: string): string[] {
  const dir = runsDir(reportDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).map(f => f.match(/^results-(\d{8}-\d{6})\.json$/)?.[1]).filter((x): x is string => !!x).sort();
}

/**
 * File kết quả cần đọc: có RUN_ID → bản sao của lượt đó trong report/runs/, không có → report/results.json (lượt gần nhất).
 * RUN_ID không khớp hoặc khớp nhiều lượt → báo lỗi kèm danh sách lượt đã lưu.
 */
export function resultsFileFor(reportDir: string): { file: string; picked?: string } {
  const want = process.env.RUN_ID?.trim();
  if (!want) return { file: path.join(reportDir, 'results.json') };
  const runs = listRuns(reportDir);
  const hits = runs.filter(id => id.startsWith(want));
  if (hits.length === 1) return { file: path.join(runsDir(reportDir), `results-${hits[0]}.json`), picked: hits[0] };
  const recent = runs.slice(-10).reverse().map(id => `  - ${id}`).join('\n') || '  (chưa có lượt nào được lưu — lượt chạy trước khi có tính năng này không có bản sao)';
  throw new Error(`RUN_ID=${want} ${hits.length ? `khớp ${hits.length} lượt, gõ dài hơn cho đủ phân biệt` : 'không khớp lượt nào'}. Các lượt gần nhất:\n${recent}`);
}
