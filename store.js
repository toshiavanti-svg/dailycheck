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

const parse = (t, fallback) => { try { const v = JSON.parse(t); return v ?? fallback; } catch { return fallback; } };

export function createStore(storage) {
  const KI = 'dc:items', KC = 'dc:checks';
  const getItems = () => { const v = parse(storage.getItem(KI), []); return Array.isArray(v) ? v.filter((i) => i && typeof i.id === 'string' && typeof i.name === 'string' && typeof i.from === 'string') : []; };
  const getChecks = () => { const v = parse(storage.getItem(KC), {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const write = (k, v) => { try { storage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  return {
    getItems, getChecks,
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
    exportJSON: () => JSON.stringify({ exportedAt: new Date().toISOString(), items: getItems(), checks: getChecks() }, null, 2),
  };
}
