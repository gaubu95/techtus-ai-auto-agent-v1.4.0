// Đọc file TC .md (projects/<dự án>/testcases/<màn>/<sheet>.md — nguồn chính cho auto, xuất bằng npm run export-tc).
// Mỗi dòng bảng có mã TC → 1 object, key = tên cột (TC ID, Objective, Priority, Auto/Manual, Reason…).
import fs from 'fs';
import path from 'path';
import { projectDir } from '../../project-config';
import { TC_ID_PATTERN } from './tc-id';

export type TcRow = Record<string, string> & { 'TC ID': string };

/** Lý do phân loại của 1 TC: cột `Reason`; file TC .md làm trước đây ghi cột `Lý do` thì vẫn đọc được */
export const reasonOf = (r: Record<string, string | undefined>) => r['Reason'] ?? r['Lý do'] ?? '';

const cells = (l: string) => l.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map(c => c.trim().replace(/\u0000/g, '|'));

/** Dòng TC của 1 file .md (đúng thứ tự trong file) */
export function readTcMd(file: string): TcRow[] {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf-8').split('\n').filter(l => l.startsWith('|'));
  const head = cells(lines.find(l => l.startsWith('| TC ID')) ?? '');
  return lines
    .filter(l => TC_ID_PATTERN.test(cells(l)[0] ?? ''))
    .map(cells)
    .map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])) as TcRow);
}

/** Mọi file TC .md của dự án đang chạy (kể cả trong thư mục màn): tên sheet (= tên file) → dòng TC */
export function readAllTcMd(): Map<string, TcRow[]> {
  const dir = path.join(projectDir(), 'testcases');
  const out = new Map<string, TcRow[]>();
  if (!fs.existsSync(dir)) return out;
  for (const f of (fs.readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith('.md')).sort()) {
    const rows = readTcMd(path.join(dir, f));
    if (rows.length) out.set(path.basename(f, '.md'), rows);
  }
  return out;
}

/**
 * Ghi 1 ô (cột `column`, vd. "Auto test Result") của dòng TC `id` trong file TC .md; các ô / dòng khác giữ nguyên từng ký tự.
 * Trả false nếu không thấy file / dòng TC / cột (không ghi gì).
 */
export function setTcMdCell(file: string, id: string, column: string, value: string): boolean {
  if (!fs.existsSync(file)) return false;
  const raw = (l: string) => l.replace(/\\\|/g, '\u0000').split('|').slice(1, -1);
  const lines = fs.readFileSync(file, 'utf-8').split('\n');
  const headIdx = lines.findIndex(l => l.startsWith('| TC ID'));
  if (headIdx < 0) return false;
  const col = raw(lines[headIdx]).map(c => c.trim()).indexOf(column);
  const rowIdx = lines.findIndex(l => l.startsWith(`| ${id} `));
  if (col < 0 || rowIdx < 0) return false;
  const parts = raw(lines[rowIdx]);
  if (col >= parts.length) return false;
  parts[col] = ` ${value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')} `;
  lines[rowIdx] = `|${parts.join('|')}|`.replace(/\u0000/g, '\\|');
  fs.writeFileSync(file, lines.join('\n'));
  return true;
}
