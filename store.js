const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export const todayString = (now = new Date()) => fmt(now);

export function addDays(date, n) {
  const d = toDate(date); d.setDate(d.getDate() + n); return fmt(d);
}

export function lastDates(end, n) {
  return Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));
}

export function formatDateJa(date) {
  const d = toDate(date);
  return `${d.getMonth() + 1}月${d.getDate()}日(${'日月火水木金土'[d.getDay()]})`;
}

// 項目は from（含む）から to（含まない）の日に対象になる。削除は to を入れるだけで、過去の記録は残る
export function itemsOn(items, date) {
  return items.filter((i) => i.from <= date && (!i.to || date < i.to));
}

const pctOf = (done, total) => (total === 0 ? null : Math.round((done / total) * 100));

export function dayRate(items, checks, date) {
  const apply = itemsOn(items, date);
  const set = new Set(checks[date] || []);
  const done = apply.filter((i) => set.has(i.id)).length;
  return { done, total: apply.length, pct: pctOf(done, apply.length) };
}

export function rangeStats(items, checks, dates) {
  const per = new Map(items.map((i) => [i.id, { id: i.id, name: i.name, done: 0, total: 0 }]));
  let done = 0, total = 0;
  for (const date of dates) {
    const set = new Set(checks[date] || []);
    for (const i of itemsOn(items, date)) {
      const p = per.get(i.id);
      p.total++; total++;
      if (set.has(i.id)) { p.done++; done++; }
    }
  }
  return {
    overall: { done, total, pct: pctOf(done, total) },
    perItem: [...per.values()].filter((p) => p.total > 0).map((p) => ({ ...p, pct: pctOf(p.done, p.total) })),
  };
}


export const DEFAULT_REMINDERS = [
  { id: 'd1', title: 'セルフトーク', note: '自分にかける言葉を、意識して選ぶ' },
  { id: 'd2', title: 'いい種を植える', note: '今日、誰かのために良い種を1つ' },
  { id: 'd3', title: '相手のエフィカシーを高める', note: '「あなたならできる」と伝える' },
  { id: 'd4', title: '抽象度の高いゴール設定', note: '視座を上げて、ゴールを大きく描く' },
];

// 日付ごとに順番に1つ表示する。offset は「次へ」で進めた分
export function featuredIndex(date, n, offset = 0) {
  if (n <= 0) return 0;
  const [y, m, d] = date.split('-').map(Number);
  const days = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return (((days + offset) % n) + n) % n;
}

export function ratingStats(reminders, ratings, dates) {
  const out = new Map(reminders.map((r) => [r.id, { id: r.id, title: r.title, great: 0, ok: 0, low: 0 }]));
  for (const date of dates) {
    const day = ratings[date] || {};
    for (const [id, v] of Object.entries(day)) {
      const o = out.get(id);
      if (o && (v === 'great' || v === 'ok' || v === 'low')) o[v]++;
    }
  }
  return [...out.values()];
}

const parse = (t, fallback) => { try { const v = JSON.parse(t); return v ?? fallback; } catch { return fallback; } };

export function createStore(storage) {
  const KI = 'dc:items', KC = 'dc:checks', KR = 'dc:reminders', KT = 'dc:ratings';
  const getItems = () => { const v = parse(storage.getItem(KI), []); return Array.isArray(v) ? v.filter((i) => i && typeof i.id === 'string' && typeof i.name === 'string' && typeof i.from === 'string') : []; };
  const getChecks = () => { const v = parse(storage.getItem(KC), {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const write = (k, v) => { try { storage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const getReminders = () => {
    const raw = storage.getItem(KR);
    if (raw === null) return DEFAULT_REMINDERS.map((r) => ({ ...r }));
    const v = parse(raw, []);
    return Array.isArray(v) ? v.filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string').map((r) => ({ id: r.id, title: r.title, note: typeof r.note === 'string' ? r.note : '' })) : [];
  };
  const getRatings = () => { const v = parse(storage.getItem(KT), {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  return {
    getItems, getChecks, getReminders, getRatings,
    addItem(name, from) {
      const n = name.trim(); if (!n) return null;
      const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: n, from, to: null };
      return write(KI, [...getItems(), item]) ? item : null;
    },
    renameItem(id, name) {
      const n = name.trim(); if (!n) return false;
      return write(KI, getItems().map((i) => (i.id === id ? { ...i, name: n } : i)));
    },
    archiveItem(id, today) {
      return write(KI, getItems().map((i) => (i.id === id ? { ...i, to: today } : i)));
    },
    toggle(date, id) {
      const checks = getChecks();
      const set = new Set(checks[date] || []);
      const on = !set.has(id);
      if (on) set.add(id); else set.delete(id);
      if (set.size) checks[date] = [...set]; else delete checks[date];
      return write(KC, checks) ? on : !on;
    },
    addReminder(title, note = '') {
      const t = title.trim(); if (!t) return null;
      const r = { id: newId(), title: t, note: note.trim() };
      return write(KR, [...getReminders(), r]) ? r : null;
    },
    updateReminder(id, { title, note }) {
      const t = title.trim(); if (!t) return false;
      return write(KR, getReminders().map((r) => (r.id === id ? { ...r, title: t, note: note.trim() } : r)));
    },
    removeReminder(id) { return write(KR, getReminders().filter((r) => r.id !== id)); },
    setRating(date, id, v) {
      if (!['great', 'ok', 'low'].includes(v)) return null;
      const all = getRatings();
      const prev = (all[date] || {})[id] ?? null;
      const day = { ...(all[date] || {}) };
      const next = prev === v ? null : v;
      if (next === null) delete day[id]; else day[id] = v;
      if (Object.keys(day).length) all[date] = day; else delete all[date];
      return write(KT, all) ? next : prev;
    },
    exportJSON: () => JSON.stringify({ exportedAt: new Date().toISOString(), items: getItems(), checks: getChecks(), reminders: getReminders(), ratings: getRatings() }, null, 2),
  };
}
