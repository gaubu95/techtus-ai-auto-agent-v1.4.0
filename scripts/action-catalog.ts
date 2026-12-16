// Sinh danh mục action (hàm dùng chung) từ code — chạy lại khi thư viện đổi (master plan 7.2):
//   npm run action-catalog          → ghi docs/onboarding/02-danh-muc-action.md
//   npm run action-catalog -- --check  → không ghi, báo lỗi nếu file đã ghi không còn khớp code (dùng trước khi commit)
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'onboarding', '02-danh-muc-action.md');

// Hạ tầng (đăng nhập, phiên, nhận diện lỗi môi trường, giảm request): test không gọi trực tiếp → không đưa vào danh mục
const INTERNAL = /^(login|session|env-error|request-saver|precondition|cleanup|highlight-failure)\.ts$/;

type Action = { name: string; kind: string; params: string; returns: string; desc: string; file: string };

function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.ts')).sort().map(f => path.join(dir, f));
}

function collect(file: string): Action[] {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const rel = path.relative(ROOT, file);
  const out: Action[] = [];

  const jsdoc = (n: ts.Node): string => {
    const docs = (n as unknown as { jsDoc?: ts.JSDoc[] }).jsDoc;
    if (!docs?.length) return '';
    const c = docs[docs.length - 1].comment;
    const raw = typeof c === 'string' ? c : (c ?? []).map(p => p.text).join('');
    return raw.split('\n').map(s => s.trim()).filter(Boolean)[0] ?? '';
  };
  const short = (n?: ts.Node) => (n ? n.getText(sf).replace(/\s+/g, ' ') : '');
  const params = (ps: ts.NodeArray<ts.ParameterDeclaration>) =>
    ps.filter(p => !/^(page|context|browser)$/.test(p.name.getText(sf)) || !/Page|BrowserContext|Browser/.test(short(p.type)))
      .map(p => `${p.name.getText(sf)}${p.questionToken || p.initializer ? '?' : ''}: ${short(p.type) || 'any'}`)
      .join(', ');
  const isExported = (n: ts.Node) => !!(ts.canHaveModifiers(n) && ts.getModifiers(n)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));

  for (const st of sf.statements) {
    if (!isExported(st)) continue;
    if (ts.isFunctionDeclaration(st) && st.name) {
      const isAsync = !!ts.getModifiers(st)?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword);
      out.push({ name: st.name.text, kind: isAsync ? 'async' : 'sync', params: params(st.parameters), returns: short(st.type), desc: jsdoc(st), file: rel });
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
          const fn = d.initializer;
          const isAsync = !!ts.getModifiers(fn)?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword);
          out.push({ name: d.name.text, kind: isAsync ? 'async' : 'sync', params: params(fn.parameters), returns: short(fn.type), desc: jsdoc(st), file: rel });
        }
      }
    }
  }
  return out;
}

const esc = (s: string) => s.replace(/\|/g, '\\|');
function table(rows: Action[]): string {
  if (!rows.length) return '_Chưa có action._\n';
  const head = '| Action | Tham số (bỏ `page`) | Làm gì | Ở file |\n|---|---|---|---|\n';
  return head + rows.map(a => `| \`${a.name}\`${a.kind === 'async' ? ' (await)' : ''} | ${a.params ? '`' + esc(a.params) + '`' : '—'} | ${esc(a.desc) || '_(chưa có mô tả trong code)_'} | \`${a.file}\` |`).join('\n') + '\n';
}

function build(): string {
  const common = listFiles(path.join(ROOT, 'common', 'utils')).filter(f => !INTERNAL.test(path.basename(f))).flatMap(collect);
  // Chỉ dự án mẫu ("sample": true): danh mục này được commit, dự án thật để ở máy (tên không được lọt vào repo) và đã có action trong projects/<dự án>/index.md
  const isSample = (p: string) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'projects', p, 'config.json'), 'utf-8')).sample === true; } catch { return false; } };
  const projects = fs.readdirSync(path.join(ROOT, 'projects')).filter(p => fs.existsSync(path.join(ROOT, 'projects', p, '_auto', 'pages')) && isSample(p)).sort();
  let md = `# Danh mục action (tự sinh)

> **Không sửa tay.** File này sinh từ code bằng \`npm run action-catalog\`; code đổi thì chạy lại lệnh (\`-- --check\` để kiểm file còn khớp code không). Mô tả lấy từ dòng đầu của chú thích (\`/** … */\`) trên từng hàm — hàm nào ghi "chưa có mô tả" thì bổ sung chú thích trong code rồi sinh lại.

**Action** = hàm dùng lại được trong script test. Có 2 loại:

- **Dùng chung** (\`common/utils/\`): áp dụng mọi dự án — chờ list, kiểm sort, skip có bằng chứng, đọc data test…
- **Theo màn / dự án** (\`projects/<dự án>/_auto/pages/\`): thao tác của riêng một dự án — tạo / tìm / xoá data, mở popup… Ở đây chỉ liệt kê dự án mẫu; action của dự án bạn xem ở \`projects/<dự án>/index.md\`.

Cách dùng trong script: \`import { <action> } from '<đường dẫn file>'\`, rồi gọi \`await <action>(page, …)\`. Locator (element) **không** nằm ở đây mà ở kho element — xem [04-bao-tri.md](04-bao-tri.md).

## 1. Action dùng chung (mọi dự án)

${table(common)}`;
  let n = 2;
  for (const p of projects) {
    const acts = listFiles(path.join(ROOT, 'projects', p, '_auto', 'pages')).flatMap(collect);
    md += `\n## ${n++}. Action của dự án \`${p}\`\n\n${table(acts)}`;
  }
  return md;
}

const md = build();
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== md) {
    console.error('Danh mục action không còn khớp code → chạy: npm run action-catalog');
    process.exit(1);
  }
  console.log('Danh mục action khớp code.');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, md);
  console.log(`Đã ghi ${path.relative(ROOT, OUT)}`);
}
