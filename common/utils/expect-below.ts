import { expect, type Locator } from '@playwright/test';
import { MarkedError } from './highlight-failure';

/**
 * `target` hiện ngay dưới `anchor` (vd. câu lỗi dưới ô nhập). Dùng cho Expected dạng "… is displayed under the <X> field":
 * toBeVisible() chỉ biết câu lỗi có trên màn, không biết nằm dưới ô nào (29/10: 4 dự án có màn Đổi mật khẩu, 8 Expected / dự án chưa kiểm vị trí).
 * So theo toạ độ trên màn: mép trên của target không cao hơn mép dưới của anchor, cách không quá `maxGap` px, và 2 khối có chồng nhau theo chiều ngang.
 * Sai thì ảnh lúc fail khoanh đỏ target.
 *
 * Ví dụ: await expectBelow(ChangePassword.errorText(page, '…'), ChangePassword.newPasswordInput(page), 'The error is displayed under the New password field');
 */
export async function expectBelow(target: Locator, anchor: Locator, what: string, maxGap: number = 80): Promise<void> {
  await expect(target, `${what}: message not visible`).toBeVisible();
  await expect(anchor, `${what}: field not visible`).toBeVisible();
  const t = await target.boundingBox();
  const a = await anchor.boundingBox();
  if (!t || !a) throw new MarkedError(`${what}: could not read the position on screen`, target, [0]);
  const gap = Math.round(t.y - (a.y + a.height));
  const overlap = t.x < a.x + a.width && t.x + t.width > a.x;
  if (gap < -2 || gap > maxGap || !overlap) {
    const where = gap < -2 ? 'above or beside the field' : gap > maxGap ? `${gap}px below the field (more than ${maxGap}px)` : 'not in line with the field';
    throw new MarkedError(`${what}: the message is ${where}`, target, [0]);
  }
}
