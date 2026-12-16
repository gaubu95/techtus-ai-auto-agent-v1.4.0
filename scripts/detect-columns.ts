// Dò bố cục file TC Excel → ĐỀ XUẤT tcSheet / tcFirstRow / columnMap (người không rành kỹ thuật không tự điền được):
//   npm run detect-columns <dự án>                      chỉ đề xuất — in bảng bằng lời thường, KHÔNG ghi gì
//   npm run detect-columns <dự án> -- --apply           ghi vào projects/<dự án>/config.json SAU KHI tester đã xác nhận bảng đề xuất
//                                  [--sheets "Tên sheet 1,Tên sheet 2"]   chỉ làm các sheet này (mặc định: mọi sheet TC có bố cục chung)
//                                  [--force]            ghi đè cả ô đã có giá trị (mặc định: chỉ điền ô còn trống, không đè giá trị tester / người khác đã điền)
// File TC lấy từ biến TC_FILE trong projects/<dự án>/.env (biểu mẫu `npm run setup-form` đã ghi). Không sửa file Excel, không đụng khoá khác của config.json.
// config.json chỉ có MỘT bảng cột cho cả dự án: sheet có bố cục khác bố cục chung (vd. thêm 1 cột) bị liệt kê riêng và KHÔNG được ghi vào tcSheet.
import fs from 'fs';
import path from 'path';
import { loadEnv, pickProject, projectDir } from '../project-config';
import { detectLayout, REQUIRED, suggestScreens, type FieldKey } from '../common/tc/detect-columns';

const LABEL: Record<FieldKey, string> = {
  id: 'Mã TC', category: 'Category', subCategory: 'Sub-Category', objective: 'Mục đích (Objective)', testData: 'Test Data',
  preCondition: 'Pre-Condition', steps: 'Các bước (Steps)', expected: 'Kết quả mong đợi (Expected)', remark: 'Ghi chú (Remark)',
};

(async () => {
  const { args, explicit } = pickProject(process.argv.slice(2));
  const apply = args.includes('--apply');
  const force = args.includes('--force');
  const sheetsIdx = args.indexOf('--sheets');
  const sheetsArg = sheetsIdx >= 0 ? args[sheetsIdx + 1] : undefined;
  // Đọc config.json + .env của dự án trực tiếp (không qua loadProjectConfig: nó đòi baseURL, mà dự án mới có thể chưa điền — dò cột không cần URL)
  const cfgFile = path.join(projectDir(), 'config.json');
  if (!process.env.PROJECT || !fs.existsSync(cfgFile)) throw new Error('Ghi tên dự án trong lệnh: npm run detect-columns <dự án>');
  const envFile = path.join(projectDir(), '.env');
  if (fs.existsSync(envFile)) loadEnv(envFile);
  console.log(`Dự án: ${process.env.PROJECT}${explicit ? '' : ' (dự án mặc định trong .env gốc — nên ghi tên dự án trong lệnh)'}`);
  const tcVar: string = JSON.parse(fs.readFileSync(cfgFile, 'utf-8')).env?.tcFile ?? 'TC_FILE';

  const tcFile = process.env[tcVar];
  if (!tcFile) throw new Error(`Chưa có file TC: biến ${tcVar} trong projects/${process.env.PROJECT}/.env còn trống (chạy biểu mẫu: npm run setup-form ${process.env.PROJECT}).`);
  if (!fs.existsSync(tcFile)) throw new Error(`${tcVar} trỏ tới file không tồn tại: ${tcFile}`);

  const det = await detectLayout(tcFile);
  const tc = det.sheets.filter(s => s.isTc);
  console.log(`\nFile TC: ${path.relative(process.cwd(), tcFile)} — ${det.sheets.length} sheet, ${tc.length} sheet có bảng TC\n`);
  for (const s of det.sheets) {
    console.log(s.isTc
      ? `  • "${s.sheet}": ${s.tcCount} TC, TC đầu ở dòng ${s.tcFirstRow}${det.outliers.includes(s.sheet) ? '  ⚠️ bố cục KHÁC bố cục chung' : ''}${s.missing.length ? `  ❌ không nhận ra cột: ${s.missing.map(k => LABEL[k]).join(', ')}` : ''}`
      : `  • "${s.sheet}": bỏ qua (${s.reason})`);
  }
  if (!det.common) { console.log('\n❌ Không sheet nào giống bảng TC → nhờ người phụ trách điền tay tcSheet / tcFirstRow / columnMap trong config.json.'); process.exit(1); }

  const { tcFirstRow, columnMap } = det.common;
  console.log(`\nBố cục chung (đa số sheet): TC đầu ở dòng ${tcFirstRow}; cột:`);
  (Object.keys(LABEL) as FieldKey[]).forEach(k => console.log(`  ${LABEL[k].padEnd(28)} ${columnMap[k] ? `cột ${columnMap[k]}` : '(không thấy — để trống)'}`));
  const missing = REQUIRED.filter(k => !columnMap[k]);
  if (missing.length) { console.log(`\n❌ Thiếu cột bắt buộc: ${missing.map(k => LABEL[k]).join(', ')} → không ghi được; nhờ người phụ trách xem file.`); process.exit(1); }
  if (det.outliers.length) console.log(`\n⚠️ ${det.outliers.length} sheet có bố cục khác (đọc bằng bảng cột chung sẽ lệch cột): ${det.outliers.map(s => `"${s}"`).join(', ')}\n   Không ghi các sheet này vào tcSheet. Cần tách riêng hoặc nhờ người phụ trách xử lý.`);

  const chosenNames = sheetsArg ? sheetsArg.split(',').map(s => s.trim()).filter(Boolean) : tc.filter(s => !det.outliers.includes(s.sheet)).map(s => s.sheet);
  const bad = chosenNames.filter(n => !tc.some(s => s.sheet === n));
  if (bad.length) throw new Error(`--sheets: không có sheet TC tên ${bad.map(b => `"${b}"`).join(', ')}. Sheet TC có: ${tc.map(s => `"${s.sheet}"`).join(', ')}`);
  const outlierChosen = chosenNames.filter(n => det.outliers.includes(n));
  if (outlierChosen.length) throw new Error(`Sheet ${outlierChosen.map(s => `"${s}"`).join(', ')} có bố cục khác bố cục chung — không ghi được vào cùng config.json.`);
  const screens = suggestScreens(chosenNames);
  console.log(`\nĐề xuất tcSheet (mỗi sheet 1 màn; đổi tên màn / gộp màn sau bằng cách sửa config.json):`);
  chosenNames.forEach(n => console.log(`  màn "${screens[n]}" ← sheet "${n}"`));

  if (!apply) { console.log(`\n(Chưa ghi gì.) Tester xác nhận thì chạy: npm run detect-columns ${process.env.PROJECT} -- --apply${chosenNames.length ? '' : ''}`); return; }

  // ---- Ghi: chỉ điền ô còn trống (trừ --force) ----
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf-8'));
  const done: string[] = [];
  const skipped: string[] = [];
  const emptyTcSheet = (t: unknown) => !t || (typeof t === 'object' && !Array.isArray(t) && Object.values(t as Record<string, string[]>).every(v => !v?.length)) || (Array.isArray(t) && !t.length) || t === '';
  if (force || emptyTcSheet(cfg.tcSheet)) { cfg.tcSheet = Object.fromEntries(chosenNames.map(n => [screens[n], [n]])); done.push(`tcSheet (${chosenNames.length} màn)`); } else skipped.push('tcSheet (đã có giá trị)');
  if (force || !cfg.tcFirstRow) { cfg.tcFirstRow = tcFirstRow; done.push(`tcFirstRow = ${tcFirstRow}`); } else skipped.push(`tcFirstRow (đã là ${cfg.tcFirstRow})`);
  cfg.columnMap ??= {};
  for (const k of Object.keys(LABEL) as FieldKey[]) {
    const v = columnMap[k];
    if (!v) continue;
    if (force || !cfg.columnMap[k]) { cfg.columnMap[k] = v; done.push(`columnMap.${k} = ${v}`); } else if (cfg.columnMap[k] !== v) skipped.push(`columnMap.${k} (đã là ${cfg.columnMap[k]}, đề xuất ${v})`);
  }
  if (done.length) fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
  console.log(done.length ? `\n✅ Đã ghi vào projects/${process.env.PROJECT}/config.json:` : '\nKhông ghi gì: mọi ô cần điền đã có giá trị.');
  done.forEach(d => console.log(`  • ${d}`));
  if (skipped.length) console.log(`Giữ nguyên (đã có giá trị, thêm --force nếu muốn đè):\n${skipped.map(d => `  • ${d}`).join('\n')}`);
  console.log(`\nKiểm lại: npm run login-check ${process.env.PROJECT}`);
})().catch(e => { console.error(`❌ ${(e as Error).message}`); process.exit(1); });
