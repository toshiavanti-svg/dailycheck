import { createStore, itemsOn, dayRate, rangeStats, lastDates, addDays, todayString, formatDateJa } from './store.js';

const store = createStore(localStorage);
const state = { tab: 'today', date: todayString(), range: 7 };
const $app = document.getElementById('app');
const $warn = document.getElementById('warn');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pctText = (p) => (p === null ? '—' : p + '%');
const PALETTE = ['#e4572e', '#2a9d8f', '#4361ee', '#f2a541', '#9b5de5', '#e56b9b', '#5aa469', '#00a6c0'];
const colorOf = (all, id) => PALETTE[Math.max(0, all.findIndex((i) => i.id === id)) % PALETTE.length];
const bucket = (p) => (p === null ? '#cfc9bd' : p < 40 ? '#e4572e' : p < 80 ? '#f2a541' : '#2a9d8f');

function renderToday() {
  const today = todayString();
  const items = store.getItems();
  const apply = itemsOn(items, state.date);
  const checks = store.getChecks();
  const set = new Set(checks[state.date] || []);
  const r = dayRate(items, checks, state.date);
  const isToday = state.date === today;
  $app.innerHTML = `
    <h1>毎日チェック</h1>
    <div class="nav">
      <button class="btn" id="prev" aria-label="前の日">◀</button>
      <div class="d">${esc(formatDateJa(state.date))}${isToday ? '　今日' : ''}</div>
      <button class="btn" id="next" aria-label="次の日" ${isToday ? 'disabled' : ''}>▶</button>
    </div>
    <div class="hero ${r.pct === 100 ? 'full' : ''}">
      <div class="row"><div class="big" id="pct">${pctText(r.pct)}</div><div id="cnt">${r.done} / ${r.total} 達成</div></div>
      <div class="bar" id="bar"><i style="width:${r.pct || 0}%"></i></div>
      ${r.pct === 100 ? '<div class="cheer">全部達成！おつかれさま 🎉</div>' : ''}
    </div>
    ${apply.length ? apply.map((i) => `
      <button class="check ${set.has(i.id) ? 'on' : ''}" style="--c:${colorOf(items, i.id)}" data-id="${i.id}" aria-pressed="${set.has(i.id)}">
        <span class="box">${set.has(i.id) ? '✓' : ''}</span><span class="name">${esc(i.name)}</span>
      </button>`).join('')
      : '<div class="empty">この日の項目がありません。<br>「項目」タブで追加できます。</div>'}
    ${!isToday ? '<p><button class="btn" id="goToday" style="width:100%">今日に戻る</button></p>' : ''}`;
  document.getElementById('prev').onclick = () => { state.date = addDays(state.date, -1); render(); };
  document.getElementById('next').onclick = () => { state.date = addDays(state.date, 1); render(); };
  const g = document.getElementById('goToday'); if (g) g.onclick = () => { state.date = today; render(); };
  $app.querySelectorAll('.check').forEach((b) => {
    b.onclick = () => {
      const want = !(store.getChecks()[state.date] || []).includes(b.dataset.id);
      store.toggle(state.date, b.dataset.id);
      const now = (store.getChecks()[state.date] || []).includes(b.dataset.id);
      $warn.hidden = now === want;
      renderToday();
    };
  });
}

function renderStats() {
  const items = store.getItems();
  const checks = store.getChecks();
  const today = todayString();
  const dates = lastDates(today, state.range);
  const r = rangeStats(items, checks, dates);
  const days = lastDates(today, 7).map((d) => ({ d, ...dayRate(items, checks, d) }));
  const wd = (d) => '日月火水木金土'[new Date(d.slice(0, 4), d.slice(5, 7) - 1, d.slice(8)).getDay()];
  $app.innerHTML = `
    <h1>記録</h1>
    <div class="seg">
      <button class="btn ${state.range === 7 ? 'primary' : ''}" data-range="7">7日間</button>
      <button class="btn ${state.range === 30 ? 'primary' : ''}" data-range="30">30日間</button>
    </div>
    <div class="card">
      <div class="dateline">この${state.range}日間の達成率</div>
      <div class="row"><div class="big">${pctText(r.overall.pct)}</div><div class="dateline">${r.overall.done} / ${r.overall.total}</div></div>
      <div class="bar"><i style="width:${r.overall.pct || 0}%;background:${bucket(r.overall.pct)}"></i></div>
    </div>
    <div class="card">
      <h2>直近7日の日別</h2>
      <div class="days">${days.map((x) => `<div class="col ${x.pct === null ? 'none' : ''}"><b>${x.pct === null ? '' : x.pct}</b><i style="height:${x.pct === null ? 2 : Math.max(x.pct, 2)}%;background:${bucket(x.pct)}"></i>${wd(x.d)}</div>`).join('')}</div>
    </div>
    <div class="card">
      <h2>項目ごと（${state.range}日間）</h2>
      ${r.perItem.length ? r.perItem.map((p) => `
        <div class="item"><div class="t"><span><span class="dot" style="background:${colorOf(items, p.id)}"></span>${esc(p.name)}</span><span>${pctText(p.pct)}　<span class="dateline">${p.done}/${p.total}</span></span></div>
        <div class="bar"><i style="width:${p.pct || 0}%;background:${colorOf(items, p.id)}"></i></div></div>`).join('') : '<div class="empty">まだ記録がありません</div>'}
    </div>`;
  $app.querySelectorAll('[data-range]').forEach((b) => { b.onclick = () => { state.range = Number(b.dataset.range); render(); }; });
}

function renderItems() {
  const today = todayString();
  const items = itemsOn(store.getItems(), today);
  $app.innerHTML = `
    <h1>項目</h1>
    <div class="dateline">毎日やることを登録します。削除しても、過去の記録は残ります。</div>
    <div class="card" style="margin-top:10px">
      <h2>追加</h2>
      <div class="edit"><input type="text" id="newName" placeholder="例：筋トレ" maxlength="40" enterkeyhint="done"><button class="btn primary" id="add">追加</button></div>
    </div>
    <div class="card">
      <h2>登録中の項目</h2>
      ${items.length ? items.map((i) => `
        <div class="edit" data-id="${i.id}"><span class="dot big-dot" style="background:${colorOf(store.getItems(), i.id)}"></span><input type="text" value="${esc(i.name)}" maxlength="40" data-rename><button class="btn del" data-del>削除</button></div>`).join('') : '<div class="empty">まだありません</div>'}
    </div>
    <div class="card">
      <h2>バックアップ</h2>
      <div class="dateline">記録はこの端末の中だけに保存されています。</div>
      <p><button class="btn primary" id="export">データを書き出す</button></p>
    </div>`;
  const add = () => {
    const el = document.getElementById('newName');
    if (!el.value.trim()) return;
    const it = store.addItem(el.value, today);
    $warn.hidden = !!it;
    renderItems();
    if (it) document.getElementById('newName').focus();
  };
  document.getElementById('add').onclick = add;
  document.getElementById('newName').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  $app.querySelectorAll('[data-rename]').forEach((el) => {
    el.addEventListener('change', () => {
      const id = el.closest('[data-id]').dataset.id;
      if (!el.value.trim()) { renderItems(); return; }
      $warn.hidden = store.renameItem(id, el.value);
    });
  });
  $app.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      const row = b.closest('[data-id]');
      if (b.dataset.sure) { $warn.hidden = store.archiveItem(row.dataset.id, today); renderItems(); return; }
      b.dataset.sure = '1'; b.textContent = 'もう一度押す';
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '削除'; } }, 3000);
    };
  });
  document.getElementById('export').onclick = () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dailycheck-backup-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.tab === state.tab)));
  ({ today: renderToday, stats: renderStats, items: renderItems })[state.tab]();
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const t = e.target.dataset && e.target.dataset.tab;
  if (!t) return;
  if (t === 'today') state.date = todayString();
  state.tab = t;
  render();
  window.scrollTo(0, 0);
});

// 日付をまたいで開きっぱなしにした場合、前面に戻ったとき今日へ
let lastDay = todayString();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && todayString() !== lastDay) {
    if (state.date === lastDay) state.date = todayString();
    lastDay = todayString();
    render();
  }
});

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
