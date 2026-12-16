// Nạp trước mọi lệnh `npm run …` (package.json: `tsx --import ./common/npm-args.ts scripts/…`).
// `npm run x --cờ` (thiếu `--` trước cờ): npm giữ cờ làm cấu hình của nó (biến npm_config_cờ) chứ không đưa cho lệnh, nên lệnh chạy như không có cờ.
//   - Cờ bật / tắt của repo (--sheet, --allow-partial, --no-file…) → trả lại vào process.argv, lệnh chạy đúng như khi có `--`.
//   - Cờ cần giá trị (--tab "<tab>", --tester "<tên>"…) → giá trị đã bị npm đẩy thành tham số thường, không ghép lại chắc được → dừng, chỉ cách gõ đúng.
//   - --force: không tự trả lại (có thể đến từ .npmrc của máy, ghi đè nhầm thì mất dữ liệu) → chỉ nhắc.
// Chỉ đụng tới cờ của repo, không đọc các cấu hình npm khác.

/** Cờ bật / tắt của các lệnh trong scripts/ */
const BOOL = ['login-backlog', 'dry-run', 'strict', 'sheet', 'apply', 'submit', 'move-tc', 'move-spec', 'accept', 'single', 'same-round', 'new-round', 'refresh', 'propose', 'approve', 'preview', 'mock', 'flaky', 'ci', 'check', 'allow-partial'];
/** Cờ dạng --no-x: npm ghi npm_config_x = "" */
const NEGATED = ['file', 'open'];
/** Cờ cần giá trị ngay sau nó */
const VALUE = ['tester', 'tab', 'sprint', 'link', 'out', 'spec', 'sheets', 'set', 'grep', 'only'];

const env = (name: string) => process.env[`npm_config_${name.replace(/-/g, '_')}`];
const has = (flag: string) => process.argv.includes(flag);
const cmd = process.env.npm_lifecycle_event ?? '<lệnh>';

if (process.env.npm_lifecycle_event) {
  const eaten = VALUE.filter(f => env(f) === 'true' && !has(`--${f}`));
  if (eaten.length) {
    const hint = eaten.includes('tester')
      ? `Tên người test truyền bằng biến: TESTER_NAME="Tên" npm run ${cmd} …`
      : `Đặt cờ sau "--", vd. npm run ${cmd} <tham số> -- ${eaten.map(f => `--${f} "…"`).join(' ')}`;
    console.error(`❌ npm đã nuốt cờ ${eaten.map(f => `--${f}`).join(', ')} (thiếu "--" trước cờ), giá trị của cờ bị hiểu thành tham số thường.\n${hint}`);
    process.exit(1);
  }
  for (const f of BOOL) if (env(f) === 'true' && !has(`--${f}`)) process.argv.push(`--${f}`);
  for (const f of NEGATED) if (env(f) === '' && !has(`--no-${f}`)) process.argv.push(`--no-${f}`);
  if (env('force') === 'true' && !has('--force')) console.warn(`⚠️ Cờ --force không tới được lệnh (thiếu "--"). Muốn ghi đè thật: npm run ${cmd} <tham số> -- --force`);
}
