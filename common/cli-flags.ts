// Lệnh ghi file TC / Excel / Sheet / Backlog gặp cờ không có trong lệnh → dừng trước khi ghi, không bỏ qua im lặng.
// (29/10: `npm run fill-result <dự án> -- --dry-run` ghi thật vào Excel, vì lệnh không có chế độ chạy thử mà cờ lạ bị bỏ qua.)
import path from 'path';

/** Cờ trong process.argv không thuộc `known` (cờ bật / tắt) hay `valued` (cờ kèm giá trị ngay sau, vd --tester "Tên") */
export function unknownFlags(argv: string[], known: string[], valued: string[] = []): string[] {
  const bad: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--') || a === '--') continue;
    const name = a.slice(2).split('=')[0];
    if (valued.includes(name)) { if (!a.includes('=')) i++; continue; }
    if (!known.includes(name)) bad.push(a);
  }
  return bad;
}

/** Gọi đầu lệnh, trước mọi thao tác ghi. Có cờ lạ → in cờ dùng được rồi thoát mã 1 */
export function rejectUnknownFlags(known: string[], valued: string[] = []): void {
  const bad = unknownFlags(process.argv.slice(2), known, valued);
  if (!bad.length) return;
  const cmd = process.env.npm_lifecycle_event ?? path.basename(process.argv[1] ?? '', '.ts');
  const usable = [...known, ...valued.map(v => `${v} "…"`)].map(f => `--${f}`).join(', ') || 'không có';
  const dry = bad.some(b => b.startsWith('--dry-run')) ? ' Lệnh này không có chế độ chạy thử.' : '';
  console.error(`❌ Lệnh ${cmd} không có cờ ${bad.join(', ')} → dừng, chưa ghi gì.${dry} Cờ dùng được: ${usable}.`);
  process.exit(1);
}
