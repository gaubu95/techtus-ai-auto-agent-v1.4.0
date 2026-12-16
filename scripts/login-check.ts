// Kiểm bước ⓪ (login) của 1 dự án — không đăng nhập, không sửa gì: npm run login-check <dự án>
//   1. Mọi biến .env mà config.json tham chiếu (tài khoản từng account, Basic Auth, file TC) đã điền chưa — báo đúng TÊN biến thiếu (không in giá trị)
//   2. Site vào được không (baseURL)
//   3. Phiên đã lưu (.auth/session*.json) của từng account còn dùng được không — dự án đăng nhập tay: hết hạn thì báo đăng nhập bằng account nào
//   4. Dự án chưa khai loggedInSign → cảnh báo kiểm yếu (chỉ dựa URL + form đăng nhập)
//   Dự án nhiều môi trường (config.json → environments): kiểm lần lượt từng môi trường; chỉ 1 môi trường: TEST_ENV=stg npm run login-check <dự án>
// Thoát mã 1 khi thiếu biến .env / site không vào được. Phiên hết hạn hoặc chưa có = cảnh báo (chưa cần ở bước chuẩn bị TC);
// thêm --strict (npm run login-check <dự án> -- --strict) → phiên hết hạn cũng là lỗi: dùng trước khi vào web chụp element / chạy test.
import fs from 'fs';
import { spawnSync } from 'child_process';
import path from 'path';
import { chromium } from '@playwright/test';
import { httpCredentials, isAutoLogin, loadProjectConfig, projectDir, projectEnvs, runEnvLabel, SHARED_SPEC_KEY, specFilesFor, specPatternsOf, tcMdPath, tcSheets } from '../project-config';
import { checkLoggedIn, isLoginPath } from '../common/utils/precondition';
import { authFile } from '../common/utils/login';
import ExcelJS from 'exceljs';
import { assertExcelFile, otherProjectOf } from '../common/tc/tc-file';
import { scanProject, strayTopLevel } from '../common/tc/secret-scan';

(async () => {
  if (process.argv[2] && !process.argv[2].startsWith('--')) process.env.PROJECT = process.argv[2];
  // config.json còn chỗ trống (vd. dự án vừa tạo bằng npm run new-project) → liệt kê, không ném lỗi khó hiểu
  const cfgFile = path.join(projectDir(), 'config.json');
  if (!fs.existsSync(cfgFile)) {
    console.error(`❌ Chưa có projects/${process.env.PROJECT}/config.json → tạo khung: npm run new-project ${process.env.PROJECT}`);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(cfgFile, 'utf-8'));
  const blanks = [
    !raw.baseURL && !projectEnvs(raw).length && 'baseURL (hoặc baseURL của từng môi trường trong environments)',
    !raw.loginPath && 'loginPath',
    !(raw.tcFirstRow >= 1) && 'tcFirstRow (dòng đầu tiên có TC, từ 1)',
    ...['id', 'objective', 'steps', 'expected'].filter(k => !raw.columnMap?.[k]).map(k => `columnMap.${k} (chữ cột trong Excel, vd. "B")`),
    !Object.values(raw.tcSheet ?? {}).flat().length && 'tcSheet (tên sheet chứa TC, theo màn)',
  ].filter(Boolean) as string[];
  if (blanks.length) {
    console.log(`\nKiểm login — ${raw.name ?? process.env.PROJECT}\n  ❌ config.json còn trống, điền trong projects/${process.env.PROJECT}/config.json:`);
    blanks.forEach(b => console.log(`       - ${b}`));
    console.log('  (gợi ý: xem config.json của dự án khác để biết cách điền; loginMode "manual" khi có reCAPTCHA, "form" khi đăng nhập bằng form email + mật khẩu thường, "canvas" khi đăng nhập qua Canvas)');
    process.exit(1);
  }
  // Nhiều môi trường, chưa chọn môi trường nào → kiểm lần lượt từng môi trường (mỗi môi trường 1 lượt riêng: tài khoản .env.<môi trường> không lẫn sang nhau)
  const envs = projectEnvs(raw);
  if (envs.length > 1 && !process.env.TEST_ENV) {
    const failed = envs.filter(e => spawnSync('npx', ['tsx', __filename, ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, TEST_ENV: e } }).status !== 0);
    if (failed.length) console.log(`\n❌ Môi trường còn lỗi: ${failed.map(e => e.toUpperCase()).join(', ')}`);
    process.exit(failed.length ? 1 : 0);
  }
  const project = loadProjectConfig();
  const strict = process.argv.includes('--strict');
  const errors: string[] = [];
  const warns: string[] = [];
  /** Phiên chưa có / hết hạn của dự án đăng nhập tay: lỗi khi --strict, không thì cảnh báo. Dự án canvas tự đăng nhập → luôn chỉ cảnh báo */
  const sessionIssue = () => (!isAutoLogin(project) && strict ? errors : warns);
  const oks: string[] = [];
  let loginPathHinted = 0;
  const dir = path.relative(process.cwd(), projectDir());

  // 1. Biến .env. Khung chuẩn của mọi dự án khai sẵn đủ mọi khối (admin + user, Basic Auth…): khối nào dự án không dùng thì tester để TRỐNG biến → bỏ qua.
  //    Đã điền 1 biến trong cặp thì phải điền đủ cặp.
  const declared = Object.keys(project.accounts ?? {});
  const accountList = declared.length ? declared.map(r => ({ role: r, ...project.accounts![r] })) : [{ role: '', ...project.env }];
  const filled = accountList.filter(a => process.env[a.user] || process.env[a.password]);
  const credIssue = isAutoLogin(project) ? errors : warns; // đăng nhập tay: công cụ không cần mật khẩu → chỉ cảnh báo
  if (!filled.length)
    credIssue.push(`Chưa điền tài khoản nào trong ${dir}/.env (${accountList.map(a => a.user).join(' / ')})` + (isAutoLogin(project) ? ' — dự án đăng nhập tự động cần tài khoản để tự đăng nhập' : ' — đăng nhập tay nên chưa bắt buộc, nhưng nên ghi để người khác biết dùng tài khoản nào'));
  filled.forEach(a => [{ n: a.user, w: 'tài khoản' }, { n: a.password, w: 'mật khẩu' }].filter(v => !process.env[v.n]).forEach(v => errors.push(`Thiếu biến ${v.n} (${v.w}${a.role ? ` ${a.role}` : ''}) — đã điền biến kia của cặp nên phải điền đủ cặp`)));
  if (project.basicAuth) {
    const bu = process.env[project.basicAuth.user], bp = process.env[project.basicAuth.password];
    if ((bu && !bp) || (!bu && bp)) errors.push(`Basic Auth điền thiếu: cần cả ${project.basicAuth.user} và ${project.basicAuth.password} (hoặc để trống cả hai nếu site không có Basic Auth)`);
  }
  // .env.<môi trường> (vd. .env.stg) và file mẫu *.example là file đúng, không phải đặt nhầm tên
  const wrongEnv = fs.readdirSync(projectDir()).filter(f => /^\.env\./.test(f) && !f.endsWith('.example') && !envs.some(e => f === `.env.${e}`));
  if (wrongEnv.length && !fs.existsSync(path.join(projectDir(), '.env')))
    errors.push(`Thấy file "${wrongEnv.join('", "')}" nhưng công cụ chỉ đọc file tên ĐÚNG là ".env" (không thêm đuôi) → đổi tên (vd. mv ${dir}/${wrongEnv[0]} ${dir}/.env)`);
  // Thiếu file .env chỉ là lỗi khi biến cũng chưa được cấp bằng cách khác (vd. môi trường CI): TC_FILE luôn bắt buộc nên dùng nó làm dấu hiệu
  if (!fs.existsSync(path.join(projectDir(), '.env')) && !process.env[project.env.tcFile]) errors.push(`Chưa có ${dir}/.env → copy từ ${dir}/.env.example rồi điền`);
  if (!process.env[project.env.tcFile]) errors.push(`Thiếu biến ${project.env.tcFile} (đường dẫn file TC Excel) trong ${dir}/.env`);
  if (filled.length) oks.push(`Tài khoản đã điền: ${filled.map(a => a.role || 'mặc định').join(', ')}${declared.length > filled.length ? ` (bỏ trống, không dùng: ${declared.filter(r => !filled.some(a => a.role === r)).join(', ')})` : ''}`);
  oks.push(project.basicAuth && process.env[project.basicAuth.user] ? 'Basic Auth: có dùng' : 'Basic Auth: không dùng (để trống)');
  const tcFile = process.env[project.env.tcFile];
  if (tcFile && !fs.existsSync(tcFile)) errors.push(`${project.env.tcFile} trỏ tới file không tồn tại`);
  const tcOwner = tcFile ? otherProjectOf(tcFile) : null;
  if (tcOwner) errors.push(`${project.env.tcFile} trỏ tới file của dự án khác (projects/${tcOwner}/…) → sửa thành file trong ${dir}/testcases/ (sao chép thư mục dự án thì phải sửa cả dòng này)`);
  // File để lung tung ở thư mục gốc dự án (bản Excel / CSV / spec thừa) và file chứa mật khẩu trong .env — nơi bí mật hay lọt vào khi commit
  const stray = strayTopLevel(projectDir());
  if (stray.length) warns.push(`Thư mục gốc ${dir}/ có mục không thuộc khung chuẩn: ${stray.map(s => `"${s}"`).join(', ')} — TC để trong testcases/, spec để trong knowledge/spec/, xoá bản thừa.`);
  try {
    const leak = await scanProject(process.env.PROJECT!, projectDir());
    const byFile = new Map<string, Set<string>>();
    leak.hits.forEach(h => byFile.set(h.file, (byFile.get(h.file) ?? new Set()).add(h.name)));
    byFile.forEach((names, file) => warns.push(`${file} chứa giá trị của ${[...names].join(', ')} trong .env — xoá khỏi file trước khi commit (file Excel: kể cả chuỗi ẩn không hiện ở ô nào).`));
  } catch { /* không đọc được file nào đó: bỏ qua, đây chỉ là cảnh báo */ }
  // Spec theo màn (config.json `spec`, 1 màn có thể nhiều file / mẫu *): màn phải có trong tcSheet, mỗi mẫu phải khớp ít nhất 1 file trong knowledge/spec/
  for (const screen of Object.keys(project.spec ?? {})) {
    const patterns = specPatternsOf(project, screen);
    const empty = patterns.filter(p => !specFilesFor([p]).length);
    const file = patterns.join(', ');
    if (screen !== SHARED_SPEC_KEY && !tcSheets(project).some(t => t.screen === screen)) errors.push(`spec["${screen}"] trong config.json: không có màn "${screen}" trong tcSheet (spec dùng chung nhiều màn để ở "${SHARED_SPEC_KEY}")`);
    else if (!patterns.length) errors.push(`spec["${screen}"] trong config.json đang trống — ghi file spec của màn hoặc bỏ khoá này`);
    else if (empty.length) errors.push(`spec["${screen}"]: "${empty.join('", "')}" không khớp file nào trong ${dir}/knowledge/spec/ (bỏ file spec vào thư mục đó, hoặc clone repo tài liệu của BA vào đó)`);
    else if (screen === SHARED_SPEC_KEY) oks.push(`Spec dùng chung: ${specFilesFor(patterns).length} file`);
    else {
      // Spec phải đúng màn: chỉ là dấu hiệu (không kết luận chắc) — tên màn / đường dẫn màn trong TC có xuất hiện trong spec không
      const specText = specFilesFor(patterns).map(f => fs.readFileSync(f, 'utf-8')).join('\n').toLowerCase();
      const tcText = tcSheets(project).filter(t => t.screen === screen).map(t => tcMdPath(t.sheet, project)).filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, 'utf-8').replace(/[\u200b-\u200d\ufeff]/g, '')).join('\n');
      const key = screen.toLowerCase();
      const keyHit = [key, key.replace(/-/g, ' '), key.replace(/-/g, '_'), key.replace(/-/g, '')].some(k => k && specText.includes(k));
      const routes = [...new Set([...tcText.matchAll(/\{Domain\}(\/[A-Za-z0-9_\-/]+)/g)].map(m => m[1].replace(/\/$/, '').toLowerCase()))];
      const routeHits = routes.filter(r => specText.includes(r.slice(1)));
      if (!tcText) oks.push(`Spec màn ${screen}: ${file} (chưa có TC .md nên chưa kiểm được spec có đúng màn không)`);
      else if (keyHit || routeHits.includes('/' + key)) oks.push(`Spec màn ${screen}: ${file} (thấy tên / đường dẫn màn trong spec)`);
      else warns.push(`Spec màn ${screen}: "${file}" — không thấy tên màn "${screen}" trong spec (đường dẫn trong TC có trong spec: ${routeHits.length}/${routes.length}). Kiểm lại có đúng file spec của màn này không`);
    }
  }
  if (tcFile && fs.existsSync(tcFile)) {
    try {
      assertExcelFile(tcFile, project.env.tcFile);
      // tcSheet phải khớp đúng tên sheet (tab) trong file Excel — tester hay điền theo tên file / tên màn (14/10)
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(tcFile);
      const have = wb.worksheets.map(w => w.name);
      const missing = tcSheets(project).map(s => s.sheet).filter(s => !have.includes(s));
      if (missing.length) errors.push(`tcSheet trong config.json không khớp tên sheet trong file TC: ${missing.map(s => `"${s}"`).join(', ')}. Các sheet có trong file: ${have.map(s => `"${s}"`).join(', ')} → sửa tcSheet cho đúng tên`);
      else oks.push(`File TC: ${tcSheets(project).length} sheet khai trong config đều có trong file`);
    } catch (e) { errors.push((e as Error).message); }
  }

  if (envs.length && process.env.TEST_ENV !== envs[0] && !fs.existsSync(path.join(projectDir(), `.env.${process.env.TEST_ENV}`)))
    warns.push(`Chưa có ${dir}/.env.${process.env.TEST_ENV} → môi trường ${process.env.TEST_ENV!.toUpperCase()} đang dùng chung tài khoản của ${dir}/.env. Tài khoản khác thì copy từ .env.${process.env.TEST_ENV}.example rồi điền`);
  if (!project.loggedInSign) warns.push('Chưa khai "loggedInSign" trong config.json → kiểm đăng nhập yếu (chỉ dựa URL không phải /login + không còn form đăng nhập). Nên khai 1 nút / chữ chỉ hiện khi đã đăng nhập (skill build-script phần A đề xuất từ ảnh chụp sau đăng nhập)');

  // 2a. Site + Basic Auth: gửi 1 request tới trang đăng nhập bằng Basic Auth đã khai (không đăng nhập, không mở Chrome).
  //     Trước đây Basic Auth sai / thiếu chỉ lộ ra khi mở Chrome, với lỗi khó hiểu "ERR_HTTP_RESPONSE_CODE_FAILURE" (13/10).
  try {
    let creds: ReturnType<typeof httpCredentials>;
    try { creds = httpCredentials(project); } catch { creds = undefined; } // điền thiếu 1 biến: đã báo ở mục 1
    const res = await fetch(new URL(project.loginPath, project.baseURL).href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
      headers: creds ? { authorization: `Basic ${Buffer.from(`${creds.username}:${creds.password}`).toString('base64')}` } : {},
    });
    const basic = /basic/i.test(res.headers.get('www-authenticate') ?? '');
    if (res.status === 401 && basic && creds)
      errors.push(`Site từ chối Basic Auth (HTTP 401) → kiểm lại ${project.basicAuth!.user} / ${project.basicAuth!.password} trong ${dir}/.env: đúng chưa, có thừa khoảng trắng không (mật khẩu có ký tự đặc biệt cứ để nguyên, không cần nháy)`);
    else if (res.status === 401 && basic)
      errors.push(project.basicAuth ? `Site yêu cầu Basic Auth nhưng ${project.basicAuth.user} / ${project.basicAuth.password} đang trống trong ${dir}/.env` : 'Site yêu cầu Basic Auth nhưng config.json chưa khai "basicAuth" → chạy npm run new-project <tên> -- --refresh rồi điền biến trong .env');
    else if (res.status === 403) errors.push(`Server chặn truy cập (HTTP 403): máy ngoài mạng được phép (cần mạng công ty / VPN) hoặc bị WAF chặn — xem ${dir}/knowledge/site.md`);
    else if (res.status >= 500) warns.push(`Site trả lỗi server HTTP ${res.status} khi mở ${project.loginPath} — thử lại sau`);
    else oks.push(`Site vào được (HTTP ${res.status})${creds ? ', Basic Auth được chấp nhận' : ''}`);
  } catch (e) {
    warns.push(`Không kiểm được site từ máy này: ${(e as Error).message.split('\n')[0]} (mạng / VPN?)`);
  }

  // 2 + 3. Phiên từng account (không đăng nhập mới)
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const a of filled) {
      process.env.ROLE = a.role;
      const label = a.role ? `account ${a.role}` : 'account mặc định';
      const file = authFile();
      if (!fs.existsSync(file)) {
        sessionIssue().push(
          `${label}: chưa có phiên đã lưu (${path.relative(process.cwd(), file)})` +
            (isAutoLogin(project) ? ' — dự án đăng nhập tự động sẽ tự đăng nhập khi chạy test' : ` → chạy: ${a.role ? `ROLE=${a.role} ` : ''}npx tsx scripts/save-login.ts ${process.env.PROJECT} rồi đăng nhập bằng ${label} (biến ${a.user})`),
        );
        continue;
      }
      const context = await browser.newContext({ storageState: file, httpCredentials: httpCredentials(project) });
      const page = await context.newPage();
      try {
        const ok = await checkLoggedIn(page, project);
        if (ok) oks.push(`${label}: phiên còn dùng được`);
        else {
          sessionIssue().push(`${label}: phiên hết hạn` + (isAutoLogin(project) ? ' — sẽ tự đăng nhập khi chạy test' : ` → đăng nhập lại bằng ${label} (biến ${a.user})`));
          // loginPath là trang đăng nhập mà site KHÔNG chuyển người đã đăng nhập đi nơi khác → phiên đúng vẫn bị báo hết hạn (14/10). Site có chuyển thì loginPath này vẫn đúng → chỉ nhắc khi phiên bị báo hết hạn
          if (isLoginPath(project.loginPath, project.loginUrlPattern) && !loginPathHinted++)
            warns.push(`Nếu bạn vừa đăng nhập xong mà vẫn báo hết hạn: loginPath "${project.loginPath}" là trang đăng nhập, site có thể không chuyển người đã đăng nhập đi nơi khác → công cụ tưởng chưa đăng nhập. Thử đổi loginPath trong ${dir}/config.json thành "/" hoặc một trang chỉ vào được khi đã đăng nhập`);
        }
      } catch (e) {
        errors.push(`${label}: không vào được ${project.baseURL} — ${(e as Error).message.split('\n')[0]} (mạng / VPN / Basic Auth?)`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  console.log(`\nKiểm login — ${project.name}${runEnvLabel(project)} (${project.loginMode}) · ${project.baseURL}`);
  oks.forEach(m => console.log(`  ✅ ${m}`));
  warns.forEach(m => console.log(`  ⚠️  ${m}`));
  errors.forEach(m => console.log(`  ❌ ${m}`));
  if (errors.length) process.exit(1);
})().catch(e => {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
});
