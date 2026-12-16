import fs from 'fs';
import path from 'path';
import { test, type Page } from '@playwright/test';
import { cleanupWarnings } from './shared-data';

/**
 * Data nền (seed): data chỉ để TC có đủ điều kiện (vd. phân trang cần ≥ 21 bản ghi, sắp xếp / tìm kiếm cần nhiều dòng) — không phải thứ TC đang kiểm
 * (rules/test-data.md §7). Khác `useSharedData`: data nền ĐỦ rồi thì DÙNG LẠI, không tạo lại mỗi lượt; thiếu thì chỉ tạo phần thiếu.
 *
 * Chính sách sau lượt chạy: biến `SEED_DATA` — `keep` (mặc định) giữ lại cho lượt sau · `delete` xoá sau TC cuối của file.
 * run-test hỏi tester chọn 1 trong 2 ở lượt chạy đầu (họp 15/10).
 *
 * Tên data nền: tiền tố `SEED`, KHÔNG có ngày-giờ (`{stamp}`) — để lưới an toàn (scripts/sweep.ts, chỉ xoá tên có ngày-giờ nằm trong lượt chạy) không xoá nhầm.
 * Chạy nhiều worker song song: mỗi worker tự kiểm đủ / thiếu → có thể cùng tạo thiếu 1 lúc; dự án chạy 1 worker (WAF) không gặp.
 *
 * Cách dùng (đầu file test):
 *   const seedTags = useSeedData('21 tag テストタグ-SEED', {
 *     need: 21,
 *     count: page => countTagsMatching(page, 'テストタグ-SEED-'),
 *     create: (page, missing, have) => createSeedTags(page, 'テストタグ-SEED-', have + 1, have + missing),
 *     remove: page => deleteAllTagsMatching(page, 'テストタグ-SEED-'),
 *   });
 *   // trong Pre-Condition của TC cần data: await seedTags(page);
 */
export function seedPolicy(): 'keep' | 'delete' {
  return process.env.SEED_DATA === 'delete' ? 'delete' : 'keep';
}

export function useSeedData(
  label: string,
  ops: {
    /** Số bản ghi tối thiểu TC cần */
    need: number;
    /** Số bản ghi data nền đang có (đếm theo từ khoá SEED, chờ list tải xong thật) */
    count: (page: Page) => Promise<number>;
    /** Tạo phần thiếu: `missing` bản ghi, `have` = số đang có (để đánh số tiếp, không trùng tên) */
    create: (page: Page, missing: number, have: number) => Promise<unknown>;
    /** Xoá mọi bản ghi data nền (chỉ chạy khi SEED_DATA=delete) */
    remove: (page: Page) => Promise<unknown>;
  },
) {
  let ensured = false;

  test.afterAll(async ({ browser }, testInfo) => {
    if (!ensured) return;
    if (seedPolicy() === 'keep') {
      await test.step(`Data nền: ${label} — giữ lại cho lượt sau (SEED_DATA=keep)`, async () => {});
      return;
    }
    testInfo.setTimeout(120_000);
    const context = await browser.newContext(testInfo.project.use);
    try {
      const page = await context.newPage();
      const msg = await ops.remove(page);
      await test.step(`Clean up seed data: ${label}${typeof msg === 'string' ? ` — ${msg}` : ''}`, async () => {});
    } catch (e) {
      // Như useSharedData: không ném lỗi (Playwright sẽ gán vào TC chạy cuối); ghi để report hiện ở đầu
      fs.mkdirSync(path.dirname(cleanupWarnings()), { recursive: true });
      fs.appendFileSync(cleanupWarnings(), JSON.stringify({ label, value: 'SEED', error: (e as Error).message.split('\n')[0] }) + '\n');
    } finally {
      await context.close();
    }
  });

  return async (page: Page): Promise<void> => {
    if (ensured) return;
    const have = await ops.count(page);
    if (have >= ops.need) {
      await test.step(`Data nền: ${label} — đủ ${have}/${ops.need}, dùng lại (không tạo)`, async () => {});
    } else {
      const missing = ops.need - have;
      let createError: unknown;
      await test.step(`Data nền: ${label} — có ${have}/${ops.need}, tạo thêm ${missing}`, async () => {
        try {
          await ops.create(page, missing, have);
        } catch (e) {
          // Chạy song song (workers > 1): worker khác có thể vừa tạo đủ → create của worker này lỗi; đếm lại rồi mới kết luận
          createError = e;
        }
      });
      const after = await ops.count(page);
      if (after < ops.need) {
        if (createError) throw createError;
        throw new Error(`Base data "${label}": still only ${after}/${ops.need} records after creating more`);
      }
    }
    ensured = true;
  };
}
