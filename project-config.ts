import fs from 'fs';
import path from 'path';

export type ProjectConfig = {
  name: string;
  baseURL: string;
  loginPath: string;
  /**
   * manual: tester tự đăng nhập (vd. bị reCAPTCHA chặn).
   * form: tự đăng nhập bằng form email / tên đăng nhập + mật khẩu thường (tài khoản trong projects/<dự án>/.env), không CAPTCHA.
   * canvas: tự đăng nhập qua Canvas bằng tài khoản trong projects/<dự án>/.env
   */
  loginMode: 'manual' | 'canvas' | 'form';
  /**
   * Regex (chuỗi) nhận ra đường dẫn của trang đăng nhập, vd. "/admin/login". Không khai → coi đường dẫn có đoạn
   * login / log-in / signin / sign-in là trang đăng nhập (vd. /login, /admin/login, /auth/sign-in).
   */
  loginUrlPattern?: string;
  /** loginMode "form": tên nút gửi form đăng nhập (vd. "ログイン"). Không khai → bấm Enter ở ô mật khẩu */
  loginSubmitName?: string;
  env: { user: string; password: string; tcFile: string };
  /**
   * Sheet chứa TC trong file TC manual, nhóm theo màn: { "<màn>": ["<sheet>", …] } (vd. { "user": ["ユーザー一覧…", "ユーザー作成…"] }).
   * <màn> = tên thư mục con của testcases/, plans/, testdata/, tests/. Dạng cũ (1 sheet / danh sách sheet) vẫn đọc được, file để thẳng trong thư mục.
   */
  tcSheet: string | string[] | Record<string, string[]>;
  /**
   * Spec của từng màn (không bắt buộc): { "<màn>": "<file>" | ["<file>", "<thư mục>/*.md", …], "_chung": [ … ] } — <màn> là khoá của tcSheet,
   * đường dẫn tính từ projects/<dự án>/knowledge/spec/, có thể dùng * (trong 1 thư mục) và ** (mọi thư mục con).
   * 1 màn thường có nhiều spec (screen spec, stories…); "_chung" = spec dùng cho nhiều màn (business entities, message list): AI chỉ tra đúng mục cần.
   * Spec CHỈ bổ sung khi TC thiếu thông tin để test (không thay TC, TC vẫn là căn cứ chính). Khai thì AI chỉ đọc đúng các file đó cho màn đó
   * (giới hạn context), không đoán theo tên file; `login-check` kiểm file có thật và có đúng màn không (dấu hiệu). Không khai / không có spec → luồng như cũ.
   */
  spec?: Record<string, string | string[]>;
  /** Dòng đầu tiên có TC (các dòng trên là tiêu đề bảng) */
  tcFirstRow: number;
  /** CÁCH CŨ (chỉ khi khai columnMap.result): ô tiêu đề của cột kết quả auto trong bản copy — ghi người / ngày test, vd "N4". Cách hiện hành (ghi vào Round) không cần: ngày chạy ghi ở ô 試験者 / 試験日 của Round */
  resultHeaderCell?: string;
  /** CÁCH CŨ (chỉ khi khai columnMap.result): ô tiêu đề của cột Auto Note trong bản copy, vd "Q3" */
  autoNoteHeaderCell?: string;
  /** true = dự án mẫu: fill-result nhắc đừng commit file TC sau khi ghi. Không khai = dự án thật */
  sample?: boolean;
  /** Che dữ liệu nhạy cảm trên ảnh bằng chứng (common/utils/mask-evidence.ts). Không khai = không che */
  maskEvidence?: { selectors?: string[]; patterns?: ('email' | 'phone')[] };
  /** Số luồng chạy song song. Môi trường QA có WAF / giới hạn truy cập → 1 (rules/tc-to-test.md §9). Không khai → 2 */
  workers?: number;
  /** Ghi đè mặc định chung RUN_DEFAULTS cho riêng dự án này — chỉ khai khi dự án cần khác (ô không khai / null = theo mặc định chung) */
  defaults?: RunDefaults;
  /** Mục tiêu % TC auto (TC AUTO / tổng TC) hiện trên bảng tổng hợp của report. Không khai → 70 */
  autoTarget?: number;
  /** Smoke / Regression: sprint hiện tại và tên tab của từng bộ trên Google Sheet */
  checklist?: { sprint?: number; tabs?: Partial<Record<'smoke' | 'regression', string>> };
  /** Cột trong file TC → thông tin: id, category, subCategory, objective, testData, preCondition, steps, expected, remark; priority / autoManual / reason = cột tag Priority / Auto-Manual / Reason đã có sẵn trong file TC (tuỳ chọn, rules/auto-tc-selection.md mục 2b); result / autoNote / linkBugs = CÁCH CŨ (bản copy trong results/): cột ghi kết quả auto / lý do không Passed / mã bug — không khai thì ghi vào Round của file TC (kết quả ở cột đầu Round, Link Bugs của Round, Auto Note ở cột Note sau Round cuối) */
  columnMap: Record<string, string>;
  /**
   * Dấu hiệu chỉ có khi đã đăng nhập, trên trang loginPath (vd. { "role": "button", "name": "ログアウト" }).
   * Có → kiểm tra đăng nhập đi tiếp ngay khi thấy. Không khai báo → chờ cố định vài giây xem có bị chuyển sang trang đăng nhập.
   */
  loggedInSign?: { role: string; name: string };
  /**
   * Nhiều account (vd. admin + user thường) — không khai thì dùng env.user / env.password.
   * Mỗi account = tên biến trong projects/<dự án>/.env. Chọn account khi chạy: menu `npm test`, hoặc ROLE=user npm test …
   */
  accounts?: Record<string, { user: string; password: string }>;
  /** Site có lớp mật khẩu ngoài (Basic Auth): tên biến trong .env, vd. { "user": "BASIC_USER", "password": "BASIC_PASSWORD" } */
  basicAuth?: { user: string; password: string };
  /** Host API backend cho kiểm lỗi API (common/utils/api-guard.ts), vd. "https://api.site/v1". Không khai → đọc API_BASE_URL trong .env */
  apiBaseURL?: string;
  /**
   * Nhiều môi trường (giống TEST_ENV của ATP Auto Kit): { "<môi trường>": { "baseURL": "…", "apiBaseURL": "…", … } }, vd. qa + stg.
   * Mỗi khối ghi đè khối cùng tên ở trên (columnMap ghép theo từng cột) — chỉ ghi phần khác nhau giữa các môi trường.
   * Chọn khi chạy: TEST_ENV=stg npm test … (menu npm test hỏi khi có ≥ 2 môi trường); không chọn → môi trường đầu tiên.
   * Tài khoản riêng: projects/<dự án>/.env.<môi trường> (đè lên .env). Không khai → dự án 1 môi trường như cũ.
   */
  environments?: Record<string, EnvOverride>;
  /** Backlog để log bug (plan bước 4): địa chỉ space + mã project, vd. { "url": "https://<space>.backlogtool.com", "projectKey": "ABC" } */
  backlog?: {
    url: string;
    projectKey: string;
    /** Tên loại issue khi log bug (đúng chữ trong dropdown Issue Type của project). Không khai → "Bug" */
    issueType?: string;
    /** Verify bug (npm run verify-bug) — tên trạng thái đúng chữ trong dropdown Status của project: dev đã fix, chờ tester verify / verify PASS / verify FAIL (mở lại) */
    statusReadyToVerify?: string;
    statusVerified?: string;
    statusReopen?: string;
  };
};

/** Công cụ tự đăng nhập được (canvas / form) — manual thì tester đăng nhập tay */
/**
 * Ghi kết quả auto vào ROUND của file TC (họp 15/10, mặc định): không khai columnMap.result. Khai columnMap.result (+ autoNote, linkBugs, resultHeaderCell…) = cách cũ:
 * ghi vào bản copy trong results/. Round: common/tc/rounds.ts.
 */
export const usesRounds = (project: Pick<ProjectConfig, 'columnMap'>) => !project.columnMap.result;

export const isAutoLogin = (project: Pick<ProjectConfig, 'loginMode'>) => project.loginMode === 'canvas' || project.loginMode === 'form';

/** Phần được khác nhau giữa các môi trường (config.json → environments.<môi trường>) */
export type EnvOverride = Partial<Pick<ProjectConfig,
  'baseURL' | 'apiBaseURL' | 'loginPath' | 'loggedInSign' | 'workers' | 'columnMap' | 'resultHeaderCell'>>;

/**
 * Các vai trò (accounts) đã điền tài khoản trong .env. Khung chuẩn của mọi dự án khai sẵn admin + user; dự án không dùng vai trò nào thì
 * tester để trống biến → vai trò đó bị bỏ qua (không hiện trong menu, không bị đòi tài khoản).
 */
export function usedRoles(project: ProjectConfig): string[] {
  return Object.entries(project.accounts ?? {}).filter(([, a]) => process.env[a.user]).map(([r]) => r);
}

/** Account đang chạy: ROLE (menu / biến môi trường), không có thì vai trò đầu tiên đã điền tài khoản. '' = dự án không khai accounts (dùng env.user / env.password). */
export function currentRole(project: ProjectConfig): string {
  const declared = Object.keys(project.accounts ?? {});
  if (!declared.length) return '';
  const used = usedRoles(project);
  const role = process.env.ROLE || used[0] || declared[0];
  if (!declared.includes(role)) throw new Error(`ROLE=${role} không có trong accounts của projects/${process.env.PROJECT}/config.json (có: ${declared.join(', ')})`);
  if (!used.includes(role) && used.length) throw new Error(`ROLE=${role} chưa điền tài khoản trong projects/${process.env.PROJECT}/.env (đã điền: ${used.join(', ')})`);
  return role;
}

/** Tên biến .env chứa tài khoản của account đang chạy */
export function currentAccount(project: ProjectConfig): { user: string; password: string } {
  const role = currentRole(project);
  return role ? project.accounts![role] : { user: project.env.user, password: project.env.password };
}

/**
 * Đọc file .env vào process.env, KHÔNG ghi đè biến đã có. Khác process.loadEnvFile: giá trị không đặt trong nháy được giữ NGUYÊN VĂN,
 * kể cả ký tự `#` (loadEnvFile coi `#` là chú thích → cắt mất phần sau của mật khẩu như `ab!@#cd`; 13/10: Basic Auth bị 401 vì vậy).
 * Chú thích chỉ là dòng bắt đầu bằng `#`. Giá trị trong nháy "…" / '…' được bỏ nháy.
 * override: ghi đè biến đã có (trừ biến để trống) — dùng cho .env.<môi trường>, vì menu npm test đọc .env (môi trường mặc định) trước khi chọn môi trường.
 */
export function loadEnv(file: string, override = false) {
  for (const line of fs.readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trimStart().startsWith('#')) continue;
    let v = m[2];
    if (v.length >= 2 && /^["'`]/.test(v) && v.endsWith(v[0])) v = v.slice(1, -1);
    // .env.<môi trường>: biến để trống = dùng giá trị trong .env (không đè thành trống)
    if (override ? v !== '' : !(m[1] in process.env)) process.env[m[1]] = v;
  }
}

/** PROJECT đã được đặt từ ngoài (vd. `PROJECT=x npm run …`) trước khi đọc .env gốc → tester đã chủ động chọn dự án */
const projectFromShell = !!process.env.PROJECT;

// .env gốc: chỉ PROJECT (dự án mặc định). Tài khoản + file TC: projects/<dự án>/.env — nạp trong loadProjectConfig.
// Biến đã có (vd. PROJECT chọn từ menu / tham số) không bị ghi đè.
if (fs.existsSync(path.join(__dirname, '.env'))) loadEnv(path.join(__dirname, '.env'));

/** Thư mục riêng của dự án: projects/<dự án>/ — config, TC .md, kho element, kế hoạch, script, report… */
export function projectDir(project = process.env.PROJECT): string {
  if (!project) {
    const names = listProjects();
    throw new Error(`Chưa chọn dự án. Gõ kèm tên dự án sau tên lệnh (vd. npm run login-check ${names[0] ?? 'my-project'}) hoặc đặt PROJECT=<tên dự án> trong .env.${names.length ? ` Dự án có sẵn: ${names.join(', ')}.` : ''}`);
  }
  return path.join(__dirname, 'projects', project);
}

/**
 * Môi trường đang chạy: biến TEST_ENV (vd. TEST_ENV=stg npm test …), không có thì đoán từ baseURL (.qa. / stg / .dev.).
 * Dự án có `environments` → loadProjectConfig đã đặt sẵn TEST_ENV = môi trường đang chạy.
 * Dùng để chọn data theo môi trường trong testdata (rules/test-data.md).
 */
export function envName(baseURL: string): string {
  if (process.env.TEST_ENV) return process.env.TEST_ENV.toLowerCase();
  const u = baseURL.toLowerCase();
  if (u.includes('stg') || u.includes('staging')) return 'stg';
  if (u.includes('.dev.') || u.includes('-dev')) return 'dev';
  if (u.includes('.qa.') || u.includes('-qa')) return 'qa';
  return 'unknown';
}

/** Khoá trong config.json → spec cho spec dùng chung nhiều màn (business entities, message list…) */
export const SHARED_SPEC_KEY = '_chung';

/** Mẫu đường dẫn (* trong 1 thư mục, ** mọi thư mục con) → regex so với đường dẫn tương đối dạng a/b/c.md */
export function specPatternRe(pattern: string): RegExp {
  const re = pattern.replace(/^\.?\/+/, '').split(/(\*\*\/?|\*)/).map(p => (p === '**/' ? '(?:.*/)?' : p === '**' ? '.*' : p === '*' ? '[^/]*' : p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join('');
  return new RegExp(`^${re}$`);
}

/** Mẫu spec khai cho 1 khoá (màn hoặc "_chung"), luôn trả danh sách */
export const specPatternsOf = (project: Pick<ProjectConfig, 'spec'>, key: string): string[] => {
  const v = project.spec?.[key];
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
};

/** File spec khớp các mẫu (đường dẫn tuyệt đối, sắp theo tên, không trùng); mẫu không khớp file nào thì không có trong kết quả (login-check báo) */
export function specFilesFor(patterns: string[], dir = path.join(projectDir(), 'knowledge', 'spec')): string[] {
  if (!patterns.length || !fs.existsSync(dir)) return [];
  const all = (fs.readdirSync(dir, { recursive: true }) as string[]).map(f => f.split(path.sep).join('/')).filter(f => fs.statSync(path.join(dir, f)).isFile());
  const res = patterns.map(specPatternRe);
  return [...new Set(all.filter(f => res.some(r => r.test(f))))].sort().map(f => path.join(dir, f));
}

/** File spec của màn `screen` (khai ở config.json `spec`) — đường dẫn tuyệt đối; màn chưa khai → [] */
export const specFilesOf = (project: ProjectConfig, screen: string): string[] => specFilesFor(specPatternsOf(project, screen));

/** Môi trường đã khai của dự án (environments có baseURL), theo thứ tự trong config.json — đầu tiên = mặc định. [] = dự án 1 môi trường */
export function projectEnvs(config: Pick<ProjectConfig, 'environments'>): string[] {
  return Object.entries(config.environments ?? {}).filter(([, o]) => o?.baseURL).map(([k]) => k);
}

/** Môi trường đang chạy để hiện cho tester, vd. " · STG". '' = dự án 1 môi trường */
export function runEnvLabel(config: Pick<ProjectConfig, 'environments'>): string {
  return projectEnvs(config).length ? ` · ${(process.env.TEST_ENV ?? '').toUpperCase()}` : '';
}

/**
 * Dự án nhiều môi trường: đặt TEST_ENV theo môi trường của lượt chạy / file bug (`label`: "stg", "STG", "Staging"…) TRƯỚC khi loadProjectConfig,
 * để bước sau (fill-result, bug, verify-bug) ghi đúng môi trường của lượt chạy (ô 試験者 / 試験日 của Round) — không phải môi trường mặc định.
 * Dự án 1 môi trường / label trống → không làm gì. TEST_ENV đã chọn khác môi trường của lượt chạy → lỗi (không ghi kết quả STG vào cột QA).
 */
export function useRunEnv(label: string | undefined, source: string) {
  const raw = JSON.parse(fs.readFileSync(path.join(projectDir(), 'config.json'), 'utf-8'));
  const envs = projectEnvs(raw);
  if (!envs.length || !label) return;
  // Tên trong file bug (bug/bug-report.md: QA · Staging · Production) → tên môi trường thường đặt trong config.json
  const want = ({ staging: 'stg', production: 'prod' } as Record<string, string>)[label.toLowerCase()] ?? label.toLowerCase();
  const env = envs.find(e => e.toLowerCase() === want);
  if (!env) throw new Error(`${source} ghi môi trường "${label}" — không có trong environments của projects/${process.env.PROJECT}/config.json (có: ${envs.join(', ')})`);
  if (process.env.TEST_ENV && !process.env.TEST_ENV_DEFAULT && process.env.TEST_ENV.toLowerCase() !== env.toLowerCase())
    throw new Error(`TEST_ENV=${process.env.TEST_ENV} nhưng ${source} là môi trường ${env.toUpperCase()} → bỏ TEST_ENV (công cụ tự theo môi trường của ${source})`);
  process.env.TEST_ENV = env;
  delete process.env.TEST_ENV_DEFAULT;
}

/** Danh sách dự án = thư mục trong projects/ có config.json */
export function listProjects(): string[] {
  const root = path.join(__dirname, 'projects');
  return fs.readdirSync(root).filter(p => fs.existsSync(path.join(root, p, 'config.json')));
}

export type RunDefaults = { headed?: boolean | null; slowmo?: number | null; writeFile?: boolean | null; writeSheet?: boolean | null };

/**
 * Mặc định CHUNG cho mọi dự án khi chạy test (20/10 — giảm số lần hỏi tester = giảm token). null = hỏi mỗi lượt.
 * - headed / slowmo: luôn hỏi hiện trình duyệt hay ngầm, tốc độ (tester muốn xem AI thao tác) — trừ khi đặt HEADED / SLOWMO khi chạy
 * - writeFile: chạy xong tự ghi kết quả vào file của đúng bộ (Full → file TC, Smoke / Regression → file checklist)
 * - writeSheet: luôn hỏi có ghi Google Sheet không (ghi lên Sheet khó hoàn tác, tốn token) — có ghi thì vẫn xác nhận kế hoạch trước
 * Dự án cần khác → config.json → defaults (chỉ các ô muốn khác).
 */
export const RUN_DEFAULTS: Required<RunDefaults> = { headed: null, slowmo: null, writeFile: true, writeSheet: null };

/** Mặc định chạy test của dự án = RUN_DEFAULTS, ghi đè bởi config.json → defaults (ô có giá trị khác undefined) */
export function runDefaults(project: Pick<ProjectConfig, 'defaults'>): Required<RunDefaults> {
  const own = Object.fromEntries(Object.entries(project.defaults ?? {}).filter(([, v]) => v !== undefined));
  return { ...RUN_DEFAULTS, ...own } as Required<RunDefaults>;
}

export function loadProjectConfig(): ProjectConfig {
  const project = process.env.PROJECT;
  const file = path.join(projectDir(project), 'config.json');
  const envFile = path.join(projectDir(project), '.env');
  if (fs.existsSync(envFile)) loadEnv(envFile);
  if (!fs.existsSync(file)) throw new Error(`Không có file config: projects/${project}/config.json`);
  let config: ProjectConfig = JSON.parse(fs.readFileSync(file, 'utf-8'));
  // Khung chuẩn khai sẵn qa + stg với baseURL trống: môi trường chưa điền baseURL = không dùng
  for (const [k, o] of Object.entries(config.environments ?? {})) if (!o?.baseURL) delete config.environments![k];
  const envs = projectEnvs(config);
  if (!envs.length) delete config.environments;
  else {
    // Dự án nhiều môi trường: chọn theo TEST_ENV (không có → môi trường đầu tiên), ghi lại vào TEST_ENV để report / data test / lượt con dùng cùng 1 môi trường
    // TEST_ENV_DEFAULT: môi trường do công cụ tự chọn (tester không chọn) — useRunEnv được đổi sang môi trường của lượt chạy / file bug
    if (!process.env.TEST_ENV) process.env.TEST_ENV_DEFAULT = '1';
    const want = process.env.TEST_ENV || envs[0];
    const env = envs.find(k => k.toLowerCase() === want.toLowerCase());
    if (!env) throw new Error(`TEST_ENV=${want} không có trong environments của projects/${project}/config.json (có: ${envs.join(', ')})`);
    process.env.TEST_ENV = env;
    // Ô để trống trong khối môi trường = dùng giá trị chung ở trên (không đè thành trống)
    const filled = <T extends object>(o: T = {} as T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null)) as T;
    const o = filled(config.environments![env]);
    config = { ...config, ...o, columnMap: { ...config.columnMap, ...filled(o.columnMap ?? {}) } };
    const envFileOfEnv = path.join(projectDir(project), `.env.${env}`);
    if (fs.existsSync(envFileOfEnv)) loadEnv(envFileOfEnv, true);
  }
  if (!config.baseURL) throw new Error(`Chưa điền baseURL${process.env.TEST_ENV && envs.length ? ` (môi trường ${process.env.TEST_ENV})` : ''} trong projects/${project}/config.json`);
  // Khung chuẩn có đủ mọi khối; dự án không dùng khối nào thì để trống → coi như không khai
  if (config.loggedInSign && !(config.loggedInSign.role && config.loggedInSign.name)) delete config.loggedInSign;
  if (config.basicAuth && !(config.basicAuth.user && config.basicAuth.password)) delete config.basicAuth;
  if (config.backlog && !(config.backlog.url && config.backlog.projectKey)) delete config.backlog;
  if (!config.apiBaseURL) delete config.apiBaseURL;
  if (!config.loginUrlPattern) delete config.loginUrlPattern;
  if (!config.loginSubmitName) delete config.loginSubmitName;
  return config;
}

/**
 * Chọn dự án cho các lệnh `npm run …` (save-login, elements, backlog, bug…): tên dự án ghi ở BẤT KỲ vị trí nào trong tham số
 * (npm run elements my-project verify), hoặc suy ra từ đường dẫn file (projects/<dự án>/bugs/….md). Gán vào PROJECT, trả về
 * tham số còn lại (đã bỏ tên dự án). Không ghi gì → PROJECT trong .env gốc (dự án mặc định) — dùng announceProject để báo rõ điều đó.
 * Ghi 2 dự án khác nhau (tên + đường dẫn file của dự án khác) → lỗi, không đoán.
 */
export function pickProject(args: string[]): { args: string[]; explicit: boolean } {
  const exists = (n: string) => fs.existsSync(path.join(__dirname, 'projects', n, 'config.json'));
  const found = new Set<string>();
  const rest: string[] = [];
  for (const a of args) {
    if (!a.startsWith('-') && exists(a)) { found.add(a); continue; }
    const fromPath = a.match(/(?:^|[\\/])projects[\\/]([^\\/]+)[\\/]/)?.[1];
    if (fromPath && exists(fromPath)) found.add(fromPath);
    rest.push(a);
  }
  if (found.size > 1) throw new Error(`Ghi nhiều dự án cùng lúc (${[...found].join(', ')}) — mỗi lệnh chỉ làm 1 dự án`);
  if (found.size) process.env.PROJECT = [...found][0];
  return { args: rest, explicit: found.size > 0 || projectFromShell };
}

/**
 * In dòng đầu của lệnh: "Dự án: <tên> (<URL>)". Dự án chỉ là mặc định từ .env gốc (không ghi tên trong lệnh) mà repo có nhiều dự án →
 * thêm cảnh báo, để chạy nhầm dự án (13/10: lệnh đăng nhập của 1 dự án chạy sang dự án mặc định) lộ ra ngay, trước khi mở trình duyệt.
 */
export function announceProject(project: ProjectConfig, explicit: boolean) {
  const warn = !explicit && listProjects().length > 1 ? `\n⚠️  Không ghi tên dự án trong lệnh → đang dùng dự án mặc định (PROJECT trong .env gốc). Sai dự án thì dừng và chạy lại kèm tên dự án (có: ${listProjects().join(', ')})` : '';
  console.log(`Dự án: ${process.env.PROJECT} (${project.baseURL})${warn}`);
}

/** Basic Auth (lớp mật khẩu ngoài của site) cho Playwright — chỉ khi config.json có basicAuth và .env đã điền (cả 2 biến trống = không dùng; chỉ điền 1 biến = lỗi) */
export function httpCredentials(project: ProjectConfig): { username: string; password: string } | undefined {
  if (!project.basicAuth) return undefined;
  const username = process.env[project.basicAuth.user];
  const password = process.env[project.basicAuth.password];
  if (!username && !password) return undefined; // khung chuẩn khai sẵn basicAuth; cả hai biến trống = site không có Basic Auth
  if (!username || !password) throw new Error(`Thiếu ${project.basicAuth.user} / ${project.basicAuth.password} trong projects/${process.env.PROJECT}/.env`);
  return { username, password };
}

/** Sheet TC của dự án theo màn: [{ screen, sheet }] — tcSheet dạng cũ (không nhóm) → screen = '' */
export function tcSheets(project: ProjectConfig): { screen: string; sheet: string }[] {
  const t = project.tcSheet;
  if (typeof t === 'string') return [{ screen: '', sheet: t }];
  if (Array.isArray(t)) return t.map(sheet => ({ screen: '', sheet }));
  return Object.entries(t).flatMap(([screen, sheets]) => sheets.map(sheet => ({ screen, sheet })));
}

/** Màn (thư mục con) của 1 sheet TC; sheet không khai trong tcSheet → '' */
export function screenOfSheet(sheet: string, project = loadProjectConfig()): string {
  return tcSheets(project).find(s => s.sheet === sheet)?.screen ?? '';
}

/** File TC .md của 1 sheet: projects/<dự án>/testcases/<màn>/<sheet>.md */
export function tcMdPath(sheet: string, project = loadProjectConfig()): string {
  return path.join(projectDir(), 'testcases', screenOfSheet(sheet, project), `${sheet.replace(/[\\/:*?"<>|]/g, '_')}.md`);
}

/** File data test của 1 page: projects/<dự án>/testdata/<màn>/<page>.json (tìm trong mọi thư mục màn; dạng cũ testdata/<page>.json vẫn đọc được) */
export function testDataPath(page: string): string {
  const dir = path.join(projectDir(), 'testdata');
  const flat = path.join(dir, `${page}.json`);
  if (fs.existsSync(flat)) return flat;
  const found = fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(dir, e.name, `${page}.json`)).filter(f => fs.existsSync(f))
    : [];
  if (found.length > 1) throw new Error(`Data test "${page}" có ở nhiều màn: ${found.map(f => path.relative(dir, f)).join(', ')} — đổi tên file cho khác nhau`);
  return found[0] ?? flat;
}
