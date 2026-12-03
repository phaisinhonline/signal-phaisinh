import { api, initTheme, initQuickSearch, esc, safeUrl, fmtPct } from './common.js';

const $ = (id) => document.getElementById(id);
const state = { bots: [], q: '', type: 'all' };

function render() {
  const grid = $('zalo-grid');
  const q = state.q.trim().toLowerCase();
  const list = state.bots.filter((b) => {
    if (!safeUrl(b.zalo_link)) return false;
    if (state.type !== 'all' && b.strategy_type !== state.type) return false;
    if (!q) return true;
    return String(b.name || '').toLowerCase().includes(q)
      || String(b.bot_id || '').toLowerCase().includes(q)
      || String(b.zalo_group_name || '').toLowerCase().includes(q);
  });
  $('zalo-count').textContent = state.bots.length ? `(${list.length} nhóm)` : '';
  if (!state.bots.length) {
    grid.innerHTML = '<div class="empty"><span class="sk"></span> Đang tải…</div>';
    return;
  }
  if (!list.length) {
    grid.innerHTML = '<div class="empty"><b>Không tìm thấy nhóm Zalo phù hợp.</b> Thử đổi từ khóa hoặc bộ lọc.</div>';
    return;
  }
  grid.innerHTML = list.map((b) => {
    const link = safeUrl(b.zalo_link);
    const gname = String(b.zalo_group_name || '').trim() || `Phaisinh.Online - ${b.bot_id}`;
    const mode = b.strategy_type === 'short' ? 'Intraday · 14:28' : b.strategy_type === 'long' ? 'Giữ qua đêm' : 'VN30F1M';
    const trades = Number(b.total_trades || 0);
    const wr = trades ? ` · Thắng ${fmtPct(b.win_rate)}` : '';
    return `<article class="zalo-item">
      <div class="zalo-item-top">
        <span class="chip flat"><span class="mono">${esc(b.bot_id)}</span></span>
        <span class="t-muted" style="font-size:12px">${esc(String(b.timeframe || '').toUpperCase())} · ${esc(mode)}${wr}</span>
      </div>
      <h3><a href="/bot/${encodeURIComponent(b.bot_id)}">${esc(b.name)}</a></h3>
      <p class="t-muted">${esc(gname)}</p>
      <div class="zalo-item-act">
        <a class="cta" href="${esc(link)}" target="_blank" rel="noopener">Tham gia nhóm ↗</a>
        <a class="btn-ghost" href="/bot/${encodeURIComponent(b.bot_id)}">Chi tiết</a>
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
  try {
    const res = await fetch('/data/zalo-bots.json', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    state.bots = (j && j.bots) || [];
  } catch {
    $('zalo-grid').innerHTML = '<div class="empty">Không tải được danh sách nhóm Zalo. Vui lòng thử lại sau.</div>';
    return;
  }
  render();
}

init();
