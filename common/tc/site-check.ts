// Kiểm nhanh site có vào được không trước khi chạy test (1 request tới trang đăng nhập, không đăng nhập, không mở Chrome).
// Mục đích: khi site tắt / sai địa chỉ / chưa bật VPN thì nói bằng 1 câu tiếng Việt thay vì để tester đọc lỗi kỹ thuật của Playwright
// (`page.goto: net::ERR_CONNECTION_REFUSED` + stack). Chỉ CẢNH BÁO, không chặn: Node không dùng proxy của hệ thống như Chrome,
// nên "Node không vào được" chưa chắc là Chrome không vào được.
import { httpCredentials, type ProjectConfig } from '../../project-config';

export type SiteCheck = { ok: boolean; message?: string };

const TIMEOUT_MS = 8_000;

export async function checkSite(project: ProjectConfig, dir: string): Promise<SiteCheck> {
  let creds: ReturnType<typeof httpCredentials>;
  try { creds = httpCredentials(project); } catch { creds = undefined; } // điền thiếu 1 biến Basic Auth: login-check đã báo
  try {
    const res = await fetch(new URL(project.loginPath || '/', project.baseURL).href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: creds ? { authorization: `Basic ${Buffer.from(`${creds.username}:${creds.password}`).toString('base64')}` } : {},
    });
    const basic = /basic/i.test(res.headers.get('www-authenticate') ?? '');
    if (res.status === 401 && basic)
      return { ok: false, message: `Site từ chối Basic Auth (HTTP 401): tên / mật khẩu Basic Auth trong ${dir}/.env sai hoặc đang trống. Chat "Mở lại biểu mẫu" để điền lại.` };
    if (res.status === 403)
      return { ok: false, message: 'Server chặn truy cập (HTTP 403): thường là chưa bật VPN / mạng công ty, hoặc bị QA chặn vì truy cập dồn dập.' };
    return { ok: true };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    const why = timedOut ? `không phản hồi sau ${TIMEOUT_MS / 1000} giây` : (err.cause?.code ?? err.message.split('\n')[0]);
    return { ok: false, message: `Không vào được ${project.baseURL} từ máy này (${why}). Thường do: site đang tắt, địa chỉ URL sai, hoặc chưa bật VPN. Mở địa chỉ đó trên Chrome thử; kiểm chi tiết bằng "npm run login-check".` };
  }
}
