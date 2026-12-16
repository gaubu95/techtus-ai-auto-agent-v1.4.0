import fs from 'fs';
import path from 'path';
import { test } from '@playwright/test';
import { envName, loadProjectConfig, projectDir, testDataPath } from '../../project-config';

/**
 * Data test của 1 TC: projects/<dự án>/testdata/<màn>/<file>.json → mục <mã TC> (hoặc "shared" cho data dùng chung).
 * Tester sửa data trong file .json, không sửa code test. Quy tắc: rules/test-data.md
 *
 * Ký hiệu trong giá trị (thay lúc gọi, mỗi lần gọi 1 mốc thời gian):
 *   {stamp}         ngày-giờ chạy MMDD-HHmmss   vd 1008-153012
 *   {stampCompact}  ngày-giờ chạy MMDDHHmmss    vd 1008153012
 *   {uniq}          4 ký tự a-z0-9 ngẫu nhiên, mỗi lần gọi 1 giá trị   vd k3x9 — thêm SAU {stamp} khi chạy song song / chạy lặp trong cùng 1 giây
 *   {<khoá>}        giá trị khoá khác trong cùng mục, vd "newName": "{oldName}-new"
 *   {padTo:<n>:<ký tự>}  (đặt cuối giá trị) nối thêm <ký tự> cho đủ <n> ký tự, vd "{head}{padTo:100:a}"
 * Giá trị theo môi trường: { "qa": "…", "stg": "<NOT-SET>" } — lấy theo môi trường đang chạy (envName).
 * Khoá đặc biệt (không trả về):
 *   "_maxLength": { "<khoá>": n }  giới hạn độ dài — ở đầu file (mọi mục) hoặc trong 1 mục (ghi đè). Vượt → báo lỗi, không cắt.
 *   "_proposed": "<ghi chú>"      data AI đề xuất, tester chưa duyệt → vẫn chạy, report ghi chú "Data đề xuất, chưa duyệt".
 *   "_…" khác                      ghi chú cho người đọc.
 */
const NOT_SET = '<NOT-SET>';

export function testData(file: string, key: string): Record<string, string> {
  const src = testDataPath(file);
  const rel = path.relative(projectDir(), src);
  const where = `${rel} "${key}"`;
  const all = JSON.parse(fs.readFileSync(src, 'utf-8')) as Record<string, unknown>;
  const entry = all[key] as Record<string, unknown> | undefined;
  if (!entry || typeof entry !== 'object') throw new Error(`No data for "${key}" in ${rel}`);

  const env = envName(loadProjectConfig().baseURL);
  const pick = (k: string, v: unknown): string => {
    if (typeof v === 'string' || typeof v === 'number') return String(v);
    const byEnv = v as Record<string, unknown>;
    if (!(env in byEnv)) throw new Error(`${where}.${k}: no value set for environment "${env}" (available: ${Object.keys(byEnv).join(', ')})`);
    if (byEnv[env] === NOT_SET) throw new Error(`${where}.${k}: environment "${env}" has no data yet (${NOT_SET}). Ask the tester for the real value, do not reuse another environment's`);
    return String(byEnv[env]);
  };

  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const md = `${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const hms = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  // {uniq} chỉ là hậu tố phụ: {stamp} giữ nguyên (lưới an toàn sweep.ts nhận tên theo ngày-giờ), nên viết "…-{stamp}-{uniq}"
  const uniq = Array.from({ length: 4 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
  const fixed: Record<string, string> = { stamp: `${md}-${hms}`, stampCompact: `${md}${hms}`, uniq };

  const raw = Object.fromEntries(Object.entries(entry).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, pick(k, v)]));
  const out: Record<string, string> = {};
  const resolve = (k: string, seen: string[] = []): string => {
    if (k in out) return out[k];
    if (seen.includes(k)) throw new Error(`${where}: circular key reference ${[...seen, k].join(' → ')}`);
    let v = raw[k].replace(/\{(\w+)\}/g, (m, name: string) =>
      name in fixed ? fixed[name] : name in raw ? resolve(name, [...seen, k]) : m,
    );
    const padTo = v.match(/\{padTo:(\d+):(.)\}$/);
    if (padTo) {
      v = v.slice(0, padTo.index);
      v += padTo[2].repeat(Math.max(0, Number(padTo[1]) - [...v].length));
    }
    if (/\{\w+\}/.test(v)) throw new Error(`${where}.${k}: unknown placeholder in "${raw[k]}"`);
    return (out[k] = v);
  };
  Object.keys(raw).forEach(k => resolve(k));

  // Giới hạn độ dài: báo lỗi, không cắt (cắt mất ngày-giờ → tên trùng giữa các lượt, lưới an toàn không nhận ra để dọn)
  const maxLength = { ...((all._maxLength as Record<string, number>) ?? {}), ...((entry._maxLength as Record<string, number>) ?? {}) };
  for (const [k, max] of Object.entries(maxLength)) {
    const len = k in out ? [...out[k]].length : 0;
    if (len > max) throw new Error(`${where}.${k}: ${len} characters, over the limit of ${max}. Shorten the value in the data file (the date-time part counts too)`);
  }

  if (entry._proposed) {
    try {
      test.info().annotations.push({ type: 'note', description: `Data đề xuất, chưa duyệt: ${rel} "${key}" — ${entry._proposed}` });
    } catch {
      // gọi ngoài TC (vd. lưới an toàn) → không có report để ghi
    }
  }
  return out;
}
