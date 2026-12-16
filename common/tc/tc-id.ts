// Mã TC dùng chung mọi dự án (cột ID của file TC, cột "TC ID" của file TC .md, đầu tên test): các đoạn chữ / số / gạch dưới nối bằng "-",
// bắt đầu bằng chữ, kết thúc bằng "-<số>". Hợp lệ: TC-29, CM-050, AD-CP01-001, UT_01-001. Không hợp lệ: "Total", "Code ID", "AD-CP01_Change password" (có khoảng trắng).
// (Trước đây gắn cứng dạng XX-123 → mã như AD-CP01-001 bị bỏ qua hết, 14/10.)
export const TC_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*-\d+$/;

/** Tìm mã TC ở đầu tên test trong mã nguồn: test('<mã TC> …' */
export const TC_ID_IN_TEST_TITLE = /\btest\(\s*['"`]([A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*-\d+)(?=[\s'"`])/g;
