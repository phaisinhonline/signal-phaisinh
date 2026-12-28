import {
  api, priceFeed, initTheme, initQuickSearch, createVoteClient, createFavStore, toast, marketSession, POINT_VALUE,
  fmt, fmtSigned, fmtMoneyShort, fmtPct, fmtTime, fmtTimeSec, fmtAgo, tone, esc, isNum, safeUrl, FEE_PER_TRADE,
  sideOf, sideTag, floatPts, PERIOD_LABEL, parseVnTime, shareLink,
} from './common.js';

const $ = (id) => document.getElementById(id);
const favs = createFavStore();
const state = {
  bot: null, period: 'all', price: null, tab: 'signals', gran: 'day',
  allSignals: null, loadingSignals: false,
  intradayDay: '', candleCache: Object.create(null), intradayData: null,
  chartRange: 'day', chartRes: 'auto', chartFrom: '', chartTo: '', chartSeq: 0,
};

const votes = createVoteClient((id, count) => {
  if (!state.bot || id !== String(state.bot.bot_id || '').toUpperCase()) return;
  const btn = $('vote-btn');
  if (!btn) return;
  btn.classList.toggle('has-votes', count > 0);
  const num = $('vote-count');
  if (num) num.textContent = new Intl.NumberFormat('vi-VN').format(count);
});

const GRAN_LABEL = { day: 'ngày', week: 'tuần', month: 'tháng', year: 'năm' };

const ACTION = { ENTRY: 'Vào lệnh', EXIT: 'Đóng lệnh', CLOSE: 'Đóng lệnh', TP: 'Chốt lời', SL: 'Cắt lỗ', REVERSE: 'Đảo chiều' };
const REASON = {
  EOD_ATC: 'Hết phiên',
  EXPIRY_FSP: 'Đáo hạn (FSP)',
  EOD: 'Hết phiên',
  'HẾT PHIÊN': 'Hết phiên',
  TP: 'Chạm chốt lời',
  SL: 'Chạm cắt lỗ',
  BE: 'Chạm hòa vốn',
  'HÒA VỐN': 'Chạm hòa vốn',
  REVERSE: 'Đảo chiều',
  EXIT: 'Đóng lệnh',
  CLOSE: 'Đóng lệnh',
};

function botIdFromPath() {
  const m = location.pathname.match(/\/(?:bot|signal)\/([^/?#]+)/i);
  return m ? decodeURIComponent(m[1]).toUpperCase() : '';
}

async function loadBot() {
  try {
    const embedded = JSON.parse($('bot-data').textContent || 'null');
    if (embedded && embedded.bot_id) return embedded;
  } catch { /* không có dữ liệu nhúng */ }
  const id = botIdFromPath();
  if (!id) throw new Error('Thiếu mã bot');
  const j = await api(`/api/v1/bots/${encodeURIComponent(id)}`);
  if (!j.ok || !j.bot) throw new Error('Không tìm thấy bot');
  return j.bot;
}

// ---------- Đầu trang ----------
function renderHead(b) {
  document.title = `${b.name} – Bot tín hiệu VN30F1M | phaisinh.online`;
  $('crumb-name').textContent = b.name;
  $('bot-name').textContent = b.name;
  $('bot-eyebrow').textContent = `Bot ${b.platform === 'amibroker' ? 'Amibroker' : 'TradingView'} · ${b.timeframe || ''}`;
  $('bot-desc').textContent = b.description || '';
  const cat = String(b.category_label || '').trim();
  $('bot-tags').innerHTML = [
    `<span class="chip flat"><span class="mono">${esc(b.bot_id)}</span></span>`,
    '<span class="chip flat">VN30F1M</span>',
    cat ? `<span class="chip flat">${esc(cat)}</span>` : '',
    b.strategy_type === 'short' ? '<span class="chip flat">Intraday · đóng 14:29</span>' : b.strategy_type === 'long' ? '<span class="chip flat">Giữ qua đêm</span>' : '',
  ].join('');
  const drive = safeUrl(b.drive_link);
  $('bot-actions').innerHTML = `
    <button type="button" class="vote-btn ${votes.get(b.bot_id) > 0 ? 'has-votes' : ''}" id="vote-btn" title="Bình chọn bot yêu thích (không giới hạn số lần)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.7-9.5-9.1C1 8.1 3 4.5 6.8 4.5c2.1 0 3.9 1.1 5.2 2.8 1.3-1.7 3.1-2.8 5.2-2.8C21 4.5 23 8.1 21.5 11.4c-2 4.4-9.5 9.1-9.5 9.1z"/></svg> Yêu thích · <span id="vote-count" class="num">${new Intl.NumberFormat('vi-VN').format(votes.get(b.bot_id))}</span></button>
    <button type="button" class="btn-outline poster-btn" id="poster-btn" aria-haspopup="dialog" title="Tải ảnh hiệu suất, nhật ký lệnh để chia sẻ"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="m21 16-5-5-9 9"/></svg> Tải ảnh</button>
    ${drive ? `<a class="btn-ghost" href="${esc(drive)}" target="_blank" rel="noopener nofollow">Tải script ${b.platform === 'amibroker' ? 'AFL' : 'Pine'} ↗</a>` : ''}
    <button type="button" class="btn-ghost" id="share-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg> Chia sẻ</button>`;
  $('vote-btn').addEventListener('click', () => {
    votes.vote(b.bot_id);
    favs.add(b.bot_id);
    const btn = $('vote-btn');
    btn.classList.remove('pop');
    void btn.offsetWidth;
    btn.classList.add('pop');
    setTimeout(() => btn.classList.remove('pop'), 180);
  });
  $('poster-btn').addEventListener('click', async () => {
    try {
      const { openShare } = await import('./share.js');
      openShare({ kind: 'bot', bot: state.bot, period: state.period, price: state.price, intraday: state.intradayData });
    } catch { toast('Không mở được công cụ tạo ảnh. Vui lòng tải lại trang.'); }
  });
  $('share-btn').addEventListener('click', () => {
    shareLink({ url: `${location.origin}/bot/${encodeURIComponent(b.bot_id)}`, title: `${b.name} – Bot tín hiệu VN30F1M`, event: 'bot_share', done: 'Đã sao chép liên kết bot.' });
  });
}

function renderPosition() {
  const b = state.bot, p = b.position || {};
  const s = sideOf(p.current_side);
  const box = $('pos-banner');
  if (!s) {
    box.innerHTML = `<div class="pos-banner"><div>${sideTag('')}</div><div><div class="lbl">Trạng thái</div><div>Đang đứng ngoài thị trường, chờ tín hiệu mới.</div></div><div class="t-muted" style="font-size:13px">${p.updated_at ? 'Cập nhật ' + fmtTime(p.updated_at) : ''}</div></div>`;
  } else {
    const fp = floatPts(s, p.open_price, state.price && state.price.price);
    box.innerHTML = `<div class="pos-banner ${s === 'BUY' ? 'long' : 'short'}">
      <div>${sideTag(s)}</div>
      <div class="grid">
        <div><div class="lbl">Giá vào</div><div class="val num">${fmt(p.open_price)}</div></div>
        <div><div class="lbl">Lãi/lỗ tạm</div><div class="val num ${tone(fp)}" id="pos-float">${fp === null ? '–' : fmtSigned(fp)}</div></div>
        <div><div class="lbl">Chốt lời</div><div class="val num t-pos">${fmt(p.current_tp)}</div></div>
        <div><div class="lbl">Cắt lỗ</div><div class="val num t-neg">${fmt(p.current_sl)}</div></div>
      </div>
      <div class="t-muted" style="font-size:13px">${p.open_time ? `Mở lúc ${fmtTime(p.open_time)} · ${fmtAgo(p.open_time)}` : ''}<br><span id="pos-money">${fp === null ? '' : fmtMoneyShort(fp) + '/HĐ'}</span></div>
    </div>`;
  }
  const hp = $('hero-perf');
  if (hp) {
    const all = (b.scores && b.scores.all) || {};
    const t = Number(all.total_trades || 0);
    hp.innerHTML = `
      <div><div class="lbl">Lãi/lỗ từ đầu</div><div class="val ${tone(all.pnl_points)}">${t ? fmtSigned(all.pnl_points) + ' đm' : '–'}</div></div>
      <div><div class="lbl">Tỷ lệ thắng</div><div class="val">${t ? fmtPct(all.win_rate) : '–'}</div></div>
      <div><div class="lbl">Tổng lệnh</div><div class="val">${t || '0'}</div></div>`;
  }
}

function fmtHoldDur(mins) {
  if (!Number.isFinite(mins) || mins < 0) return '–';
  const m = Math.round(mins);
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}g ${r}p` : `${h} giờ`;
}

function signalsInWindow(win) {
  const sigs = (state.allSignals || (state.bot && state.bot.signals) || []).slice().reverse();
  if (!win || state.chartRange === 'all') return sigs;
  return sigs.filter((s) => {
    const d = parseVnTime(s.created_at || s.order_time);
    if (!d) return false;
    const tSec = Math.floor(d.getTime() / 1000);
    return tSec >= win.fromTs && tSec <= win.toTs;
  });
}

function computeStatsFromSignals(sigs) {
  const closed = sigs.filter((s) => isNum(s.pnl_points));
  const sparkline = closed.map((s) => Number(s.pnl_points));
  const total_trades = sparkline.length;
  let win_count = 0, loss_count = 0, pnl_points = 0, grossWin = 0, grossLoss = 0;
  let cum = 0, peak = 0, max_drawdown = 0;
  for (const p of sparkline) {
    pnl_points += p;
    if (p > 0) { win_count += 1; grossWin += p; }
    else if (p < 0) { loss_count += 1; grossLoss += Math.abs(p); }
    cum += p;
    if (cum > peak) peak = cum;
    const dd = peak - cum;
    if (dd > max_drawdown) max_drawdown = dd;
  }
  return {
    total_trades,
    win_count,
    loss_count,
    pnl_points,
    win_rate: total_trades ? (win_count / total_trades) * 100 : 0,
    profit_factor: grossLoss > 0 ? grossWin / grossLoss : 0,
    max_drawdown,
    score_composite: null,
    sparkline,
  };
}

function renderExtStats(sc, sigs) {
  const box = $('ext-stats');
  if (!box) return;
  const list = sigs || [];
  const closed = list.filter((s) => isNum(s.pnl_points));
  let maxWin = null, maxLoss = null, curW = 0, curL = 0, bestW = 0, worstL = 0;
  for (const s of closed) {
    const p = Number(s.pnl_points);
    if (maxWin === null || p > maxWin) maxWin = p;
    if (maxLoss === null || p < maxLoss) maxLoss = p;
    if (p > 0) { curW++; curL = 0; if (curW > bestW) bestW = curW; }
    else if (p < 0) { curL++; curW = 0; if (curL > worstL) worstL = curL; }
    else { curW = 0; curL = 0; }
  }
  const durs = [];
  let openAt = null;
  for (const s of list) {
    const dt = parseVnTime(s.order_time || s.created_at);
    const isCls = Boolean(s.is_close) || isNum(s.pnl_points);
    const ot = String(s.order_type || '').toUpperCase();
    if (isCls && openAt && dt && dt > openAt) durs.push((dt - openAt) / 60000);
    if (!isCls || ot === 'REVERSE') openAt = dt;
    else if (isCls) openAt = null;
  }
  const avgHold = durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : null;
  const trades = Number(sc.total_trades || 0);
  const net = trades && isNum(sc.pnl_points) ? Number(sc.pnl_points) - trades * FEE_PER_TRADE : null;
  if (!closed.length && net === null) { box.innerHTML = ''; return; }
  box.innerHTML = [
    net !== null ? `<div class="ext-stat"><span>Sau phí (~0,4đ/lệnh)</span><b class="num ${tone(net)}">${fmtSigned(net)} đm</b></div>` : '',
    bestW || worstL ? `<div class="ext-stat"><span>Chuỗi thắng / thua</span><b class="num"><span class="t-pos">${bestW}</span> / <span class="t-neg">${worstL}</span></b></div>` : '',
    maxWin !== null ? `<div class="ext-stat"><span>Lệnh lãi / lỗ nhất</span><b class="num"><span class="t-pos">${fmtSigned(maxWin)}</span> / <span class="t-neg">${fmtSigned(maxLoss)}</span></b></div>` : '',
    avgHold !== null ? `<div class="ext-stat"><span>Giữ lệnh TB</span><b class="num">${fmtHoldDur(avgHold)}</b></div>` : '',
  ].join('');
}

// ---------- Hiệu suất ----------
function renderKpis() {
  populateIntradayDates();
  const win = resolveChartWindow();
  const todayStr = vnDayKey(new Date());
  const useClientSlice = state.chartRange === 'custom' || (state.chartRange === 'day' && win.fromDay !== todayStr);
  const windowSigs = signalsInWindow(win);
  const sc = useClientSlice
    ? computeStatsFromSignals(windowSigs)
    : ((state.bot.scores || {})[state.period] || {});
  const trades = Number(sc.total_trades || 0);
  const kpi = (lbl, val, sub = '', cls = '') => `<div class="kpi"><div class="kpi-lbl">${lbl}</div><div class="kpi-val ${cls}">${val}</div><div class="kpi-delta">${sub}</div></div>`;
  const w = Number(sc.win_count || 0), l = Number(sc.loss_count || 0), d = Math.max(0, trades - w - l);
  const wlSub = trades ? (d > 0 ? `${w} thắng / ${l} thua / ${d} hòa` : `${w} thắng / ${l} thua`) : '';
  const rangeLabel = state.chartRange === 'all' ? (PERIOD_LABEL.all || 'Tất cả') : win.label;
  $('kpis').innerHTML = [
    kpi('Lãi/lỗ', `<span class="${tone(sc.pnl_points)}">${fmtSigned(sc.pnl_points)}</span><small>điểm</small>`, trades ? fmtMoneyShort(sc.pnl_points) + '/HĐ' : esc(rangeLabel)),
    kpi('Tỷ lệ thắng', trades ? fmtPct(sc.win_rate) : '–', wlSub),
    kpi('Lệnh đã đóng', String(trades), trades && trades < 3 ? '<span class="chip warn sm">mẫu nhỏ</span>' : ''),
    kpi('Profit factor', Number(sc.profit_factor) > 0 ? fmt(sc.profit_factor, 2) : '–', 'Tổng lãi / tổng lỗ'),
    kpi('Sụt giảm tối đa', Number(sc.max_drawdown) > 0 ? `<span class="t-neg">${fmtSigned(-sc.max_drawdown)}</span>` : '–', 'điểm, từ đỉnh lũy kế'),
    kpi('Điểm tổng hợp', !useClientSlice && Number(sc.score_composite) > 0 ? fmt(sc.score_composite, 1) : '–', useClientSlice ? 'Chỉ tính theo kỳ chuẩn' : 'Dùng để xếp hạng'),
  ].join('');
  renderExtStats(sc, windowSigs);
  renderEquity(sc.sparkline || [], rangeLabel);
}

function renderEquity(points, rangeLabel = PERIOD_LABEL[state.period]) {
  const box = $('eq-chart'), tip = $('eq-tip'), note = $('eq-note');
  if (note) note.textContent = `${rangeLabel} · Theo thứ tự lệnh đã đóng · điểm/hợp đồng`;
  const pts = (points || []).map(Number).filter(Number.isFinite);
  if (pts.length < 1) { box.innerHTML = `<div class="chart-empty">${esc(rangeLabel)} chưa có lệnh đóng để vẽ biểu đồ.</div>`; return; }
  const cum = [0]; pts.forEach((p) => cum.push(cum[cum.length - 1] + p));
  const W = 900, H = 240, L = 48, R = 12, T = 14, B = 26;
  let min = Math.min(...cum), max = Math.max(...cum);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.08; min -= pad; max += pad;
  const x = (i) => L + (i / Math.max(1, cum.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = 4, grid = [];
  for (let k = 0; k <= ticks; k++) {
    const v = min + ((max - min) * k) / ticks;
    grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line-normal)"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--ink-muted)">${fmt(v, 1)}</text>`);
  }
  const line = cum.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const last = cum[cum.length - 1];
  const color = last >= 0 ? 'var(--pos)' : 'var(--neg)';
  const area = `${line}L${x(cum.length - 1).toFixed(1)},${y(Math.max(min, Math.min(max, 0))).toFixed(1)}L${x(0).toFixed(1)},${y(Math.max(min, Math.min(max, 0))).toFixed(1)}Z`;
  const dots = cum.length <= 60 ? cum.slice(1).map((v, i) => `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="var(--bg-page)" stroke="${pts[i] >= 0 ? 'var(--pos)' : 'var(--neg)'}" stroke-width="1.8"/>`).join('') : '';
  const eqAnnots = [];
  const addEqLabel = (idx, text, dy = -8, col = 'var(--ink-primary)', anchor = 'middle') => {
    const lx = Math.max(L + 18, Math.min(W - R - 18, x(idx)));
    const ly = Math.max(T + 12, Math.min(H - B - 6, y(cum[idx]) + dy));
    eqAnnots.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="10.5" font-weight="700" text-anchor="${anchor}" fill="${col}">${text}</text>`);
  };
  if (pts.length <= 12) {
    for (let i = 1; i < cum.length; i++) {
      const c = cum[i] >= 0 ? 'var(--pos)' : 'var(--neg)';
      addEqLabel(i, fmtSigned(cum[i]), i === cum.length - 1 ? -10 : (cum[i] >= cum[i - 1] ? -8 : 14), c, i === cum.length - 1 ? 'end' : 'middle');
    }
  } else {
    let maxI = 1, minI = 1;
    for (let i = 2; i < cum.length; i++) {
      if (cum[i] > cum[maxI]) maxI = i;
      if (cum[i] < cum[minI]) minI = i;
    }
    if (maxI !== cum.length - 1 && cum[maxI] > 0) addEqLabel(maxI, `Đỉnh ${fmtSigned(cum[maxI])}`, -8, 'var(--pos)');
    if (minI !== cum.length - 1 && minI !== maxI && cum[minI] < 0) addEqLabel(minI, `Đáy ${fmtSigned(cum[minI])}`, 14, 'var(--neg)');
    addEqLabel(cum.length - 1, `${fmtSigned(last)} điểm`, last >= 0 ? -9 : 14, color, 'end');
  }
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Lãi/lỗ lũy kế ${fmtSigned(last)} điểm sau ${pts.length} lệnh">
    ${grid.join('')}
    <line x1="${L}" x2="${W - R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="var(--line-strong)" stroke-dasharray="4 4"/>
    <path d="${area}" fill="${color}" opacity=".08"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}
    ${eqAnnots.join('')}
    <text x="${L}" y="${H - 6}" font-size="11" fill="var(--ink-muted)">Lệnh 1</text>
    <text x="${W - R}" y="${H - 6}" font-size="11" text-anchor="end" fill="var(--ink-muted)">Lệnh ${pts.length}</text>
    <line id="eq-cursor" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--ink-faint)" opacity="0"/>
  </svg>`;
  const svg = box.querySelector('svg');
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const i = Math.max(1, Math.min(cum.length - 1, Math.round(((px - L) / (W - L - R)) * (cum.length - 1))));
    const cur = svg.querySelector('#eq-cursor');
    cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('opacity', '1');
    tip.innerHTML = `<b>Lệnh ${i}</b>Lãi/lỗ lệnh: <span class="${tone(pts[i - 1])}">${fmtSigned(pts[i - 1])}</span><br>Lũy kế: <span class="${tone(cum[i])}">${fmtSigned(cum[i])}</span> điểm`;
    const left = (x(i) / W) * r.width;
    tip.style.left = `${Math.min(r.width - 180, Math.max(0, left + 12))}px`;
    tip.style.top = `${(y(cum[i]) / H) * r.height - 10}px`;
    tip.classList.add('on');
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', () => { tip.classList.remove('on'); svg.querySelector('#eq-cursor').setAttribute('opacity', '0'); });
}

// ---------- Biểu đồ giá & điểm vào/ra lệnh (1 phiên / nhiều ngày / tùy chỉnh) ----------
const vnTimeOnlyFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });
const vnDayMonthFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' });
const RES_LABEL = { 5: 'M5', 15: 'M15', 30: 'M30', 60: 'H1', D: 'Ngày', '1D': 'Ngày' };
const RANGE_TO_PERIOD = { day: 'daily', week: 'weekly', month: 'monthly', all: 'all', custom: 'all' };

function vnDayKey(d) {
  const parts = Object.fromEntries(vnDateFmt.formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function shiftVnDay(dayStr, deltaDays) {
  const d = new Date(`${dayStr}T12:00:00+07:00`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return vnDayKey(d);
}
function fmtDayLabel(dayStr, todayStr) {
  const [y, m, d] = dayStr.split('-');
  return dayStr === todayStr ? `Hôm nay (${d}/${m})` : `${d}/${m}/${y}`;
}
function fmtShortDay(dayStr) {
  const [, m, d] = dayStr.split('-');
  return `${d}/${m}`;
}
function daysBetween(fromDay, toDay) {
  const a = new Date(`${fromDay}T00:00:00+07:00`).getTime();
  const b = new Date(`${toDay}T00:00:00+07:00`).getTime();
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

function populateIntradayDates() {
  const sel = $('intraday-date');
  if (!sel) return;
  const todayStr = vnDayKey(new Date());
  const sigs = state.allSignals || state.bot.signals || [];
  const days = new Set();
  for (const s of sigs) {
    const d = parseVnTime(s.created_at || s.order_time);
    if (d) days.add(vnDayKey(d));
  }
  const sorted = [...days].sort((a, b) => b.localeCompare(a));
  if (!sorted.includes(todayStr)) sorted.unshift(todayStr);
  if (!state.intradayDay || !sorted.includes(state.intradayDay)) {
    state.intradayDay = sorted[0] || todayStr;
  }
  sel.innerHTML = sorted.slice(0, 30).map((d) => `<option value="${d}" ${d === state.intradayDay ? 'selected' : ''}>${esc(fmtDayLabel(d, todayStr))}</option>`).join('');
}

function syncChartControls() {
  document.querySelectorAll('#period-seg button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.range === state.chartRange));
  });
  const dateSel = $('intraday-date');
  const customWrap = $('chart-custom-wrap');
  if (dateSel) dateSel.hidden = state.chartRange !== 'day';
  if (customWrap) customWrap.hidden = state.chartRange !== 'custom';
  if ($('chart-res')) $('chart-res').value = state.chartRes;
  if ($('chart-from') && state.chartFrom) $('chart-from').value = state.chartFrom;
  if ($('chart-to') && state.chartTo) $('chart-to').value = state.chartTo;
}

function resolveChartWindow() {
  const todayStr = vnDayKey(new Date());
  let fromDay = state.intradayDay || todayStr;
  let toDay = fromDay;
  let label = fmtDayLabel(fromDay, todayStr);

  if (state.chartRange === 'week') {
    toDay = todayStr;
    fromDay = shiftVnDay(todayStr, -6);
    label = `7 ngày (${fmtShortDay(fromDay)}–${fmtShortDay(toDay)})`;
  } else if (state.chartRange === 'month') {
    toDay = todayStr;
    fromDay = shiftVnDay(todayStr, -29);
    label = `30 ngày (${fmtShortDay(fromDay)}–${fmtShortDay(toDay)})`;
  } else if (state.chartRange === 'all') {
    toDay = todayStr;
    const sigs = state.allSignals || state.bot.signals || [];
    let earliest = shiftVnDay(todayStr, -29);
    for (const s of sigs) {
      const d = parseVnTime(s.created_at || s.order_time);
      if (d) {
        const dk = vnDayKey(d);
        if (dk < earliest) earliest = dk;
      }
    }
    const minCap = shiftVnDay(todayStr, -180);
    fromDay = earliest < minCap ? minCap : earliest;
    label = `Từ ${fmtShortDay(fromDay)} đến nay`;
  } else if (state.chartRange === 'custom') {
    toDay = state.chartTo || todayStr;
    fromDay = state.chartFrom || shiftVnDay(toDay, -6);
    if (fromDay > toDay) { const tmp = fromDay; fromDay = toDay; toDay = tmp; }
    state.chartFrom = fromDay;
    state.chartTo = toDay;
    label = fromDay === toDay ? fmtDayLabel(fromDay, todayStr) : `${fmtShortDay(fromDay)}–${fmtShortDay(toDay)}`;
  }

  const spanDays = daysBetween(fromDay, toDay);
  const isMultiDay = spanDays > 1;
  let res = state.chartRes;
  if (res === 'auto') {
    if (spanDays <= 1) res = '5';
    else if (spanDays <= 10) res = '15';
    else if (spanDays <= 45) res = '60';
    else res = 'D';
  }
  const fromTs = Math.floor(new Date(`${fromDay}T08:00:00+07:00`).getTime() / 1000);
  const toTs = Math.floor(new Date(`${toDay}T15:05:00+07:00`).getTime() / 1000);
  return { fromDay, toDay, fromTs, toTs, res, label, isMultiDay, spanDays };
}

async function queryChartData(fromTs, toTs, res) {
  const url = `https://apibantin.phaisinh.online/api/chart-data?symbol=VN30F1M&resolution=${encodeURIComponent(res)}&from=${fromTs}&to=${toTs}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const j = await resp.json();
  const bars = [];
  if (j && j.s === 'ok' && Array.isArray(j.t)) {
    for (let i = 0; i < j.t.length; i++) {
      const t = Number(j.t[i]), c = Number(j.c[i]);
      if (t >= fromTs && t <= toTs && Number.isFinite(c)) {
        bars.push({ t, o: Number(j.o[i] ?? c), h: Number(j.h[i] ?? c), l: Number(j.l[i] ?? c), c });
      }
    }
  }
  return bars;
}

async function fetchRangeCandles(win) {
  const todayStr = vnDayKey(new Date());
  const key = `${win.fromTs}_${win.toTs}_${win.res}`;
  const cached = state.candleCache[key];
  const maxAge = win.toDay >= todayStr ? 45000 : 3600000;
  if (cached && Date.now() - cached.ts < maxAge) return cached;

  let usedRes = win.res;
  let bars = await queryChartData(win.fromTs, win.toTs, usedRes);
  if (bars.length < 2 && usedRes === 'D') {
    bars = await queryChartData(win.fromTs, win.toTs, '1D');
    if (bars.length >= 2) usedRes = '1D';
    else {
      bars = await queryChartData(win.fromTs, win.toTs, '60');
      if (bars.length >= 2) usedRes = '60';
    }
  }
  const entry = { ts: Date.now(), bars, res: usedRes };
  state.candleCache[key] = entry;
  return entry;
}

function signalSide(s) {
  let side = sideOf(s.side);
  if (!side && s.order_type) side = sideOf(s.order_type);
  if (!side && s.comment) {
    if (/SHORT|BÁN|SELL/i.test(s.comment)) side = 'SELL';
    else if (/LONG|MUA|BUY/i.test(s.comment)) side = 'BUY';
  }
  return side;
}

function nearestBarIdx(bars, tSec) {
  let best = 0, bestDiff = Infinity;
  for (let i = 0; i < bars.length; i++) {
    const diff = Math.abs(bars[i].t - tSec);
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  }
  return best;
}

async function renderIntradayChart() {
  const box = $('intraday-chart'), tip = $('intraday-tip'), foot = $('intraday-foot');
  if (!box) return;
  const sec = box.closest('section.block');
  const seq = ++state.chartSeq;
  populateIntradayDates();
  syncChartControls();

  const todayStr = vnDayKey(new Date());
  if ((state.chartRange !== 'day' || state.intradayDay !== todayStr) && !state.allSignals) {
    if (!box.querySelector('svg')) box.innerHTML = '<div class="chart-empty">Đang tải lịch sử lệnh và dữ liệu giá VN30F1M…</div>';
    await ensureAllSignals();
    if (seq !== state.chartSeq) return;
  }

  const win = resolveChartWindow();
  syncChartControls();
  if (!box.querySelector('svg')) {
    box.innerHTML = '<div class="chart-empty">Đang tải dữ liệu giá VN30F1M…</div>';
  }
  let bars = [], usedRes = win.res;
  try {
    const resObj = await fetchRangeCandles(win);
    bars = resObj.bars;
    usedRes = resObj.res;
  } catch {
    if (seq !== state.chartSeq) return;
    if (state.chartRange === 'day' && sec && !state.allSignals) sec.hidden = true;
    else box.innerHTML = '<div class="chart-empty">Không tải được dữ liệu giá cho khoảng thời gian này.</div>';
    return;
  }
  if (seq !== state.chartSeq) return;
  if (bars.length < 2) {
    if (state.chartRange === 'day' && sec && !(state.bot.signals || []).length) sec.hidden = true;
    else {
      if (sec) sec.hidden = false;
      box.innerHTML = `<div class="chart-empty">Chưa có dữ liệu nến VN30F1M cho khoảng ${esc(win.label)}.</div>`;
      if (foot) foot.textContent = `Khoảng ${win.label} · Không có dữ liệu giao dịch.`;
    }
    return;
  }
  if (sec) sec.hidden = false;

  const sigsAll = state.allSignals || state.bot.signals || [];
  const daySigs = [];
  const priorSigs = [];
  for (const s of sigsAll) {
    const d = parseVnTime(s.created_at || s.order_time);
    if (!d) continue;
    const px = Number(s.price);
    if (!Number.isFinite(px)) continue;
    const tSec = Math.floor(d.getTime() / 1000);
    const parsed = { ...s, tSec, hm: vnTimeOnlyFmt.format(d), side: signalSide(s), px };
    if (tSec < win.fromTs) priorSigs.push(parsed);
    else if (tSec <= win.toTs) daySigs.push({ ...parsed, idx: nearestBarIdx(bars, tSec) });
  }
  daySigs.sort((a, b) => a.tSec - b.tSec);
  priorSigs.sort((a, b) => a.tSec - b.tSec);

  let carryHold = null;
  for (const s of priorSigs) {
    const ot = String(s.order_type || '').toUpperCase();
    const isCloseOnly = ot === 'EXIT' || ot === 'CLOSE' || ot === 'TP' || ot === 'SL' || (Number(s.is_close) === 1 && ot !== 'REVERSE' && !(ot === 'ENTRY' && isNum(s.pnl_points)));
    if (carryHold) carryHold = null;
    if (!isCloseOnly && (s.side === 'BUY' || s.side === 'SELL')) carryHold = { ...s, idx: 0 };
  }

  const W = 900, H = 260, L = 54, R = 14, T = 16, B = 28;
  const vals = bars.flatMap((b) => [b.l, b.h, b.c]);
  daySigs.forEach((s) => vals.push(s.px));
  let min = Math.min(...vals), max = Math.max(...vals);
  const pos = state.bot.position || {};
  const includesToday = win.toDay >= todayStr;
  const openSide = includesToday ? sideOf(pos.current_side) : '';
  const refPx = !win.isMultiDay && win.toDay === todayStr && state.price && isNum(state.price.ref_price) ? Number(state.price.ref_price) : null;
  if (refPx && Math.abs(refPx - (min + max) / 2) <= (max - min) * 1.5 + 15) vals.push(refPx);
  if (openSide && isNum(pos.current_tp) && Math.abs(Number(pos.current_tp) - (min + max) / 2) <= 25) vals.push(Number(pos.current_tp));
  if (openSide && isNum(pos.current_sl) && Math.abs(Number(pos.current_sl) - (min + max) / 2) <= 25) vals.push(Number(pos.current_sl));
  min = Math.min(...vals); max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.1; min -= pad; max += pad;

  const x = (i) => L + (i / Math.max(1, bars.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);

  const ticks = 4, grid = [];
  for (let k = 0; k <= ticks; k++) {
    const v = min + ((max - min) * k) / ticks;
    grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line-normal)"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--ink-muted)">${fmt(v, 1)}</text>`);
  }

  const line = bars.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(b.c).toFixed(1)}`).join('');
  const basePx = refPx ?? bars[0].o;
  const isUp = bars[bars.length - 1].c >= basePx;
  const lineCol = isUp ? 'var(--pos)' : 'var(--neg)';
  const area = `${line}L${x(bars.length - 1).toFixed(1)},${(H - B).toFixed(1)}L${x(0).toFixed(1)},${(H - B).toFixed(1)}Z`;

  const refLine = refPx && refPx >= min && refPx <= max
    ? `<line x1="${L}" x2="${W - R}" y1="${y(refPx).toFixed(1)}" y2="${y(refPx).toFixed(1)}" stroke="var(--warn)" stroke-dasharray="4 4" opacity=".8"/>`
    : '';

  const tpslLines = [];
  if (openSide && isNum(pos.current_tp) && Number(pos.current_tp) >= min && Number(pos.current_tp) <= max) {
    const yt = y(Number(pos.current_tp)).toFixed(1);
    tpslLines.push(`<line x1="${L}" x2="${W - R}" y1="${yt}" y2="${yt}" stroke="var(--pos)" stroke-dasharray="3 3" opacity=".75"/>`);
  }
  if (openSide && isNum(pos.current_sl) && Number(pos.current_sl) >= min && Number(pos.current_sl) <= max) {
    const ys = y(Number(pos.current_sl)).toFixed(1);
    tpslLines.push(`<line x1="${L}" x2="${W - R}" y1="${ys}" y2="${ys}" stroke="var(--neg)" stroke-dasharray="3 3" opacity=".75"/>`);
  }

  // Vùng giữ vị thế LONG / SHORT + đường ngang giá vào/ra trong từng vùng + thước đo biên độ lãi/lỗ
  const zoneBands = [];
  const tradeSegs = [];
  const drawZoneRuler = (x1, x2, p1, p2, pnlVal, zCol) => {
    const y1 = y(p1), y2 = y(p2);
    const segCol = isNum(pnlVal) ? (Number(pnlVal) >= 0 ? 'var(--pos)' : 'var(--neg)') : zCol;
    tradeSegs.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${zCol}" stroke-width="1.6" stroke-dasharray="4 3" opacity=".9"/>`);
    if (Math.abs(y2 - y1) >= 2) {
      tradeSegs.push(`<line x1="${x1.toFixed(1)}" y1="${y2.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${segCol}" stroke-width="1.6" stroke-dasharray="4 3" opacity=".9"/>`);
    }
    const bw = x2 - x1;
    if (bw >= 12) {
      const rx = bw >= 28 ? (x1 + x2) / 2 : x2 - 4;
      const topY = Math.min(y1, y2), botY = Math.max(y1, y2);
      if (botY - topY >= 6) {
        tradeSegs.push(`<line x1="${rx.toFixed(1)}" y1="${topY.toFixed(1)}" x2="${rx.toFixed(1)}" y2="${botY.toFixed(1)}" stroke="${segCol}" stroke-width="1.6" opacity=".9"/>`);
        tradeSegs.push(`<line x1="${(rx - 4).toFixed(1)}" y1="${topY.toFixed(1)}" x2="${(rx + 4).toFixed(1)}" y2="${topY.toFixed(1)}" stroke="${segCol}" stroke-width="1.6" opacity=".9"/>`);
        tradeSegs.push(`<line x1="${(rx - 4).toFixed(1)}" y1="${botY.toFixed(1)}" x2="${(rx + 4).toFixed(1)}" y2="${botY.toFixed(1)}" stroke="${segCol}" stroke-width="1.6" opacity=".9"/>`);
      }
      if (isNum(pnlVal) && bw >= 26) {
        const midY = (topY + botY) / 2 + 3.5;
        tradeSegs.push(`<text x="${(rx + 6).toFixed(1)}" y="${midY.toFixed(1)}" font-size="10" font-weight="800" fill="${segCol}">${fmtSigned(pnlVal, 1)}</text>`);
      }
    }
  };

  let activeHold = carryHold;
  for (let i = 0; i < daySigs.length; i++) {
    const s = daySigs[i];
    const ot = String(s.order_type || '').toUpperCase();
    const isCloseOnly = ot === 'EXIT' || ot === 'CLOSE' || ot === 'TP' || ot === 'SL' || (Number(s.is_close) === 1 && ot !== 'REVERSE' && !(ot === 'ENTRY' && isNum(s.pnl_points)));
    if (activeHold) {
      const x1 = x(activeHold.idx), x2 = x(s.idx);
      const bw = Math.max(2, x2 - x1);
      const zCol = activeHold.side === 'BUY' ? 'var(--pos)' : 'var(--neg)';
      zoneBands.push(`<rect x="${x1.toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${(H - T - B).toFixed(1)}" fill="${zCol}" opacity=".09"/>`);
      if (bw >= 34) {
        zoneBands.push(`<text x="${(x1 + bw / 2).toFixed(1)}" y="${T + 12}" font-size="9.5" font-weight="800" text-anchor="middle" fill="${zCol}" opacity=".8">${activeHold.side === 'BUY' ? 'LONG' : 'SHORT'}</text>`);
      }
      drawZoneRuler(x1, x2, activeHold.px, s.px, s.pnl_points, zCol);
      activeHold = null;
    }
    if (!isCloseOnly && (s.side === 'BUY' || s.side === 'SELL')) {
      activeHold = s;
    }
  }
  if (activeHold && (openSide || daySigs.length)) {
    const x1 = x(activeHold.idx), x2 = x(bars.length - 1);
    const bw = Math.max(2, x2 - x1);
    const zCol = activeHold.side === 'BUY' ? 'var(--pos)' : 'var(--neg)';
    zoneBands.push(`<rect x="${x1.toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${(H - T - B).toFixed(1)}" fill="${zCol}" opacity=".09"/>`);
    if (bw >= 34) {
      zoneBands.push(`<text x="${(x1 + bw / 2).toFixed(1)}" y="${T + 12}" font-size="9.5" font-weight="800" text-anchor="middle" fill="${zCol}" opacity=".8">${activeHold.side === 'BUY' ? 'LONG' : 'SHORT'}</text>`);
    }
    const lastPx = (includesToday && state.price && isNum(state.price.price)) ? Number(state.price.price) : bars[bars.length - 1].c;
    const fp = floatPts(activeHold.side, activeHold.px, lastPx);
    drawZoneRuler(x1, x2, activeHold.px, lastPx, fp, zCol);
  }
  state.intradayData = { dayStr: win.toDay, dayLabel: win.label, bars, daySigs, refPx, openSide, openPos: pos };

  const placedLabels = [];
  const markers = daySigs.map((s) => {
    const cx = x(s.idx), cy = y(s.px);
    let shape = '';
    if (s.side === 'BUY') {
      shape = `<polygon points="${cx.toFixed(1)},${(cy - 6).toFixed(1)} ${(cx - 5.5).toFixed(1)},${(cy + 4.5).toFixed(1)} ${(cx + 5.5).toFixed(1)},${(cy + 4.5).toFixed(1)}" fill="var(--pos)" stroke="var(--bg-page)" stroke-width="1.5"/>`;
    } else if (s.side === 'SELL') {
      shape = `<polygon points="${cx.toFixed(1)},${(cy + 6).toFixed(1)} ${(cx - 5.5).toFixed(1)},${(cy - 4.5).toFixed(1)} ${(cx + 5.5).toFixed(1)},${(cy - 4.5).toFixed(1)}" fill="var(--neg)" stroke="var(--bg-page)" stroke-width="1.5"/>`;
    } else {
      shape = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="var(--ink-secondary)" stroke="var(--bg-page)" stroke-width="1.5"/>`;
    }
    const ly = s.side === 'BUY' ? Math.min(H - B - 4, cy + 16) : Math.max(T + 11, cy - 10);
    const lx = Math.max(L + 22, Math.min(W - R - 22, cx));
    const overlaps = placedLabels.some((p) => Math.abs(p.x - lx) < 46 && Math.abs(p.y - ly) < 12);
    let lbl = '';
    if (!overlaps) {
      placedLabels.push({ x: lx, y: ly });
      const col = s.side === 'BUY' ? 'var(--pos)' : s.side === 'SELL' ? 'var(--neg)' : 'var(--ink-secondary)';
      lbl = `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="9.5" font-weight="700" text-anchor="middle" fill="${col}">${fmt(s.px, 1)}</text>`;
    }
    return shape + lbl;
  }).join('');

  const xStep = Math.max(1, Math.floor((bars.length - 1) / 5));
  const xLabels = bars.map((b, i) => {
    if (i !== 0 && i !== bars.length - 1 && i % xStep !== 0) return '';
    if (i !== bars.length - 1 && bars.length - 1 - i < xStep * 0.5) return '';
    const anchor = i === 0 ? 'start' : i === bars.length - 1 ? 'end' : 'middle';
    const dt = new Date(b.t * 1000);
    const txt = win.isMultiDay ? vnDayMonthFmt.format(dt) : vnTimeOnlyFmt.format(dt);
    return `<text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="11" text-anchor="${anchor}" fill="var(--ink-muted)">${txt}</text>`;
  }).join('');

  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Diễn biến giá VN30F1M và điểm lệnh ${esc(win.label)}">
    <defs><linearGradient id="id-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${lineCol}" stop-opacity=".22"/><stop offset="100%" stop-color="${lineCol}" stop-opacity="0"/></linearGradient></defs>
    ${zoneBands.join('')}
    ${grid.join('')}
    ${refLine}
    ${tpslLines.join('')}
    <path d="${area}" fill="url(#id-grad)"/>
    <path d="${line}" fill="none" stroke="${lineCol}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${tradeSegs.join('')}
    ${markers}
    ${xLabels}
    <line id="id-cursor" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--ink-faint)" opacity="0"/>
  </svg>`;

  const resName = RES_LABEL[usedRes] || usedRes;
  if (foot) {
    foot.textContent = daySigs.length
      ? `${win.label} · Khung ${resName}: ghi nhận ${daySigs.length} điểm tín hiệu · Tam giác xanh = Long, đỏ = Short.`
      : `${win.label} · Khung ${resName}: bot chưa phát sinh lệnh trong khoảng này.`;
  }

  const byIdx = new Map();
  daySigs.forEach((s) => {
    if (!byIdx.has(s.idx)) byIdx.set(s.idx, []);
    byIdx.get(s.idx).push(s);
  });

  const svg = box.querySelector('svg');
  const cur = svg.querySelector('#id-cursor');
  const isDailyRes = usedRes === 'D' || usedRes === '1D';
  svg.addEventListener('pointermove', (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(bars.length - 1, Math.round(((px - L) / (W - L - R)) * (bars.length - 1))));
    const b = bars[i];
    cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('opacity', '1');
    const dt = new Date(b.t * 1000);
    const tLbl = isDailyRes ? vnDayMonthFmt.format(dt) : win.isMultiDay ? `${vnDayMonthFmt.format(dt)} ${vnTimeOnlyFmt.format(dt)}` : vnTimeOnlyFmt.format(dt);
    const near = byIdx.get(i) || byIdx.get(i - 1) || byIdx.get(i + 1) || [];
    const sigLines = near.slice(0, 2).map((s) => {
      const sLbl = s.side === 'BUY' ? '<span class="t-pos">LONG</span>' : s.side === 'SELL' ? '<span class="t-neg">SHORT</span>' : 'Đóng';
      const pnlLbl = isNum(s.pnl_points) ? ` · <span class="${tone(s.pnl_points)}">${fmtSigned(s.pnl_points)}</span>` : '';
      return `<br>${sLbl} @ ${fmt(s.px)}${pnlLbl}`;
    }).join('');
    tip.innerHTML = `<b>${tLbl} · ${fmt(b.c)}</b>VN30F1M (${esc(resName)})${sigLines}`;
    const left = (x(i) / W) * r.width;
    tip.style.left = `${Math.min(r.width - 190, Math.max(0, left + 12))}px`;
    tip.style.top = `${Math.max(4, (y(b.c) / H) * r.height - 12)}px`;
    tip.classList.add('on');
  });
  svg.addEventListener('pointerleave', () => { tip.classList.remove('on'); cur.setAttribute('opacity', '0'); });
}

// ---------- Nhật ký lệnh ----------
function actionLabel(s) {
  const t = String(s.order_type || '').toUpperCase();
  if (t === 'EXIT' || t === 'CLOSE') return 'Đóng lệnh';
  // Webhook cũ có thể ghi lệnh đảo chiều là ENTRY kèm lãi/lỗ của vị thế cũ
  if (t === 'REVERSE' || (t === 'ENTRY' && isNum(s.pnl_points))) return 'Đóng & đảo chiều';
  if (ACTION[t]) return ACTION[t];
  return Number(s.is_close) ? 'Đóng lệnh' : 'Vào lệnh';
}
function reasonLabel(s, side) {
  const rawEr = String(s.exit_reason || '').trim();
  let reason = REASON[rawEr.toUpperCase()] || rawEr;
  if (!reason && (s.order_type === 'REVERSE' || (s.order_type === 'ENTRY' && isNum(s.pnl_points)))) {
    reason = 'Đảo chiều';
  }
  if (!reason && s.comment) {
    const cmt = String(s.comment).trim();
    const mClose = cmt.match(/^(?:Đóng\s*lệnh|Dong\s*lenh)\s*[:\-–—]?\s*(.+)$/i);
    if (/^Long$/i.test(cmt)) reason = 'Vào Long';
    else if (/^Short$/i.test(cmt)) reason = 'Vào Short';
    else if (mClose) reason = mClose[1].trim() || 'Đóng lệnh';
    else reason = cmt;
  }
  if (!reason && !Number(s.is_close) && s.order_type !== 'EXIT' && s.order_type !== 'CLOSE') {
    if (side === 'BUY') reason = 'Vào Long';
    else if (side === 'SELL') reason = 'Vào Short';
  }
  return reason;
}
function renderSignals() {
  const sigs = state.bot.signals || [];
  if (state.tab === 'signals') {
    $('h-sig').innerHTML = `Nhật ký lệnh <span class="count" id="sig-count">${sigs.length ? `(${sigs.length} gần nhất)` : ''}</span>`;
  }
  if (!sigs.length) { $('sig-body').innerHTML = '<tr><td colspan="8" class="miss">Bot chưa gửi tín hiệu nào.</td></tr>'; return; }
  $('sig-body').innerHTML = sigs.map((s) => {
    let side = sideOf(s.side);
    if (!side && s.order_type) side = sideOf(s.order_type);
    const isClosing = Number(s.is_close) || s.order_type === 'EXIT' || s.order_type === 'CLOSE';
    if (!side && !isClosing && s.comment) {
      if (/SHORT|BÁN|SELL/i.test(s.comment)) side = 'SELL';
      else if (/LONG|MUA|BUY/i.test(s.comment)) side = 'BUY';
    }
    const reason = reasonLabel(s, side);
    return `<tr>
      <td title="${esc(s.created_at || '')}">${fmtTimeSec(s.created_at)}</td>
      <td class="l">${actionLabel(s)}</td>
      <td class="l">${side ? sideTag(side) : '<span class="t-faint">–</span>'}</td>
      <td>${fmt(s.price)}</td>
      <td class="${isNum(s.tp) ? '' : 'miss'}">${fmt(s.tp)}</td>
      <td class="${isNum(s.sl) ? '' : 'miss'}">${fmt(s.sl)}</td>
      <td class="l ${reason ? '' : 'miss'}">${reason ? esc(reason) : '–'}</td>
      <td class="${tone(s.pnl_points)}">${isNum(s.pnl_points) ? fmtSigned(s.pnl_points) : '<span class="t-faint">–</span>'}</td>
    </tr>`;
  }).join('');
}

function exportCsv() {
  const b = state.bot;
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  if (state.tab === 'pnl') {
    const { desc } = groupPnlByPeriod(state.allSignals || b.signals || [], state.gran);
    if (!desc.length) { toast('Chưa có dữ liệu lãi/lỗ để xuất.'); return; }
    const head = ['Mã bot', 'Tên bot', 'Kỳ', 'Số lệnh', 'Thắng', 'Thua', 'Tỷ lệ thắng (%)', 'Lãi/lỗ (điểm)', 'Lãi/lỗ (đ/HĐ)', 'Lũy kế (điểm)'];
    const rows = desc.map((r) => [
      b.bot_id, b.name, r.label, r.trades, r.wins, r.losses,
      r.trades ? ((r.wins / r.trades) * 100).toFixed(1) : '0.0',
      r.pnl, Math.round(r.pnl * POINT_VALUE), r.cum,
    ].map(q).join(','));
    const blob = new Blob(['\uFEFF' + [head.map(q).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `lai-lo-${state.gran}-${b.bot_id}-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  const sigs = b.signals || [];
  if (!sigs.length) { toast('Chưa có lệnh để xuất.'); return; }
  const head = ['Mã bot', 'Tên bot', 'Thời gian', 'Hành động', 'Hướng', 'Giá', 'Chốt lời', 'Cắt lỗ', 'Lý do', 'Lãi/lỗ (điểm)', 'Lãi/lỗ (đ/HĐ)'];
  const rows = sigs.map((s) => [b.bot_id, b.name, s.created_at, actionLabel(s), sideOf(s.side), s.price, s.tp, s.sl, reasonLabel(s, sideOf(s.side)), s.pnl_points, isNum(s.pnl_points) ? Math.round(s.pnl_points * POINT_VALUE) : ''].map(q).join(','));
  const blob = new Blob(['\uFEFF' + [head.map(q).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `nhat-ky-lenh-${b.bot_id}-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- Lãi/lỗ theo kỳ (ngày / tuần / tháng / năm) ----------
const vnDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });
const round2 = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v * 100) / 100);
const pad2 = (n) => String(n).padStart(2, '0');

function periodMeta(d, gran) {
  const parts = Object.fromEntries(vnDateFmt.formatToParts(d).map((p) => [p.type, p.value]));
  const y = parts.year, m = parts.month, day = parts.day;
  if (gran === 'day') return { key: `${y}-${m}-${day}`, label: `${day}/${m}/${y}`, shortLabel: `${day}/${m}` };
  if (gran === 'month') return { key: `${y}-${m}`, label: `Tháng ${m}/${y}`, shortLabel: `${m}/${y}` };
  if (gran === 'year') return { key: y, label: `Năm ${y}`, shortLabel: y };
  const utc = Date.UTC(Number(y), Number(m) - 1, Number(day));
  const dow = (new Date(utc).getUTCDay() + 6) % 7;
  const mon = new Date(utc - dow * 86400000);
  const sun = new Date(mon.getTime() + 6 * 86400000);
  const thu = new Date(mon.getTime() + 3 * 86400000);
  const isoYear = thu.getUTCFullYear();
  const weekNo = Math.ceil((((thu.getTime() - Date.UTC(isoYear, 0, 1)) / 86400000) + 1) / 7);
  const monS = `${pad2(mon.getUTCDate())}/${pad2(mon.getUTCMonth() + 1)}`;
  const sunS = `${pad2(sun.getUTCDate())}/${pad2(sun.getUTCMonth() + 1)}/${sun.getUTCFullYear()}`;
  return { key: `${isoYear}-W${pad2(weekNo)}`, label: `Tuần ${weekNo} (${monS} – ${sunS})`, shortLabel: `T${weekNo} (${monS})` };
}

function groupPnlByPeriod(signals, gran) {
  const map = new Map();
  for (const s of signals || []) {
    if (!isNum(s.pnl_points)) continue;
    const d = parseVnTime(s.created_at || s.order_time);
    if (!d) continue;
    const pnl = Number(s.pnl_points);
    const meta = periodMeta(d, gran);
    let row = map.get(meta.key);
    if (!row) { row = { ...meta, trades: 0, wins: 0, losses: 0, pnl: 0, cum: 0 }; map.set(meta.key, row); }
    row.trades += 1;
    if (pnl > 0) row.wins += 1;
    else if (pnl < 0) row.losses += 1;
    row.pnl += pnl;
  }
  const asc = [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  let cum = 0, trades = 0, wins = 0, losses = 0;
  for (const r of asc) {
    r.pnl = round2(r.pnl);
    cum = round2(cum + r.pnl);
    r.cum = cum;
    trades += r.trades;
    wins += r.wins;
    losses += r.losses;
  }
  return { asc, desc: [...asc].reverse(), total: { trades, wins, losses, pnl: cum } };
}

function renderPnlChart(asc) {
  const box = $('pnl-chart'), tip = $('pnl-tip');
  if (!asc.length) {
    box.innerHTML = '<div class="chart-empty">Chưa có lệnh đóng để thống kê lãi/lỗ theo kỳ.</div>';
    return;
  }
  const W = 900, H = 220, L = 48, R = 12, T = 16, B = 28;
  let min = Math.min(0, ...asc.map((d) => d.pnl));
  let max = Math.max(0, ...asc.map((d) => d.pnl));
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.1;
  min = Math.min(0, min - pad);
  max = Math.max(0, max + pad);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const y0 = y(0);
  const plotW = W - L - R;
  const slot = plotW / asc.length;
  const bw = Math.min(44, Math.max(4, slot * 0.64));

  const ticks = 4, grid = [];
  for (let k = 0; k <= ticks; k++) {
    const v = min + ((max - min) * k) / ticks;
    grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line-normal)"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--ink-muted)">${fmt(v, 1)}</text>`);
  }
  const bars = asc.map((d, i) => {
    const cx = L + slot * (i + 0.5);
    const x = cx - bw / 2;
    const yv = y(d.pnl);
    const top = Math.min(y0, yv);
    const h = Math.max(2, Math.abs(yv - y0));
    const fill = d.pnl >= 0 ? 'var(--pos)' : 'var(--neg)';
    return `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}" opacity=".88"/>`;
  }).join('');

  const labelStep = Math.max(1, Math.ceil(asc.length / 6));
  const xLabels = asc.map((d, i) => {
    if (i !== 0 && i !== asc.length - 1 && i % labelStep !== 0) return '';
    if (i !== asc.length - 1 && asc.length - 1 - i < labelStep * 0.5) return '';
    const cx = L + slot * (i + 0.5);
    const anchor = i === 0 ? 'start' : i === asc.length - 1 ? 'end' : 'middle';
    const lx = i === 0 ? Math.max(L, cx - bw / 2) : i === asc.length - 1 ? Math.min(W - R, cx + bw / 2) : cx;
    return `<text x="${lx.toFixed(1)}" y="${H - 6}" font-size="11" text-anchor="${anchor}" fill="var(--ink-muted)">${esc(d.shortLabel)}</text>`;
  }).join('');

  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ lãi/lỗ theo ${GRAN_LABEL[state.gran]}">
    ${grid.join('')}
    <line x1="${L}" x2="${W - R}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="var(--line-strong)"/>
    ${bars}
    ${xLabels}
    <rect id="pnl-hi" x="0" y="${T}" width="${slot.toFixed(1)}" height="${H - T - B}" fill="var(--ink-primary)" opacity="0" pointer-events="none"/>
  </svg>`;

  const svg = box.querySelector('svg');
  const hi = svg.querySelector('#pnl-hi');
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(asc.length - 1, Math.floor((px - L) / slot)));
    const d = asc[i];
    hi.setAttribute('x', (L + slot * i).toFixed(1));
    hi.setAttribute('opacity', '0.06');
    const wr = d.trades ? fmtPct((d.wins / d.trades) * 100) : '–';
    tip.innerHTML = `<b>${esc(d.label)}</b>Lãi/lỗ: <span class="${tone(d.pnl)}">${fmtSigned(d.pnl)}</span> điểm (${fmtMoneyShort(d.pnl)})<br>${d.trades} lệnh · ${d.wins}T / ${d.losses}B (${wr})`;
    const left = ((L + slot * (i + 0.5)) / W) * r.width;
    tip.style.left = `${Math.min(r.width - 190, Math.max(0, left + 10))}px`;
    tip.style.top = `${Math.max(4, (y(Math.max(0, d.pnl)) / H) * r.height - 10)}px`;
    tip.classList.add('on');
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', () => { tip.classList.remove('on'); hi.setAttribute('opacity', '0'); });
}

function renderPnlTab() {
  if (state.tab !== 'pnl') return;
  if (state.loadingSignals && !state.allSignals) {
    $('h-sig').innerHTML = 'Lãi/lỗ theo kỳ <span class="count" id="sig-count"></span>';
    $('pnl-chart').innerHTML = '<div class="chart-empty">Đang tải lịch sử lệnh…</div>';
    $('pnl-body').innerHTML = '<tr><td colspan="7" class="miss">Đang tải…</td></tr>';
    $('pnl-foot').innerHTML = '';
    $('pnl-note').textContent = '';
    return;
  }
  const source = state.allSignals || state.bot.signals || [];
  const { asc, desc, total } = groupPnlByPeriod(source, state.gran);
  $('h-sig').innerHTML = `Lãi/lỗ theo kỳ <span class="count" id="sig-count">${desc.length ? `(${desc.length} ${GRAN_LABEL[state.gran]})` : ''}</span>`;
  renderPnlChart(asc);
  if (!desc.length) {
    $('pnl-body').innerHTML = '<tr><td colspan="7" class="miss">Chưa có lệnh đóng nào.</td></tr>';
    $('pnl-foot').innerHTML = '';
    $('pnl-note').textContent = '';
    return;
  }
  $('pnl-body').innerHTML = desc.map((r) => {
    const wr = r.trades ? fmtPct((r.wins / r.trades) * 100) : '–';
    return `<tr>
      <td>${esc(r.label)}</td>
      <td>${r.trades}</td>
      <td><span class="t-pos">${r.wins}</span> / <span class="t-neg">${r.losses}</span></td>
      <td>${wr}</td>
      <td class="${tone(r.pnl)}"><b>${fmtSigned(r.pnl)}</b></td>
      <td class="${tone(r.pnl)}">${fmtMoneyShort(r.pnl)}</td>
      <td class="${tone(r.cum)}">${fmtSigned(r.cum)}</td>
    </tr>`;
  }).join('');
  const totalWr = total.trades ? fmtPct((total.wins / total.trades) * 100) : '–';
  $('pnl-foot').innerHTML = `<tr>
    <td>Tổng (${desc.length} ${GRAN_LABEL[state.gran]})</td>
    <td>${total.trades}</td>
    <td><span class="t-pos">${total.wins}</span> / <span class="t-neg">${total.losses}</span></td>
    <td>${totalWr}</td>
    <td class="${tone(total.pnl)}">${fmtSigned(total.pnl)}</td>
    <td class="${tone(total.pnl)}">${fmtMoneyShort(total.pnl)}</td>
    <td class="${tone(total.pnl)}">${fmtSigned(total.pnl)}</td>
  </tr>`;
  const allTotal = Number((((state.bot.scores || {}).all || {}).total_trades) || 0);
  $('pnl-note').textContent = allTotal > total.trades
    ? `Tổng hợp từ ${total.trades} lệnh đóng gần nhất có ghi nhận trên hệ thống (trên tổng ${allTotal} lệnh).`
    : `Tổng hợp từ ${total.trades} lệnh đã đóng · 1 điểm VN30F1M = 100.000 đ/hợp đồng.`;
}

async function ensureAllSignals() {
  if (state.allSignals || state.loadingSignals) return;
  state.loadingSignals = true;
  renderPnlTab();
  try {
    const j = await api(`/api/v1/bots/${encodeURIComponent(state.bot.bot_id)}/signals?limit=1000`);
    if (j && j.ok && Array.isArray(j.signals)) state.allSignals = j.signals;
  } catch {
    /* dùng tạm danh sách 50 lệnh gần nhất nếu API /signals lỗi */
  } finally {
    state.loadingSignals = false;
    renderKpis();
    renderPnlTab();
  }
}

function setTab(tab) {
  state.tab = tab;
  const isPnl = tab === 'pnl';
  document.querySelectorAll('#log-tabs [role="tab"]').forEach((b) => {
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  });
  $('panel-signals').hidden = isPnl;
  $('panel-pnl').hidden = !isPnl;
  $('pnl-gran-seg').hidden = !isPnl;
  if (isPnl) {
    if (!state.allSignals) ensureAllSignals();
    else renderPnlTab();
  } else {
    renderSignals();
  }
}

// ---------- Ba cách sử dụng chiến thuật ----------
const AUTO_TOOL = 'https://github.com/ChungkhoanPhaisinh/Entrade-TradingView-Bot';
const LIBRARY = 'https://phaisinh.online/category/bot/';
const ICON_ZALO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
const ICON_BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 1h13v-3"/></svg>';
const ICON_AUTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3 5 13h6l-1 8 8-10h-6z"/></svg>';

function renderUseOptions(b) {
  const sec = $('su-dung');
  if (!sec) return;
  const zalo = safeUrl(b.zalo_link);
  const post = safeUrl(b.phaisinh_post_url);
  const isTv = b.platform !== 'amibroker';
  const group = String(b.zalo_group_name || '').trim() || `Phaisinh.Online - ${b.bot_id}`;
  const link = (cls, href, label, place = 'use-options', extra = '') =>
    `<a class="${cls}" href="${esc(href)}" ${href.startsWith('/') ? '' : 'target="_blank" rel="noopener"'} data-place="${place}" ${extra}>${label}</a>`;
  const card = (icon, title, text, action) =>
    `<div class="join-card use-card"><span class="ic">${icon}</span><h3>${title}</h3><p>${text}</p><div class="use-act">${action}</div></div>`;
  sec.hidden = false;
  sec.innerHTML = `
    <div class="block-head"><h2 id="h-use">Bạn muốn sử dụng chiến thuật này như thế nào?</h2></div>
    <div class="join">
      ${card(ICON_ZALO, 'Nhận tín hiệu',
    zalo ? `Nhóm Zalo <b>${esc(group)}</b>: thông báo vào lệnh, chốt lời, cắt lỗ ngay khi bot khớp.` : 'Bot này chưa có nhóm Zalo riêng. Bạn có thể xem các nhóm đang hoạt động.',
    zalo ? link('btn-outline', zalo, 'Tham gia nhóm Zalo ↗') : link('btn-outline', '/tin-hieu-zalo', 'Xem danh sách nhóm Zalo'))}
      ${card(ICON_BOOK, 'Tìm hiểu chiến thuật',
    post ? 'Cách chiến thuật hoạt động và cách cài đặt bot lên biểu đồ.' : 'Bot này chưa có bài hướng dẫn riêng. Xem các bài trong thư viện bot.',
    link('btn-outline', post || LIBRARY + (isTv ? 'tradingview/' : 'amibroker/'), post ? 'Xem bài hướng dẫn ↗' : 'Xem thư viện bot ↗', 'use-options', 'data-track="guide"'))}
      ${card(ICON_AUTO, 'Giao dịch tự động',
    isTv
      ? 'Nối cảnh báo TradingView của bạn với tài khoản Entrade bằng công cụ mã nguồn mở. Cần gói TradingView trả phí có webhook; hãy thử demo trước.'
      : 'Công cụ kết nối Entrade hiện chỉ nhận cảnh báo từ TradingView, chưa hỗ trợ trực tiếp bot Amibroker.',
    link(isTv ? 'cta' : 'btn-outline', AUTO_TOOL, isTv ? 'Giao dịch tự động ↗' : 'Xem công cụ cho TradingView ↗'))}
    </div>`;
}

// ---------- Máy tính khối lượng ----------
function initCalc() {
  const cap = $('c-cap');
  const parseVnd = (s) => Number(String(s).replace(/[^\d]/g, '')) || 0;
  cap.addEventListener('blur', () => { cap.value = new Intl.NumberFormat('vi-VN').format(parseVnd(cap.value)); });
  const p = state.bot.position || {};
  if (isNum(p.open_price) && isNum(p.current_sl) && Math.abs(p.open_price - p.current_sl) > 0) $('c-sl').value = Math.abs(p.open_price - p.current_sl).toFixed(1);
  const update = () => {
    const capital = parseVnd(cap.value);
    const risk = capital * (Number($('c-risk').value) / 100);
    const sl = Math.max(0.1, Number($('c-sl').value) || 0);
    const nRisk = Math.floor(risk / (sl * POINT_VALUE));
    $('c-out-risk').textContent = new Intl.NumberFormat('vi-VN').format(Math.round(risk)) + ' đ';
    const price = state.price && isNum(state.price.price) ? Number(state.price.price) : null;
    const im = Number($('c-im').value) / 100;
    if (price && im > 0) {
      const perContract = price * POINT_VALUE * im;
      const nMargin = Math.floor(capital / perContract);
      const nSafe = Math.min(nRisk, nMargin);
      $('c-out-n').textContent = `${nSafe} HĐ`;
      $('c-out-n-lbl').textContent = nRisk > nMargin
        ? `hợp đồng tối đa (giới hạn ký quỹ; rủi ro cho phép ${nRisk} HĐ)`
        : 'hợp đồng tối đa (theo rủi ro & ký quỹ)';
      $('c-out-margin').textContent = `${nMargin} HĐ`;
      $('c-out-im').textContent = new Intl.NumberFormat('vi-VN').format(Math.round(perContract)) + ' đ';
    } else {
      $('c-out-n').textContent = `${nRisk} HĐ`;
      $('c-out-n-lbl').textContent = 'hợp đồng tối đa theo rủi ro';
      $('c-out-margin').textContent = '–';
      $('c-out-im').textContent = '–';
    }
  };
  ['input', 'change'].forEach((ev) => ['c-cap', 'c-risk', 'c-sl', 'c-im'].forEach((id) => $(id).addEventListener(ev, update)));
  update();
  state.updateCalc = update;
}

// ---------- Realtime ----------
function onPrice(p) {
  if (!p || !isNum(p.price)) return;
  state.price = p;
  const pos = state.bot && state.bot.position;
  if (pos && sideOf(pos.current_side)) {
    const fp = floatPts(pos.current_side, pos.open_price, p.price);
    const el = $('pos-float');
    if (el && fp !== null) { el.textContent = fmtSigned(fp); el.className = `val num ${tone(fp)}`; $('pos-money').textContent = fmtMoneyShort(fp) + '/HĐ'; }
  }
  if (state.updateCalc) state.updateCalc();
}
function onFeedState(s) {
  const el = $('feed-status'), sess = marketSession();
  if (s === 'live') { el.className = 'status ' + (sess.open ? 'live' : ''); el.textContent = sess.open ? 'Trực tiếp' : sess.label; }
  else if (s === 'stale') { el.className = 'status stale'; el.textContent = 'Đang kết nối lại'; }
  else { el.className = 'status error'; el.textContent = 'Mất kết nối giá'; }
}

async function refresh() {
  try {
    const j = await api(`/api/v1/bots/${encodeURIComponent(state.bot.bot_id)}`);
    if (j.ok && j.bot) {
      state.bot = j.bot;
      renderPosition();
      if (state.allSignals) {
        const js = await api(`/api/v1/bots/${encodeURIComponent(state.bot.bot_id)}/signals?limit=1000`);
        if (js && js.ok && Array.isArray(js.signals)) state.allSignals = js.signals;
      }
      renderKpis();
      renderSignals();
      renderUseOptions(state.bot);
      if (state.tab === 'pnl') renderPnlTab();
      renderIntradayChart();
    }
  } catch { /* giữ dữ liệu cũ */ }
  setTimeout(refresh, !document.hidden && marketSession().open ? 20000 : 120000);
}

async function init() {
  initTheme();
  initQuickSearch();
  try {
    state.bot = await loadBot();
  } catch (e) {
    $('bot-name').textContent = 'Không tìm thấy bot';
    $('bot-desc').innerHTML = 'Mã bot không tồn tại hoặc dữ liệu tạm thời không truy cập được. <a href="/">Quay lại bảng xếp hạng</a>.';
    $('feed-status').className = 'status error'; $('feed-status').textContent = 'Lỗi dữ liệu';
    return;
  }
  // Mặc định mở kỳ có dữ liệu gần nhất: 1 phiên (hôm nay) nếu đã có lệnh, ngược lại Tất cả
  const sc = state.bot.scores || {};
  state.chartRange = Number((sc.daily || {}).total_trades) > 0 ? 'day' : 'all';
  state.period = RANGE_TO_PERIOD[state.chartRange] || 'all';
  const todayStr = vnDayKey(new Date());
  state.chartTo = todayStr;
  state.chartFrom = shiftVnDay(todayStr, -6);
  const applyRangeChange = () => {
    state.period = RANGE_TO_PERIOD[state.chartRange] || 'all';
    renderKpis();
    renderIntradayChart();
  };
  document.querySelectorAll('#period-seg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chartRange = btn.dataset.range;
      applyRangeChange();
    });
  });
  renderHead(state.bot);
  renderPosition();
  renderKpis();
  renderIntradayChart();
  renderSignals();
  renderUseOptions(state.bot);
  initCalc();
  if ($('intraday-date')) {
    $('intraday-date').addEventListener('change', (e) => {
      state.intradayDay = e.target.value;
      applyRangeChange();
    });
  }
  if ($('chart-res')) {
    $('chart-res').addEventListener('change', (e) => {
      state.chartRes = e.target.value;
      renderIntradayChart();
    });
  }
  const onCustomDate = () => {
    state.chartFrom = $('chart-from') ? $('chart-from').value : state.chartFrom;
    state.chartTo = $('chart-to') ? $('chart-to').value : state.chartTo;
    applyRangeChange();
  };
  if ($('chart-from')) $('chart-from').addEventListener('change', onCustomDate);
  if ($('chart-to')) $('chart-to').addEventListener('change', onCustomDate);
  document.querySelectorAll('#log-tabs [role="tab"]').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });
  document.querySelectorAll('#pnl-gran-seg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.gran = btn.dataset.gran;
      document.querySelectorAll('#pnl-gran-seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
      renderPnlTab();
    });
  });
  $('csv-btn').addEventListener('click', exportCsv);
  api('/api/v1/market/price').then((j) => { if (j && j.ok && j.data) onPrice(j.data); }).catch(() => {});
  priceFeed(onPrice, onFeedState);
  votes.loadAll();
  setTimeout(refresh, 20000);
}

init();
