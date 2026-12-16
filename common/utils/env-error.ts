// Nhận biết lỗi MÔI TRƯỜNG (mạng / QA chặn truy cập) — không phải lỗi của app, không phải lỗi script.
// Xem cả câu lỗi lẫn màn hình lúc fail (error-context): QA chặn dồn dập thì trang hiện "Not Accessible" / 403
// mà câu lỗi chỉ là "Test timeout" → chỉ đọc câu lỗi sẽ tính nhầm là Failed / chập chờn.
import fs from 'fs';

export const ENV_ERROR = [
  /Not Accessible/i, // QA chặn theo mạng (trả 200 + chữ "Not Accessible")
  /request could not be satisfied/i, // QA chặn 403 khi truy cập dồn dập
  /net::ERR_/,
  /\b(403|502|503|504)\b.*(Forbidden|Bad Gateway|Service Unavailable|Gateway Time-?out)/i,
  /^\s*-\s*heading "403 ERROR"/m, // trang 403 của CloudFront trong ảnh chụp màn hình lúc fail
];

/** true nếu câu lỗi hoặc màn hình lúc fail (file error-context.md) cho thấy lỗi môi trường */
export function isEnvError(message = '', errorContextPath?: string): boolean {
  const page = errorContextPath && fs.existsSync(errorContextPath) ? fs.readFileSync(errorContextPath, 'utf-8').split('# Page snapshot')[1] ?? '' : '';
  return ENV_ERROR.some(re => re.test(message) || re.test(page));
}
