import { test, type Page } from '@playwright/test';
import { attachEvidence } from './evidence';

/**
 * Bỏ qua TC NHƯNG có bằng chứng — cách duy nhất được dùng để skip trong test.
 * Nguồn: ATP Auto Kit (framework_template/src/utils/skip-evidence.util.ts), đã chỉnh cho report của repo này:
 * lý do ghi thành 1 step "Skip: …" (report hiện ở mục Steps), ảnh đặt tên `evidence-<mã TC>-skip` (mục Evidence).
 *
 * Skip = TC KHÔNG được kiểm tra. Không ảnh, không lý do thì người đọc report không phân biệt được
 * "màn thật sự chỉ có 1 trang data" với "test hỏng nên né". Ảnh chụp đúng lúc skip chứng minh điều kiện skip là thật.
 *
 * Cách dùng:
 *   if (pages <= 1) return skipWithEvidence(page, 'Only 1 page of data (12 records) — pagination not applicable');
 *
 * `reason` viết tiếng Anh (Remark trong file TC tiếng Anh) và ghi ĐIỀU KIỆN ĐO ĐƯỢC (bao nhiêu trang / bao nhiêu dòng),
 * không ghi chung chung "no data".
 */
export async function skipWithEvidence(page: Page, reason: string): Promise<void> {
  const tcId = test.info().title.split(' ')[0];
  // Report: Blocked (điều kiện môi trường / data không đủ để kiểm) — rules/report-evidence.md "Status trên report"
  test.info().annotations.push({ type: 'status', description: 'blocked' });
  await test.step(`Skip: ${reason}`, async () => {
    try {
      await attachEvidence(page, `evidence-${tcId}-skip`);
    } catch (e) {
      // Trang đã đóng / chuyển trang: vẫn skip, nhưng nói rõ là thiếu ảnh — im lặng thì lại sinh đúng lỗ hổng helper này cần bịt
      await test.step(`Skip: không chụp được ảnh — ${(e as Error).message.split('\n')[0]}`, async () => {});
    }
  });
  test.skip(true, reason);
}

/**
 * TC chưa kiểm được vì đang chờ BA trả lời / chờ FE làm xong (Expected chưa chốt) → report: Pending.
 * Gọi ở đầu test, trước mọi step. `reason` tiếng Anh, nêu đang chờ gì (vd. 'Waiting BA: sort order of tag list').
 */
export function pendingTC(reason: string): void {
  test.info().annotations.push({ type: 'status', description: 'pending' });
  test.skip(true, `Pending: ${reason}`);
}
