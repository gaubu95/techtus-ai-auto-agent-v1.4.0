// Gợi ý TC bị ảnh hưởng khi logic đổi: tester nói "chạy lại TC A, B, C" → trả thêm các TC cùng màn có khả năng liên quan.
// Chỉ ĐỌC TC .md, chỉ GỢI Ý — tester chốt danh sách cuối. Điểm cộng dồn theo cột của TC .md:
//   +3 cùng Category · +2 cùng Pre-Condition · +1 cùng Sub-Category · +1 mỗi từ khoá thao tác dùng chung (Objective + Test Steps)
import type { TcRow } from './tc-md';

/** Từ khoá thao tác chung mọi dự án (chữ thường). Dự án thêm từ khoá riêng: `impactKeywords` trong projects/<dự án>/config.json */
export const IMPACT_KEYWORDS = [
  'save', 'submit', 'create', 'register', 'add', 'edit', 'update', 'delete', 'remove', 'search', 'filter', 'sort',
  'upload', 'download', 'import', 'export', 'login', 'logout', 'cancel', 'confirm', 'paste', 'select', 'drag', 'scroll',
  '保存', '登録', '作成', '追加', '編集', '更新', '削除', '検索', '絞り込み', '並び替え', 'アップロード', 'ダウンロード', 'キャンセル', '確認',
];

export const MIN_SCORE = 3;

export type Reason = { points: number; text: string };
export type Suggestion = { id: string; score: number; reasons: Reason[]; autoManual: string; priority: string; objective: string };

const norm = (s = '') => s.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const meaningful = (s: string) => s !== '' && s !== '-' && s !== 'n/a';

const keywordsIn = (row: TcRow, list: string[]) => {
  const text = norm(`${row['Objective'] ?? ''} ${row['Test Steps'] ?? ''}`);
  return new Set(list.filter(k => text.includes(k.toLowerCase())));
};

/** Tín hiệu chung gần như mọi TC của sheet (vd. "mở modal tạo tag" ở mọi Pre-Condition) không giúp phân biệt → bỏ qua. */
export type Common = { preConditions: Set<string>; keywords: Set<string> };
const COMMON_SHARE = 0.4;

export function commonSignals(rows: TcRow[], keywords = IMPACT_KEYWORDS): Common {
  const preCount = new Map<string, number>(), kwCount = new Map<string, number>();
  for (const r of rows) {
    const pc = norm(r['Pre-Condition']);
    if (meaningful(pc)) preCount.set(pc, (preCount.get(pc) ?? 0) + 1);
    for (const k of keywordsIn(r, keywords)) kwCount.set(k, (kwCount.get(k) ?? 0) + 1);
  }
  const over = (m: Map<string, number>) => new Set([...m].filter(([, n]) => n / rows.length > COMMON_SHARE).map(([k]) => k));
  return { preConditions: over(preCount), keywords: over(kwCount) };
}

const NO_COMMON: Common = { preConditions: new Set(), keywords: new Set() };

/** Điểm của TC `other` so với TC gốc `seed` (đã chốt chạy lại) và các lý do */
export function scorePair(seed: TcRow, other: TcRow, keywords = IMPACT_KEYWORDS, common: Common = NO_COMMON): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const same = (col: string) => {
    const a = norm(seed[col]), b = norm(other[col]);
    return meaningful(a) && a === b;
  };
  if (same('Category')) reasons.push({ points: 3, text: `cùng Category "${seed['Category']}"` });
  if (same('Pre-Condition') && !common.preConditions.has(norm(seed['Pre-Condition']))) reasons.push({ points: 2, text: 'cùng Pre-Condition (cùng cách vào màn)' });
  if (same('Sub-Category')) reasons.push({ points: 1, text: `cùng Sub-Category "${seed['Sub-Category']}"` });
  const ka = keywordsIn(seed, keywords), kb = keywordsIn(other, keywords);
  const shared = [...ka].filter(k => kb.has(k) && !common.keywords.has(k));
  if (shared.length) reasons.push({ points: shared.length, text: `cùng thao tác: ${shared.join(', ')}` });
  return { score: reasons.reduce((s, r) => s + r.points, 0), reasons };
}

/**
 * Gợi ý thêm TC liên quan tới `seedIds`. Mỗi TC lấy điểm cao nhất so với các TC gốc, kèm "do TC nào".
 * `rows` = các dòng TC của sheet/màn chứa TC gốc. TC gốc không nằm trong gợi ý. Chỉ trả TC đạt MIN_SCORE, điểm cao trước.
 */
export function suggestImpact(rows: TcRow[], seedIds: string[], keywords = IMPACT_KEYWORDS, minScore = MIN_SCORE) {
  const seeds = rows.filter(r => seedIds.includes(r['TC ID']));
  const missing = seedIds.filter(id => !seeds.some(s => s['TC ID'] === id));
  const common = commonSignals(rows, keywords);
  const out: (Suggestion & { via: string })[] = [];
  for (const row of rows) {
    if (seedIds.includes(row['TC ID'])) continue;
    let best: { score: number; reasons: Reason[]; via: string } | undefined;
    for (const seed of seeds) {
      const p = scorePair(seed, row, keywords, common);
      if (!best || p.score > best.score) best = { ...p, via: seed['TC ID'] };
    }
    if (best && best.score >= minScore) {
      out.push({
        id: row['TC ID'], score: best.score, reasons: best.reasons, via: best.via,
        autoManual: (row['Auto/Manual'] ?? '').toUpperCase(), priority: row['Priority'] ?? '', objective: row['Objective'] ?? '',
      });
    }
  }
  out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, undefined, { numeric: true }));
  return { suggestions: out, missing, seeds: seeds.map(s => s['TC ID']) };
}

export type SpecHit = { id: string; score: number; terms: string[]; category: string; autoManual: string; priority: string; objective: string };

/**
 * Tìm TC theo chữ tester nói về chỗ spec đổi (không biết mã TC). Mỗi cụm từ so khớp (không phân biệt hoa thường):
 * +3 nếu trùng Category / Sub-Category · +2 nếu trùng Objective · +1 nếu trùng Test Steps / Expected. Điểm cao trước.
 * Cụm từ phải khớp CHỮ TRONG TC (tiếng Anh / Nhật của file TC .md), không phải tiếng Việt tester nói — AI đổi sang tên trong TC trước khi gọi.
 */
export function searchBySpec(rows: TcRow[], terms: string[]): SpecHit[] {
  const ts = terms.map(t => t.trim()).filter(Boolean);
  const out: SpecHit[] = [];
  for (const r of rows) {
    const cat = norm(`${r['Category'] ?? ''} ${r['Sub-Category'] ?? ''}`), obj = norm(r['Objective']), rest = norm(`${r['Test Steps'] ?? ''} ${r['Expected'] ?? ''}`);
    let score = 0;
    const hit: string[] = [];
    for (const t of ts) {
      const k = t.toLowerCase();
      const p = cat.includes(k) ? 3 : obj.includes(k) ? 2 : rest.includes(k) ? 1 : 0;
      if (p) { score += p; hit.push(t); }
    }
    if (score) out.push({ id: r['TC ID'], score, terms: hit, category: r['Category'] ?? '', autoManual: (r['Auto/Manual'] ?? '').toUpperCase(), priority: r['Priority'] ?? '', objective: r['Objective'] ?? '' });
  }
  return out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, undefined, { numeric: true }));
}
