// Đo token AI của 1 phiên Claude Code, chia theo từng skill (master plan 6.3 — lần đầu vs các lần sau):
//   npm run tokens                 → danh sách phiên gần nhất (mã phiên, giờ bắt đầu, câu hỏi đầu)
//   npm run tokens <mã phiên>      → bảng token theo bước của phiên đó (mã = 8 ký tự đầu là đủ; latest = phiên gần nhất)
//   npm run tokens <mã phiên> -- --out <file.md>   → ghi thêm bảng ra file
// Nguồn: lịch sử phiên Claude Code tự lưu trên máy (~/.claude/projects/<thư mục>/<mã phiên>.jsonl), mỗi lần gọi AI có số token.
// Bước = đoạn từ lúc gọi 1 skill (lệnh /<skill>, câu "chạy <skill> …", hoặc AI gọi công cụ Skill) tới lúc gọi skill kế tiếp. Trao đổi trước skill đầu tiên = "(trước skill)".
// Chạy test (Playwright) không gọi AI → 0 token; token chỉ tính khi AI đọc / viết / trả lời.
import fs from 'fs';
import os from 'os';
import path from 'path';

type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
type Step = { name: string; start: string; end: string; calls: number; subCalls?: number; output: number; input: number; cacheRead: number };

const root = path.join(os.homedir(), '.claude', 'projects');
const skillDir = path.join(__dirname, '..', '.claude', 'skills');
const SKILLS = fs.existsSync(skillDir) ? fs.readdirSync(skillDir) : [];
const sessions = () =>
  fs.existsSync(root)
    ? fs.readdirSync(root).flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.jsonl')).map(f => path.join(root, d, f)))
    : [];
const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const minutes = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);

function lines(file: string): Record<string, unknown>[] {
  return fs.readFileSync(file, 'utf-8').split('\n').flatMap(l => {
    try {
      return l ? [JSON.parse(l)] : [];
    } catch {
      return [];
    }
  });
}

/** Tên skill nếu dòng này là lúc gọi skill: lệnh /<skill> của tester, hoặc AI gọi công cụ Skill */
function skillOf(d: Record<string, unknown>): string | undefined {
  const m = d.message as { content?: unknown } | undefined;
  const c = m?.content;
  const text = typeof c === 'string' ? c : JSON.stringify(c ?? '');
  if (d.type === 'user') {
    const cmd = text.match(/<command-name>\/?([\w:-]+)<\/command-name>/)?.[1];
    if (cmd) return cmd;
    // Tester gõ thường: "/build-script …" hoặc "chạy build-script …" (chỉ tên skill có trong .claude/skills/)
    const plain = typeof c === 'string' ? c : Array.isArray(c) ? (c as { type?: string; text?: string }[]).filter(x => x.type === 'text').map(x => x.text).join(' ') : '';
    const m2 = plain.match(/^\s*(?:\/|chạy\s+)([\w-]+)/i);
    return m2 && SKILLS.includes(m2[1]) ? m2[1] : undefined;
  }
  if (d.type === 'assistant' && Array.isArray(c))
    for (const x of c as { type?: string; name?: string; input?: { skill?: string } }[]) if (x.type === 'tool_use' && x.name === 'Skill' && x.input?.skill) return x.input.skill;
  return undefined;
}

function firstPrompt(rows: Record<string, unknown>[]): string {
  for (const d of rows) {
    if (d.type !== 'user') continue;
    const c = (d.message as { content?: unknown } | undefined)?.content;
    const t = typeof c === 'string' ? c : Array.isArray(c) ? (c as { type?: string; text?: string }[]).filter(x => x.type === 'text').map(x => x.text).join(' ') : '';
    if (t && !t.startsWith('<')) return t.replace(/\s+/g, ' ').slice(0, 60);
  }
  return '';
}

function list() {
  const rows = sessions()
    .map(f => ({ f, at: fs.statSync(f).mtime }))
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 15)
    .map(({ f }) => {
      const r = lines(f);
      const ts = r.find(d => d.timestamp)?.timestamp as string | undefined;
      return `| ${path.basename(f, '.jsonl').slice(0, 8)} | ${ts ? `${new Date(ts).toLocaleDateString('vi-VN')} ${hhmm(ts)}` : '-'} | ${firstPrompt(r)} |`;
    });
  console.log(['| Mã phiên | Bắt đầu | Câu hỏi đầu |', '|---|---|---|', ...rows].join('\n'));
  console.log('\nXem token theo bước: npm run tokens <mã phiên>');
}

function report(id: string, out?: string) {
  // "latest" = phiên vừa ghi gần nhất (thường là phiên đang chạy /uat)
  const file = id === 'latest' ? sessions().sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs)[0] : sessions().find(f => path.basename(f).startsWith(id));
  if (!file) throw new Error(`Không thấy phiên ${id} trong ${root} → npm run tokens để xem danh sách`);
  const seen = new Set<string>();
  const steps: Step[] = [];
  let cur: Step | undefined;
  for (const d of lines(file)) {
    const ts = d.timestamp as string | undefined;
    const skill = skillOf(d);
    if (skill && ts) {
      cur = { name: `/${skill}`, start: ts, end: ts, calls: 0, output: 0, input: 0, cacheRead: 0 };
      steps.push(cur);
    }
    const m = d.message as { id?: string; usage?: Usage } | undefined;
    if (!m?.usage || !m.id || seen.has(m.id) || !ts) continue;
    seen.add(m.id);
    if (!cur) {
      cur = { name: '(trước skill)', start: ts, end: ts, calls: 0, output: 0, input: 0, cacheRead: 0 };
      steps.push(cur);
    }
    const u = m.usage;
    cur.calls++;
    cur.output += u.output_tokens ?? 0;
    cur.input += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
    cur.cacheRead += u.cache_read_input_tokens ?? 0;
    cur.end = ts;
  }
  // Agent con (skill chạy `context: fork`, Agent tool) ghi lịch sử riêng ở <mã phiên>/subagents/*.jsonl → cộng vào bước đang chạy lúc đó
  const subDir = path.join(path.dirname(file), path.basename(file, '.jsonl'), 'subagents');
  const subFiles = fs.existsSync(subDir) ? fs.readdirSync(subDir).filter(f => f.endsWith('.jsonl')) : [];
  for (const f of subFiles)
    for (const d of lines(path.join(subDir, f))) {
      const ts = d.timestamp as string | undefined;
      const m = d.message as { id?: string; usage?: Usage } | undefined;
      if (!m?.usage || !m.id || seen.has(m.id) || !ts) continue;
      seen.add(m.id);
      const t = new Date(ts).getTime();
      const s = [...steps].reverse().find(x => new Date(x.start).getTime() <= t) ?? steps[0];
      if (!s) continue;
      const u = m.usage;
      s.calls++;
      s.subCalls = (s.subCalls ?? 0) + 1;
      s.output += u.output_tokens ?? 0;
      s.input += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
      s.cacheRead += u.cache_read_input_tokens ?? 0;
      if (t > new Date(s.end).getTime()) s.end = ts;
    }
  const used = steps.filter(s => s.calls);
  const sum = used.reduce((a, s) => ({ calls: a.calls + s.calls, output: a.output + s.output, input: a.input + s.input, cacheRead: a.cacheRead + s.cacheRead }), { calls: 0, output: 0, input: 0, cacheRead: 0 });
  const table = [
    `# Token theo bước — phiên ${path.basename(file, '.jsonl').slice(0, 8)} (${used[0] ? new Date(used[0].start).toLocaleDateString('vi-VN') : '-'})`,
    '',
    '| Bước | Giờ | Phút | Lần gọi AI | Output (AI viết) | Input mới | Đọc lại bộ nhớ đệm |',
    '|---|---|---|---|---|---|---|',
    ...used.map(s => `| ${s.name} | ${hhmm(s.start)}–${new Date(s.end).toDateString() === new Date(s.start).toDateString() ? '' : `${new Date(s.end).toLocaleDateString('vi-VN')} `}${hhmm(s.end)} | ${minutes(s.start, s.end)} | ${s.calls}${s.subCalls ? ` (agent con ${s.subCalls})` : ''} | ${fmt(s.output)} | ${fmt(s.input)} | ${fmt(s.cacheRead)} |`),
    `| **Tổng** | | | ${sum.calls} | ${fmt(sum.output)} | ${fmt(sum.input)} | ${fmt(sum.cacheRead)} |`,
    '',
    'Input mới = input + ghi vào bộ nhớ đệm. Đọc lại bộ nhớ đệm rẻ hơn ~10 lần input mới nhưng số lượng lớn — phiên càng dài, mỗi lần gọi AI đọc lại càng nhiều. Đã gồm agent con (skill chạy riêng). Chạy test không gọi AI → không tính; phiên nền ghi Google Sheet (`claude -p`) là phiên riêng, xem bằng npm run tokens.',
  ].join('\n');
  console.log(table);
  if (out) {
    fs.appendFileSync(out, `\n${table}\n`);
    console.log(`\nĐã ghi thêm vào ${out}`);
  }
}

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const out = outIdx >= 0 ? args[outIdx + 1] : undefined;
const id = args.find((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
try {
  if (id) report(id, out);
  else list();
} catch (e) {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
}
