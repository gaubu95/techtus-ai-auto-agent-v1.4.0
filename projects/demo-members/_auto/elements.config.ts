/**
 * Kho element DEMO-MEMBERS (site ví dụ chạy trên máy) — sheet MB01 (đăng nhập / đổi mật khẩu) và MB02 (danh sách hội viên).
 * Thao tác mở CHỈ ĐỌC: không lưu, không xoá, không đổi mật khẩu thật (chỉ gửi form để server TỪ CHỐI).
 */
import type { ElementsConfig } from '../../../common/framework/tools/element-config';

const config: ElementsConfig = {
  pages: [
    {
      // Menu chính dùng chung mọi màn
      code: 'Common',
      key: 'common',
      path: '/members',
      ready: page => page.getByRole('navigation', { name: 'Main' }),
    },
    {
      // Màn đăng nhập (TC cần chưa đăng nhập)
      code: 'SignIn',
      key: 'sign-in',
      path: '/login',
      anonymous: true,
      ready: page => page.getByRole('heading', { name: 'Sign in' }),
      states: [
        {
          key: 'after-wrong-login',
          label: 'Đăng nhập với mật khẩu sai → câu báo lỗi (server từ chối, không tạo phiên)',
          open: async page => {
            await page.getByRole('textbox', { name: 'Email' }).fill('nobody@example.test');
            await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
            await page.getByRole('button', { name: 'Sign in' }).click();
          },
          ready: page => page.getByText('Invalid email or password'),
        },
      ],
    },
    {
      // Màn danh sách hội viên (sheet MB02)
      code: 'MemberList',
      key: 'member-list',
      path: '/members',
      ready: page => page.getByRole('heading', { name: 'Member management' }),
      states: [
        {
          key: 'search-empty',
          label: 'Tìm bằng từ khoá chắc chắn không tồn tại → "No data"',
          open: async page => { await page.getByLabel('Keyword').fill('zzz-elements-none'); await page.getByRole('button', { name: 'Search' }).click(); },
          ready: page => page.getByText('No data'),
        },
        {
          key: 'page-2',
          label: 'Trang 2 của danh sách (chỉ xem)',
          open: page => page.getByRole('link', { name: 'Next' }).click(),
          ready: page => page.getByText(/Page 2 of/),
        },
      ],
    },
    {
      // Màn Create member (Admin)
      code: 'MemberCreate',
      key: 'member-create',
      path: '/members/new',
      ready: page => page.getByRole('heading', { name: 'Create member' }),
      states: [
        {
          key: 'empty-submit',
          label: 'Bấm Save khi để trống → lỗi bắt buộc (server từ chối, không tạo hội viên)',
          open: page => page.getByRole('button', { name: 'Save' }).click(),
          ready: page => page.getByText('Name is required'),
        },
      ],
    },
    {
      // Màn đổi mật khẩu (sheet MB01)
      code: 'ChangePassword',
      key: 'change-password',
      path: '/password',
      ready: page => page.getByRole('heading', { name: 'Change password' }),
      states: [
        {
          key: 'empty-submit',
          label: 'Bấm Update khi để trống → lỗi bắt buộc (server từ chối, mật khẩu không đổi)',
          open: page => page.getByRole('button', { name: 'Update' }).click(),
          ready: page => page.getByText('Current password is required'),
        },
        {
          key: 'wrong-current',
          label: 'Mật khẩu hiện tại sai + mật khẩu mới hợp lệ → lỗi (server từ chối, mật khẩu không đổi)',
          open: async page => {
            await page.getByLabel('Current password').fill('wrong-current-1');
            await page.getByLabel('New password', { exact: true }).fill('Abcdefg1x');
            await page.getByLabel('Confirm new password').fill('Abcdefg1x');
            await page.getByRole('button', { name: 'Update' }).click();
          },
          ready: page => page.getByText('Current password is incorrect'),
        },
      ],
    },
    {
      // Trang báo không có quyền khi vai trò user mở thẳng đường dẫn của admin (sheet MB02, TC 017) — chụp bằng ROLE=user
      code: 'Forbidden',
      key: 'forbidden',
      path: '/members/new',
      ready: page => page.getByRole('heading', { name: '403 Forbidden' }),
    },
  ],
};

export default config;
