// Backlog giả (trial khi tester không được tạo bug thật — plan 4.3 / 5.2): 1 file JSON trên máy thay cho Backlog.
//   npm run bug <dự án> <file bug> -- --mock      → cấp mã giả <projectKey>MOCK-<n>, trạng thái Open (không mở Chrome)
//   npm run verify-bug dev-fixed <dự án> <mã>     → giả lập dev: chuyển sang backlog.statusReadyToVerify, giao lại tester
//   npm run verify-bug plan / comment …           → mã có "MOCK" đọc / ghi file này, KHÔNG BAO GIỜ mở Backlog thật
// File: projects/<dự án>/bugs/backlog-mock.json (dữ liệu) + backlog-mock.md (bản dễ đọc, tự sinh) — không commit.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { projectDir } from '../../project-config';

export type MockChange = { at: string; who: string; from: string; to: string; assignee: string; comment?: string; attachments?: string[] };
export type MockIssue = { key: string; tc: string; title: string; bugFile?: string; status: string; assignee: string; history: MockChange[] };
type MockStore = { note: string; issues: Record<string, MockIssue> };

export const isMockKey = (key: string) => /MOCK-\d+$/.test(key);
export const mockFile = () => path.join(projectDir(), 'bugs', 'backlog-mock.json');
/** Tên tester (git user.name) — người được giao lại khi dev giả lập báo fix xong */
export const testerName = () => spawnSync('git', ['config', 'user.name'], { encoding: 'utf-8' }).stdout.trim() || 'Tester';

function load(): MockStore {
  if (!fs.existsSync(mockFile())) return { note: 'Backlog GIẢ LẬP (trial) — không phải issue thật', issues: {} };
  return JSON.parse(fs.readFileSync(mockFile(), 'utf-8'));
}
function save(s: MockStore) {
  fs.mkdirSync(path.dirname(mockFile()), { recursive: true });
  fs.writeFileSync(mockFile(), JSON.stringify(s, null, 2));
  fs.writeFileSync(mockFile().replace(/\.json$/, '.md'), toMarkdown(s));
}

const timeOf = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
/** Bản dễ đọc (backlog-mock.md) — tự ghi lại mỗi lần đổi; dữ liệu thật nằm ở .json */
function toMarkdown(s: MockStore): string {
  const out = ['# Backlog GIẢ LẬP (trial — không phải issue thật)', '', 'Tự sinh từ `backlog-mock.json` mỗi lần issue giả thay đổi — không sửa tay file này.', ''];
  for (const i of Object.values(s.issues)) {
    out.push(`## ${i.key} — ${i.title}`, '', `| TC | Trạng thái | Người được giao |`, `|---|---|---|`, `| ${i.tc} | **${i.status}** | ${i.assignee || '(chưa giao)'} |`, '', ...(i.bugFile ? [`Nội dung bug (Description): [${path.basename(i.bugFile)}](${encodeURI(i.bugFile)})`, ''] : []), '### Lịch sử', '');
    for (const h of i.history) {
      out.push(`- **${timeOf(h.at)}** · ${h.who} · Status: ${h.from ? `${h.from} → ` : ''}${h.to}${h.assignee ? ` · Assignee: ${h.assignee}` : ''}`);
      if (h.comment) out.push('', ...h.comment.split('\n').map(l => `    ${l}`), '');
      if (h.attachments?.length) out.push(`    - Ảnh: ${h.attachments.join(', ')}`);
    }
    out.push('');
  }
  return out.join('\n');
}
function get(s: MockStore, key: string): MockIssue {
  const i = s.issues[key];
  if (!i) throw new Error(`${key}: không có trong Backlog giả (${path.relative(process.cwd(), mockFile())})`);
  return i;
}

/** Tạo issue giả, trạng thái Open, chưa giao ai. Trả mã mới */
export function createMockIssue(projectKey: string, tc: string, title: string, bugFile?: string): string {
  const s = load();
  const n = Object.keys(s.issues).filter(k => k.startsWith(`${projectKey}MOCK-`)).length + 1;
  const key = `${projectKey}MOCK-${n}`;
  const at = new Date().toISOString();
  s.issues[key] = { key, tc, title, ...(bugFile ? { bugFile: path.relative(path.dirname(mockFile()), bugFile) } : {}), status: 'Open', assignee: '', history: [{ at, who: testerName(), from: '', to: 'Open', assignee: '' }] };
  save(s);
  return key;
}

/** Đổi trạng thái (+ người được giao, comment, ảnh) như 1 comment "Change Status" trên Backlog */
export function changeMockIssue(key: string, who: string, to: string, assignee: string, comment?: string, attachments?: string[]): MockIssue {
  const s = load();
  const i = get(s, key);
  i.history.push({ at: new Date().toISOString(), who, from: i.status, to, assignee, ...(comment ? { comment } : {}), ...(attachments?.length ? { attachments } : {}) });
  i.status = to;
  i.assignee = assignee;
  save(s);
  return i;
}

/** Ghi lại bản .md từ .json hiện có (vd. sau khi nâng cấp công cụ) */
export function refreshMockMarkdown() {
  if (fs.existsSync(mockFile())) save(load());
}

/** Cùng dạng dữ liệu với readIssue của Backlog thật: trạng thái + người chuyển sang readyStatus gần nhất */
export function readMockIssue(key: string, readyStatus: string) {
  const i = get(load(), key);
  const changed = [...i.history].reverse().find(h => h.to === readyStatus);
  return { status: i.status, assignee: i.assignee, changedToBy: changed ? { who: changed.who, time: changed.at } : undefined };
}
