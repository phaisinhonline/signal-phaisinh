// Tiện ích dùng chung cho signal.phaisinh.online (ES module, không phụ thuộc thư viện).

const meta = document.querySelector('meta[name="signal-api"]');
export const API_BASE = (meta && meta.content ? meta.content : '').replace(/\/$/, '');
export const POINT_VALUE = 100000; // 1 điểm VN30F = 100.000 đ/hợp đồng
export const MIN_TRADES = 3; // Số lệnh tối thiểu để được xem là đủ mẫu thống kê
const MINUS = '−';

/**
 * Sắp xếp bảng xếp hạng mặc định theo Lãi/lỗ (điểm) giảm dần,
 * ưu tiên nhóm đủ mẫu (>= MIN_TRADES) trước nhóm mẫu nhỏ và bot chưa đóng lệnh.
 */
export function rankBots(bots) {
  const tier = (b) => {
    const t = Number(b.total_trades || 0);
    return t >= MIN_TRADES ? 2 : t > 0 ? 1 : 0;
  };
  return [...bots].sort((a, b) => (
    (tier(b) - tier(a))
    || (Number(b.pnl_points || 0) - Number(a.pnl_points || 0))
    || (Number(b.win_rate || 0) - Number(a.win_rate || 0))
    || (Number(b.total_trades || 0) - Number(a.total_trades || 0))
    || String(a.bot_id || '').localeCompare(String(b.bot_id || ''))
  ));
}

// ---------- Định dạng ----------
const nfCache = new Map();
function nf(d) {
  if (!nfCache.has(d)) nfCache.set(d, new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }));
  return nfCache.get(d);
}
export const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
export function fmt(v, d = 1) {
  if (!isNum(v)) return '–';
  const n = Number(v);
  return (n < 0 ? MINUS : '') + nf(d).format(Math.abs(n));
}
export function fmtSigned(v, d = 1) {
  if (!isNum(v)) return '–';
  const n = Number(v);
  if (n === 0) return nf(d).format(0);
  return (n > 0 ? '+' : MINUS) + nf(d).format(Math.abs(n));
}
export function fmtMoneyShort(points) {
  if (!isNum(points)) return '–';
  const v = Number(points) * POINT_VALUE;
  const a = Math.abs(v);
  const sign = v > 0 ? '+' : v < 0 ? MINUS : '';
  if (a >= 1e9) return sign + nf(2).format(a / 1e9) + ' tỷ';
  if (a >= 1e6) return sign + nf(a >= 1e8 ? 0 : 1).format(a / 1e6) + ' tr';
  return sign + nf(0).format(a) + ' đ';
}
export function fmtPct(v, d = 1) { return isNum(v) ? nf(d).format(Number(v)) + '%' : '–'; }
export const tone = (v) => (!isNum(v) || Number(v) === 0 ? '' : Number(v) > 0 ? 't-pos' : 't-neg');
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function safeUrl(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; }
}

// "2026-11-13 13:14:03" (giờ VN) -> Date
export function parseVnTime(s) {
  if (!s) return null;
  const pad = (n) => String(n).padStart(2, '0');
  const str = String(s);
  let m = str.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}+07:00`);
  // Định dạng TradingView đã chuẩn hóa: "lúc 14:45 ngày 13/11/2026" hoặc "14:45 13/11/2026"
  m = str.match(/(\d{1,2}):(\d{2})\D+?(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(`${m[5]}-${pad(m[4])}-${pad(m[3])}T${pad(m[1])}:${m[2]}:00+07:00`);
  m = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\D+?(\d{1,2}):(\d{2})/);
  if (m) return new Date(`${m[3]}-${pad(m[2])}-${pad(m[1])}T${pad(m[4])}:${m[5]}:00+07:00`);
  return null;
}
const vnParts = (d) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hour12: false }).formatToParts(d).map((p) => [p.type, p.value]));
export function fmtTime(s) {
  const d = s instanceof Date ? s : parseVnTime(s);
  if (!d) return s ? esc(s) : '–';
  const p = vnParts(d), now = vnParts(new Date());
  const hm = `${p.hour}:${p.minute}`;
  return p.day === now.day && p.month === now.month && p.year === now.year ? hm : `${p.day}/${p.month} ${hm}`;
}
export function fmtTimeSec(s) {
  const d = s instanceof Date ? s : parseVnTime(s);
  if (!d) return s ? esc(s) : '–';
  const p = vnParts(d), now = vnParts(new Date());
  const hms = `${p.hour}:${p.minute}:${p.second}`;
  return p.day === now.day && p.month === now.month && p.year === now.year ? hms : `${p.day}/${p.month} ${hms}`;
}
export function fmtAgo(s) {
  const d = s instanceof Date ? s : parseVnTime(s);
  if (!d) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'vừa xong';
  if (mins < 60) return `${mins} phút`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} giờ ${mins % 60 ? (mins % 60) + ' phút' : ''}`.trim();
  return `${Math.floor(h / 24)} ngày`;
}

// ---------- Phiên giao dịch VN30F (giờ VN) ----------
export function marketSession(d = new Date()) {
  const p = vnParts(d);
  if (p.weekday === 'Sat' || p.weekday === 'Sun') return { open: false, label: 'Nghỉ cuối tuần' };
  const t = Number(p.hour) * 60 + Number(p.minute);
  if (t >= 525 && t < 540) return { open: true, label: 'Phiên ATO' };
  if (t >= 540 && t < 690) return { open: true, label: 'Phiên sáng' };
  if (t >= 690 && t < 780) return { open: false, label: 'Nghỉ trưa' };
  if (t >= 780 && t < 870) return { open: true, label: 'Phiên chiều' };
  if (t >= 870 && t < 885) return { open: true, label: 'Phiên ATC' };
  return { open: false, label: t < 525 ? 'Chưa mở cửa' : 'Đã đóng cửa' };
}

// ---------- API ----------
export async function api(path, { timeout = 12000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(API_BASE + path, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

// ---------- Giá VN30F1M realtime: SSE, tự rơi về polling ----------
export function priceFeed(onPrice, onState) {
  let es = null, pollTimer = null, retry = 0, stopped = false;
  const state = (s) => onState && onState(s);
  async function poll() {
    try { const j = await api('/api/v1/market/price'); if (j && j.ok && j.data) { onPrice(j.data); state('live'); } }
    catch { state('error'); }
    if (!stopped) pollTimer = setTimeout(poll, marketSession().open ? 5000 : 60000);
  }
  function connect() {
    if (!window.EventSource) return poll();
    es = new EventSource(API_BASE + '/api/v1/prices/stream');
    es.addEventListener('price_update', (e) => { retry = 0; try { onPrice(JSON.parse(e.data)); state('live'); } catch { /* bỏ qua gói lỗi */ } });
    es.onerror = () => {
      es.close(); es = null; state('stale');
      retry += 1;
      if (retry >= 3) { poll(); return; }
      setTimeout(() => !stopped && connect(), 3000 * retry);
    };
  }
  connect();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (es) { es.close(); es = null; } }
    else if (!es && !pollTimer && !stopped) connect();
  });
  return () => { stopped = true; if (es) es.close(); clearTimeout(pollTimer); };
}

// ---------- Giao diện sáng/tối ----------
export function initTheme() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('signal_theme', next); } catch { /* chế độ riêng tư */ }
  });
}

// ---------- Âm báo vào lệnh (mặc định tắt) ----------
let soundOn = false;
try { soundOn = localStorage.getItem('signal_sound') === 'on'; } catch { /* */ }
export function initSound() {
  const btn = document.getElementById('sound-toggle');
  if (!btn) return;
  const sync = () => { btn.setAttribute('aria-pressed', String(soundOn)); btn.title = soundOn ? 'Tắt âm báo vào lệnh' : 'Bật âm báo vào lệnh'; btn.setAttribute('aria-label', btn.title); };
  btn.addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem('signal_sound', soundOn ? 'on' : 'off'); } catch { /* */ }
    sync();
    if (soundOn) chime('BUY');
  });
  sync();
}
export function chime(side) {
  if (!soundOn) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(side === 'BUY' ? 587.33 : 440, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(side === 'BUY' ? 880 : 329.63, ctx.currentTime + 0.15);
    g.gain.setValueAtTime(0.1, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.42);
  } catch { /* trình duyệt chặn âm thanh */ }
}

// ---------- Toast ----------
export function toast(html, kind = '') {
  let box = document.querySelector('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = `<div>${html}</div><button type="button" aria-label="Đóng">×</button>`;
  el.querySelector('button').onclick = () => el.remove();
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 6000);
}

// ---------- Chia sẻ đường dẫn: điện thoại mở bảng chia sẻ, máy tính sao chép ----------
export async function shareLink({ url, title, event, done }) {
  const track = (method) => window.psTrack?.(event, { method });
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, url }); track('native'); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast(done); track('copy'); }
  catch { window.prompt('Sao chép liên kết:', url); track('prompt'); }
}

// ---------- Vẽ ----------
export function sparkSvg(points, w = 96, h = 30) {
  const pts = (points || []).map(Number).filter(Number.isFinite);
  if (pts.length < 2) return '<span class="spark-empty">–</span>';
  const cum = [0]; pts.forEach((p) => cum.push(cum[cum.length - 1] + p));
  const min = Math.min(...cum), max = Math.max(...cum), range = max - min || 1;
  const xy = cum.map((v, i) => [(i / (cum.length - 1)) * w, h - 2 - ((v - min) / range) * (h - 4)]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const color = cum[cum.length - 1] >= 0 ? 'var(--pos)' : 'var(--neg)';
  const zeroY = h - 2 - ((0 - min) / range) * (h - 4);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(1)}" stroke="var(--line-strong)" stroke-dasharray="2 3"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export function sideOf(s) { const v = String(s || '').toUpperCase(); return v === 'BUY' || v === 'LONG' ? 'BUY' : v === 'SELL' || v === 'SHORT' ? 'SELL' : ''; }
export function sideTag(side) {
  const s = sideOf(side);
  if (s === 'BUY') return '<span class="side long">LONG</span>';
  if (s === 'SELL') return '<span class="side short">SHORT</span>';
  return '<span class="side flat">ĐỨNG NGOÀI</span>';
}
export function floatPts(side, open, last) {
  if (!isNum(open) || !isNum(last)) return null;
  const s = sideOf(side);
  if (s === 'BUY') return Number(last) - Number(open);
  if (s === 'SELL') return Number(open) - Number(last);
  return null;
}
export function initials(bot) {
  const id = String(bot.bot_id || '');
  const m = id.match(/(\d+)$/);
  return m ? m[1] : id.slice(0, 3);
}
export const PERIOD_LABEL = { daily: 'Hôm nay', weekly: 'Tuần này', monthly: 'Tháng này', all: 'Từ đầu' };

// ---------- Tìm kiếm bot nhanh trên header ----------
export function initQuickSearch(getBots) {
  const btn = document.getElementById('search-btn');
  if (!btn) return;
  let dlg = null, cache = null, loading = false;

  const renderList = (q = '') => {
    const list = dlg.querySelector('.search-dlg-list');
    const items = (typeof getBots === 'function' && getBots()?.length) ? getBots() : cache;
    if (loading && !items) { list.innerHTML = '<div class="search-dlg-empty">Đang tải danh sách bot…</div>'; return; }
    if (!items || !items.length) { list.innerHTML = '<div class="search-dlg-empty">Chưa có dữ liệu bot.</div>'; return; }
    const kw = q.trim().toLowerCase();
    const matched = kw
      ? items.filter((b) => String(b.name || '').toLowerCase().includes(kw) || String(b.bot_id || '').toLowerCase().includes(kw))
      : items.slice(0, 12);
    if (!matched.length) { list.innerHTML = '<div class="search-dlg-empty">Không tìm thấy bot phù hợp.</div>'; return; }
    list.innerHTML = matched.slice(0, 20).map((b) => {
      const s = sideOf(b.current_side);
      const tag = s ? sideTag(s) : '<span class="t-faint" style="font-size:12px">Đứng ngoài</span>';
      return `<a class="search-dlg-item" href="/bot/${encodeURIComponent(b.bot_id)}">
        <div><b>${esc(b.name)}</b><span><span class="mono">${esc(b.bot_id)}</span>${b.timeframe ? ' · ' + esc(b.timeframe) : ''}</span></div>
        ${tag}
      </a>`;
    }).join('');
  };

  btn.addEventListener('click', async () => {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'search-dlg';
      dlg.setAttribute('aria-label', 'Tìm kiếm bot');
      dlg.innerHTML = `<div class="search-dlg-head">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input type="search" placeholder="Tìm theo tên hoặc mã bot…" autocomplete="off">
        <button type="button" class="icon-btn" aria-label="Đóng" style="width:32px;height:32px">×</button>
      </div><div class="search-dlg-list"></div>`;
      document.body.appendChild(dlg);
      const input = dlg.querySelector('input');
      dlg.querySelector('button').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
      input.addEventListener('input', () => renderList(input.value));
    }
    const input = dlg.querySelector('input');
    input.value = '';
    dlg.showModal();
    input.focus();
    renderList();
    if (!(typeof getBots === 'function' && getBots()?.length) && !cache && !loading) {
      loading = true;
      renderList();
      try {
        const j = await api('/api/v1/bots?platform=tradingview');
        if (j && j.ok && Array.isArray(j.bots)) cache = j.bots;
      } catch { /* bỏ qua nếu lỗi */ }
      loading = false;
      renderList(input.value);
    }
  });
}

// ---------- Bình chọn bot yêu thích (Cloudflare D1, gom nhịp bấm) ----------
export function createVoteClient(onUpdate) {
  const counts = Object.create(null);
  const pending = Object.create(null);
  const timers = Object.create(null);

  const flush = async (id, keepalive = false) => {
    clearTimeout(timers[id]);
    delete timers[id];
    const n = pending[id] || 0;
    if (!n) return;
    pending[id] = 0;
    try {
      const res = await fetch(`${API_BASE}/api/v1/bots/${encodeURIComponent(id)}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ count: n }),
        keepalive,
      });
      if (res.ok) {
        const j = await res.json();
        if (j && j.ok && isNum(j.votes)) {
          counts[id] = Math.max(Number(j.votes), (counts[id] || 0));
          if (!pending[id]) counts[id] = Number(j.votes);
          if (onUpdate) onUpdate(id, counts[id]);
        }
      }
    } catch { /* giữ số hiển thị tạm thời */ }
  };

  window.addEventListener('pagehide', () => {
    for (const id of Object.keys(pending)) if (pending[id] > 0) flush(id, true);
  });

  return {
    get(id) { return counts[String(id || '').toUpperCase()] || 0; },
    async loadAll() {
      try {
        const j = await api('/api/v1/bots/votes');
        if (j && j.ok && j.votes) {
          for (const [k, v] of Object.entries(j.votes)) {
            const id = k.toUpperCase();
            counts[id] = Number(v || 0) + (pending[id] || 0);
            if (onUpdate) onUpdate(id, counts[id]);
          }
        }
      } catch { /* bỏ qua nếu chưa có dữ liệu */ }
    },
    vote(botId) {
      const id = String(botId || '').toUpperCase();
      if (!id) return 0;
      counts[id] = (counts[id] || 0) + 1;
      pending[id] = (pending[id] || 0) + 1;
      if (onUpdate) onUpdate(id, counts[id]);
      if (pending[id] >= 50) flush(id);
      else {
        clearTimeout(timers[id]);
        timers[id] = setTimeout(() => flush(id), 380);
      }
      return counts[id];
    },
  };
}

// ---------- Danh sách yêu thích cá nhân đồng bộ qua localStorage ----------
const FAV_KEY = 'signal_zalo_favs';
export const FEE_PER_TRADE = 0.4; // ước tính phí + thuế + trượt giá (điểm/lệnh)

export function createFavStore() {
  const read = () => {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.map((x) => String(x).toUpperCase()) : []);
    } catch {
      return new Set();
    }
  };
  let set = read();
  const write = () => {
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...set])); } catch { /* chế độ riêng tư */ }
  };
  return {
    has(id) { return set.has(String(id || '').toUpperCase()); },
    size() { return set.size; },
    add(id) {
      const k = String(id || '').toUpperCase();
      if (!k || set.has(k)) return false;
      set.add(k); write(); return true;
    },
    remove(id) {
      const k = String(id || '').toUpperCase();
      if (!set.delete(k)) return false;
      write(); return true;
    },
    sync() { set = read(); return set; },
  };
}
