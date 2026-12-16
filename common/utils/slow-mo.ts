// Tốc độ thao tác khi hiện trình duyệt (HEADED=1): mỗi thao tác chờ thêm SLOWMO mili giây để người xem kịp theo dõi.
// Hiện trình duyệt mà không đặt SLOWMO thì chờ 2 giây; muốn nhanh thì SLOWMO=0. Chạy ngầm (không HEADED=1) luôn nhanh, bỏ qua SLOWMO.
export const DEFAULT_SLOWMO_MS = 2000;

/** Số mili giây chờ thêm sau mỗi thao tác: 0 khi chạy ngầm, SLOWMO nếu có, mặc định 2000 khi hiện trình duyệt */
export function slowMoMs(): number {
  if (process.env.HEADED !== '1') return 0;
  const raw = process.env.SLOWMO;
  if (raw === undefined || raw === '') return DEFAULT_SLOWMO_MS;
  return Number(raw) || 0;
}
