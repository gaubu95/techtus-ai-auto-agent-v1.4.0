import { expect, type Page } from '@playwright/test';

/**
 * Server QA chặn theo mạng: ngoài mạng được phép thì mọi trang chỉ trả về "Not Accessible".
 * Server QA còn chặn 403 qua CloudFront / WAF (dữ liệu dạng tấn công, truy cập dồn dập) — xem projects/<dự án>/knowledge/site.md.
 * Gọi ngay sau page.goto() để fail với lý do rõ ràng thay vì fail / pass sai ở bước sau.
 */
export async function expectAccessible(page: Page) {
  await expect(
    page.getByText('Not Accessible', { exact: true }),
    'Server trả về "Not Accessible": máy đang ở mạng không được phép (cần mạng công ty / VPN)',
  ).toHaveCount(0);
  // Trang 403 của CloudFront (WAF / giới hạn truy cập của QA): lỗi MÔI TRƯỜNG → report Blocked, không phải "hết phiên đăng nhập" (13/10)
  await expect(
    page.getByText('The request could not be satisfied.', { exact: true }),
    'Server QA chặn 403 "The request could not be satisfied" (CloudFront / WAF: truy cập dồn dập hoặc dữ liệu dạng tấn công) — chờ vài phút rồi chạy lại',
  ).toHaveCount(0);
}
