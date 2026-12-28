/* =====================================================================
 * UMAPATI GREENEQUIP INDIA LLP — Stock, FIFO Lot, 5 Workflows & A4 Sticker ERP
 * 100% Offline • Zero External Dependencies • Mobile & PC Friendly
 * ===================================================================== */

const state = {
  tab: 'dashboard',
  meta: null,
  dashboard: null,
  items: [],
  lots: [],
  activeWorkflow: 'TD',
  stickerQueue: [], // [{ lot, copies, startNo }]
  startSlot: 1,     // 1..6 (for reusing half-printed A4 sticker sheets!)
  useSubSerial: true,
  ledgerOrder: 'desc',
  ledgerFilters: { item_id: '', workflow: '', direction: '', q: '' },
  monthlyMonth: '',
  monthlyRows: [],
  monthlySearch: '',
  monthlyWf: '',
  monthlyCat: '',
  physicalCounts: {},   // { item_id: string }
  physicalDirty: {},    // { item_id: true }
  physicalSaveState: '',
  lastCreatedLot: null,
  outwardWfFilter: '',
  outwardCatFilter: '',
  outwardSubTab: 'lots', // 'lots' | 'challans'
  challans: [],
  challanFrom: '',
  challanTo: '',
  challanQ: '',
  itemsWfFilter: '',
  itemsCatFilter: '',
};

const UNITS = ['Nos', 'Pcs', 'Kg', 'Gm', 'Ton', 'Mtr', 'Ft', 'Ltr', 'Pipe', 'Length', 'Sheet', 'Roll', 'Bag', 'Box', 'Bundle', 'Packet', 'Set', 'Coil', 'Drum', 'Loose'];
const PACK_UNITS = ['Roll', 'Box', 'Bag', 'Packet', 'Bundle', 'Coil', 'Pipe', 'Length', 'Sheet', 'Drum', 'Crate', 'Set', 'Loose', 'Piece'];

// ---------------- Helpers (Dual-Mode: Live Server OR Offline Standalone Browser) ----------------
let _useLocalMode = location.protocol === 'file:';
let _installPromptEvent = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _installPromptEvent = e;
});

async function api(url, opts = {}) {
  if (_useLocalMode && typeof window.localApi === 'function') {
    return window.localApi(url, opts);
  }
  try {
    const { headers: optHeaders, ...restOpts } = opts;
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...restOpts,
      headers: { 'Content-Type': 'application/json', ...(optHeaders || {}) },
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json') && typeof window.localApi === 'function') {
      _useLocalMode = true;
      return window.localApi(url, opts);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  } catch (err) {
    if (typeof window.localApi === 'function' && (err instanceof TypeError || /Failed to fetch|NetworkError/i.test(String(err)))) {
      _useLocalMode = true;
      return window.localApi(url, opts);
    }
    throw err;
  }
}

function getSavedPublicUrl() {
  if (location.protocol.startsWith('http') && !/^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)) {
    return location.href.split('#')[0];
  }
  return (localStorage.getItem('umapati_public_url') || '').trim();
}

function savePublicUrlAndRefresh() {
  const val = (document.getElementById('share-public-url')?.value || '').trim();
  localStorage.setItem('umapati_public_url', val);
  toast(val ? 'Live App URL saved!' : 'Saved URL cleared.');
  openShareInstallModal();
}

function companyName() {
  return (state.meta && state.meta.settings && state.meta.settings.company_name) || 'Umapati Greenequip India LLP';
}

function openShareInstallModal() {
  const liveUrl = getSavedPublicUrl();
  const isLocalFile = !liveUrl;
  const cname = companyName();
  const msg = liveUrl
    ? `${cname} — Stock, FIFO Lot, 5 Workflows & A4 Sticker ERP:\n${liveUrl}\n\nOpen in Chrome / Safari and tap "Install App / Add to Home Screen".`
    : `${cname} — Stock, FIFO Lot, 5 Workflows & A4 Sticker ERP App.\nPlease open the attached HTML file in Chrome / Safari.`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(`${cname} — Stock & Sticker Web App`)}&body=${encodeURIComponent(msg)}`;
  const modeNote = _useLocalMode
    ? 'Standalone Browser Mode (Data saved inside this device — use Backup/Restore to sync).'
    : 'Live Server Mode (SQLite DB shared across all devices on this Wi-Fi).';
  openModal(`
    <div class="modal-head">
      <div><h3>Install &amp; Share Web App</h3><div class="muted">${esc(modeNote)}</div></div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    ${isLocalFile ? `
      <div class="info-bar" style="background:#fef3c7; border-color:#fcd34d; color:#92400e;">
        <strong>⚠️ નોંધ:</strong> અત્યારે તમે લોકલ ફાઈલ (<code>file://</code>) પરથી શેર કરી રહ્યા છો. બ્રાઉઝર WhatsApp Web માં ફાઈલ જાતે attach કરી શકતું નથી — એટલે Live Public Link નીચે સેવ કરો અથવા <code>Angreez_Greenhouse_App.html</code> જાતે attach કરો.
      </div>
    ` : ''}
    <div style="display:grid; gap:10px;">
      <label class="field">Live Public App URL (GitHub Pages / Netlify / HTTPS)
        <div style="display:flex; gap:6px;">
          <input id="share-public-url" value="${esc(liveUrl)}" placeholder="https://yashmpatel.github.io/angreez-greenhouse/" />
          <button type="button" class="btn btn-secondary btn-sm" onclick="savePublicUrlAndRefresh()">Save</button>
        </div>
      </label>
      <button class="btn btn-success" style="padding:12px; font-size:15px;" onclick="triggerPwaInstall()">
        📲 Install App on this PC / Laptop / Mobile
      </button>
      <a class="btn" style="background:#16a34a; padding:12px; text-decoration:none; text-align:center;" href="${waHref}" target="_blank" rel="noopener">
        💬 ${liveUrl ? 'Share Live Link on WhatsApp' : 'Open WhatsApp (Then Attach .html File)'}
      </a>
      <a class="btn btn-primary" style="padding:12px; text-decoration:none; text-align:center;" href="${mailHref}">
        ✉️ ${liveUrl ? 'Share Live Link via Email' : 'Open Email (Then Attach .html File)'}
      </a>
      ${liveUrl ? `<button class="btn btn-secondary" style="padding:11px;" onclick="copyShareUrl()">🔗 Copy Live App Link</button>` : ''}
      <button class="btn btn-secondary" style="padding:11px;" onclick="downloadBackup()">
        💾 Download Stock Data Backup (JSON)
      </button>
      <div class="info-bar" style="margin:2px 0 0;">
        <strong>iPhone / iPad (Safari):</strong> Tap <strong>Share (↑)</strong> → <strong>Add to Home Screen</strong>.
      </div>
    </div>
  `);
}

function copyShareUrl() {
  const url = getSavedPublicUrl();
  if (!url) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(() => toast('App link copied!')).catch(() => prompt('Copy link:', url));
  } else {
    prompt('Copy link:', url);
  }
}

async function triggerPwaInstall() {
  if (_installPromptEvent) {
    _installPromptEvent.prompt();
    await _installPromptEvent.userChoice.catch(() => {});
    _installPromptEvent = null;
    return;
  }
  toast('Browser Menu (⋮) → "Install app" or "Add to Home screen" par click karo.');
}

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

function fmtQty(n) {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return '0';
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(3).replace(/\.?0+$/, '');
}

function fmtDate(d) {
  if (!d) return '—';
  const parts = String(d).slice(0, 10).split('-');
  if (parts.length !== 3) return d;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parts[2]}-${months[parseInt(parts[1], 10) - 1] || parts[1]}-${parts[0]}`;
}

function formatPackBadge(lot) {
  const pu = (lot.pack_unit || '').trim();
  const pq = Number(lot.pack_qty_per || 0);
  const pc = Number(lot.pack_count || 0);
  const lq = Number(lot.loose_qty || 0);
  const unit = (lot.unit || '').trim();
  if (pu && pq > 0) {
    let txt = `1 ${pu} = ${fmtQty(pq)} ${unit}`;
    if (pc > 0) {
      txt += lq > 0 ? ` (${pc} ${pu} + ${fmtQty(lq)} loose)` : ` (${pc} ${pu})`;
    }
    return txt;
  }
  return lot.packing_info || lot.specs || '—';
}

function toast(msg, isErr = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast no-print${isErr ? ' error' : ''}`;
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
}

function wfMeta(code) {
  return (state.meta && state.meta.workflows[code]) || { code, label: code, short: code, color: '#0f172a', desc: '', stages: ['RM', 'FG'] };
}

function monthColor(dt) {
  const m = String(parseInt(String(dt || '').split('-')[1] || '12', 10));
  return (state.meta && state.meta.month_colors[m]) || { hex: '#0f172a', name: 'Navy', text: '#fff' };
}

function oldestLotMap() {
  const map = {};
  state.lots
    .filter((l) => l.available_qty > 0 && !l.is_void)
    .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id)
    .forEach((l) => { if (!map[l.item_id]) map[l.item_id] = l; });
  return map;
}

function totalStickerCount() {
  return state.stickerQueue.reduce((s, x) => s + (Array.isArray(x.pieceNos) && x.pieceNos.length ? x.pieceNos.length : Number(x.copies || 1)), 0);
}

function formatPieceRanges(nums) {
  if (!nums || !nums.length) return '';
  const s = [...new Set(nums.map(Number))].sort((a, b) => a - b);
  const out = [];
  let start = s[0], prev = s[0];
  for (let i = 1; i < s.length; i++) {
    if (s[i] === prev + 1) prev = s[i];
    else { out.push(prev > start ? `${start}-${prev}` : String(start)); start = prev = s[i]; }
  }
  out.push(prev > start ? `${start}-${prev}` : String(start));
  return out.join(', ');
}

function parsePieceRangeInput(text) {
  const out = new Set();
  String(text || '').split(/[,\s]+/).filter(Boolean).forEach((tok) => {
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(tok);
    if (m) {
      const a = Math.min(Number(m[1]), Number(m[2]));
      const b = Math.max(Number(m[1]), Number(m[2]));
      for (let i = a; i <= Math.min(b, a + 500); i++) if (i >= 1) out.add(i);
    } else if (/^\d+$/.test(tok)) {
      const n = Number(tok);
      if (n >= 1) out.add(n);
    }
  });
  return [...out].sort((a, b) => a - b);
}

function renderPieceSummaryBadges(l) {
  if (!l || !l.pieces_total) return '';
  const left = l.in_stock_ranges || 'None';
  const out = l.dispatched_ranges || '';
  return `<div style="margin-top:4px; display:flex; flex-wrap:wrap; gap:4px;">
    <span class="badge b-ok" title="Remaining In-Stock Piece Numbers">Left: ${esc(left)} (${l.pieces_in_stock}/${l.pieces_total})</span>
    ${out ? `<span class="badge b-bad" title="Already Dispatched Piece Numbers">Out: ${esc(out)}</span>` : ''}
  </div>`;
}

function updateStickerBadges() {
  const n = totalStickerCount();
  const top = document.getElementById('nav-sticker-count');
  const mob = document.getElementById('mnav-sticker-count');
  if (top) top.textContent = String(n);
  if (mob) {
    mob.textContent = String(n);
    mob.classList.toggle('hidden', n === 0);
  }
}

function addLotToStickerQueue(lot, copies = 1) {
  if (!lot) return;
  const existing = state.stickerQueue.find((x) => x.lot.id === lot.id);
  if (existing) {
    if (Array.isArray(existing.pieceNos) && existing.pieceNos.length) {
      existing.pieceNos = null;
      existing.pieceQtyMap = null;
      existing.copies = copies;
      existing.startNo = 1;
      existing.lot = lot;
      saveStickerQueue();
      updateStickerBadges();
      toast(`Switched ${lot.lot_number} to normal ×${copies} copies (cleared exact piece selection).`);
      return;
    }
    existing.copies += copies;
    existing.lot = lot;
  } else {
    state.stickerQueue.push({ lot, copies, startNo: 1 });
  }
  saveStickerQueue();
  updateStickerBadges();
  toast(`Added ${lot.lot_number} (×${copies}) to A4 Sticker Queue`);
}

function saveStickerQueue() {
  try {
    localStorage.setItem('umapati_sticker_queue_v2', JSON.stringify(state.stickerQueue));
  } catch {}
}

function loadStickerQueue() {
  try {
    const raw = localStorage.getItem('umapati_sticker_queue_v2');
    if (raw) state.stickerQueue = JSON.parse(raw) || [];
  } catch {}
  updateStickerBadges();
}

// ---------------- Pure Offline Code-39 Barcode SVG ----------------
const CODE39 = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw', 'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn',
  'F': 'nnwnwwnnn', 'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
  'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww', 'O': 'wnnnwnnwn',
  'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn', 'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn',
  'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw', 'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn',
  'Z': 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '/': 'nwnwnnnwn',
  '*': 'nwnnwnwnn',
};

function barcodeSVG(text) {
  const clean = '*' + String(text || '').toUpperCase().replace(/[^0-9A-Z\-. \/]/g, '-') + '*';
  let x = 2;
  const rects = [];
  for (let c = 0; c < clean.length; c++) {
    const pattern = CODE39[clean[c]] || CODE39['-'];
    for (let i = 0; i < pattern.length; i++) {
      const w = pattern[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="0" width="${w}" height="32" fill="#0f172a"/>`);
      x += w;
    }
    x += 1;
  }
  return `<svg viewBox="0 0 ${x + 2} 32" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${rects.join('')}</svg>`;
}

// ---------------- Sticker HTML Builder (With Clear Per-Pack Qty!) ----------------
function renderStickerCard(slot) {
  if (!slot) {
    return `<div class="stk-cell"><div class="lot-sticker empty-slot">EMPTY SLOT (SKIP)</div></div>`;
  }
  const lot = slot.lot ? slot.lot : slot;
  const serialNo = slot.serialNo || 1;
  const totalCopies = slot.totalCopies || 1;
  const showSerial = state.useSubSerial !== false && (totalCopies > 1 || slot.forceSerial);
  const displayLotNo = showSerial ? `${lot.lot_number}/${serialNo}` : lot.lot_number;
  const wf = wfMeta(lot.workflow);
  const mc = monthColor(lot.received_date);
  const company = companyName();
  const isFG = lot.lot_type === 'FG';
  const pu = (lot.pack_unit || '').trim();
  const pq = Number(lot.pack_qty_per || 0);
  const perPackText = (pu && pq > 0) ? `1 ${pu} = ${fmtQty(pq)} ${lot.unit}` : '';
  const packDetail = lot.packing_info || lot.specs || '—';
  const pieceTotal = Number(lot.pieces_total || 0);
  const packCount = pieceTotal > 0 ? pieceTotal : Number(lot.pack_count || 0);
  const packPill = (showSerial && pu)
    ? `${pu} #${serialNo}${packCount > 0 ? `/${packCount}` : (totalCopies > 1 ? `/${slot.endNo || totalCopies}` : '')}`
    : (showSerial ? `#${serialNo}${totalCopies > 1 ? `/${slot.endNo || totalCopies}` : ''}` : '');
  const hasExactPieceQty = slot && slot.pieceQty !== undefined && slot.pieceQty !== null;
  const qtyLabel = hasExactPieceQty ? `This ${pu || 'Piece'} Qty` : 'Lot Balance / Total';
  const qtyDisplay = hasExactPieceQty
    ? `${fmtQty(slot.pieceQty)} ${esc(lot.unit)}`
    : `${fmtQty(lot.available_qty)} ${esc(lot.unit)} ${lot.initial_qty !== lot.available_qty ? `<small>(Init ${fmtQty(lot.initial_qty)})</small>` : ''}`;
  const remainHint = (!hasExactPieceQty && lot.pieces_total > 0 && lot.in_stock_ranges)
    ? `<div style="font-size:9.5px; color:#065f46; font-weight:800;">In Stock #${esc(lot.in_stock_ranges)} (${lot.pieces_in_stock}/${lot.pieces_total})</div>`
    : '';

  const ltLabel = { RM: 'RM', WIP: 'WIP', FG: 'FG READY', TD: 'TDR' }[lot.lot_type] || lot.lot_type;
  const ltStyle = {
    RM: 'border-color:#d97706; color:#92400e; background:#fef3c7;',
    WIP: 'border-color:#7c3aed; color:#5b21b6; background:#f3e8ff;',
    FG: 'border-color:#059669; color:#065f46; background:#dcfce7;',
    TD: 'border-color:#0284c7; color:#075985; background:#e0f2fe;',
  }[lot.lot_type] || `border-color:${wf.color}; color:${wf.color};`;
  return `
    <div class="stk-cell">
    <div class="lot-sticker">
      <div class="stk-bar" style="background:${mc.hex}; color:${mc.text};">
        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:64%;">${esc(company)}</span>
        <span>${esc(wf.label.toUpperCase())} • ${esc(mc.name.toUpperCase())}</span>
      </div>
      <div class="stk-body">
        <div class="stk-lot-row">
          <span class="stk-lot-no">${esc(displayLotNo)}</span>
          <span style="display:inline-flex; gap:4px; align-items:center;">
            ${packPill ? `<span class="stk-pill" style="background:#0f172a; color:#fff; border-color:#0f172a;">${esc(packPill)}</span>` : ''}
            <span class="stk-pill" style="${ltStyle}">${esc(ltLabel)}</span>
          </span>
        </div>
        <div class="stk-item">
          <small>${esc(lot.sku)} · Stage: ${esc(lot.stage)}${lot.is_open ? ' · OPEN/CUT' : ''}</small>
          ${esc(lot.item_name)}
        </div>
        ${perPackText ? `<div style="background:#fef9c3; border:1px solid #facc15; border-radius:4px; padding:2px 6px; font-size:11px; font-weight:900; color:#713f12; text-align:center;">📦 ${esc(perPackText)}</div>` : ''}
        <div class="stk-meta-grid">
          <div><b>${qtyLabel}</b><span>${qtyDisplay}</span></div>
          <div><b>${isFG ? 'Mfg Date' : 'Stock Date'}</b><span>${fmtDate(lot.received_date)}</span></div>
          <div><b>Packing / Details</b><span style="font-size:10.5px;">${esc(packDetail)}</span></div>
          <div><b>Rack / Bin</b><span>${esc(lot.rack_location || '—')}</span></div>
          <div><b>${isFG ? 'Source / Dept' : 'Supplier / Source'}</b><span style="font-size:10.5px;">${esc(lot.party_name || '—')}</span></div>
          <div><b>Bill / Ref</b><span>${esc(lot.bill_ref || '—')}</span></div>
        </div>
        ${remainHint}
        <div class="stk-barcode">${barcodeSVG(displayLotNo)}</div>
      </div>
      <div class="stk-footer">
        <span class="chk"><span class="chk-box"></span> QC OK</span>
        <span class="chk"><span class="chk-box"></span> OPEN</span>
        <span>Rem: ________</span>
      </div>
    </div>
    </div>
  `;
}

// ---------------- Data Refresh ----------------
async function loadCore() {
  const [meta, items, lots] = await Promise.all([
    api('/api/meta'),
    api('/api/items'),
    api('/api/lots'),
  ]);
  state.meta = meta;
  state.items = items;
  state.lots = lots;
  if (!state.monthlyMonth) state.monthlyMonth = meta.today.slice(0, 7);
  document.getElementById('hdr-company').textContent = companyName();
  document.title = `${companyName()} — Stock, Workflow & A4 Sticker ERP`;
  const lotMap = Object.fromEntries(lots.map((l) => [l.id, l]));
  state.stickerQueue = state.stickerQueue
    .map((entry) => ({
      lot: lotMap[entry.lot.id] || entry.lot,
      copies: entry.copies,
      startNo: entry.startNo || 1,
      pieceNos: entry.pieceNos || null,
      pieceQtyMap: entry.pieceQtyMap || null,
    }))
    .filter((entry) => !!entry.lot && !entry.lot.is_void);
  updateStickerBadges();
}

// ---------------- Navigation ----------------
async function navigate(tab, opts = {}) {
  state.tab = tab;
  if (opts.workflow) state.activeWorkflow = opts.workflow;
  document.querySelectorAll('.nav-btn, .mnav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  try {
    await render();
  } catch (err) {
    toast(err.message, true);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openMoreMenu() {
  openModal(`
    <div class="modal-head">
      <h3>More Options</h3>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <div style="display:grid; gap:10px;">
      <button class="btn btn-secondary" style="justify-content:flex-start; padding:12px;" onclick="closeModal(); navigate('items')">📦 Stock Items &amp; Master</button>
      <button class="btn btn-secondary" style="justify-content:flex-start; padding:12px;" onclick="closeModal(); navigate('ledger')">📒 Stock Ledger (Lot Trace)</button>
      <button class="btn btn-secondary" style="justify-content:flex-start; padding:12px;" onclick="closeModal(); navigate('monthly')">📅 Monthly Stock &amp; Physical Check</button>
      <button class="btn btn-secondary" style="justify-content:flex-start; padding:12px;" onclick="closeModal(); navigate('settings')">⚙️ Settings, PIN Lock &amp; Backup</button>
      <button class="btn btn-primary" style="justify-content:flex-start; padding:12px;" onclick="closeModal(); openShareInstallModal()">📲 Install App &amp; Share (WhatsApp / Email)</button>
      <button class="btn btn-success" style="justify-content:flex-start; padding:12px;" onclick="closeModal(); openHelpGuideModal()">📖 ગુજરાતી User Guide &amp; Demo (PDF)</button>
    </div>
  `);
}

function openModal(html) {
  document.getElementById('modal-card').innerHTML = html;
  document.getElementById('modal-root').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-root').classList.add('hidden');
  const card = document.getElementById('modal-card');
  card.classList.remove('ug-modal-wide');
  card.innerHTML = '';
}

// ---------------- Master Render ----------------
async function render() {
  const main = document.getElementById('app-main');
  if (state.tab === 'dashboard') {
    await loadCore();
    state.dashboard = await api('/api/dashboard');
    main.innerHTML = renderDashboard();
  } else if (state.tab === 'inward') {
    await loadCore();
    main.innerHTML = renderInward();
  } else if (state.tab === 'outward') {
    await loadCore();
    const cp = new URLSearchParams();
    if (state.challanFrom) cp.set('from', state.challanFrom);
    if (state.challanTo) cp.set('to', state.challanTo);
    if (state.challanQ) cp.set('q', state.challanQ);
    state.challans = await api(`/api/challans${cp.toString() ? '?' + cp.toString() : ''}`).catch(() => []);
    main.innerHTML = renderOutward();
  } else if (state.tab === 'workflows') {
    await loadCore();
    const logs = await api(`/api/process-logs?workflow=${encodeURIComponent(state.activeWorkflow)}`);
    main.innerHTML = renderWorkflows(logs);
  } else if (state.tab === 'items') {
    await loadCore();
    main.innerHTML = renderItems();
  } else if (state.tab === 'ledger') {
    await loadCore();
    const params = new URLSearchParams({ order: state.ledgerOrder });
    if (state.ledgerFilters.item_id) params.set('item_id', state.ledgerFilters.item_id);
    if (state.ledgerFilters.workflow) params.set('workflow', state.ledgerFilters.workflow);
    if (state.ledgerFilters.direction) params.set('direction', state.ledgerFilters.direction);
    const moves = await api(`/api/movements?${params.toString()}`);
    main.innerHTML = renderLedger(moves);
  } else if (state.tab === 'monthly') {
    await loadCore();
    const data = await api(`/api/monthly-statement?month=${encodeURIComponent(state.monthlyMonth)}`);
    state.monthlyRows = data.rows || [];
    state.physicalCounts = {};
    state.physicalDirty = {};
    state.monthlyRows.forEach((r) => {
      if (r.physical_qty !== null && r.physical_qty !== undefined) {
        state.physicalCounts[r.item_id] = String(r.physical_qty);
      }
    });
    main.innerHTML = renderMonthly();
  } else if (state.tab === 'stickers') {
    await loadCore();
    main.innerHTML = renderStickers();
  } else if (state.tab === 'settings') {
    await loadCore();
    main.innerHTML = renderSettings();
  }
}

// ---------------- 1. DASHBOARD ----------------
function renderDashboard() {
  const d = state.dashboard;
  const cname = companyName();
  const mc = monthColor(state.meta.today);
  const lan = state.meta.lan_ips && state.meta.lan_ips[0];
  const lockBanner = (state.meta.mode === 'server' && state.meta.pin_enabled && !state.meta.authenticated) ? `
    <div class="info-bar" style="background:#fee2e2; border-color:#fca5a5; color:#991b1b; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <span>🔒 <strong>LAN PIN Lock Active:</strong> Unlock to add, edit or dispatch stock.</span>
      <button class="btn btn-danger btn-sm" onclick="navigate('settings')">Unlock with PIN →</button>
    </div>
  ` : '';

  const wfCards = Object.values(state.meta.workflows).map((wf) => {
    const info = d.workflow_summary[wf.code] || { total_active_lots: 0, stages: {} };
    const chips = wf.stages.map((st, idx) => {
      const s = info.stages[st] || { lots: 0, qty: 0 };
      const arrow = idx < wf.stages.length - 1 ? '<span style="color:#94a3b8">→</span>' : '';
      return `<span class="stage-chip ${s.lots > 0 ? 'has-lots' : ''}">${esc(st)}${s.lots > 0 ? ` (${s.lots})` : ''}</span>${arrow}`;
    }).join('');
    return `
      <div class="wf-card" style="border-top-color:${wf.color}" onclick="navigate('workflows', {workflow:'${wf.code}'})">
        <div class="wf-card-head">
          <strong>${esc(wf.label)} (${esc(wf.code)})</strong>
          <span class="badge" style="background:${wf.color}18; color:${wf.color};">${info.total_active_lots} Active Lots</span>
        </div>
        <div style="font-size:11.5px; color:#64748b; margin-bottom:6px;">${esc(wf.desc || '')}</div>
        <div class="wf-flow-line">${chips}</div>
      </div>
    `;
  }).join('');

  const recentRows = (d.recent_movements || []).map((m) => `
    <tr>
      <td>${fmtDate(m.movement_date)}</td>
      <td><span class="mono">${esc(m.lot_number)}</span></td>
      <td><strong>${esc(m.item_name)}</strong> <small class="muted">(${esc(m.sku)})</small></td>
      <td><span class="badge" style="background:${wfMeta(m.workflow).color}18; color:${wfMeta(m.workflow).color}">${esc(m.workflow)}</span></td>
      <td>${esc(m.direction)}</td>
      <td class="right" style="color:${m.qty_in > 0 ? '#059669' : '#94a3b8'}; font-weight:700">${m.qty_in > 0 ? '+' + fmtQty(m.qty_in) : '—'}</td>
      <td class="right" style="color:${m.qty_out > 0 ? '#dc2626' : '#94a3b8'}; font-weight:700">${m.qty_out > 0 ? '-' + fmtQty(m.qty_out) : '—'}</td>
    </tr>
  `).join('');

  const lowRows = (d.low_stock || []).map((it) => `
    <span class="badge b-bad">${esc(it.sku)} · ${esc(it.name)} (${fmtQty(it.total_stock)}/${fmtQty(it.min_stock)} ${esc(it.unit)})</span>
  `).join(' ');

  return `
    ${lockBanner}
    <section class="hero">
      <div class="hero-top">
        <div>
          <p class="eyebrow">${_useLocalMode ? 'OFFLINE / BROWSER PWA STOCK ERP' : 'LOCAL + MOBILE LIVE STOCK ERP'}</p>
          <h1>${esc(cname)}</h1>
          <p>
            This Month FIFO Sticker Color:
            <span class="color-dot" style="background:${mc.hex}; border-color:#fff;"></span>
            <strong style="color:#fff">${esc(mc.name)}</strong>
            ${lan ? ` &nbsp;•&nbsp; Mobile Wi-Fi: <strong style="color:#34d399">http://${esc(lan)}:${state.meta.port}</strong>` : ''}
          </p>
        </div>
        <div class="btn-row">
          <button class="btn btn-success" onclick="navigate('inward')">+ New Inward &amp; Sticker</button>
          <button class="btn btn-secondary" onclick="navigate('stickers')">Print A4 Stickers (${totalStickerCount()})</button>
        </div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card" onclick="navigate('items')"><small>Total Items</small><strong>${d.items_count}</strong><span>Master SKUs</span></div>
        <div class="kpi-card" onclick="navigate('outward')"><small>Active Lots</small><strong>${d.active_lots}</strong><span>FIFO Available</span></div>
        <div class="kpi-card" onclick="navigate('monthly')"><small>This Month Inward</small><strong>+${fmtQty(d.month_inward)}</strong><span>Total Units Added</span></div>
        <div class="kpi-card" onclick="navigate('monthly')"><small>This Month Outward</small><strong>-${fmtQty(d.month_outward)}</strong><span>Dispatched / Adjusted</span></div>
        <div class="kpi-card" onclick="navigate('outward')"><small>Open / Cut Lots</small><strong>${d.open_lots}</strong><span>Partial Rolls / Bags</span></div>
      </div>
    </section>

    <div class="quick-actions">
      <button class="qa-btn" onclick="navigate('inward')"><span class="qa-ico" style="background:#dcfce7">➕</span> Inward + Lot Sticker</button>
      <button class="qa-btn" onclick="navigate('outward')"><span class="qa-ico" style="background:#fee2e2">📤</span> FIFO Outward / Edit Lot</button>
      <button class="qa-btn" onclick="navigate('workflows', {workflow:'ASM'})"><span class="qa-ico" style="background:#ffe4e6">🧩</span> Assembly (RM→FG)</button>
      <button class="qa-btn" onclick="navigate('stickers')"><span class="qa-ico" style="background:#e0f2fe">🏷️</span> A4 6-Sticker Print</button>
      <button class="qa-btn" onclick="navigate('monthly')"><span class="qa-ico" style="background:#fef3c7">📋</span> Physical Stock Check</button>
    </div>

    ${lowRows ? `<div class="card" style="border-color:#fca5a5; background:#fef2f2;"><strong style="color:#991b1b;">⚠️ Low Stock Alerts:</strong> <div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px;">${lowRows}</div></div>` : ''}

    <div class="card">
      <div class="card-header">
        <div>
          <h2>5 Work Types → Live Pipeline to ERP</h2>
          <p>Use <strong>TD</strong> for direct buy/stock/sell items (nets, bolts, wire, clamps). Use MFG / JOB / FAB / ASM only when converting raw material into a finished product.</p>
        </div>
      </div>
      <div class="wf-grid">${wfCards}</div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>Recent Stock Movements</h3>
          <p>Every Inward, Outward, Physical Edit, Void &amp; Process step updates this unified ledger</p>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="navigate('ledger')">Open Full Ledger →</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Lot No.</th><th>Item</th><th>Flow</th><th>Type</th><th class="right">In (+)</th><th class="right">Out (-)</th></tr></thead>
          <tbody>${recentRows || '<tr><td colspan="7" class="center muted">No movements yet.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

// ---------------- 2. INWARD ----------------
function renderInward() {
  const itemOptions = state.items.map((it) =>
    `<option value="${it.id}" data-wf="${esc(it.default_workflow)}" data-cat="${esc(it.category)}" data-unit="${esc(it.unit)}" data-alt="${esc(it.alt_unit)}" data-factor="${esc(it.alt_factor || 1)}" data-rack="${esc(it.rack_default)}" data-specs="${esc(it.specs)}">${esc(it.sku)} — ${esc(it.name)} (${esc(it.unit)})</option>`
  ).join('');
  const wfOptions = Object.values(state.meta.workflows).map((w) =>
    `<option value="${w.code}" ${w.code === 'TD' ? 'selected' : ''}>${esc(w.label)} (${w.code})</option>`
  ).join('');
  const packOpts = `<option value="">— Optional —</option>` + PACK_UNITS.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  const mc = monthColor(state.meta.today);
  const recentLotBanner = state.lastCreatedLot ? `
    <div class="success-bar" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <span>✅ Saved Lot <strong>${esc(state.lastCreatedLot.lot_number)}</strong> — ${esc(state.lastCreatedLot.item_name)} (${fmtQty(state.lastCreatedLot.initial_qty)} ${esc(state.lastCreatedLot.unit)})</span>
      <div class="btn-row">
        <button class="btn btn-success btn-sm" onclick='printSingleLotNow(${state.lastCreatedLot.id})'>🖨️ Print Sticker Now</button>
        <button class="btn btn-sm" onclick="navigate('stickers')">Open A4 Queue (${totalStickerCount()})</button>
      </div>
    </div>
  ` : '';

  return `
    ${recentLotBanner}
    <div class="card">
      <div class="card-header">
        <div>
          <h2>+ Stock Inward (New FIFO Lot + Sticker)</h2>
          <p>Auto-assigns Lot # &amp; Monthly Color Tag (<span class="color-dot" style="background:${mc.hex}"></span> <strong>${esc(mc.name)}</strong>). Fill <strong>Pack Type + Qty per Pack</strong> so every sticker clearly prints e.g. <code>1 Roll = 100 Mtr</code> or <code>1 Box = 5000 Nos</code>!</p>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="openItemModal()">+ New Item Master</button>
      </div>
      <form onsubmit="submitInward(event)" class="form-grid">
        <label class="field">Stock Item *
          <select id="in-item" required onchange="onInwardItemChange()">
            <option value="">— Select Item —</option>
            ${itemOptions}
          </select>
        </label>
        <label class="field">Work Type *
          <select id="in-wf" required>${wfOptions}</select>
        </label>
        <label class="field">Lot Category *
          <select id="in-type">
            <option value="TD">TD (Trading / Direct Stock)</option>
            <option value="RM">RM (Raw Material)</option>
            <option value="FG">FG (Finished Goods)</option>
            <option value="WIP">WIP (Work in Progress)</option>
          </select>
        </label>
        <label class="field">Received / Mfg Date *
          <input id="in-date" type="date" required value="${state.meta.today}" />
        </label>
        <label class="field">Pack Type (Roll / Box / Bag / Pkt)
          <select id="in-pack-unit" onchange="autoCalcInwardQty()">${packOpts}</select>
        </label>
        <label class="field">Qty per 1 Pack <small id="in-per-hint" class="muted" style="display:inline"></small>
          <input id="in-pack-per" type="number" step="0.001" min="0" placeholder="e.g. 100 or 5000" oninput="autoCalcInwardQty()" />
        </label>
        <label class="field">Full Packs (Roll/Box/Bag Count)
          <input id="in-pack-cnt" type="number" step="1" min="0" placeholder="e.g. 10" oninput="autoCalcInwardQty()" />
        </label>
        <label class="field">Loose Qty (Extra Cut / Pcs)
          <input id="in-loose" type="number" step="0.001" min="0" placeholder="e.g. 25" oninput="autoCalcInwardQty()" />
        </label>
        <label class="field">Total Inward Qty * <small id="in-unit-hint" class="muted" style="display:inline"></small>
          <input id="in-qty" type="number" step="0.001" min="0.001" required placeholder="Auto-calculates or type directly" />
        </label>
        <label class="field">Sticker Packing Text (Auto if blank)
          <input id="in-pack" placeholder="e.g. 1 Box = 5000 Nos | 3 Box + 4100 loose" />
        </label>
        <label class="field">Supplier / Source Name
          <input id="in-party" placeholder="e.g. Opening Physical Stock / Supplier" />
        </label>
        <label class="field">Bill / Challan #
          <input id="in-bill" placeholder="e.g. INV-1042" />
        </label>
        <label class="field">Rack / Bin Location
          <input id="in-rack" placeholder="e.g. A-01" />
        </label>
        <label class="field">Grade / Batch Specs
          <input id="in-specs" placeholder="e.g. 4.2m 100 GSM White" />
        </label>
        <label class="field">Custom Lot No. (Optional)
          <input id="in-lotno" placeholder="Leave blank for Auto Lot #" />
        </label>
        <label class="field">QC Status
          <select id="in-qc">
            <option value="QC_OK">QC OK (Ready to Use)</option>
            <option value="PENDING">Pending Inspection</option>
          </select>
        </label>
        <label class="field">Sticker Copies to Queue
          <input id="in-copies" type="number" min="0" max="60" value="1" />
        </label>
        <label class="field">Remarks / Notes
          <input id="in-notes" placeholder="Optional godown note" />
        </label>
        <div class="full btn-row" style="justify-content:flex-end; margin-top:6px;">
          <button type="submit" class="btn btn-success" style="padding:11px 22px; font-size:15px;">Save Inward Lot &amp; Add to Sticker Queue</button>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h3>Active Lots (Click Edit / Sticker)</h3></div>
      ${renderLotsTable(state.lots.filter((l) => l.available_qty > 0 && !l.is_void).slice().reverse().slice(0, 30), true)}
    </div>
  `;
}

function onInwardItemChange() {
  const sel = document.getElementById('in-item');
  const opt = sel.options[sel.selectedIndex];
  if (!opt || !opt.value) return;
  document.getElementById('in-wf').value = opt.dataset.wf || 'TD';
  const cat = opt.dataset.cat || 'TD';
  document.getElementById('in-type').value = ['RM', 'TD', 'FG', 'WIP'].includes(cat) ? cat : 'TD';
  document.getElementById('in-rack').value = opt.dataset.rack || '';
  document.getElementById('in-specs').value = opt.dataset.specs || '';
  const unit = opt.dataset.unit || '';
  document.getElementById('in-unit-hint').textContent = unit ? `(${unit})` : '';
  document.getElementById('in-per-hint').textContent = unit ? `(${unit} per pack)` : '';
  const alt = opt.dataset.alt || '';
  const fac = Number(opt.dataset.factor || 0);
  if (alt && PACK_UNITS.includes(alt)) document.getElementById('in-pack-unit').value = alt;
  if (fac > 1) document.getElementById('in-pack-per').value = String(fac);
}

function autoCalcInwardQty() {
  const per = Number(document.getElementById('in-pack-per')?.value || 0);
  const cnt = Number(document.getElementById('in-pack-cnt')?.value || 0);
  const loose = Number(document.getElementById('in-loose')?.value || 0);
  if (per > 0 && (cnt > 0 || loose > 0)) {
    const total = Math.round(((per * cnt) + loose) * 1000) / 1000;
    const qtyEl = document.getElementById('in-qty');
    if (qtyEl && total > 0) qtyEl.value = String(total);
  }
}

async function submitInward(e) {
  e.preventDefault();
  const payload = {
    item_id: Number(document.getElementById('in-item').value),
    workflow: document.getElementById('in-wf').value,
    lot_type: document.getElementById('in-type').value,
    received_date: document.getElementById('in-date').value,
    pack_unit: document.getElementById('in-pack-unit').value,
    pack_qty_per: Number(document.getElementById('in-pack-per').value || 0),
    pack_count: Number(document.getElementById('in-pack-cnt').value || 0),
    loose_qty: Number(document.getElementById('in-loose').value || 0),
    qty: Number(document.getElementById('in-qty').value),
    packing_info: document.getElementById('in-pack').value,
    party_name: document.getElementById('in-party').value,
    bill_ref: document.getElementById('in-bill').value,
    rack_location: document.getElementById('in-rack').value,
    specs: document.getElementById('in-specs').value,
    lot_number: document.getElementById('in-lotno').value,
    qc_status: document.getElementById('in-qc').value,
    notes: document.getElementById('in-notes').value,
  };
  const copies = Number(document.getElementById('in-copies').value || 0);
  try {
    const lot = await api('/api/inward', { method: 'POST', body: JSON.stringify(payload) });
    state.lastCreatedLot = lot;
    if (copies > 0) addLotToStickerQueue(lot, copies);
    else toast(`Saved Lot ${lot.lot_number}`);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- 3. OUTWARD (STRICT FIFO PICKER + EDIT LOT) ----------------
function renderOutward() {
  const availLots = state.lots.filter((l) => l.available_qty > 0 && !l.is_void);
  const oldest = oldestLotMap();
  const wfOpts = Object.values(state.meta.workflows).map((w) => `<option value="${w.code}" ${state.outwardWfFilter === w.code ? 'selected' : ''}>${esc(w.label)}</option>`).join('');
  const cats = [...new Set(state.items.map((i) => i.category))].sort();
  const catOpts = cats.map((c) => `<option value="${esc(c)}" ${state.outwardCatFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('');

  const filtered = availLots.filter((l) =>
    (!state.outwardWfFilter || l.workflow === state.outwardWfFilter) &&
    (!state.outwardCatFilter || l.category === state.outwardCatFilter)
  );

  const rows = filtered.map((l) => {
    const isOldest = oldest[l.item_id]?.id === l.id;
    const mc = monthColor(l.received_date);
    const packStr = formatPackBadge(l);
    return `
      <tr>
        <td>
          <span class="color-dot" style="background:${mc.hex}" title="${esc(mc.name)}"></span>
          <span class="mono">${esc(l.lot_number)}</span>
          ${isOldest ? '<span class="badge b-fifo">OLDEST • FIFO</span>' : ''}
          ${l.is_open ? '<span class="badge b-open">OPEN/CUT</span>' : ''}
          ${renderPieceSummaryBadges(l)}
        </td>
        <td><strong>${esc(l.item_name)}</strong><br><small class="muted">${esc(l.sku)} · ${esc(l.category)} · Rack: ${esc(l.rack_location || '—')}</small></td>
        <td><small>${esc(packStr)}</small></td>
        <td><span class="badge" style="background:${wfMeta(l.workflow).color}18; color:${wfMeta(l.workflow).color}">${esc(l.workflow)}</span> · ${esc(l.stage)}</td>
        <td>${fmtDate(l.received_date)}</td>
        <td class="right"><strong>${fmtQty(l.available_qty)} ${esc(l.unit)}</strong><br><small class="muted">of ${fmtQty(l.initial_qty)}</small></td>
        <td>
          <div class="btn-row" style="flex-wrap:nowrap;">
            <button class="btn btn-danger btn-sm" onclick="openOutwardModal(${l.id})">Dispatch</button>
            <button class="btn btn-primary btn-sm" onclick="openPiecesModal(${l.id})" title="Track /1, /2, /3… Pieces">${l.pieces_total ? `Pcs (${l.pieces_in_stock})` : 'Pcs'}</button>
            <button class="btn btn-secondary btn-sm" onclick="openEditLotModal(${l.id})" title="Edit / Adjust Physical Qty">Edit</button>
            <button class="btn btn-secondary btn-sm" onclick="queueLotById(${l.id})" title="Add to A4 Sticker Queue">🏷️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const subBar = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
      <div class="wf-tabs" style="margin:0;">
        <button class="wf-tab ${state.outwardSubTab === 'lots' ? 'active' : ''}" style="${state.outwardSubTab === 'lots' ? 'background:#0f172a' : ''}" onclick="state.outwardSubTab='lots'; render()">📦 FIFO Lot Dispatch (${availLots.length})</button>
        <button class="wf-tab ${state.outwardSubTab === 'challans' ? 'active' : ''}" style="${state.outwardSubTab === 'challans' ? 'background:#0284c7' : ''}" onclick="state.outwardSubTab='challans'; render()">📋 Dispatch Challans (${(state.challans || []).length})</button>
      </div>
      <button class="btn btn-success" style="padding:10px 16px;" onclick="openCreateChallanModal()">📋 + Create Dispatch Challan (Multi-Item)</button>
    </div>
  `;

  if (state.outwardSubTab === 'challans') {
    return subBar + renderChallanRegister();
  }

  return `
    ${subBar}
    <div class="card">
      <div class="card-header">
        <div>
          <h2>- FIFO Outward / Dispatch / Edit Physical Lots (${filtered.length})</h2>
          <p>Lots are sorted <strong>OLDEST FIRST</strong> and FIFO is enforced by the server (with optional override + reason). For <strong>multiple items in one truck</strong>, click <strong>+ Create Dispatch Challan</strong> above! <em>(New stock: top <strong>+ Inward</strong> tab.)</em></p>
        </div>
      </div>
      <div class="filter-bar">
        <input id="out-search" placeholder="Search Lot, SKU, Item, Rack, Packing..." oninput="filterTableRows('out-table', this.value)" />
        <select onchange="state.outwardCatFilter=this.value; render()"><option value="">All Categories</option>${catOpts}</select>
        <select onchange="state.outwardWfFilter=this.value; render()"><option value="">All Workflows</option>${wfOpts}</select>
      </div>
      <div class="table-wrap">
        <table id="out-table">
          <thead><tr><th>Lot No. (FIFO Order)</th><th>Item / Rack</th><th>Packing / Per Unit</th><th>Workflow &amp; Stage</th><th>Date</th><th class="right">Available</th><th>Action</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7" class="center muted">No available stock lots.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

// ---------------- MULTI-ITEM DISPATCH CHALLAN & DATE-WISE REGISTER ----------------
function renderChallanRegister() {
  const list = state.challans || [];
  const rows = list.map((c) => {
    const items = c.items || [];
    const summary = items.map((it) => {
      const pcTxt = it.piece_nos ? ` [#${esc(it.piece_nos)} · ${it.piece_count} ${esc(it.pack_unit || 'pcs')}]` : '';
      return `<div><strong>${esc(it.item_name)}</strong> (${esc(it.lot_number)}) — <strong>${fmtQty(it.qty)} ${esc(it.unit)}</strong>${pcTxt}</div>`;
    }).join('');
    return `
      <tr>
        <td style="white-space:nowrap;">${fmtDate(c.challan_date)}</td>
        <td class="mono">${esc(c.challan_no)}${c.is_cancelled ? '<br><span class="badge b-bad">CANCELLED</span>' : ''}</td>
        <td><strong>${esc(c.party_name)}</strong>${c.site_or_address ? `<br><small class="muted">${esc(c.site_or_address)}</small>` : ''}</td>
        <td style="min-width:250px; font-size:12px; ${c.is_cancelled ? 'opacity:0.55; text-decoration:line-through;' : ''}">${summary || '<span class="muted">—</span>'}</td>
        <td class="center">${c.total_items} item${c.total_items === 1 ? '' : 's'}${c.total_packs > 0 ? `<br><small class="muted">${c.total_packs} pcs/box</small>` : ''}${c.total_gross_wt > 0 ? `<br><small class="muted">${fmtQty(c.total_gross_wt)} Kg</small>` : ''}</td>
        <td><small>${esc(c.vehicle_no || '—')}${c.lr_no ? `<br>LR: ${esc(c.lr_no)}` : ''}${c.driver_name ? `<br>${esc(c.driver_name)}` : ''}</small></td>
        <td>${c.invoice_ref ? `<span class="badge b-ok">${esc(c.invoice_ref)}</span>` : '<span class="badge b-warn">Pending</span>'}${!c.is_cancelled ? `<br><button class="btn btn-secondary btn-sm" style="margin-top:4px; padding:2px 7px; font-size:11px;" onclick="editChallanInvoice(${c.id})">${c.invoice_ref ? 'Edit Inv' : '+ Inv #'}</button>` : ''}</td>
        <td>
          <div class="btn-row" style="flex-wrap:nowrap;">
            <button class="btn btn-primary btn-sm" onclick="printChallan(${c.id})">🖨️ PDF</button>
            <button class="btn btn-secondary btn-sm" onclick="exportSingleChallanCSV(${c.id})">CSV</button>
            ${!c.is_cancelled ? `<button class="btn btn-danger btn-sm" onclick="cancelChallan(${c.id}, '${esc(c.challan_no)}')">Cancel</button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>📋 Dispatch Challan Register (Date-Wise • ${list.length})</h2>
          <p>Filter by date or search party/vehicle/item/invoice. Use <strong>🖨️ PDF</strong> to send to customer/driver or <strong>CSV</strong> to prepare your Sales Invoice.</p>
        </div>
        <div class="btn-row">
          <button class="btn btn-secondary btn-sm" onclick="exportChallansRegisterCSV()">⬇️ Export Register CSV</button>
        </div>
      </div>
      <div class="filter-bar">
        <label style="font-size:12px; font-weight:700; display:flex; align-items:center; gap:4px;">From <input type="date" value="${esc(state.challanFrom)}" style="width:auto;" onchange="state.challanFrom=this.value; render()" /></label>
        <label style="font-size:12px; font-weight:700; display:flex; align-items:center; gap:4px;">To <input type="date" value="${esc(state.challanTo)}" style="width:auto;" onchange="state.challanTo=this.value; render()" /></label>
        <input id="dc-search-q" placeholder="Search Challan #, Party, Item, Vehicle, Invoice..." value="${esc(state.challanQ)}" oninput="onChallanSearchInput(this)" />
        ${(state.challanFrom || state.challanTo || state.challanQ) ? `<button class="btn btn-secondary btn-sm" onclick="state.challanFrom=''; state.challanTo=''; state.challanQ=''; render()">Clear</button>` : ''}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Challan #</th><th>Customer / Party</th><th>Items, Lots &amp; Boxes / Pieces</th><th class="center">Totals</th><th>Vehicle / LR</th><th>Sales Inv #</th><th>Print / Export</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="8" class="center muted">No dispatch challans yet. Click "📋 + Create Dispatch Challan (Multi-Item)" above!</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

function onChallanSearchInput(el) {
  const val = el.value;
  clearTimeout(window._chQ);
  window._chQ = setTimeout(async () => {
    const pos = el.selectionStart ?? val.length;
    state.challanQ = val;
    await render();
    const inp = document.getElementById('dc-search-q');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(pos, pos); } catch {}
    }
  }, 280);
}

async function cancelChallan(id, no) {
  const ch = (state.challans || []).find((x) => x.id === id);
  const isPastDate = ch && ch.challan_date && ch.challan_date < (state.meta?.today || '');
  const hasInvoice = ch && !!(ch.invoice_ref && ch.invoice_ref.trim());
  const warnings = [];
  if (isPastDate) warnings.push(`⚠️ PAST-DATE CHALLAN (${fmtDate(ch.challan_date)})!`);
  if (hasInvoice) warnings.push(`⚠️ SALES INVOICE LINKED (${ch.invoice_ref})!`);
  const warnPrefix = warnings.length ? warnings.join('\n') + '\n\n' : '';

  const reason = prompt(
    `${warnPrefix}Cancel Challan ${no}?\n(Record will NOT be deleted — it is marked CANCELLED and stock/pieces are restored with an audit entry.)\n\nStep 1: Enter reason:`
  );
  if (!reason || !reason.trim()) return;

  if (isPastDate || hasInvoice) {
    const confirmWord = prompt(
      `${warnPrefix}DOUBLE CONFIRMATION REQUIRED!\nChallan: ${no} (${ch?.party_name || ''})\nReason: ${reason.trim()}\n\nVerify this dispatch really needs reversal. Type CANCEL in CAPITAL letters to proceed:`
    );
    if (confirmWord !== 'CANCEL') {
      if (confirmWord !== null) toast('Cancelled safely. Type CANCEL in capitals to reverse a past-date/invoiced challan.');
      return;
    }
  } else if (!confirm(`Confirm cancelling Challan ${no}?\nReason: ${reason.trim()}`)) {
    return;
  }

  try {
    await api(`/api/challans/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
    toast(`Cancelled ${no}. Record kept as CANCELLED & stock restored!`);
    await render();
  } catch (err) { toast(err.message, true); }
}

async function openCreateChallanModal() {
  const availLots = state.lots
    .filter((l) => l.available_qty > 0 && !l.is_void)
    .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id);
  if (!availLots.length) return toast('No available stock lots to dispatch.', true);

  window._chDraftLines = [{ lot_id: availLots[0].id, piece_nos: [], qty: '', gross_weight: '', remarks: '', fifo_override: false, override_reason: '', showPcs: false, pieces: null }];
  window._chAvailLots = availLots;

  openModal(`
    <div class="modal-head">
      <div>
        <h3>📋 Create Multi-Item Dispatch Challan</h3>
        <div class="muted">Select multiple items &amp; exact boxes/pieces — deducts stock atomically and saves to Date-Wise Register.</div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitCreateChallan(event)" class="form-grid">
      <label class="field">Challan Date *<input id="dc-date" type="date" required value="${state.meta.today}" /></label>
      <label class="field">Customer / Party Name *<input id="dc-party" required placeholder="e.g. Patel Agro Farms" /></label>
      <label class="field">Site / Delivery Address<input id="dc-site" placeholder="Village / City / Site" /></label>
      <label class="field">Vehicle / Truck #<input id="dc-veh" placeholder="e.g. GJ-05-XX-1234" /></label>
      <label class="field">Driver Name<input id="dc-drv" placeholder="Optional" /></label>
      <label class="field">LR / Transport #<input id="dc-lr" placeholder="Optional" /></label>
      <label class="field">Custom Challan # (Blank = Auto)<input id="dc-no" placeholder="Auto: DC-YYMM-001" /></label>
      <label class="field">Sales Invoice # (Optional / Later)<input id="dc-inv" placeholder="Link once invoiced" /></label>
      <div class="full" style="border:1.5px solid #cbd5e1; border-radius:10px; padding:10px; background:#f8fafc;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
          <strong>Item / Lot Lines (Select Boxes / Pieces &amp; Qty)</strong>
          <button type="button" class="btn btn-primary btn-sm" onclick="addChallanLine()">+ Add Item / Lot</button>
        </div>
        <div id="dc-lines-wrap" style="display:grid; gap:10px;"></div>
      </div>
      <div class="full info-bar" id="dc-totals-bar" style="margin:0; font-weight:800;">Total Lines: 1 · Total Packs/Boxes: 0 · Total Gross Wt: 0 Kg</div>
      <label class="field full">Challan Remarks / Weighbridge Note<input id="dc-rem" placeholder="e.g. Empty truck 4200 Kg, Loaded 5850 Kg" /></label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success" style="padding:10px 18px;">Create Challan &amp; Deduct Stock</button>
      </div>
    </form>
  `);
  const card = document.getElementById('modal-card');
  if (card) card.classList.add('ug-modal-wide');
  renderChallanLines();
}

function addChallanLine() {
  const lots = window._chAvailLots || [];
  if (!lots.length) return;
  window._chDraftLines.push({ lot_id: lots[0].id, piece_nos: [], qty: '', gross_weight: '', remarks: '', fifo_override: false, override_reason: '', showPcs: false, pieces: null });
  renderChallanLines();
}

function removeChallanLine(idx) {
  if (window._chDraftLines.length <= 1) return toast('At least 1 item line is required.', true);
  window._chDraftLines.splice(idx, 1);
  renderChallanLines();
}

async function toggleChallanLinePcs(idx) {
  const ln = window._chDraftLines[idx];
  if (!ln) return;
  ln.showPcs = !ln.showPcs;
  if (ln.showPcs && ln.pieces === null) {
    try {
      const pData = await api(`/api/lots/${ln.lot_id}/pieces`);
      ln.pieces = pData.pieces || [];
    } catch { ln.pieces = []; }
  }
  renderChallanLines();
}

function onChallanLineLotChange(idx, newLotId) {
  const ln = window._chDraftLines[idx];
  if (!ln) return;
  ln.lot_id = Number(newLotId);
  ln.piece_nos = [];
  ln.qty = '';
  ln.pieces = null;
  ln.showPcs = false;
  ln.fifo_override = false;
  ln.override_reason = '';
  renderChallanLines();
}

function toggleChallanPiece(idx, pno) {
  const ln = window._chDraftLines[idx];
  if (!ln) return;
  const set = new Set(ln.piece_nos || []);
  if (set.has(pno)) set.delete(pno); else set.add(pno);
  ln.piece_nos = [...set].sort((a, b) => a - b);
  if (ln.piece_nos.length && Array.isArray(ln.pieces)) {
    const sum = ln.pieces.filter((p) => ln.piece_nos.includes(p.piece_no)).reduce((s, p) => s + Number(p.qty || 0), 0);
    ln.qty = String(Math.round(sum * 1000) / 1000);
  }
  renderChallanLines();
}

function applyChallanPieceRange(idx, text) {
  const ln = window._chDraftLines[idx];
  if (!ln || !Array.isArray(ln.pieces)) return;
  const valid = new Set(ln.pieces.filter((p) => p.status === 'IN_STOCK').map((p) => p.piece_no));
  ln.piece_nos = parsePieceRangeInput(text).filter((n) => valid.has(n));
  if (ln.piece_nos.length) {
    const sum = ln.pieces.filter((p) => ln.piece_nos.includes(p.piece_no)).reduce((s, p) => s + Number(p.qty || 0), 0);
    ln.qty = String(Math.round(sum * 1000) / 1000);
  }
  updateChallanTotals();
  document.querySelectorAll(`[data-dc-line="${idx}"] button[data-pno]`).forEach((btn) => {
    const pno = Number(btn.dataset.pno);
    const isSel = ln.piece_nos.includes(pno);
    btn.style.background = isSel ? '#0f172a' : '#dcfce7';
    btn.style.color = isSel ? '#fff' : '#166534';
    btn.style.borderColor = isSel ? '#0f172a' : '#86efac';
  });
  const qEl = document.getElementById(`dc-qty-${idx}`);
  if (qEl && ln.piece_nos.length) qEl.value = ln.qty;
}

function renderChallanLines() {
  const wrap = document.getElementById('dc-lines-wrap');
  if (!wrap) return;
  const lots = window._chAvailLots || [];
  const oldestMap = oldestLotMap();

  wrap.innerHTML = window._chDraftLines.map((ln, idx) => {
    const lot = lots.find((l) => l.id === ln.lot_id) || lots[0];
    const oldest = oldestMap[lot.item_id];
    const needsOv = oldest && oldest.id !== lot.id;
    const opts = lots.map((l) => `<option value="${l.id}" ${l.id === lot.id ? 'selected' : ''}>${esc(l.lot_number)} — ${esc(l.item_name)} (Avail ${fmtQty(l.available_qty)} ${esc(l.unit)}${l.pieces_total ? ` · ${l.pieces_in_stock} pcs` : ''})</option>`).join('');
    const pcsHtml = ln.showPcs ? (
      ln.pieces && ln.pieces.length ? `
        <div style="margin-top:6px; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
            <small><strong>Pick /1, /2, /3…</strong> (${ln.piece_nos.length ? `Selected: #${esc(formatPieceRanges(ln.piece_nos))}` : 'None selected'})</small>
            <input placeholder="Quick e.g. 1,2,7-9" style="width:140px; padding:3px 6px; font-size:11.5px;" value="${esc(formatPieceRanges(ln.piece_nos))}" oninput="applyChallanPieceRange(${idx}, this.value)" />
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:4px; max-height:110px; overflow-y:auto;">
            ${ln.pieces.map((p) => {
              const isOut = p.status !== 'IN_STOCK';
              const isSel = ln.piece_nos.includes(p.piece_no);
              return `<button type="button" data-pno="${p.piece_no}" ${isOut ? 'disabled' : `onclick="toggleChallanPiece(${idx}, ${p.piece_no})"`}
                class="btn btn-sm" style="padding:3px 7px; font-size:11px; border:1px solid; ${isOut ? 'opacity:0.4; text-decoration:line-through; background:#fee2e2; color:#991b1b; border-color:#fca5a5;' : isSel ? 'background:#0f172a; color:#fff; border-color:#0f172a;' : 'background:#dcfce7; color:#166534; border-color:#86efac;'}">
                /${p.piece_no} (${fmtQty(p.qty)})
              </button>`;
            }).join('')}
          </div>
        </div>` : `<div style="margin-top:6px; font-size:11.5px; color:#64748b;">No numbered pieces on this lot — enter Qty directly below.</div>`
    ) : '';

    return `
      <div data-dc-line="${idx}" style="background:#fff; border:1px solid ${needsOv ? '#f59e0b' : '#cbd5e1'}; border-radius:9px; padding:9px;">
        <div style="display:grid; grid-template-columns: 2.5fr 1fr 0.9fr auto; gap:6px; align-items:end;">
          <label class="field" style="font-size:11.5px;">Item / Lot #${idx + 1}
            <select onchange="onChallanLineLotChange(${idx}, this.value)">${opts}</select>
          </label>
          <label class="field" style="font-size:11.5px;">Qty (${esc(lot.unit)})${ln.piece_nos.length ? ' 🔒' : ''}
            <input id="dc-qty-${idx}" type="number" step="0.001" min="0.001" max="${lot.available_qty}" required ${ln.piece_nos.length ? 'readonly' : ''} style="${ln.piece_nos.length ? 'background:#f1f5f9;' : ''}" value="${esc(ln.qty)}" placeholder="Qty" oninput="window._chDraftLines[${idx}].qty=this.value; updateChallanTotals()" />
          </label>
          <label class="field" style="font-size:11.5px;">Gross Wt (Kg)
            <input type="number" step="0.01" min="0" value="${esc(ln.gross_weight)}" placeholder="Opt." oninput="window._chDraftLines[${idx}].gross_weight=this.value; updateChallanTotals()" />
          </label>
          <div style="display:flex; gap:4px;">
            ${lot.pieces_total > 0 ? `<button type="button" class="btn btn-primary btn-sm" onclick="toggleChallanLinePcs(${idx})">${ln.showPcs ? 'Hide' : `Pcs${ln.piece_nos.length ? ` (${ln.piece_nos.length})` : ''}`}</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" onclick="removeChallanLine(${idx})">✕</button>
          </div>
        </div>
        ${needsOv ? `
          <div style="margin-top:6px; background:#fef3c7; border-radius:6px; padding:5px 8px; font-size:11.5px; color:#92400e; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <span>⚠️ Older lot <code>${esc(oldest.lot_number)}</code> (${fmtQty(oldest.available_qty)}) exists!</span>
            <label style="display:inline-flex; align-items:center; gap:4px; font-weight:800; cursor:pointer;"><input type="checkbox" style="width:auto;" ${ln.fifo_override ? 'checked' : ''} onchange="window._chDraftLines[${idx}].fifo_override=this.checked" /> Override FIFO</label>
            <input placeholder="Reason" style="flex:1; min-width:140px; padding:3px 6px; font-size:11.5px;" value="${esc(ln.override_reason)}" oninput="window._chDraftLines[${idx}].override_reason=this.value" />
          </div>` : ''}
        ${pcsHtml}
      </div>
    `;
  }).join('');
  updateChallanTotals();
}

function updateChallanTotals() {
  const bar = document.getElementById('dc-totals-bar');
  if (!bar) return;
  const lines = window._chDraftLines || [];
  const totalPcs = lines.reduce((s, l) => s + (l.piece_nos ? l.piece_nos.length : 0), 0);
  const totalGw = lines.reduce((s, l) => s + Number(l.gross_weight || 0), 0);
  bar.textContent = `Total Lines: ${lines.length}  ·  Total Boxes/Pieces Selected: ${totalPcs}  ·  Total Gross Wt: ${fmtQty(totalGw)} Kg`;
}

async function submitCreateChallan(e) {
  e.preventDefault();
  const payload = {
    challan_date: document.getElementById('dc-date').value,
    party_name: document.getElementById('dc-party').value.trim(),
    site_or_address: document.getElementById('dc-site').value.trim(),
    vehicle_no: document.getElementById('dc-veh').value.trim(),
    driver_name: document.getElementById('dc-drv').value.trim(),
    lr_no: document.getElementById('dc-lr').value.trim(),
    challan_no: document.getElementById('dc-no').value.trim(),
    invoice_ref: document.getElementById('dc-inv').value.trim(),
    remarks: document.getElementById('dc-rem').value.trim(),
    lines: window._chDraftLines.map((l) => ({
      lot_id: l.lot_id,
      piece_nos: l.piece_nos || [],
      qty: l.qty === '' ? null : Number(l.qty),
      gross_weight: Number(l.gross_weight || 0),
      fifo_override: !!l.fifo_override,
      override_reason: (l.override_reason || '').trim(),
    })),
  };
  try {
    const ch = await api('/api/challans', { method: 'POST', body: JSON.stringify(payload) });
    closeModal();
    state.outwardSubTab = 'challans';
    toast(`Created Challan ${ch.challan_no} (${ch.total_items} items)!`);
    await render();
    if (confirm(`Challan ${ch.challan_no} saved & stock deducted!\nOpen Print / Save PDF now?`)) {
      printChallan(ch.id);
    }
  } catch (err) {
    toast(err.message, true);
  }
}

async function editChallanInvoice(id) {
  const ch = (state.challans || []).find((x) => x.id === id);
  if (!ch) return;
  const inv = prompt(`Enter Sales Invoice # for Challan ${ch.challan_no} (${ch.party_name}):`, ch.invoice_ref || '');
  if (inv === null) return;
  try {
    await api(`/api/challans/${id}`, { method: 'PUT', body: JSON.stringify({ invoice_ref: inv.trim() }) });
    toast(`Linked Invoice # to ${ch.challan_no}`);
    await render();
  } catch (err) { toast(err.message, true); }
}

async function printChallan(id) {
  try {
    const ch = await api(`/api/challans/${id}`);
    const s = state.meta.settings || {};
    const cname = companyName();
    const rows = (ch.items || []).map((it, i) => `
      <tr>
        <td class="center">${i + 1}</td>
        <td><strong>${esc(it.item_name)}</strong><br><small>${esc(it.sku)}</small></td>
        <td class="mono">${esc(it.lot_number)}</td>
        <td>${it.pack_unit && it.pack_qty_per > 0 ? `1 ${esc(it.pack_unit)} = ${fmtQty(it.pack_qty_per)} ${esc(it.unit)}` : '—'}</td>
        <td>${it.piece_nos ? `<strong>#${esc(it.piece_nos)}</strong> (${it.piece_count} ${esc(it.pack_unit || 'pcs')})` : '—'}</td>
        <td class="right"><strong>${fmtQty(it.qty)}</strong> ${esc(it.unit)}</td>
        <td class="right">${it.gross_weight > 0 ? fmtQty(it.gross_weight) : '—'}</td>
      </tr>
    `).join('');
    document.getElementById('print-area').innerHTML = `
      <div class="stmt-print dc-print">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f172a; padding-bottom:8px; margin-bottom:10px;">
          <div>
            <h2 style="margin:0; font-size:19px;">${esc(cname)}</h2>
            ${s.address ? `<div style="font-size:10.5px;">${esc(s.address)}</div>` : ''}
            <div style="font-size:10.5px;">${s.phone ? `Ph: ${esc(s.phone)}` : ''}${s.phone && s.email ? ' &nbsp;|&nbsp; ' : ''}${s.email ? `Email: ${esc(s.email)}` : ''}</div>
          </div>
          <div style="text-align:right;">
            <div style="background:#0f172a; color:#fff; padding:4px 12px; font-weight:900; font-size:13px; border-radius:4px;">DISPATCH CHALLAN</div>
            <div style="font-size:12px; margin-top:4px;"><strong>${esc(ch.challan_no)}</strong></div>
            <div style="font-size:11px;">Date: <strong>${fmtDate(ch.challan_date)}</strong></div>
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:10px; border:1px solid #94a3b8; padding:8px; margin-bottom:10px; font-size:11px;">
          <div>
            <div><strong>Customer / Party:</strong> ${esc(ch.party_name)}</div>
            ${ch.site_or_address ? `<div><strong>Site / Address:</strong> ${esc(ch.site_or_address)}</div>` : ''}
            ${ch.invoice_ref ? `<div><strong>Sales Invoice #:</strong> ${esc(ch.invoice_ref)}</div>` : '<div><strong>Sales Invoice #:</strong> ___________________</div>'}
          </div>
          <div>
            <div><strong>Vehicle #:</strong> ${esc(ch.vehicle_no || '—')}</div>
            <div><strong>Driver:</strong> ${esc(ch.driver_name || '—')}</div>
            <div><strong>LR #:</strong> ${esc(ch.lr_no || '—')}</div>
          </div>
        </div>
        <table>
          <thead><tr><th>#</th><th>Item Name / SKU</th><th>Lot #</th><th>Packing</th><th>Boxes / Pieces</th><th class="right">Qty</th><th class="right">Gross Wt (Kg)</th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot>
            <tr style="background:#f1f5f9; font-weight:800;">
              <td colspan="4" class="right">TOTAL (${ch.total_items} Items)</td>
              <td>${ch.total_packs > 0 ? `${ch.total_packs} pcs/box` : '—'}</td>
              <td class="right">—</td>
              <td class="right">${ch.total_gross_wt > 0 ? `${fmtQty(ch.total_gross_wt)} Kg` : '—'}</td>
            </tr>
          </tfoot>
        </table>
        ${ch.remarks ? `<div style="margin-top:8px; font-size:11px;"><strong>Remarks / Weighbridge:</strong> ${esc(ch.remarks)}</div>` : ''}
        <div class="stmt-sigs">
          <div class="stmt-sig-box">Prepared By</div>
          <div class="stmt-sig-box">Driver / Receiver Sign</div>
          <div class="stmt-sig-box">Authorized Signatory</div>
        </div>
      </div>
    `;
    printWithTitle(`Challan_${ch.challan_no}_${ch.party_name}_${ch.challan_date}`);
  } catch (err) { toast(err.message, true); }
}

function exportSingleChallanCSV(id) {
  const ch = (state.challans || []).find((x) => x.id === id);
  if (!ch) return;
  const csv = [
    ['Challan No', 'Date', 'Customer', 'Site', 'Vehicle', 'Driver', 'LR No', 'Invoice Ref', 'SKU', 'Item', 'Lot No', 'Packing', 'Pieces/Boxes', 'Piece Count', 'Qty', 'Unit', 'Gross Wt (Kg)', 'Remarks'].map(csvCell).join(','),
    ...(ch.items || []).map((it) => [ch.challan_no, ch.challan_date, ch.party_name, ch.site_or_address, ch.vehicle_no, ch.driver_name, ch.lr_no, ch.invoice_ref, it.sku, it.item_name, it.lot_number, it.pack_unit && it.pack_qty_per ? `1 ${it.pack_unit}=${it.pack_qty_per}` : '', it.piece_nos, Number(it.piece_count || 0), Number(it.qty || 0), it.unit, Number(it.gross_weight || 0), it.remarks || ch.remarks].map(csvCell).join(',')),
  ].join('\n');
  downloadBlob(csv, `Challan_${ch.challan_no}_${ch.challan_date}.csv`, 'text/csv;charset=utf-8');
}

function exportChallansRegisterCSV() {
  const rows = [];
  (state.challans || []).forEach((ch) => {
    (ch.items || []).forEach((it) => {
      rows.push([ch.challan_date, ch.challan_no, ch.party_name, ch.site_or_address, ch.vehicle_no, ch.lr_no, ch.invoice_ref, it.sku, it.item_name, it.lot_number, it.piece_nos, Number(it.piece_count || 0), Number(it.qty || 0), it.unit, Number(it.gross_weight || 0)].map(csvCell).join(','));
    });
  });
  const csv = [['Date', 'Challan No', 'Customer', 'Site', 'Vehicle', 'LR No', 'Sales Invoice #', 'SKU', 'Item', 'Lot No', 'Pieces/Boxes', 'Piece Count', 'Qty', 'Unit', 'Gross Wt (Kg)'].map(csvCell).join(','), ...rows].join('\n');
  downloadBlob(csv, `Umapati_Dispatch_Challan_Register_${state.meta.today}.csv`, 'text/csv;charset=utf-8');
}

async function openOutwardModal(lotId) {
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return;
  const oldest = oldestLotMap()[lot.item_id];
  const needsOverride = oldest && oldest.id !== lot.id;

  let pieces = [];
  try {
    const pData = await api(`/api/lots/${lotId}/pieces`);
    pieces = pData.pieces || [];
  } catch {}
  window._omPieces = pieces;
  window._omSelected = new Set();

  const inStockPieces = pieces.filter((p) => p.status === 'IN_STOCK');
  const piecePickerHtml = pieces.length ? `
    <div class="full" style="background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:10px; padding:10px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
        <strong style="font-size:13px;">🎯 Pick Exact Pieces to Dispatch (${inStockPieces.length}/${pieces.length} in stock)</strong>
        <input id="om-range-in" placeholder="Quick type e.g. 1,2,7-9" style="width:170px; padding:4px 8px; font-size:12px;" oninput="applyOutwardPieceRange(this.value)" />
      </div>
      <div id="om-piece-chips" style="display:flex; flex-wrap:wrap; gap:5px; max-height:130px; overflow-y:auto;">
        ${pieces.map((p) => {
          const isOut = p.status !== 'IN_STOCK';
          return `<button type="button" data-pno="${p.piece_no}" ${isOut ? 'disabled' : `onclick="toggleOutwardPiece(${p.piece_no})"`}
            class="btn btn-sm ${isOut ? 'btn-secondary' : 'btn-secondary'}"
            style="padding:4px 8px; font-size:11.5px; ${isOut ? 'opacity:0.45; text-decoration:line-through; background:#fee2e2; color:#991b1b;' : 'background:#dcfce7; color:#166534; border-color:#86efac;'}"
            title="${isOut ? `Already dispatched ${p.dispatched_date || ''} ${p.party_name || ''}` : `In stock: ${fmtQty(p.qty)} ${lot.unit} ${p.notes || ''}`}">
            /${p.piece_no} <small>(${fmtQty(p.qty)})</small>
          </button>`;
        }).join('')}
      </div>
      <div id="om-piece-summary" style="font-size:12px; color:#475569; margin-top:6px;">Tap pieces above (or leave blank to dispatch custom partial qty).</div>
    </div>
  ` : '';

  openModal(`
    <div class="modal-head">
      <div>
        <small class="muted">${esc(lot.workflow)} • ${esc(lot.stage)}</small>
        <h3>Outward / Issue: ${esc(lot.lot_number)}</h3>
        <div class="muted">${esc(lot.item_name)} — Available: <strong>${fmtQty(lot.available_qty)} ${esc(lot.unit)}</strong></div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    ${needsOverride ? `
      <div class="info-bar" style="background:#fef3c7; border-color:#f59e0b; color:#92400e;">
        <strong>⚠️ FIFO Alert:</strong> Older lot <code>${esc(oldest.lot_number)}</code> (${fmtDate(oldest.received_date)}, Avail: <strong>${fmtQty(oldest.available_qty)} ${esc(lot.unit)}</strong>) is still in stock. Dispatch the oldest lot first, OR tick <strong>Override FIFO</strong> below with a reason.
      </div>
    ` : ''}
    <form onsubmit="submitOutward(event, ${lot.id}, ${needsOverride ? 'true' : 'false'})" class="form-grid">
      ${piecePickerHtml}
      <label class="field">Type *
        <select id="om-dir">
          <option value="OUTWARD">Outward / Customer Dispatch</option>
          <option value="ISSUE">Internal Issue (Floor / Site)</option>
          <option value="SCRAP">Scrap / Damage / Loss</option>
          <option value="ADJUSTMENT">Physical Stock Adjustment (-)</option>
        </select>
      </label>
      <label class="field">Date *
        <input id="om-date" type="date" required value="${state.meta.today}" />
      </label>
      <label class="field">Quantity to Out * (Max ${fmtQty(lot.available_qty)})
        <input id="om-qty" type="number" step="0.001" min="0.001" max="${lot.available_qty}" required value="${inStockPieces.length ? '' : lot.available_qty}" placeholder="Select pieces or type qty" />
      </label>
      <label class="field">Customer / Party / Site
        <input id="om-party" placeholder="Party or Department Name" />
      </label>
      <label class="field">Challan / Invoice / LR #
        <input id="om-doc" placeholder="e.g. CH-401" />
      </label>
      <label class="field">Vehicle / Truck #
        <input id="om-veh" placeholder="e.g. GJ-05-XX-1234" />
      </label>
      ${needsOverride ? `
        <div class="full" style="background:#fffbeb; border:1px solid #fcd34d; border-radius:9px; padding:10px;">
          <label style="display:flex; align-items:center; gap:8px; font-weight:800; color:#92400e; cursor:pointer; margin-bottom:6px;">
            <input id="om-fifo-ov" type="checkbox" style="width:auto;" />
            Override FIFO (Dispatch this newer lot instead of ${esc(oldest.lot_number)})
          </label>
          <input id="om-fifo-reason" placeholder="Required reason (e.g. Customer asked specific roll width / partial cut)" />
        </div>
      ` : ''}
      <label class="field full">Remarks (e.g. Gross Weight / Partial Pack Note)
        <input id="om-rem" placeholder="Optional note" />
      </label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-danger">Confirm Outward</button>
      </div>
    </form>
  `);
}

function syncOutwardPieceUI() {
  const pieces = window._omPieces || [];
  const sel = window._omSelected || new Set();
  let sum = 0;
  document.querySelectorAll('#om-piece-chips button[data-pno]').forEach((btn) => {
    const pno = Number(btn.dataset.pno);
    const p = pieces.find((x) => x.piece_no === pno);
    if (!p || p.status !== 'IN_STOCK') return;
    const isSel = sel.has(pno);
    btn.style.background = isSel ? '#0f172a' : '#dcfce7';
    btn.style.color = isSel ? '#ffffff' : '#166534';
    btn.style.borderColor = isSel ? '#0f172a' : '#86efac';
    if (isSel) sum += Number(p.qty || 0);
  });
  const qtyEl = document.getElementById('om-qty');
  const sumEl = document.getElementById('om-piece-summary');
  if (sel.size > 0) {
    const r = Math.round(sum * 1000) / 1000;
    if (qtyEl) { qtyEl.value = String(r); qtyEl.readOnly = true; qtyEl.style.background = '#f1f5f9'; }
    if (sumEl) {
      const rem = pieces.filter((p) => p.status === 'IN_STOCK' && !sel.has(p.piece_no)).map((p) => p.piece_no);
      sumEl.innerHTML = `<strong style="color:#0f172a;">Dispatching: #${esc(formatPieceRanges([...sel]))}</strong> (${sel.size} pcs = <strong>${fmtQty(r)}</strong> 🔒) &nbsp;·&nbsp; <span style="color:#065f46;">Will Remain: #${esc(formatPieceRanges(rem) || 'None')}</span>`;
    }
  } else {
    if (qtyEl) { qtyEl.readOnly = false; qtyEl.style.background = ''; }
    if (sumEl) sumEl.textContent = 'Tap pieces above (or leave blank to dispatch custom partial qty).';
  }
}

function toggleOutwardPiece(pno) {
  if (!window._omSelected) window._omSelected = new Set();
  if (window._omSelected.has(pno)) window._omSelected.delete(pno);
  else window._omSelected.add(pno);
  syncOutwardPieceUI();
}

function applyOutwardPieceRange(text) {
  const pieces = window._omPieces || [];
  const validInStock = new Set(pieces.filter((p) => p.status === 'IN_STOCK').map((p) => p.piece_no));
  window._omSelected = new Set(parsePieceRangeInput(text).filter((n) => validInStock.has(n)));
  syncOutwardPieceUI();
}

async function submitOutward(e, lotId, needsOverride) {
  e.preventDefault();
  const payload = {
    lot_id: lotId,
    direction: document.getElementById('om-dir').value,
    movement_date: document.getElementById('om-date').value,
    qty: Number(document.getElementById('om-qty').value),
    party_name: document.getElementById('om-party').value,
    doc_ref: document.getElementById('om-doc').value,
    vehicle_no: document.getElementById('om-veh').value,
    remarks: document.getElementById('om-rem').value,
  };
  if (window._omSelected && window._omSelected.size > 0) {
    payload.piece_nos = [...window._omSelected].sort((a, b) => a - b);
  }
  if (needsOverride) {
    payload.fifo_override = !!document.getElementById('om-fifo-ov')?.checked;
    payload.override_reason = (document.getElementById('om-fifo-reason')?.value || '').trim();
  }
  try {
    const updated = await api('/api/outward', { method: 'POST', body: JSON.stringify(payload) });
    closeModal();
    const remTxt = updated.pieces_total ? ` | In Stock: #${updated.in_stock_ranges || 'None'}` : '';
    toast(`Dispatched from ${updated.lot_number}. Bal: ${fmtQty(updated.available_qty)} ${updated.unit}${remTxt}`);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- SUB-LOT PIECES MANAGER (/1, /2, /3...) ----------------
async function openPiecesModal(lotId) {
  try {
    const data = await api(`/api/lots/${lotId}/pieces`);
    const lot = data.lot;
    const pieces = data.pieces || [];
    const inStock = pieces.filter((p) => p.status === 'IN_STOCK');
    const outPcs = pieces.filter((p) => p.status !== 'IN_STOCK');
    const hasOut = outPcs.length > 0;
    const rows = pieces.map((p) => {
      const isOut = p.status !== 'IN_STOCK';
      return `
        <tr style="${isOut ? 'background:#fef2f2; color:#7f1d1d;' : ''}">
          <td class="mono">/${p.piece_no}</td>
          <td class="right"><strong>${fmtQty(p.qty)} ${esc(lot.unit)}</strong></td>
          <td>${isOut ? `<span class="badge b-bad">DISPATCHED</span>` : `<span class="badge b-ok">IN STOCK</span>`}</td>
          <td><small>${isOut ? `${fmtDate(p.dispatched_date)} ${esc(p.party_name || '')} ${esc(p.doc_ref || '')}` : esc(p.notes || 'Ready')}</small></td>
          <td class="right">
            <button class="btn btn-secondary btn-sm" onclick="togglePieceStatus(${lot.id}, ${p.piece_no}, '${isOut ? 'IN_STOCK' : 'DISPATCHED'}')">${isOut ? 'Restore' : 'Mark Out'}</button>
          </td>
        </tr>
      `;
    }).join('');

    openModal(`
      <div class="modal-head">
        <div>
          <small class="muted">${esc(lot.sku)} · Bal: ${fmtQty(lot.available_qty)} ${esc(lot.unit)}</small>
          <h3>Pieces (/1, /2, /3…): ${esc(lot.lot_number)}</h3>
          <div class="muted">${esc(lot.item_name)}</div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
      </div>
      ${pieces.length ? `
        <div class="info-bar" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <strong>🟢 In Stock:</strong> #${esc(formatPieceRanges(inStock.map((p) => p.piece_no)) || 'None')} (${inStock.length}/${pieces.length})
            ${outPcs.length ? `<br><strong>🔴 Dispatched:</strong> #${esc(formatPieceRanges(outPcs.map((p) => p.piece_no)))}` : ''}
          </div>
          ${inStock.length ? `<button class="btn btn-success btn-sm" onclick="queueRemainingPieces(${lot.id})">🏷️ Queue Remaining (${inStock.length})</button>` : ''}
        </div>
        <div class="table-wrap" style="max-height:260px; overflow-y:auto; margin-bottom:12px;">
          <table>
            <thead><tr><th>Piece</th><th class="right">Qty</th><th>Status</th><th>Details</th><th class="right">Toggle</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      ` : `<div class="info-bar">No numbered pieces created yet for this lot. Generate below so you can track exactly which <code>/1, /2, /3…</code> are dispatched vs remaining!</div>`}

      ${!hasOut ? `
        <details ${pieces.length ? '' : 'open'} style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:10px; margin-bottom:10px;">
          <summary style="cursor:pointer; font-weight:800;">⚡ Auto-Generate Pieces from Equal Packing (e.g. 10 × 100 Mtr)</summary>
          <form onsubmit="generateLotPieces(event, ${lot.id})" class="form-grid" style="margin-top:8px;">
            <label class="field">Number of Full Packs<input id="gp-cnt" type="number" min="1" max="300" required value="${esc(lot.pack_count || 1)}" /></label>
            <label class="field">Qty per Pack (${esc(lot.unit)})<input id="gp-per" type="number" step="0.001" min="0.001" required value="${esc(lot.pack_qty_per || lot.available_qty)}" /></label>
            <label class="field">Extra Loose Qty (Optional)<input id="gp-loose" type="number" step="0.001" min="0" value="${esc(lot.loose_qty || 0)}" /></label>
            <div style="display:flex; align-items:end;"><button type="submit" class="btn btn-primary" style="width:100%;">Generate Pieces</button></div>
          </form>
        </details>
        <details style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:10px;">
          <summary style="cursor:pointer; font-weight:800;">📋 Paste Unequal Roll/Cut Weights (e.g. 38.6, 40.1, 38…)</summary>
          <form onsubmit="generateLotPiecesFromList(event, ${lot.id})" style="margin-top:8px; display:grid; gap:8px;">
            <textarea id="gp-list" rows="2" placeholder="Paste comma-separated numbers e.g. 38.6, 40.1, 38, 39.9, 18.2"></textarea>
            <button type="submit" class="btn btn-primary btn-sm" style="justify-self:end;">Create Pieces from List</button>
          </form>
        </details>
      ` : `<div class="muted" style="font-size:12px;">Note: Toggle buttons above change piece checklist only (use <strong>Dispatch</strong> / <strong>Edit Lot</strong> to adjust total stock balance).</div>`}
    `);
  } catch (err) {
    toast(err.message, true);
  }
}

async function generateLotPieces(e, lotId) {
  e.preventDefault();
  try {
    await api(`/api/lots/${lotId}/pieces`, {
      method: 'POST',
      body: JSON.stringify({
        mode: 'generate',
        pack_count: Number(document.getElementById('gp-cnt').value),
        pack_qty_per: Number(document.getElementById('gp-per').value),
        loose_qty: Number(document.getElementById('gp-loose').value || 0),
      }),
    });
    toast('Pieces generated!');
    await render();
    openPiecesModal(lotId);
  } catch (err) { toast(err.message, true); }
}

async function generateLotPiecesFromList(e, lotId) {
  e.preventDefault();
  const raw = document.getElementById('gp-list').value;
  const qtys = raw.split(/[,\n\s]+/).map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0);
  if (!qtys.length) return toast('Enter valid comma-separated positive numbers.', true);
  try {
    await api(`/api/lots/${lotId}/pieces`, { method: 'POST', body: JSON.stringify({ mode: 'from_list', qtys }) });
    toast(`Created ${qtys.length} numbered pieces!`);
    await render();
    openPiecesModal(lotId);
  } catch (err) { toast(err.message, true); }
}

async function togglePieceStatus(lotId, pieceNo, nextStatus) {
  try {
    await api(`/api/lots/${lotId}/pieces`, { method: 'POST', body: JSON.stringify({ mode: 'toggle', piece_no: pieceNo, status: nextStatus }) });
    await render();
    openPiecesModal(lotId);
  } catch (err) { toast(err.message, true); }
}

async function queueRemainingPieces(lotId) {
  try {
    const data = await api(`/api/lots/${lotId}/pieces`);
    const lot = data.lot;
    const inStock = (data.pieces || []).filter((p) => p.status === 'IN_STOCK');
    if (!inStock.length) return toast('No remaining in-stock pieces.', true);
    const pieceNos = inStock.map((p) => p.piece_no);
    const pieceQtyMap = {};
    inStock.forEach((p) => { pieceQtyMap[p.piece_no] = p.qty; });
    state.stickerQueue = state.stickerQueue.filter((x) => x.lot.id !== lot.id);
    state.stickerQueue.push({ lot, copies: pieceNos.length, startNo: pieceNos[0], pieceNos, pieceQtyMap });
    saveStickerQueue();
    updateStickerBadges();
    closeModal();
    toast(`Queued remaining ${pieceNos.length} stickers (#${formatPieceRanges(pieceNos)})!`);
    navigate('stickers');
  } catch (err) { toast(err.message, true); }
}

// ---------------- EDIT LOT & VOID LOT MODAL ----------------
function openEditLotModal(lotId) {
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return;
  const packOpts = `<option value="">— None —</option>` +
    ([...new Set([lot.pack_unit, ...PACK_UNITS].filter(Boolean))].map((p) => `<option value="${esc(p)}" ${p === lot.pack_unit ? 'selected' : ''}>${esc(p)}</option>`).join(''));
  openModal(`
    <div class="modal-head">
      <div>
        <small class="muted">${esc(lot.sku)} • ${esc(lot.workflow)} • ${esc(lot.stage)}</small>
        <h3>Edit Lot: ${esc(lot.lot_number)}</h3>
        <div class="muted">${esc(lot.item_name)}</div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitEditLot(event, ${lot.id})" class="form-grid">
      <label class="field">Stock Date *<input id="el-date" type="date" required value="${esc(lot.received_date)}" /></label>
      <label class="field">Physical Qty (${esc(lot.unit)}) <small class="muted" style="display:inline">${lot.is_void ? 'VOIDED (locked)' : `Current: ${fmtQty(lot.available_qty)}`}</small>
        <input id="el-qty" type="number" step="0.001" min="0" required ${lot.is_void ? 'disabled' : ''} value="${esc(lot.available_qty)}" />
      </label>
      <label class="field full">Adjustment Reason (Auto-logged in Ledger if Qty changes)
        <input id="el-reason" placeholder="e.g. Physical recount on 26-12-2026" />
      </label>
      <label class="field">Pack Type<select id="el-pu">${packOpts}</select></label>
      <label class="field">Qty per 1 Pack (${esc(lot.unit)})<input id="el-pq" type="number" step="0.001" min="0" value="${esc(lot.pack_qty_per || 0)}" /></label>
      <label class="field">Full Pack Count<input id="el-pc" type="number" step="1" min="0" value="${esc(lot.pack_count || 0)}" /></label>
      <label class="field">Loose Qty<input id="el-lq" type="number" step="0.001" min="0" value="${esc(lot.loose_qty || 0)}" /></label>
      <label class="field full">Sticker Packing Text (Leave blank to auto-format from above)
        <input id="el-pinfo" value="${esc(lot.packing_info || '')}" placeholder="e.g. 1 Roll = 100 Mtr | 4 Roll + 50 loose" />
      </label>
      <label class="field">Rack / Bin<input id="el-rack" value="${esc(lot.rack_location || '')}" /></label>
      <label class="field">QC Status
        <select id="el-qc">
          ${['QC_OK', 'PENDING', 'HOLD', 'REJECT'].map((q) => `<option value="${q}" ${lot.qc_status === q ? 'selected' : ''}>${q}</option>`).join('')}
        </select>
      </label>
      <label class="field">Supplier / Source<input id="el-party" value="${esc(lot.party_name || '')}" /></label>
      <label class="field">Bill / Ref #<input id="el-bill" value="${esc(lot.bill_ref || '')}" /></label>
      <label class="field full">Specs / Details<input id="el-specs" value="${esc(lot.specs || '')}" /></label>
      <label class="field full">Notes / Cut Piece Breakdown<textarea id="el-notes" rows="2">${esc(lot.notes || '')}</textarea></label>
      <label class="field full" style="flex-direction:row; align-items:center; gap:8px;">
        <input id="el-open" type="checkbox" style="width:auto;" ${lot.is_open ? 'checked' : ''} /> Mark as OPEN / Cut Piece Lot
      </label>
      <div class="full btn-row" style="justify-content:space-between; margin-top:6px;">
        <button type="button" class="btn btn-danger btn-sm" onclick="voidLot(${lot.id}, '${esc(lot.lot_number)}')">Void / Zero Out Lot</button>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
          <button type="submit" class="btn btn-success">Save Lot Changes</button>
        </div>
      </div>
    </form>
  `);
}

async function submitEditLot(e, lotId) {
  e.preventDefault();
  try {
    const updated = await api(`/api/lots/${lotId}`, {
      method: 'PUT',
      body: JSON.stringify({
        received_date: document.getElementById('el-date').value,
        available_qty: Number(document.getElementById('el-qty').value),
        adjust_reason: document.getElementById('el-reason').value,
        pack_unit: document.getElementById('el-pu').value,
        pack_qty_per: Number(document.getElementById('el-pq').value || 0),
        pack_count: Number(document.getElementById('el-pc').value || 0),
        loose_qty: Number(document.getElementById('el-lq').value || 0),
        packing_info: document.getElementById('el-pinfo').value,
        rack_location: document.getElementById('el-rack').value,
        qc_status: document.getElementById('el-qc').value,
        party_name: document.getElementById('el-party').value,
        bill_ref: document.getElementById('el-bill').value,
        specs: document.getElementById('el-specs').value,
        notes: document.getElementById('el-notes').value,
        is_open: document.getElementById('el-open').checked,
      }),
    });
    closeModal();
    toast(`Updated Lot ${updated.lot_number} (Bal: ${fmtQty(updated.available_qty)} ${updated.unit})`);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

async function voidLot(lotId, lotNo) {
  const reason = prompt(`Void ${lotNo}? Remaining stock will become 0 while keeping full ledger history.\nEnter reason:`);
  if (!reason || !reason.trim()) return;
  try {
    await api(`/api/lots/${lotId}/void`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
    closeModal();
    toast(`Voided lot ${lotNo} (history preserved).`);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- 4. FIVE WORKFLOWS ----------------
function renderWorkflows(logs) {
  const wfs = Object.values(state.meta.workflows);
  const wf = wfMeta(state.activeWorkflow);
  const wfLots = state.lots.filter((l) => l.workflow === wf.code && l.available_qty > 0 && !l.is_void);

  const tabs = wfs.map((w) => {
    const isAct = w.code === wf.code;
    return `<button class="wf-tab ${isAct ? 'active' : ''}" style="${isAct ? `background:${w.color}` : ''}" onclick="navigate('workflows', {workflow:'${w.code}'})">${esc(w.label)} (${w.code})</button>`;
  }).join('');

  const pipeline = wf.stages.map((st) => {
    const stLots = wfLots.filter((l) => l.stage === st);
    const stQty = stLots.reduce((s, l) => s + Number(l.available_qty || 0), 0);
    return `
      <div class="pipeline-step" style="border-top:4px solid ${stLots.length ? wf.color : '#cbd5e1'}">
        <small>${esc(st)}</small>
        <strong>${stLots.length}</strong>
        <span>${stLots.length ? `${fmtQty(stQty)} qty` : 'Empty'}</span>
      </div>
    `;
  }).join('');

  const lotRows = wfLots.map((l) => {
    const curIdx = wf.stages.indexOf(l.stage);
    const nextStage = curIdx >= 0 && curIdx < wf.stages.length - 1 ? wf.stages[curIdx + 1] : null;
    const mc = monthColor(l.received_date);
    return `
      <tr>
        <td><span class="color-dot" style="background:${mc.hex}"></span> <span class="mono">${esc(l.lot_number)}</span> ${l.is_open ? '<span class="badge b-open">OPEN</span>' : ''}</td>
        <td><strong>${esc(l.item_name)}</strong><br><small class="muted">${esc(l.sku)} · ${esc(l.rack_location || '—')}</small></td>
        <td><span class="badge" style="background:${wf.color}1a; color:${wf.color}">${esc(l.stage)}</span></td>
        <td class="right"><strong>${fmtQty(l.available_qty)} ${esc(l.unit)}</strong></td>
        <td>${fmtDate(l.received_date)}</td>
        <td>
          <div class="btn-row" style="flex-wrap:nowrap;">
            ${nextStage && nextStage !== 'Dispatched' && nextStage !== 'Outward' && nextStage !== 'FG'
              ? `<button class="btn btn-primary btn-sm" onclick="openProcessModal(${l.id})" title="Move same lot to next stage">→ ${esc(nextStage)}</button>`
              : ''}
            ${wf.code !== 'TD' && l.lot_type !== 'FG'
              ? `<button class="btn btn-success btn-sm" onclick="openConvertFGModal(${l.id})" title="Consume RM + wastage to create a new FG Lot">→ Make FG</button>`
              : ''}
            <button class="btn btn-danger btn-sm" onclick="openOutwardModal(${l.id})">Out</button>
            <button class="btn btn-secondary btn-sm" onclick="openEditLotModal(${l.id})">Edit</button>
            <button class="btn btn-secondary btn-sm" onclick="queueLotById(${l.id})">🏷️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const logRows = (logs || []).slice(0, 40).map((p) => `
    <tr>
      <td>${fmtDate(p.log_date)}</td>
      <td class="mono">${esc(p.lot_number)}</td>
      <td>${esc(p.item_name)}</td>
      <td>${esc(p.from_stage)} → <strong>${esc(p.to_stage)}</strong>${p.output_lot_number ? ` <span class="badge b-ok">${esc(p.output_lot_number)}</span>` : ''}</td>
      <td class="right">${fmtQty(p.input_qty)} / ${fmtQty(p.output_qty)}</td>
      <td class="right">${p.wastage_qty > 0 ? `<span class="badge b-warn">${fmtQty(p.wastage_qty)}</span>` : '—'}</td>
      <td>${esc(p.operator_or_party || '—')}</td>
    </tr>
  `).join('');

  return `
    <div class="wf-tabs">${tabs}</div>
    <div class="card" style="border-top:5px solid ${wf.color}">
      <div class="card-header">
        <div>
          <h2>${esc(wf.label)} Pipeline (${esc(wf.code)})</h2>
          <p>${esc(wf.desc || '')}<br><small>${wf.stages.map(esc).join(' → ')}</small></p>
        </div>
        <div class="btn-row">
          ${wf.code === 'ASM' ? `<button class="btn btn-success" onclick="openAssemblyModal()">🧩 Assemble Multiple RM → New FG Lot</button>` : ''}
          ${['MFG', 'JOB', 'FAB'].includes(wf.code) ? `<button class="btn btn-success" onclick="openIssueToProcessModal('${wf.code}')">⇄ Take Stock into Process (WIP)</button>` : ''}
        </div>
      </div>
      ${wf.code === 'TD' ? `<div class="info-bar" style="margin-bottom:12px;">💡 <strong>Trading (TD)</strong> items go directly from top <strong>+ Inward</strong> → <strong>- Outward</strong> (no production conversion). To move existing TD/RM stock into production, open <strong>MFG</strong>, <strong>JOB</strong>, <strong>FAB</strong>, or <strong>ASM</strong>.</div>` : ''}
      <div class="pipeline-strip">${pipeline}</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Lot No.</th><th>Item</th><th>Current Stage</th><th class="right">Qty</th><th>Date</th><th>Action</th></tr></thead>
          <tbody>${lotRows || `<tr><td colspan="6" class="center muted">No active lots in ${esc(wf.label)}. ${['MFG', 'JOB', 'FAB'].includes(wf.code) ? 'Click "⇄ Take Stock into Process (WIP)" above to move existing Godown stock here without double entry.' : (wf.code === 'ASM' ? 'Click "🧩 Assemble Multiple RM → New FG Lot" above to build from existing stock.' : 'New purchases are entered only from the top "+ Inward" tab.')}</td></tr>`}</tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3>${esc(wf.label)} Process History</h3></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Source Lot</th><th>Item</th><th>Stage Move</th><th class="right">In / Out</th><th class="right">Waste</th><th>Operator / Workshop</th></tr></thead>
          <tbody>${logRows || '<tr><td colspan="7" class="center muted">No process logs yet.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

function openProcessModal(lotId) {
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return;
  const wf = wfMeta(lot.workflow);
  const stageOpts = wf.stages.filter((s) => s !== lot.stage && s !== 'Dispatched' && s !== 'Outward')
    .map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
  openModal(`
    <div class="modal-head">
      <div><h3>Move Stage: ${esc(lot.lot_number)}</h3><div class="muted">${esc(lot.item_name)} · Current: <strong>${esc(lot.stage)}</strong> (${fmtQty(lot.available_qty)} ${esc(lot.unit)})</div></div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitProcessMove(event, ${lot.id})" class="form-grid">
      <label class="field">Move To Stage *<select id="pm-to">${stageOpts}</select></label>
      <label class="field">Date *<input id="pm-date" type="date" required value="${state.meta.today}" /></label>
      <label class="field">Process Loss / Wastage (Deducted)<input id="pm-waste" type="number" step="0.001" min="0" max="${lot.available_qty}" value="0" /></label>
      <label class="field">Operator / Jobworker / Workshop<input id="pm-op" placeholder="Name / Machine #" /></label>
      <label class="field">Challan / Jobcard #<input id="pm-doc" placeholder="Optional" /></label>
      <label class="field">Remarks<input id="pm-rem" placeholder="Optional" /></label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Update Stage</button>
      </div>
    </form>
  `);
}

async function submitProcessMove(e, lotId) {
  e.preventDefault();
  try {
    await api('/api/process-move', {
      method: 'POST',
      body: JSON.stringify({
        lot_id: lotId,
        to_stage: document.getElementById('pm-to').value,
        log_date: document.getElementById('pm-date').value,
        wastage_qty: Number(document.getElementById('pm-waste').value || 0),
        operator_or_party: document.getElementById('pm-op').value,
        doc_ref: document.getElementById('pm-doc').value,
        remarks: document.getElementById('pm-rem').value,
      }),
    });
    closeModal();
    toast('Lot stage updated!');
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- ISSUE EXISTING GODOWN STOCK TO PROCESS (ZERO DOUBLE STOCK) ----------------
function openIssueToProcessModal(targetWf) {
  const wf = wfMeta(targetWf);
  const availLots = state.lots
    .filter((l) => l.available_qty > 0 && !l.is_void && l.lot_type !== 'FG' && l.lot_type !== 'WIP')
    .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id);
  const allAvail = availLots.length ? availLots : state.lots.filter((l) => l.available_qty > 0 && !l.is_void);
  const lotOpts = allAvail.map((l) =>
    `<option value="${l.id}" data-avail="${l.available_qty}" data-unit="${esc(l.unit)}" data-item="${l.item_id}">${esc(l.lot_number)} — ${esc(l.item_name)} (Avail ${fmtQty(l.available_qty)} ${esc(l.unit)} · ${l.lot_type === 'TD' ? 'TDR' : l.lot_type})</option>`
  ).join('');
  const stageOpts = wf.stages.filter((s) => !['Dispatched', 'Outward', 'FG'].includes(s) && s !== wf.stages[0])
    .map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');

  openModal(`
    <div class="modal-head">
      <div>
        <small class="muted">${esc(wf.label)} (${esc(targetWf)})</small>
        <h3>⇄ Take Existing Stock into ${esc(wf.label)} (WIP)</h3>
        <div class="muted">Moves qty from Godown RM/TDR lot → new <strong>WIP</strong> lot (zero double stock!).</div>
      </div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    ${allAvail.length === 0 ? `<div class="info-bar">No available stock lots in the Godown yet. Enter purchases in the top <strong>+ Inward</strong> tab first.</div>` : `
    <form onsubmit="submitIssueToProcess(event, '${esc(targetWf)}')" class="form-grid">
      <label class="field full">Source Godown Lot (FIFO Sorted) *
        <select id="ip-src" required onchange="onIssueSrcChange()">${lotOpts}</select>
      </label>
      <div id="ip-fifo-warn" class="full info-bar hidden" style="background:#fef3c7; border-color:#f59e0b; color:#92400e; margin:0;"></div>
      <label class="field">Start at Stage *<select id="ip-stage">${stageOpts}</select></label>
      <label class="field">Date *<input id="ip-date" type="date" required value="${state.meta.today}" /></label>
      <label class="field">Qty to Take * <small id="ip-avail-hint" class="muted" style="display:inline"></small>
        <input id="ip-qty" type="number" step="0.001" min="0.001" required placeholder="e.g. 50" />
      </label>
      <label class="field">Operator / Jobworker / Workshop<input id="ip-op" placeholder="Name / Machine / Party" /></label>
      <label class="field">Challan / Jobcard #<input id="ip-doc" placeholder="Optional" /></label>
      <label class="field">Location / Rack<input id="ip-rack" placeholder="Optional" /></label>
      <div id="ip-override-box" class="full hidden" style="background:#fffbeb; border:1px solid #fcd34d; border-radius:9px; padding:10px;">
        <label style="display:flex; align-items:center; gap:8px; font-weight:800; color:#92400e; cursor:pointer; margin-bottom:6px;">
          <input id="ip-fifo-ov" type="checkbox" style="width:auto;" /> Override FIFO (use this newer lot instead of oldest)
        </label>
        <input id="ip-fifo-reason" placeholder="Required reason" />
      </div>
      <label class="field full">Remarks<input id="ip-rem" placeholder="Optional note" /></label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success">Move to ${esc(targetWf)} WIP &amp; Queue Sticker</button>
      </div>
    </form>`}
  `);
  if (allAvail.length) onIssueSrcChange();
}

function onIssueSrcChange() {
  const sel = document.getElementById('ip-src');
  const opt = sel && sel.options[sel.selectedIndex];
  if (!opt) return;
  const avail = Number(opt.dataset.avail || 0);
  const unit = opt.dataset.unit || '';
  const itemId = Number(opt.dataset.item || 0);
  const lotId = Number(opt.value || 0);
  const hint = document.getElementById('ip-avail-hint');
  if (hint) hint.textContent = `(Max ${fmtQty(avail)} ${unit})`;
  const qtyEl = document.getElementById('ip-qty');
  if (qtyEl) { qtyEl.max = String(avail); }
  const oldest = oldestLotMap()[itemId];
  const warn = document.getElementById('ip-fifo-warn');
  const ov = document.getElementById('ip-override-box');
  const needsOv = oldest && oldest.id !== lotId;
  if (warn) {
    warn.classList.toggle('hidden', !needsOv);
    if (needsOv) warn.innerHTML = `⚠️ <strong>FIFO Alert:</strong> Older lot <code>${esc(oldest.lot_number)}</code> (${fmtDate(oldest.received_date)}, Avail ${fmtQty(oldest.available_qty)} ${esc(unit)}) is still in stock.`;
  }
  if (ov) ov.classList.toggle('hidden', !needsOv);
}

async function submitIssueToProcess(e, targetWf) {
  e.preventDefault();
  const payload = {
    source_lot_id: Number(document.getElementById('ip-src').value),
    target_workflow: targetWf,
    to_stage: document.getElementById('ip-stage').value,
    log_date: document.getElementById('ip-date').value,
    qty: Number(document.getElementById('ip-qty').value),
    operator_or_party: document.getElementById('ip-op').value,
    doc_ref: document.getElementById('ip-doc').value,
    rack_location: document.getElementById('ip-rack').value,
    remarks: document.getElementById('ip-rem').value,
  };
  const ov = document.getElementById('ip-fifo-ov');
  if (ov && ov.checked) {
    payload.fifo_override = true;
    payload.override_reason = (document.getElementById('ip-fifo-reason')?.value || '').trim();
  }
  try {
    const wipLot = await api('/api/issue-to-process', { method: 'POST', body: JSON.stringify(payload) });
    closeModal();
    addLotToStickerQueue(wipLot, 1);
    toast(`Created WIP Lot ${wipLot.lot_number} (no double stock)!`);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

function updateConvertFgDeduction(avail, unit) {
  const used = Number(document.getElementById('fg-in')?.value || 0);
  const waste = Number(document.getElementById('fg-waste')?.value || 0);
  const total = Math.round((used + waste) * 1000) / 1000;
  const el = document.getElementById('fg-total-deduct');
  if (!el) return;
  const bad = total > avail + 1e-6;
  el.style.color = bad ? '#dc2626' : '#065f46';
  el.textContent = `Total deducted from source lot = ${fmtQty(used)} + ${fmtQty(waste)} = ${fmtQty(total)} ${unit} (Avail: ${fmtQty(avail)} ${unit})${bad ? ' — EXCEEDS STOCK!' : ''}`;
}

function openConvertFGModal(lotId) {
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return;
  const fgItems = state.items.filter((i) => i.category === 'FG');
  const opts = (fgItems.length ? fgItems : state.items).map((i) => `<option value="${i.id}">${esc(i.sku)} — ${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  const packOpts = `<option value="">— Optional —</option>` + PACK_UNITS.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  openModal(`
    <div class="modal-head">
      <div><h3>Convert to Finished Goods (FG) Lot</h3><div class="muted">From: <strong>${esc(lot.lot_number)}</strong> · ${esc(lot.item_name)} (Avail: ${fmtQty(lot.available_qty)} ${esc(lot.unit)})</div></div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitConvertFG(event, ${lot.id})" class="form-grid">
      <label class="field">Finished Goods Item *<select id="fg-item" required>${opts}</select></label>
      <label class="field">Production Date *<input id="fg-date" type="date" required value="${state.meta.today}" /></label>
      <label class="field">RM Qty Used for FG *<input id="fg-in" type="number" step="0.001" min="0.001" max="${lot.available_qty}" required value="${lot.available_qty}" oninput="updateConvertFgDeduction(${lot.available_qty}, '${esc(lot.unit)}')" /></label>
      <label class="field">Extra Wastage / Scrap Qty<input id="fg-waste" type="number" step="0.001" min="0" max="${lot.available_qty}" value="0" oninput="updateConvertFgDeduction(${lot.available_qty}, '${esc(lot.unit)}')" /></label>
      <div class="full info-bar" id="fg-total-deduct" style="margin:0; font-weight:800;">Total deducted from source lot = ${fmtQty(lot.available_qty)} + 0 = ${fmtQty(lot.available_qty)} ${esc(lot.unit)} (Avail: ${fmtQty(lot.available_qty)} ${esc(lot.unit)})</div>
      <label class="field">FG Output Qty Produced *<input id="fg-out" type="number" step="0.001" min="0.001" required placeholder="e.g. 20" /></label>
      <label class="field">FG Pack Type<select id="fg-pu">${packOpts}</select></label>
      <label class="field">Qty per 1 FG Pack<input id="fg-pq" type="number" step="0.001" min="0" value="0" /></label>
      <label class="field">Rack / FG Location<input id="fg-rack" placeholder="e.g. FG-01" /></label>
      <label class="field">Packing / Bundle Info<input id="fg-pack" placeholder="e.g. 20 Nos Ready" /></label>
      <label class="field">Operator / Workshop<input id="fg-op" placeholder="Operator or Machine #" /></label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success">Create FG Lot &amp; Queue Sticker</button>
      </div>
    </form>
  `);
}

async function submitConvertFG(e, lotId) {
  e.preventDefault();
  try {
    const res = await api('/api/process-move', {
      method: 'POST',
      body: JSON.stringify({
        lot_id: lotId,
        to_stage: 'FG',
        fg_item_id: Number(document.getElementById('fg-item').value),
        log_date: document.getElementById('fg-date').value,
        input_qty: Number(document.getElementById('fg-in').value),
        output_qty: Number(document.getElementById('fg-out').value),
        wastage_qty: Number(document.getElementById('fg-waste').value || 0),
        pack_unit: document.getElementById('fg-pu').value,
        pack_qty_per: Number(document.getElementById('fg-pq').value || 0),
        packing_info: document.getElementById('fg-pack').value,
        rack_location: document.getElementById('fg-rack').value,
        operator_or_party: document.getElementById('fg-op').value,
      }),
    });
    closeModal();
    if (res.fg_lot) addLotToStickerQueue(res.fg_lot, 1);
    else toast('FG Lot created!');
    if (res.piece_sync_warning) toast('⚠️ Source lot has numbered pieces — check & update Pcs checklist.', true);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

function openAssemblyModal() {
  const fgItems = state.items.filter((i) => i.category === 'FG');
  const fgOpts = (fgItems.length ? fgItems : state.items).map((i) => `<option value="${i.id}">${esc(i.sku)} — ${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  const availLots = state.lots.filter((l) => l.available_qty > 0 && !l.is_void);
  const lotOpts = availLots.map((l) => `<option value="${l.id}">${esc(l.lot_number)} — ${esc(l.item_name)} (Avail ${fmtQty(l.available_qty)} ${esc(l.unit)})</option>`).join('');
  window._asmLotOpts = lotOpts;

  openModal(`
    <div class="modal-head">
      <div><h3>🧩 Assembly: Combine RM / Parts → New FG Lot</h3><div class="muted">Duplicate component lots are automatically summed and validated safely before saving.</div></div>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitAssembly(event)" class="form-grid">
      <label class="field">Finished Goods Item *<select id="asm-fg" required>${fgOpts}</select></label>
      <label class="field">Assembled FG Output Qty *<input id="asm-qty" type="number" step="0.001" min="0.001" required value="1" /></label>
      <label class="field">Date *<input id="asm-date" type="date" required value="${state.meta.today}" /></label>
      <label class="field">Operator / Line<input id="asm-op" value="Assembly Line" /></label>
      <div class="full">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <strong>Component Lots Used</strong>
          <button type="button" class="btn btn-secondary btn-sm" onclick="addAsmRow()">+ Add Component</button>
        </div>
        <div id="asm-rows" style="display:grid; gap:8px;">
          <div class="asm-row" style="display:grid; grid-template-columns: 2fr 1fr auto; gap:6px;">
            <select class="asm-lot" required>${lotOpts}</select>
            <input class="asm-cqty" type="number" step="0.001" min="0.001" required placeholder="Qty used" />
            <button type="button" class="btn btn-secondary btn-sm" onclick="this.parentElement.remove()">✕</button>
          </div>
        </div>
      </div>
      <label class="field full">Packing / Remarks<input id="asm-rem" placeholder="e.g. Boxed with clamps & bolts" /></label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success">Complete Assembly &amp; Queue Sticker</button>
      </div>
    </form>
  `);
}

function addAsmRow() {
  const wrap = document.getElementById('asm-rows');
  const div = document.createElement('div');
  div.className = 'asm-row';
  div.style.cssText = 'display:grid; grid-template-columns: 2fr 1fr auto; gap:6px;';
  div.innerHTML = `<select class="asm-lot" required>${window._asmLotOpts || ''}</select><input class="asm-cqty" type="number" step="0.001" min="0.001" required placeholder="Qty used" /><button type="button" class="btn btn-secondary btn-sm" onclick="this.parentElement.remove()">✕</button>`;
  wrap.appendChild(div);
}

async function submitAssembly(e) {
  e.preventDefault();
  const components = Array.from(document.querySelectorAll('.asm-row')).map((row) => ({
    lot_id: Number(row.querySelector('.asm-lot').value),
    qty: Number(row.querySelector('.asm-cqty').value),
  }));
  try {
    const fgLot = await api('/api/assembly', {
      method: 'POST',
      body: JSON.stringify({
        fg_item_id: Number(document.getElementById('asm-fg').value),
        output_qty: Number(document.getElementById('asm-qty').value),
        log_date: document.getElementById('asm-date').value,
        operator_or_party: document.getElementById('asm-op').value,
        remarks: document.getElementById('asm-rem').value,
        components,
      }),
    });
    closeModal();
    addLotToStickerQueue(fgLot, 1);
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- 5. ITEMS MASTER ----------------
function renderItems() {
  const cats = [...new Set(state.items.map((i) => i.category))].sort();
  const catOpts = cats.map((c) => `<option value="${esc(c)}" ${state.itemsCatFilter === c ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const wfOpts = Object.values(state.meta.workflows).map((w) => `<option value="${w.code}" ${state.itemsWfFilter === w.code ? 'selected' : ''}>${esc(w.label)}</option>`).join('');

  const filtered = state.items.filter((it) =>
    (!state.itemsCatFilter || it.category === state.itemsCatFilter) &&
    (!state.itemsWfFilter || it.default_workflow === state.itemsWfFilter)
  );

  const rows = filtered.map((it) => {
    const low = it.min_stock > 0 && Number(it.total_stock) <= Number(it.min_stock);
    return `
      <tr>
        <td class="mono">${esc(it.sku)}</td>
        <td><strong>${esc(it.name)}</strong><br><small class="muted">${it.hsn_code ? `HSN: ${esc(it.hsn_code)} · ` : ''}${esc(it.specs || '')}</small></td>
        <td><span class="badge b-info">${esc(it.category)}</span></td>
        <td><span class="badge" style="background:${wfMeta(it.default_workflow).color}18; color:${wfMeta(it.default_workflow).color}">${esc(it.default_workflow)}</span></td>
        <td class="right"><strong style="color:${low ? '#dc2626' : '#0f172a'}">${fmtQty(it.total_stock)} ${esc(it.unit)}</strong>${it.alt_unit && it.alt_factor > 1 ? `<br><small class="muted">1 ${esc(it.alt_unit)} = ${fmtQty(it.alt_factor)} ${esc(it.unit)} (${(it.total_stock / it.alt_factor).toFixed(1)} ${esc(it.alt_unit)})</small>` : ''}</td>
        <td class="center">${it.active_lots}</td>
        <td>${esc(it.rack_default || '—')}</td>
        <td>
          <div class="btn-row" style="flex-wrap:nowrap;">
            <button class="btn btn-secondary btn-sm" onclick="openItemModal(${it.id})">Edit</button>
            ${(it.total_lots ?? it.active_lots) === 0 ? `<button class="btn btn-danger btn-sm" onclick="deleteItem(${it.id})">Del</button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="card">
      <div class="card-header">
        <div><h2>Stock Items &amp; Master (${filtered.length} / ${state.items.length})</h2><p>Manage all SKUs with Primary + Pack Unit (e.g. 1 Roll = 100 Mtr, 1 Bag = 50 Kg, 1 Box = 5000 Nos)</p></div>
        <button class="btn btn-success" onclick="openItemModal()">+ New Stock Item</button>
      </div>
      <div class="filter-bar">
        <input placeholder="Search SKU, Name, HSN, Rack..." oninput="filterTableRows('items-table', this.value)" />
        <select onchange="state.itemsCatFilter=this.value; render()"><option value="">All Categories</option>${catOpts}</select>
        <select onchange="state.itemsWfFilter=this.value; render()"><option value="">All Workflows</option>${wfOpts}</select>
      </div>
      <div class="table-wrap">
        <table id="items-table">
          <thead><tr><th>SKU</th><th>Item Name</th><th>Type</th><th>Work Flow</th><th class="right">Stock</th><th class="center">Lots</th><th>Rack</th><th>Action</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="8" class="center muted">No items yet. Click "+ New Stock Item".</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

function nextItemSku(cat) {
  const prefix = { RM: 'RM', FG: 'FG', TD: 'TD', CON: 'CON', PIPE: 'PIPE', NET: 'NET', FILM: 'FLM', WIRE: 'WIR', HW: 'HW', ACC: 'ACC', FAST: 'FST' }[cat] || 'ITM';
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let max = 0;
  state.items.forEach((it) => {
    const m = re.exec(it.sku || '');
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

function openItemModal(itemId = null) {
  const it = itemId ? state.items.find((x) => x.id === itemId) : null;
  const cat = it ? it.category : 'TD';
  const sku = it ? it.sku : nextItemSku(cat);
  const cats = [...new Set(['TD', 'RM', 'FG', 'CON', 'PIPE', 'NET', 'FILM', 'WIRE', 'HW', 'ACC', 'FAST', cat])];
  const unitOpts = (val) => {
    const list = UNITS.includes(val) || !val ? UNITS : [val, ...UNITS];
    return list.map((u) => `<option value="${esc(u)}" ${u === val ? 'selected' : ''}>${esc(u)}</option>`).join('') + '<option value="__CUSTOM__">+ Custom Unit...</option>';
  };
  const wfOpts = Object.values(state.meta.workflows).map((w) => `<option value="${w.code}" ${(it?.default_workflow || 'TD') === w.code ? 'selected' : ''}>${esc(w.label)}</option>`).join('');

  openModal(`
    <div class="modal-head">
      <h3>${it ? `Edit Item · ${esc(it.sku)}` : 'New Stock Item'}</h3>
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">✕</button>
    </div>
    <form onsubmit="submitItem(event, ${it ? it.id : 'null'})" class="form-grid">
      <label class="field">SKU Code *<input id="it-sku" required value="${esc(sku)}" /></label>
      <label class="field">Item Name *<input id="it-name" required value="${esc(it?.name || '')}" placeholder="e.g. Shade Net 4.2m White 100 GSM" /></label>
      <label class="field">Category *
        <select id="it-cat" onchange="const sk=document.getElementById('it-sku'); if(!${!!it} || /^[A-Z]+-\\d+$/i.test(sk.value)) sk.value=nextItemSku(this.value);">
          ${cats.map((c) => `<option value="${esc(c)}" ${cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
      </label>
      <label class="field">Default Work Type *<select id="it-wf">${wfOpts}</select></label>
      <label class="field">Primary Unit *
        <select id="it-unit" onchange="handleCustomUnit(this)">${unitOpts(it?.unit || 'Nos')}</select>
      </label>
      <label class="field">Pack / Alt Unit (Optional)
        <select id="it-alt" onchange="handleCustomUnit(this)"><option value="">None</option>${unitOpts(it?.alt_unit || '')}</select>
      </label>
      <label class="field">Qty per 1 Pack (1 Alt = ? Primary)<input id="it-factor" type="number" step="0.001" min="0.001" value="${esc(it?.alt_factor ?? 1)}" /></label>
      <label class="field">HSN Code<input id="it-hsn" value="${esc(it?.hsn_code || '')}" placeholder="e.g. 7318" /></label>
      <label class="field">Default Rack / Bin<input id="it-rack" value="${esc(it?.rack_default || '')}" placeholder="e.g. A-01" /></label>
      <label class="field">Low Stock Alert Level<input id="it-min" type="number" step="0.001" min="0" value="${esc(it?.min_stock ?? 0)}" /></label>
      <label class="field full">Specs / Grade / Size<input id="it-specs" value="${esc(it?.specs || '')}" placeholder="e.g. 4.2m × 100m, UV Stabilized" /></label>
      <div class="full btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success">${it ? 'Update Item' : 'Save Item'}</button>
      </div>
    </form>
  `);
}

function handleCustomUnit(sel) {
  if (sel.value === '__CUSTOM__') {
    const val = prompt('Enter custom unit name (e.g. Crate, Pair, Drum):');
    if (val && val.trim()) {
      const opt = document.createElement('option');
      opt.value = val.trim();
      opt.textContent = val.trim();
      sel.insertBefore(opt, sel.lastElementChild);
      sel.value = val.trim();
    } else {
      sel.selectedIndex = 0;
    }
  }
}

async function submitItem(e, itemId) {
  e.preventDefault();
  const body = {
    sku: document.getElementById('it-sku').value,
    name: document.getElementById('it-name').value,
    category: document.getElementById('it-cat').value,
    default_workflow: document.getElementById('it-wf').value,
    unit: document.getElementById('it-unit').value,
    alt_unit: document.getElementById('it-alt').value,
    alt_factor: Number(document.getElementById('it-factor').value || 1),
    hsn_code: document.getElementById('it-hsn').value,
    rack_default: document.getElementById('it-rack').value,
    min_stock: Number(document.getElementById('it-min').value || 0),
    specs: document.getElementById('it-specs').value,
  };
  try {
    if (itemId) await api(`/api/items/${itemId}`, { method: 'PUT', body: JSON.stringify(body) });
    else await api('/api/items', { method: 'POST', body: JSON.stringify(body) });
    closeModal();
    toast(itemId ? 'Item updated!' : 'Item created!');
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteItem(id) {
  if (!confirm('Delete this unused item?')) return;
  try {
    await api(`/api/items/${id}`, { method: 'DELETE' });
    toast('Item deleted.');
    await render();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------------- 6. STOCK LEDGER ----------------
function renderLedger(moves) {
  const itemOpts = state.items.map((i) => `<option value="${i.id}" ${String(i.id) === state.ledgerFilters.item_id ? 'selected' : ''}>${esc(i.sku)} — ${esc(i.name)}</option>`).join('');
  const wfOpts = Object.values(state.meta.workflows).map((w) => `<option value="${w.code}" ${w.code === state.ledgerFilters.workflow ? 'selected' : ''}>${esc(w.label)}</option>`).join('');
  window._lastLedgerRows = moves;

  const rows = moves.map((m) => `
    <tr>
      <td>${fmtDate(m.movement_date)}</td>
      <td><span class="color-dot" style="background:${m.color_hex}"></span> <span class="mono">${esc(m.lot_number)}</span></td>
      <td><strong>${esc(m.item_name)}</strong><br><small class="muted">${esc(m.sku)}</small></td>
      <td><span class="badge" style="background:${wfMeta(m.workflow).color}18; color:${wfMeta(m.workflow).color}">${esc(m.workflow)}</span></td>
      <td>${esc(m.direction)}<br><small class="muted">${esc(m.stage_from)} → ${esc(m.stage_to)}</small></td>
      <td class="right" style="color:#059669; font-weight:700">${m.qty_in > 0 ? '+' + fmtQty(m.qty_in) : '—'}</td>
      <td class="right" style="color:#dc2626; font-weight:700">${m.qty_out > 0 ? '-' + fmtQty(m.qty_out) : '—'}</td>
      <td class="right"><strong>${fmtQty(m.running_balance)} ${esc(m.unit)}</strong></td>
      <td><small>${esc(m.party_or_operator || '—')}${m.doc_ref ? `<br>Ref: ${esc(m.doc_ref)}` : ''}${m.remarks ? `<br>${esc(m.remarks)}` : ''}</small></td>
    </tr>
  `).join('');

  return `
    <div class="card">
      <div class="card-header">
        <div><h2>Stock Ledger (Lot-Wise Running Balance)</h2><p>Click "Date" button to reverse order (Newest ↔ Oldest). All edits &amp; voids are logged safely.</p></div>
        <div class="btn-row">
          <button class="btn btn-secondary btn-sm" onclick="state.ledgerOrder = state.ledgerOrder==='desc'?'asc':'desc'; render()">Date: ${state.ledgerOrder === 'desc' ? 'Newest First ↓' : 'Oldest First ↑'}</button>
          <button class="btn btn-success btn-sm" onclick="exportLedgerCSV()">Download CSV</button>
        </div>
      </div>
      <div class="filter-bar">
        <select onchange="state.ledgerFilters.item_id=this.value; render()"><option value="">All Items</option>${itemOpts}</select>
        <select onchange="state.ledgerFilters.workflow=this.value; render()"><option value="">All 5 Workflows</option>${wfOpts}</select>
        <select onchange="state.ledgerFilters.direction=this.value; render()">
          <option value="">All Types</option>
          ${['INWARD', 'OUTWARD', 'ISSUE', 'STAGE_MOVE', 'PROCESS_IN', 'PROCESS_OUT', 'ADJUSTMENT', 'SCRAP'].map((t) => `<option value="${t}" ${state.ledgerFilters.direction === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <input placeholder="Search text..." oninput="filterTableRows('ledger-table', this.value)" />
      </div>
      <div class="table-wrap">
        <table id="ledger-table">
          <thead><tr><th>Date</th><th>Lot No.</th><th>Item</th><th>Flow</th><th>Movement</th><th class="right">In (+)</th><th class="right">Out (-)</th><th class="right">Lot Bal.</th><th>Party / Ref / Remarks</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="9" class="center muted">No ledger entries found.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

function exportLedgerCSV() {
  const rows = window._lastLedgerRows || [];
  const csv = [
    ['Date', 'Lot No', 'SKU', 'Item', 'Workflow', 'Direction', 'From Stage', 'To Stage', 'Qty In', 'Qty Out', 'Running Balance', 'Unit', 'Party/Operator', 'Doc Ref', 'Remarks'].map(csvCell).join(','),
    ...rows.map((r) => [r.movement_date, r.lot_number, r.sku, r.item_name, r.workflow, r.direction, r.stage_from, r.stage_to, Number(r.qty_in || 0), Number(r.qty_out || 0), Number(r.running_balance || 0), r.unit, r.party_or_operator, r.doc_ref, r.remarks]
      .map(csvCell).join(',')),
  ].join('\n');
  downloadBlob(csv, `Umapati_Stock_Ledger_${state.meta.today}.csv`, 'text/csv;charset=utf-8');
}

// ---------------- 7. MONTHLY STOCK & PERSISTED PHYSICAL CHECK ----------------
function renderMonthly() {
  const cats = [...new Set(state.monthlyRows.map((r) => r.category))].sort();
  const catOpts = cats.map((c) => `<option value="${esc(c)}" ${state.monthlyCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const wfOpts = Object.values(state.meta.workflows).map((w) => `<option value="${w.code}" ${state.monthlyWf === w.code ? 'selected' : ''}>${esc(w.label)}</option>`).join('');
  const filtered = state.monthlyRows.filter((r) =>
    (!state.monthlyCat || r.category === state.monthlyCat) &&
    (!state.monthlyWf || r.workflow === state.monthlyWf)
  );
  const counted = state.monthlyRows.filter((r) => (state.physicalCounts[r.item_id] ?? '') !== '').length;

  const rows = filtered.map((r) => {
    const pv = state.physicalCounts[r.item_id] ?? '';
    const variance = pv !== '' ? Number(pv) - Number(r.closing) : null;
    return `
      <tr>
        <td class="mono">${esc(r.sku)}</td>
        <td><strong>${esc(r.name)}</strong><br><small class="muted">${esc(r.category)} · ${esc(r.workflow)} · Rack ${esc(r.rack || '—')}</small></td>
        <td class="center">${esc(r.unit)}</td>
        <td class="right">${fmtQty(r.opening)}</td>
        <td class="right" style="color:#059669; font-weight:700">+${fmtQty(r.inward)}</td>
        <td class="right" style="color:#dc2626; font-weight:700">-${fmtQty(r.outward)}</td>
        <td class="right"><strong>${fmtQty(r.closing)}</strong></td>
        <td class="right"><input type="number" step="0.001" min="0" placeholder="Count" value="${esc(pv)}" style="width:94px; text-align:right; padding:5px 7px;" oninput="updatePhysCount(${r.item_id}, ${r.closing}, this.value)" /></td>
        <td class="right" id="var-${r.item_id}" style="font-weight:800; color:${variance === null ? '#64748b' : Math.abs(variance) < 1e-6 ? '#059669' : '#dc2626'}">${variance === null ? '—' : (variance > 0 ? '+' + fmtQty(variance) : fmtQty(variance))}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Monthly Stock Statement &amp; Physical Verification</h2>
          <p>Opening + Inward (+) − Outward (−) = Book Closing · Physical counts are <strong>saved permanently</strong> per month (${counted}/${state.monthlyRows.length} entered) <span id="pc-save-status" style="color:#059669; font-weight:700;">${esc(state.physicalSaveState)}</span></p>
        </div>
        <div class="btn-row">
          <input type="month" value="${esc(state.monthlyMonth)}" style="width:auto;" onchange="changeMonthlyMonth(this.value)" />
          <button class="btn btn-success btn-sm" onclick="saveAllPhysicalCounts()">💾 Save Counts</button>
          <button class="btn btn-secondary btn-sm" onclick="exportMonthlyCSV()">Download CSV</button>
          <button class="btn btn-primary btn-sm" onclick="printMonthlyStatement()">🖨️ Print A4 Sheet</button>
        </div>
      </div>
      <div class="filter-bar">
        <input placeholder="Search SKU, Item, Rack..." oninput="filterTableRows('monthly-table', this.value)" />
        <select onchange="state.monthlyCat=this.value; render()"><option value="">All Categories</option>${catOpts}</select>
        <select onchange="state.monthlyWf=this.value; render()"><option value="">All Workflows</option>${wfOpts}</select>
      </div>
      <div class="table-wrap">
        <table id="monthly-table">
          <thead><tr><th>SKU</th><th>Item</th><th class="center">Unit</th><th class="right">Opening</th><th class="right">Inward (+)</th><th class="right">Outward (-)</th><th class="right">Book Closing</th><th class="right">Physical</th><th class="right">Variance</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="9" class="center muted">No items.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  `;
}

let _pcSaveTimer = null;
function updatePhysCount(itemId, closing, val) {
  state.physicalCounts[itemId] = val;
  state.physicalDirty[itemId] = true;
  const cell = document.getElementById(`var-${itemId}`);
  if (cell) {
    if (val === '') { cell.textContent = '—'; cell.style.color = '#64748b'; }
    else {
      const v = Number(val) - Number(closing);
      cell.textContent = v > 0 ? '+' + fmtQty(v) : fmtQty(v);
      cell.style.color = Math.abs(v) < 1e-6 ? '#059669' : '#dc2626';
    }
  }
  const st = document.getElementById('pc-save-status');
  if (st) st.textContent = '• Saving...';
  clearTimeout(_pcSaveTimer);
  _pcSaveTimer = setTimeout(() => saveAllPhysicalCounts(true), 700);
}

async function changeMonthlyMonth(newMonth) {
  clearTimeout(_pcSaveTimer);
  if (Object.keys(state.physicalDirty).length) {
    await saveAllPhysicalCounts(true);
  }
  state.monthlyMonth = newMonth;
  await render();
}

async function saveAllPhysicalCounts(silent = false) {
  const dirtyIds = Object.keys(state.physicalDirty);
  if (!dirtyIds.length) {
    if (!silent) toast('All physical counts are already saved.');
    return;
  }
  const counts = dirtyIds.map((id) => ({
    item_id: Number(id),
    physical_qty: state.physicalCounts[id] === '' ? null : Number(state.physicalCounts[id]),
  }));
  try {
    await api('/api/physical-counts', {
      method: 'POST',
      body: JSON.stringify({ month: state.monthlyMonth, counts }),
    });
    state.physicalDirty = {};
    state.physicalSaveState = '• Saved';
    const st = document.getElementById('pc-save-status');
    if (st) st.textContent = '• Saved ✓';
    if (!silent) toast(`Saved ${counts.length} physical count(s) for ${state.monthlyMonth}!`);
  } catch (err) {
    const st = document.getElementById('pc-save-status');
    if (st) { st.textContent = '• Save failed'; st.style.color = '#dc2626'; }
    toast(err.message, true);
  }
}

function exportMonthlyCSV() {
  const csv = [
    ['SKU', 'Item Name', 'Category', 'Workflow', 'Unit', 'Opening', 'Inward (+)', 'Outward (-)', 'Book Closing', 'Physical Stock', 'Variance'].map(csvCell).join(','),
    ...state.monthlyRows.map((r) => {
      const pv = state.physicalCounts[r.item_id] ?? '';
      const vr = pv !== '' ? Number((Number(pv) - Number(r.closing)).toFixed(3)) : '';
      return [r.sku, r.name, r.category, r.workflow, r.unit, Number(r.opening || 0), Number(r.inward || 0), Number(r.outward || 0), Number(r.closing || 0), pv !== '' ? Number(pv) : '', vr]
        .map(csvCell).join(',');
    }),
  ].join('\n');
  downloadBlob(csv, `Umapati_Monthly_Stock_${state.monthlyMonth}.csv`, 'text/csv;charset=utf-8');
}

function printMonthlyStatement() {
  const cname = companyName();
  const rows = state.monthlyRows.map((r, i) => {
    const pv = state.physicalCounts[r.item_id] ?? '';
    const vr = pv !== '' ? (Number(pv) - Number(r.closing)) : null;
    return `<tr><td class="center">${i + 1}</td><td class="mono">${esc(r.sku)}</td><td><strong>${esc(r.name)}</strong></td><td class="center">${esc(r.unit)}</td><td class="right">${fmtQty(r.opening)}</td><td class="right">+${fmtQty(r.inward)}</td><td class="right">-${fmtQty(r.outward)}</td><td class="right"><strong>${fmtQty(r.closing)}</strong></td><td class="right">${pv !== '' ? esc(pv) : '&nbsp;'}</td><td class="right">${vr !== null ? fmtQty(vr) : '&nbsp;'}</td></tr>`;
  }).join('');
  document.getElementById('print-area').innerHTML = `
    <div class="stmt-print">
      <h2>${esc(cname)} — Monthly Stock &amp; Physical Verification Sheet</h2>
      <div>Month: <strong>${esc(state.monthlyMonth)}</strong> &nbsp;|&nbsp; Printed: ${new Date().toLocaleString()}</div>
      <table>
        <thead><tr><th>#</th><th>SKU</th><th>Item Name</th><th>Unit</th><th class="right">Opening</th><th class="right">Inward (+)</th><th class="right">Outward (-)</th><th class="right">Book Closing</th><th class="right" style="min-width:75px">Physical</th><th class="right" style="min-width:65px">Variance</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="stmt-sigs">
        <div class="stmt-sig-box">Store Keeper / Verified By</div>
        <div class="stmt-sig-box">Authorized Signatory</div>
      </div>
    </div>
  `;
  printWithTitle(`Monthly_Stock_Statement_${state.monthlyMonth}`);
}

// ---------------- 8. A4 6-STICKER PRINTER ----------------
function buildExpandedStickerSlots() {
  const slots = [];
  for (let i = 1; i < state.startSlot; i++) slots.push(null);
  state.stickerQueue.forEach((entry) => {
    if (Array.isArray(entry.pieceNos) && entry.pieceNos.length) {
      const qm = entry.pieceQtyMap || {};
      entry.pieceNos.forEach((pno) => {
        slots.push({
          lot: entry.lot,
          serialNo: pno,
          totalCopies: entry.pieceNos.length,
          startNo: entry.pieceNos[0],
          endNo: entry.pieceNos[entry.pieceNos.length - 1],
          forceSerial: true,
          pieceQty: qm[pno] !== undefined ? qm[pno] : null,
        });
      });
      return;
    }
    const copies = Math.max(1, Number(entry.copies || 1));
    const startNo = Math.max(1, Number(entry.startNo || 1));
    const endNo = startNo + copies - 1;
    for (let c = 0; c < copies; c++) {
      slots.push({
        lot: entry.lot,
        serialNo: startNo + c,
        totalCopies: copies,
        startNo,
        endNo,
        forceSerial: state.useSubSerial !== false && startNo > 1,
      });
    }
  });
  return slots;
}

function renderStickers() {
  const slots = buildExpandedStickerSlots();
  const pageSlots = slots.slice(0, 6);
  while (pageSlots.length < 6) pageSlots.push(null);
  const totalPages = Math.max(1, Math.ceil(slots.length / 6));
  const useSub = state.useSubSerial !== false;

  const qRows = state.stickerQueue.map((entry, idx) => {
    const isExact = Array.isArray(entry.pieceNos) && entry.pieceNos.length > 0;
    const copies = isExact ? entry.pieceNos.length : Math.max(1, Number(entry.copies || 1));
    const startNo = Math.max(1, Number(entry.startNo || 1));
    const endNo = startNo + copies - 1;
    const rangeLabel = isExact ? `Exact #${formatPieceRanges(entry.pieceNos)}` : (useSub ? `/${startNo}${copies > 1 ? ` → /${endNo}` : ''}` : 'Same Lot #');
    return `
    <tr>
      <td><span class="color-dot" style="background:${monthColor(entry.lot.received_date).hex}"></span> <span class="mono">${esc(entry.lot.lot_number)}</span> <small class="badge b-info">${esc(rangeLabel)}</small></td>
      <td><strong>${esc(entry.lot.item_name)}</strong><br><small class="muted">${esc(formatPackBadge(entry.lot))}</small></td>
      <td class="center">
        ${isExact ? '<small class="muted">Custom</small>' : `<input type="number" min="1" max="999" value="${startNo}" style="width:64px; text-align:center; padding:4px 6px;" onchange="changeStickerStartNo(${idx}, this.value)" title="Starting piece number (e.g. 1 or 7)" />`}
      </td>
      <td class="center">
        ${isExact ? `<strong>${copies}</strong>` : `<div class="btn-row" style="justify-content:center; flex-wrap:nowrap;">
          <button class="btn btn-secondary btn-sm" onclick="changeStickerCopies(${idx}, -1)">-</button>
          <strong>${copies}</strong>
          <button class="btn btn-secondary btn-sm" onclick="changeStickerCopies(${idx}, 1)">+</button>
        </div>`}
      </td>
      <td class="right"><button class="btn btn-danger btn-sm" onclick="removeStickerItem(${idx})">Remove</button></td>
    </tr>
  `;
  }).join('');

  const addOpts = state.lots.filter((l) => !l.is_void).map((l) => `<option value="${l.id}">${esc(l.lot_number)} — ${esc(l.item_name)} (${fmtQty(l.available_qty)} ${esc(l.unit)})</option>`).join('');

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>🏷️ A4 6-Sticker Sheet Printer (2 × 3 Regular Printer)</h2>
          <p>Queue: <strong>${totalStickerCount()}</strong> sticker(s) → <strong>${totalPages}</strong> A4 page(s) · Sub-Lot <code>/1, /2, /3…</code> + Per-Pack Qty + Barcode + Cut Lines</p>
        </div>
        <div class="btn-row">
          <button class="btn btn-success" ${slots.length === 0 ? 'disabled' : ''} onclick="printA4Stickers()">🖨️ Print A4 Sheet (${totalPages} pg)</button>
          <button class="btn btn-secondary btn-sm" onclick="clearStickerQueue()">Clear Queue</button>
        </div>
      </div>

      <div class="info-bar" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <span>💡 Every sticker now displays a yellow <strong>📦 1 Roll/Box/Bag = ? Mtr/Kg/Nos</strong> bar so anyone in the godown immediately knows the exact packing size, plus <code>LOT/1, /2, /3…</code>!</span>
        <label style="display:inline-flex; align-items:center; gap:6px; font-weight:800; cursor:pointer; white-space:nowrap;">
          <input type="checkbox" style="width:auto;" ${useSub ? 'checked' : ''} onchange="state.useSubSerial=this.checked; render();" />
          Number /1, /2, /3…
        </label>
      </div>

      <div class="form-grid" style="margin-bottom:14px; align-items:end;">
        <label class="field">Add Any Lot to Queue
          <select id="stk-pick">${addOpts}</select>
        </label>
        <label class="field">Copies (e.g. 6 Bags = 6)
          <input id="stk-copies" type="number" min="1" max="60" value="1" />
        </label>
        <label class="field">Start at A4 Slot # (1–6)
          <select onchange="state.startSlot=Number(this.value); render()">
            ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${state.startSlot === n ? 'selected' : ''}>Slot ${n} ${n === 1 ? '(Full Sheet)' : `(Skip first ${n - 1})`}</option>`).join('')}
          </select>
        </label>
        <div>
          <button class="btn btn-primary" style="width:100%" onclick="addSelectedLotToQueue()">+ Add to Sheet</button>
        </div>
      </div>

      <div class="table-wrap" style="margin-bottom:16px;">
        <table>
          <thead><tr><th>Lot No. &amp; Serial Range</th><th>Item &amp; Packing</th><th class="center">Start #</th><th class="center">Copies</th><th class="right">Remove</th></tr></thead>
          <tbody>${qRows || '<tr><td colspan="5" class="center muted">Queue is empty. Pick a lot above or click 🏷️ next to any lot.</td></tr>'}</tbody>
        </table>
      </div>

      <h3 style="margin:0 0 10px;">Live Preview — Page 1 (A4 Portrait · 2 × 3 Grid · Equal Margin + Dotted Cut Lines)</h3>
      <div class="sticker-preview-sheet">${pageSlots.map(renderStickerCard).join('')}</div>
    </div>
  `;
}

function changeStickerStartNo(idx, val) {
  if (!state.stickerQueue[idx]) return;
  state.stickerQueue[idx].startNo = Math.max(1, Number(val || 1));
  saveStickerQueue();
  render();
}

function addSelectedLotToQueue() {
  const id = Number(document.getElementById('stk-pick').value);
  const copies = Math.max(1, Number(document.getElementById('stk-copies').value || 1));
  const lot = state.lots.find((l) => l.id === id);
  if (lot) {
    addLotToStickerQueue(lot, copies);
    render();
  }
}

function queueLotById(id) {
  const lot = state.lots.find((l) => l.id === id);
  if (lot) addLotToStickerQueue(lot, 1);
}

function changeStickerCopies(idx, delta) {
  if (!state.stickerQueue[idx]) return;
  state.stickerQueue[idx].copies += delta;
  if (state.stickerQueue[idx].copies <= 0) state.stickerQueue.splice(idx, 1);
  saveStickerQueue();
  updateStickerBadges();
  render();
}

function removeStickerItem(idx) {
  state.stickerQueue.splice(idx, 1);
  saveStickerQueue();
  updateStickerBadges();
  render();
}

function clearStickerQueue() {
  state.stickerQueue = [];
  state.startSlot = 1;
  saveStickerQueue();
  updateStickerBadges();
  render();
}

function safeFileName(s) {
  return String(s || '').replace(/[^a-zA-Z0-9\-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
}

function printWithTitle(pdfTitle) {
  const prevTitle = document.title;
  document.title = safeFileName(pdfTitle) || prevTitle;
  const restore = () => {
    document.title = prevTitle;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  setTimeout(restore, 30000);
  window.print();
}

function printSingleLotNow(lotId) {
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return;
  const page = [lot, null, null, null, null, null];
  document.getElementById('print-area').innerHTML = `<div class="a4-sticker-page">${page.map(renderStickerCard).join('')}</div>`;
  printWithTitle(`Sticker_${lot.lot_number}_${lot.item_name}_${state.meta.today}`);
}

function printA4Stickers() {
  const slots = buildExpandedStickerSlots();
  if (!slots.length) return toast('Add at least 1 lot to the sticker queue first.', true);
  const pages = [];
  for (let i = 0; i < slots.length; i += 6) {
    const chunk = slots.slice(i, i + 6);
    while (chunk.length < 6) chunk.push(null);
    pages.push(`<div class="a4-sticker-page">${chunk.map(renderStickerCard).join('')}</div>`);
  }
  document.getElementById('print-area').innerHTML = pages.join('');
  let title = `Stickers_A4_${state.meta.today}`;
  if (state.stickerQueue.length === 1) {
    const e = state.stickerQueue[0];
    const s = Math.max(1, Number(e.startNo || 1));
    const c = Math.max(1, Number(e.copies || 1));
    const range = c > 1 ? `${s}-to-${s + c - 1}` : `${s}`;
    title = `Stickers_${e.lot.lot_number}_${e.lot.item_name}_${range}_${state.meta.today}`;
  } else if (state.stickerQueue.length > 1) {
    title = `Stickers_A4_${state.stickerQueue.length}Lots_${totalStickerCount()}pcs_${state.meta.today}`;
  }
  printWithTitle(title);
}

// ---------------- 9. SETTINGS, LAN PIN SECURITY & BACKUP ----------------
function renderSettings() {
  const s = state.meta.settings;
  const isServer = state.meta.mode === 'server';
  const ips = (state.meta.lan_ips || []).map((ip) =>
    `<div class="mono" style="font-size:16px; color:#059669; padding:6px 0;">http://${esc(ip)}:${state.meta.port}</div>`
  ).join('') || '<div class="muted">Running in Standalone Browser / PWA Mode (or connect PC to Wi-Fi)</div>';

  const colorChips = Object.entries(state.meta.month_colors).map(([m, c]) => {
    const mn = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m) - 1];
    return `<div style="display:flex; align-items:center; gap:6px; padding:5px 9px; border:1px solid #dbe3ec; border-radius:8px; background:#fff;"><span class="color-dot" style="background:${c.hex}; width:16px; height:16px;"></span><strong>${mn}</strong> <small class="muted">${esc(c.name)}</small></div>`;
  }).join('');

  const pinSection = isServer ? `
    <div class="card" style="border-top:4px solid ${state.meta.pin_enabled ? '#059669' : '#f59e0b'};">
      <div class="card-header">
        <div>
          <h3>🔒 LAN Wi-Fi Security PIN</h3>
          <p>${state.meta.pin_enabled ? (state.meta.authenticated ? 'PIN is ON (Unlocked on this device)' : 'PIN is ON — Unlock to make edits/deletes') : 'Recommended: Set a 4+ char PIN so unauthorized Wi-Fi devices cannot alter or wipe stock.'}</p>
        </div>
        ${state.meta.pin_enabled && state.meta.authenticated ? `<button class="btn btn-secondary btn-sm" onclick="logoutLanPin()">Lock / Logout</button>` : ''}
      </div>
      ${state.meta.pin_enabled && !state.meta.authenticated ? `
        <form onsubmit="loginLanPin(event)" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <input id="lan-login-pin" type="password" placeholder="Enter LAN PIN" required style="max-width:220px;" />
          <button type="submit" class="btn btn-primary">Unlock</button>
        </form>
      ` : `
        <form onsubmit="setLanPin(event)" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <input id="lan-new-pin" type="password" placeholder="${state.meta.pin_enabled ? 'New PIN (blank to disable)' : 'Set 4+ char PIN'}" style="max-width:240px;" />
          <button type="submit" class="btn btn-success">${state.meta.pin_enabled ? 'Update / Remove PIN' : 'Enable LAN PIN'}</button>
        </form>
      `}
    </div>
  ` : '';

  return `
    ${pinSection}
    <div class="card">
      <div class="card-header"><h2>📱 Mobile Browser / Shop-Floor Access</h2></div>
      <div class="success-bar">
        ${isServer ? 'Any mobile phone or tablet connected to the <strong>same Wi-Fi</strong> as this PC can open the app directly:' : 'Standalone PWA Mode — works offline on PC, Laptop &amp; Mobile. Use Backup/Restore (JSON) to move data between devices:'}
        ${ips}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Company Sticker Header Settings</h2></div>
      <form onsubmit="saveSettings(event)" class="form-grid">
        <label class="field">Company Name (Printed on Stickers)<input id="set-name" value="${esc(s.company_name || '')}" /></label>
        <label class="field">Tagline<input id="set-tag" value="${esc(s.tagline || '')}" /></label>
        <label class="field">Phone (10-digit mobile / 0 or 91 prefix)<input id="set-phone" type="tel" maxlength="16" placeholder="e.g. 9876543210 or +91 98765 43210" value="${esc(s.phone || '')}" /></label>
        <label class="field">Email (Optional)<input id="set-email" type="email" placeholder="e.g. info@company.com" value="${esc(s.email || '')}" /></label>
        <label class="field full">Address<input id="set-addr" value="${esc(s.address || '')}" /></label>
        <div class="full btn-row" style="justify-content:flex-end;"><button type="submit" class="btn btn-success">Save Settings</button></div>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h3>Monthly FIFO Color-Coding Chart</h3></div>
      <div style="display:flex; flex-wrap:wrap; gap:8px;">${colorChips}</div>
    </div>

    <div class="card">
      <div class="card-header"><h3>Backup, Restore &amp; Data Control (Schema v2 — Cross-Mode Compatible)</h3></div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="downloadBackup()">⬇️ Download Full Backup (JSON)</button>
        <label class="btn btn-secondary" style="cursor:pointer;">
          ⬆️ Restore Backup (JSON)
          <input type="file" accept=".json" style="display:none" onchange="restoreBackup(event)" />
        </label>
        <button class="btn btn-secondary" onclick="loadDemoData()">Load Initial Physical Stock</button>
        <button class="btn btn-danger" onclick="resetAllData()">Clear All Data (Start Empty)</button>
      </div>
      <p class="muted" style="font-size:12px; margin-top:10px;">Backups now include <strong>Items, Lots, Packing Details, Movements, Process Logs &amp; Monthly Physical Counts</strong>, and work cleanly between PC SQLite Server and Browser/PWA modes.</p>
    </div>
  `;
}

async function loginLanPin(e) {
  e.preventDefault();
  try {
    await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ pin: document.getElementById('lan-login-pin').value }) });
    toast('Unlocked!');
    await render();
  } catch (err) { toast(err.message, true); }
}

async function logoutLanPin() {
  try {
    await api('/api/auth/logout', { method: 'POST', body: '{}' });
    toast('Locked.');
    await render();
  } catch (err) { toast(err.message, true); }
}

async function setLanPin(e) {
  e.preventDefault();
  const pin = document.getElementById('lan-new-pin').value;
  try {
    const res = await api('/api/auth/set-pin', { method: 'POST', body: JSON.stringify({ pin }) });
    toast(res.pin_enabled ? 'LAN Security PIN saved!' : 'LAN PIN disabled.');
    await render();
  } catch (err) { toast(err.message, true); }
}

function validateClientPhone(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (!/^[0-9+\- ()]+$/.test(s)) throw new Error('Invalid phone number: only digits, spaces, +, -, () allowed.');
  const digits = s.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 12) {
    throw new Error(`Invalid phone number (${digits.length} digits). Enter a valid 10-digit mobile (or 0/91 prefix).`);
  }
  if (/^(\d)\1+$/.test(digits)) throw new Error('Invalid phone number: all digits cannot be the same.');
  if (digits.length === 11 && !digits.startsWith('0')) throw new Error('Invalid 11-digit phone number (use 10-digit mobile, 0-prefix, or 91-prefix).');
  if (digits.length === 12 && !digits.startsWith('91')) throw new Error('Invalid 12-digit phone number (use 10-digit mobile or 91-prefix).');
  return s;
}

function validateClientEmail(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(s)) throw new Error('Invalid email address (e.g. name@company.com).');
  return s;
}

async function saveSettings(e) {
  e.preventDefault();
  try {
    const phone = validateClientPhone(document.getElementById('set-phone').value);
    const email = validateClientEmail(document.getElementById('set-email')?.value || '');
    await api('/api/settings', {
      method: 'POST',
      body: JSON.stringify({
        company_name: document.getElementById('set-name').value.trim(),
        tagline: document.getElementById('set-tag').value.trim(),
        phone,
        email,
        address: document.getElementById('set-addr').value.trim(),
      }),
    });
    toast('Settings saved!');
    await render();
  } catch (err) { toast(err.message, true); }
}

async function downloadBackup() {
  try {
    const data = await api('/api/backup');
    downloadBlob(JSON.stringify(data, null, 2), `Umapati_Backup_${state.meta.today}.json`, 'application/json');
  } catch (err) { toast(err.message, true); }
}

async function restoreBackup(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!confirm('Restore will atomically validate and replace current database with this backup file. Continue?')) return;
  try {
    const text = await file.text();
    const res = await api('/api/restore', {
      method: 'POST',
      headers: { 'X-Confirm-Destructive': 'YES' },
      body: text,
    });
    toast(`Backup restored! (${res.counts?.items ?? 0} items, ${res.counts?.lots ?? 0} lots)`);
    await render();
  } catch (err) { toast(err.message, true); }
}

async function loadDemoData() {
  try {
    const r = await api('/api/load-demo', { method: 'POST', headers: { 'X-Confirm-Destructive': 'YES' }, body: '{}' });
    toast(r.loaded ? 'Initial physical stock loaded!' : r.message);
    await render();
  } catch (err) { toast(err.message, true); }
}

async function resetAllData() {
  const check = prompt(
    '⚠️ DANGER: This will permanently DELETE all Items, Lots, Pieces, Movements & Physical Counts!\n\n' +
    'If you have NOT downloaded a JSON Backup yet, click Cancel and click "Download Full Backup (JSON)" first.\n\n' +
    'Type DELETE in CAPITAL letters to confirm:'
  );
  if (check !== 'DELETE') {
    if (check !== null) toast('Cancelled safely. Type DELETE to clear all data.');
    return;
  }
  try {
    await api('/api/reset-all', { method: 'POST', headers: { 'X-Confirm-Destructive': 'YES' }, body: '{}' });
    state.stickerQueue = [];
    saveStickerQueue();
    updateStickerBadges();
    toast('All data cleared. Ready for fresh live entries (or Restore Backup).');
    await render();
  } catch (err) { toast(err.message, true); }
}

// ---------------- Shared Table Helper ----------------
function renderLotsTable(lots, showActions = false) {
  const rows = lots.map((l) => `
    <tr>
      <td><span class="color-dot" style="background:${monthColor(l.received_date).hex}"></span> <span class="mono">${esc(l.lot_number)}</span> ${l.is_open ? '<span class="badge b-open">OPEN</span>' : ''}${renderPieceSummaryBadges(l)}</td>
      <td><strong>${esc(l.item_name)}</strong> (${esc(l.sku)})<br><small class="muted">${esc(formatPackBadge(l))}</small></td>
      <td><span class="badge" style="background:${wfMeta(l.workflow).color}18; color:${wfMeta(l.workflow).color}">${esc(l.workflow)}</span> · ${esc(l.stage)}</td>
      <td class="right"><strong>${fmtQty(l.available_qty)} ${esc(l.unit)}</strong></td>
      <td>${fmtDate(l.received_date)}</td>
      ${showActions ? `<td><div class="btn-row" style="flex-wrap:nowrap;"><button class="btn btn-primary btn-sm" onclick="openPiecesModal(${l.id})">${l.pieces_total ? `Pcs (${l.pieces_in_stock})` : 'Pcs'}</button><button class="btn btn-secondary btn-sm" onclick="openEditLotModal(${l.id})">Edit</button><button class="btn btn-secondary btn-sm" onclick="queueLotById(${l.id})">+ Sticker</button><button class="btn btn-secondary btn-sm" onclick="printSingleLotNow(${l.id})">Print</button></div></td>` : ''}
    </tr>
  `).join('');
  return `<div class="table-wrap"><table><thead><tr><th>Lot No.</th><th>Item &amp; Packing</th><th>Workflow &amp; Stage</th><th class="right">Qty</th><th>Date</th>${showActions ? '<th>Actions</th>' : ''}</tr></thead><tbody>${rows || '<tr><td colspan="6" class="center muted">No lots yet.</td></tr>'}</tbody></table></div>`;
}

function filterTableRows(tableId, q) {
  const term = String(q || '').toLowerCase();
  document.querySelectorAll(`#${tableId} tbody tr`).forEach((tr) => {
    tr.style.display = tr.textContent.toLowerCase().includes(term) ? '' : 'none';
  });
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------- Boot ----------------
loadStickerQueue();
render().catch((err) => {
  document.getElementById('app-main').innerHTML = `<div class="card"><h3>Could not connect to server</h3><p class="muted">${esc(err.message)}</p></div>`;
});
