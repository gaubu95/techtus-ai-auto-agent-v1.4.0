// Tên điền vào ô 試験者 của Round: hỏi tester (tiếng Việt), không tự điền. Thứ tự lấy: cờ --tester "<tên>" → biến TESTER_NAME → hỏi trên màn hình.
// Qua `npm run` nên dùng biến TESTER_NAME: cờ chỉ tới được lệnh khi đứng sau `--` (thiếu `--` thì common/npm-args.ts dừng lệnh và chỉ cách gõ).
// Không có bàn phím (AI / CI chạy hộ) mà chưa có tên → báo lỗi, AI hỏi tester rồi chạy lại kèm tên. Tên đã hỏi được giữ trong TESTER_NAME của lần chạy
// để lệnh con (fill-result, ghi Sheet…) không hỏi lại.
import readline from 'readline/promises';

export const DEFAULT_TESTER = 'Auto (Playwright)';
const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 60);

/** Tên đang dùng (chưa hỏi thì tên gợi ý). roundHeaderText dùng hàm này nên mọi nơi ghi ô 試験者 cùng một tên. */
export const currentTester = () => clean(process.env.TESTER_NAME ?? '') || DEFAULT_TESTER;

export async function askTester(): Promise<string> {
  const i = process.argv.indexOf('--tester');
  const given = clean(i >= 0 ? process.argv[i + 1] ?? '' : process.env.TESTER_NAME ?? '');
  if (given) { process.env.TESTER_NAME = given; return given; }
  if (!process.stdin.isTTY) throw new Error('Chưa biết điền gì vào ô 試験者 của Round (tên người test). Hỏi tester rồi chạy lại dạng: TESTER_NAME="Tên người test" npm run <lệnh> <dự án>');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = clean(await rl.question(`Điền gì vào ô 試験者 của Round (tên người test)? Enter = ${DEFAULT_TESTER}: `));
  rl.close();
  process.env.TESTER_NAME = answer || DEFAULT_TESTER;
  return process.env.TESTER_NAME;
}
