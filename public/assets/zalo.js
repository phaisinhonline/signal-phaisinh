import { initTheme, initQuickSearch, createVoteClient, esc, safeUrl, fmtPct } from './common.js';

const $ = (id) => document.getElementById(id);
const FAV_KEY = 'signal_zalo_favs';
const FMT_INT = new Intl.NumberFormat('vi-VN');
const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.7-9.5-9.1C1 8.1 3 4.5 6.8 4.5c2.1 0 3.9 1.1 5.2 2.8 1.3-1.7 3.1-2.8 5.2-2.8C21 4.5 23 8.1 21.5 11.4c-2 4.4-9.5 9.1-9.5 9.1z"/></svg>';

function loadFavs() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map((x) => String(x).toUpperCase()) : []);
  } catch {
    return new Set();
  }
}

function saveFavs(set) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...set])); } catch { /* chế độ riêng tư */ }
}

const state = { bots: [], q: '', type: 'all', onlyFav: false, sort: 'default', favs: loadFavs() };

let sortTimer;
function updateVoteEls(id, count) {
  document.querySelectorAll(`[data-vote="${CSS.escape(id)}"]`).forEach((btn) => {
    btn.classList.toggle('has-votes', count > 0);
    const num = btn.querySelector('.v-num');
    if (num) num.textContent = FMT_INT.format(count);
  });
  if (state.sort === 'votes') {
    clearTimeout(sortTimer);
    sortTimer = setTimeout(render, 120);
  }
}

const votes = createVoteClient(updateVoteEls);

function updateFavFilterBtn() {
  const btn = $('zfav-filter');
  const cnt = $('zfav-count');
  if (!btn || !cnt) return;
  btn.setAttribute('aria-pressed', String(state.onlyFav));
  btn.classList.toggle('has-votes', state.favs.size > 0);
  cnt.textContent = state.favs.size ? `(${FMT_INT.format(state.favs.size)})` : '';
}

function render() {
  const grid = $('zalo-grid');
  const q = state.q.trim().toLowerCase();
  const list = state.bots.filter((b) => {
    if (!safeUrl(b.zalo_link)) return false;
    if (state.type !== 'all' && b.strategy_type !== state.type) return false;
    if (state.onlyFav && !state.favs.has(String(b.bot_id || '').toUpperCase())) return false;
    if (!q) return true;
    return String(b.name || '').toLowerCase().includes(q)
      || String(b.bot_id || '').toLowerCase().includes(q)
      || String(b.zalo_group_name || '').toLowerCase().includes(q);
  });
  if (state.sort === 'votes') {
    list.sort((a, b) => (votes.get(b.bot_id) - votes.get(a.bot_id)) || (a._order - b._order));
  }
  $('zalo-count').textContent = state.bots.length ? `(${FMT_INT.format(list.length)} nhóm)` : '';
  updateFavFilterBtn();
  if (!state.bots.length) {
    grid.innerHTML = '<div class="empty"><span class="sk"></span> Đang tải…</div>';
    return;
  }
  if (!list.length) {
    grid.innerHTML = state.onlyFav && !state.favs.size
      ? '<div class="empty"><b>Chưa có nhóm yêu thích nào.</b> Bấm biểu tượng tim trên thẻ nhóm để lưu và bình chọn.</div>'
      : '<div class="empty"><b>Không tìm thấy nhóm Zalo phù hợp.</b> Thử đổi từ khóa hoặc bộ lọc.</div>';
    return;
  }
  grid.innerHTML = list.map((b) => {
    const id = String(b.bot_id || '').toUpperCase();
    const link = safeUrl(b.zalo_link);
    const gname = String(b.zalo_group_name || '').trim() || `Phaisinh.Online - ${b.bot_id}`;
    const mode = b.strategy_type === 'short' ? 'Intraday · 14:28' : b.strategy_type === 'long' ? 'Giữ qua đêm' : 'VN30F1M';
    const trades = Number(b.total_trades || 0);
    const wr = trades ? ` · Thắng ${fmtPct(b.win_rate)}` : '';
    const vc = votes.get(id);
    const isFav = state.favs.has(id);
    const rmBtn = state.onlyFav && isFav
      ? `<button type="button" class="zalo-fav-rm" data-unfav="${esc(id)}" aria-label="Bỏ ${esc(b.name)} khỏi yêu thích" title="Bỏ khỏi danh sách yêu thích">Bỏ lưu</button>`
      : '';
    return `<article class="zalo-item">
      <div class="zalo-item-top">
        <span class="chip flat"><span class="mono">${esc(b.bot_id)}</span></span>
        <span class="t-muted" style="font-size:12px">${esc(String(b.timeframe || '').toUpperCase())} · ${esc(mode)}${wr}</span>
        ${rmBtn}
      </div>
      <h3><a href="/bot/${encodeURIComponent(b.bot_id)}">${esc(b.name)}</a></h3>
      <p class="t-muted">${esc(gname)}</p>
      <div class="zalo-item-act">
        <a class="cta" href="${esc(link)}" target="_blank" rel="noopener">Tham gia nhóm ↗</a>
        <a class="btn-ghost" href="/bot/${encodeURIComponent(b.bot_id)}">Chi tiết</a>
        <button type="button" class="vote-btn sm ${vc > 0 ? 'has-votes' : ''}${isFav ? ' is-fav' : ''}" data-vote="${esc(id)}" aria-label="Yêu thích ${esc(b.name)}" title="Bình chọn & lưu nhóm yêu thích">${HEART_SVG}<span class="v-num num">${FMT_INT.format(vc)}</span></button>
      </div>
    </article>`;
  }).join('');
}

async function init() {
  initTheme();
  initQuickSearch(() => state.bots);
  let qt;
  $('zq').addEventListener('input', (e) => {
    clearTimeout(qt);
    qt = setTimeout(() => { state.q = e.target.value; render(); }, 100);
  });
  document.querySelectorAll('#ztype-seg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.type = btn.dataset.type;
      document.querySelectorAll('#ztype-seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
      render();
    });
  });
  $('zfav-filter').addEventListener('click', () => {
    state.onlyFav = !state.onlyFav;
    render();
  });
  $('zsort').addEventListener('change', (e) => {
    state.sort = e.target.value;
    render();
  });
  $('zalo-grid').addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const unfav = t.closest('[data-unfav]');
    if (unfav) {
      state.favs.delete(unfav.dataset.unfav);
      saveFavs(state.favs);
      render();
      return;
    }
    const btn = t.closest('[data-vote]');
    if (!btn) return;
    const id = btn.dataset.vote;
    votes.vote(id);
    if (!state.favs.has(id)) {
      state.favs.add(id);
      saveFavs(state.favs);
      updateFavFilterBtn();
    }
    btn.classList.add('is-fav');
    btn.classList.remove('pop');
    void btn.offsetWidth;
    btn.classList.add('pop');
    setTimeout(() => btn.classList.remove('pop'), 180);
  });
  try {
    const res = await fetch('/data/zalo-bots.json', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    state.bots = ((j && j.bots) || []).map((b, i) => ({ ...b, _order: i }));
  } catch {
    $('zalo-grid').innerHTML = '<div class="empty">Không tải được danh sách nhóm Zalo. Vui lòng thử lại sau.</div>';
    return;
  }
  render();
  votes.loadAll();
}

init();
