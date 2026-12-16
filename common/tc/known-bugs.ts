// "Lỗi đã biết": TC Failed của lượt chạy gần nhất đã có bug chưa, để phân biệt lỗi cũ đang chờ dev với lỗi mới / hồi quy.
// Nguồn là file bug có sẵn (projects/<dự án>/bugs/<màn>/*.md: tc, screen, backlog) và report verify (bugs/<mã TC>/verify/*.md), không có sổ riêng phải giữ.
//   Đã biết    = có file bug đã có mã Backlog, chưa verify xong (chưa có report verify PASS mới nhất)
//   Hồi quy?   = bug đã verify PASS mà TC lại Failed
//   Bug nháp   = có file bug nhưng chưa có mã Backlog
//   Mới        = chưa có file bug nào cho TC này
import fs from 'fs';
import path from 'path';
import { projectDir } from '../../project-config';

export type FailKind = 'known' | 'regression' | 'draft' | 'new';
export type FailClass = { id: string; screen: string; kind: FailKind; backlog?: string };

type Bug = { tc: string; screen?: string; backlog?: string; file: string };

const frontMatter = (text: string): Record<string, string> => {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return Object.fromEntries((m?.[1] ?? '').split('\n').map(l => l.match(/^([a-z_]+):\s*(.*)$/)).filter(Boolean).map(x => [x![1], x![2].trim()]));
};

function listMd(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return (fs.readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith('.md') && !f.includes(`verify${path.sep}`) && !/backlog-mock/.test(f)).map(f => path.join(dir, f));
}

export function readBugs(): Bug[] {
  return listMd(path.join(projectDir(), 'bugs')).flatMap(file => {
    const fm = frontMatter(fs.readFileSync(file, 'utf-8'));
    return fm.tc ? [{ tc: fm.tc, screen: fm.screen, backlog: fm.backlog || undefined, file }] : [];
  });
}

/** Kết quả verify mới nhất của TC (report đặt tên theo ngày giờ): 'PASS' / 'FAIL' / undefined nếu chưa verify */
export function lastVerify(tc: string): 'PASS' | 'FAIL' | undefined {
  const dir = path.join(projectDir(), 'bugs', tc, 'verify');
  if (!fs.existsSync(dir)) return undefined;
  const latest = fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort().pop();
  if (!latest) return undefined;
  return fs.readFileSync(path.join(dir, latest), 'utf-8').match(/^#.*—\s*(PASS|FAIL)\b/m)?.[1] as 'PASS' | 'FAIL' | undefined;
}

/** Phân loại các TC Failed trong report/results.json (lượt chạy gần nhất). Không có lượt chạy → rỗng. */
export function classifyFailures(): { runAt?: string; items: FailClass[] } {
  const file = path.join(projectDir(), 'report', 'results.json');
  if (!fs.existsSync(file)) return { items: [] };
  const run = JSON.parse(fs.readFileSync(file, 'utf-8')) as { runAt: string; rows: { screen: string; id: string; status: string }[] };
  const bugs = readBugs();
  const items = run.rows.filter(r => r.status === 'Failed').map((r): FailClass => {
    const mine = bugs.filter(b => b.tc === r.id && (!b.screen || b.screen === r.screen));
    const logged = mine.filter(b => b.backlog);
    if (!mine.length) return { id: r.id, screen: r.screen, kind: 'new' };
    if (!logged.length) return { id: r.id, screen: r.screen, kind: 'draft' };
    return { id: r.id, screen: r.screen, kind: lastVerify(r.id) === 'PASS' ? 'regression' : 'known', backlog: logged[0].backlog };
  });
  return { runAt: run.runAt, items };
}

const LABEL: Record<FailKind, string> = { known: 'Lỗi đã biết', regression: 'Hồi quy? (bug đã verify PASS mà TC lại Failed)', draft: 'Có file bug nhưng chưa có mã Backlog', new: 'Mới (chưa có bug)' };

/** Các dòng để in; mảng rỗng nếu lượt chạy không có TC Failed */
export function summaryLines(items: FailClass[]): string[] {
  const out: string[] = [];
  for (const kind of ['new', 'regression', 'draft', 'known'] as FailKind[]) {
    const mine = items.filter(i => i.kind === kind);
    if (mine.length) out.push(`  ${LABEL[kind]}: ${mine.map(i => (i.backlog ? `${i.id} (${i.backlog})` : i.id)).join(', ')}`);
  }
  return out;
}
