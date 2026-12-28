/* =====================================================================
 * UMAPATI GREENEQUIP INDIA LLP — Offline / Browser-Standalone Engine
 * Activates automatically whenever server.py is NOT running (e.g. when
 * hosted on GitHub Pages / Netlify or opened as a standalone HTML file
 * on any PC, Laptop, Android or iPhone!).
 * Schema v2 — 100% parity with server.py validation & integrity rules.
 * ===================================================================== */

(function () {
  const DB_KEY = 'umapati_stock_erp_v2';
  const SCHEMA_VERSION = 2;
  const DEFAULT_COMPANY = 'Umapati Greenequip India LLP';

  const WORKFLOWS = {
    MFG: {
      code: 'MFG', label: 'Manufacturing', short: 'Mfg', color: '#0284c7',
      desc: 'In-house production from Raw Material to Finished Goods',
      stages: ['RM', 'Machine Work', 'FG', 'Dispatched'],
    },
    JOB: {
      code: 'JOB', label: 'Jobwork', short: 'Jobwork', color: '#7c3aed',
      desc: 'Material sent outside for jobwork processes & returned for QC',
      stages: ['RM', 'Process - 1', 'Process - 2', 'Process - 3', 'Workshop (P-4)', 'FG', 'Dispatched'],
    },
    TD: {
      code: 'TD', label: 'Trading', short: 'TD', color: '#059669',
      desc: 'Direct purchase, store stock & dispatch / sale (no conversion)',
      stages: ['Inward', 'Outward'],
    },
    FAB: {
      code: 'FAB', label: 'Fabrication', short: 'Fabrication', color: '#d97706',
      desc: 'Pipe/sheet cutting, bending, welding & coating to ready structure',
      stages: ['RM (Pipe) / TD', 'Process - 1', 'Process - 2', 'Process - 3', 'Process - 4', 'FG', 'Dispatched'],
    },
    ASM: {
      code: 'ASM', label: 'Assembly', short: 'Assembly', color: '#e11d48',
      desc: 'Combine multiple RM/TD part lots into a ready FG kit/assembly',
      stages: ['RM / Parts', 'Assembly', 'FG', 'Dispatched'],
    },
  };

  const MONTH_COLORS = {
    '1': { hex: '#eab308', name: 'Yellow', text: '#422006' },
    '2': { hex: '#22c55e', name: 'Green', text: '#052e16' },
    '3': { hex: '#3b82f6', name: 'Blue', text: '#eff6ff' },
    '4': { hex: '#f97316', name: 'Orange', text: '#fff7ed' },
    '5': { hex: '#a855f7', name: 'Purple', text: '#faf5ff' },
    '6': { hex: '#14b8a6', name: 'Teal', text: '#042f2e' },
    '7': { hex: '#ec4899', name: 'Pink', text: '#fdf2f8' },
    '8': { hex: '#06b6d4', name: 'Cyan', text: '#083344' },
    '9': { hex: '#84cc16', name: 'Lime', text: '#1a2e05' },
    '10': { hex: '#ef4444', name: 'Red', text: '#fef2f2' },
    '11': { hex: '#6366f1', name: 'Indigo', text: '#eef2ff' },
    '12': { hex: '#0f172a', name: 'Navy', text: '#ffffff' },
  };

  const VALID_LOT_TYPES = ['RM', 'FG', 'TD', 'WIP'];
  const VALID_DIRECTIONS = ['OUTWARD', 'ISSUE', 'SCRAP', 'ADJUSTMENT'];
  const VALID_QC = ['QC_OK', 'PENDING', 'HOLD', 'REJECT', 'VOID'];

  const round3 = (n) => Math.round(Number(n) * 1000) / 1000;
  const localToday = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const nowIso = () => new Date().toISOString().slice(0, 19);
  const mcFor = (d) => MONTH_COLORS[String(parseInt(String(d || localToday()).split('-')[1] || '12', 10))] || MONTH_COLORS['12'];

  function validatePhone(val) {
    const s = String(val ?? '').trim();
    if (!s) return '';
    if (!/^[0-9+\- ()]+$/.test(s)) throw new Error('Invalid phone number: only digits, spaces, +, -, () are allowed.');
    const digits = s.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 12) {
      throw new Error(`Invalid phone number (${digits.length} digits). Enter a valid 10-digit mobile or 10–12 digit number with 0/91 prefix.`);
    }
    if (/^(\d)\1+$/.test(digits)) throw new Error('Invalid phone number: all digits cannot be the same.');
    if (digits.length === 11 && !digits.startsWith('0')) throw new Error('Invalid 11-digit phone number (use 10-digit mobile, 0-prefix, or 91-prefix).');
    if (digits.length === 12 && !digits.startsWith('91')) throw new Error('Invalid 12-digit phone number (use 10-digit mobile or 91-prefix).');
    return s;
  }

  function validateEmail(val) {
    const s = String(val ?? '').trim();
    if (!s) return '';
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(s)) throw new Error('Invalid email address (e.g. name@company.com).');
    return s;
  }

  function parseIsoDate(val, label = 'Date', fallback = null) {
    if (val === undefined || val === null || String(val).trim() === '') {
      if (fallback !== null) return fallback;
      throw new Error(`${label} is required (YYYY-MM-DD).`);
    }
    const s = String(val).trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`Invalid ${label}: '${s}'. Expected YYYY-MM-DD.`);
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
      throw new Error(`Invalid ${label}: '${s}'.`);
    }
    return s;
  }

  function parseIsoMonth(val, label = 'Month') {
    const s = String(val || localToday().slice(0, 7)).trim().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(s)) throw new Error(`Invalid ${label}: '${s}'. Expected YYYY-MM.`);
    const m = Number(s.slice(5, 7));
    if (m < 1 || m > 12) throw new Error(`Invalid ${label}: '${s}'.`);
    return s;
  }

  function parseFiniteNum(val, label = 'Value', opts = {}) {
    const { min = null, max = null, def = undefined, allowNull = false } = opts;
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      if (allowNull) return null;
      if (def !== undefined) return Number(def);
      throw new Error(`${label} is required.`);
    }
    if (typeof val === 'boolean') throw new Error(`Invalid number for ${label}.`);
    const num = Number(val);
    if (!Number.isFinite(num)) throw new Error(`${label} must be a finite number.`);
    if (min !== null && num < min - 1e-9) throw new Error(`${label} must be >= ${min}.`);
    if (max !== null && num > max + 1e-9) throw new Error(`${label} must be <= ${max}.`);
    return round3(num);
  }

  function parseIntStrict(val, label = 'ID', opts = {}) {
    const { min = null, def = undefined, allowNull = false } = opts;
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      if (allowNull) return null;
      if (def !== undefined) return def;
      throw new Error(`${label} is required.`);
    }
    if (typeof val === 'boolean') throw new Error(`Invalid integer for ${label}.`);
    const num = Number(val);
    if (!Number.isFinite(num) || !Number.isInteger(num)) throw new Error(`Invalid integer for ${label}: '${val}'.`);
    if (min !== null && num < min) throw new Error(`${label} must be >= ${min}.`);
    return num;
  }

  function formatPackInfo(packUnit, packQtyPer, packCount, looseQty, unit, fallback) {
    if (fallback && String(fallback).trim()) return String(fallback).trim();
    const pu = String(packUnit || '').trim();
    const pq = Number(packQtyPer || 0);
    const pc = Number(packCount || 0);
    const lq = Number(looseQty || 0);
    const u = String(unit || '').trim();
    const parts = [];
    if (pu && pq > 0) parts.push(`1 ${pu} = ${round3(pq)} ${u}`.trim());
    if (pc > 0 && pu) {
      if (lq > 0) parts.push(`${pc} ${pu} + ${round3(lq)} ${u} loose`.trim());
      else parts.push(`${pc} ${pu}`);
    } else if (lq > 0 && !parts.length) {
      parts.push(`Loose: ${round3(lq)} ${u}`.trim());
    }
    return parts.join(' | ');
  }

  function nextLotNo(db, wf, ltype, dt) {
    const ym = String(dt || localToday()).slice(0, 7).replace('-', '').slice(2);
    const wfUp = String(wf || 'TD').trim().toUpperCase();
    const ltUp = String(ltype || 'RM').trim().toUpperCase();
    const prefix = wfUp === ltUp ? `${wfUp}-${ym}` : `${wfUp}-${ltUp}-${ym}`;
    db.counters[prefix] = (db.counters[prefix] || 0) + 1;
    return `${prefix}-${String(db.counters[prefix]).padStart(3, '0')}`;
  }

  function freshDb(empty = true) {
    const db = {
      schema_version: SCHEMA_VERSION,
      settings: {
        company_name: DEFAULT_COMPANY,
        tagline: 'Stock • FIFO Lot • Workflow • Sticker ERP',
        phone: '',
        address: '',
      },
      items: [],
      lots: [],
      movements: [],
      process_logs: [],
      physical_counts: [],
      lot_pieces: [],
      challans: [],
      challan_items: [],
      counters: {},
      seq: { items: 0, lots: 0, movements: 0, process_logs: 0, challans: 0, challan_items: 0 },
    };
    if (!empty && window.UMAPATI_INITIAL_DATA) {
      return normalizeAndValidateBackup(window.UMAPATI_INITIAL_DATA);
    }
    return db;
  }

  function normalizeSettings(raw) {
    if (Array.isArray(raw)) {
      const out = {};
      raw.forEach((entry) => {
        if (!entry || typeof entry !== 'object' || !('key' in entry)) throw new Error('Invalid settings entry.');
        if (!['admin_pin_hash', 'admin_pin_salt'].includes(String(entry.key))) {
          out[String(entry.key)] = String(entry.value ?? '');
        }
      });
      return out;
    }
    if (raw && typeof raw === 'object') {
      const out = {};
      Object.entries(raw).forEach(([k, v]) => {
        if (!['admin_pin_hash', 'admin_pin_salt'].includes(String(k))) out[String(k)] = String(v ?? '');
      });
      return out;
    }
    throw new Error("Backup 'settings' must be an object or array.");
  }

  function normalizeCounters(raw) {
    if (Array.isArray(raw)) {
      const out = {};
      raw.forEach((c) => {
        if (!c || typeof c !== 'object' || !('prefix' in c)) throw new Error('Invalid counter entry.');
        out[String(c.prefix)] = parseIntStrict(c.last_num, 'counter.last_num', { min: 0 });
      });
      return out;
    }
    if (raw && typeof raw === 'object') {
      const out = {};
      Object.entries(raw).forEach(([k, v]) => {
        out[String(k)] = parseIntStrict(v, `counter '${k}'`, { min: 0 });
      });
      return out;
    }
    throw new Error("Backup 'counters' must be an object or array.");
  }

  function normalizeAndValidateBackup(body) {
    if (!body || typeof body !== 'object') throw new Error('Backup must be a JSON object.');
    ['items', 'lots', 'movements', 'process_logs'].forEach((k) => {
      if (!Array.isArray(body[k])) throw new Error(`Backup missing valid '${k}' array.`);
    });
    const settings = {
      company_name: DEFAULT_COMPANY,
      tagline: 'Stock • FIFO Lot • Workflow • Sticker ERP',
      phone: '',
      address: '',
      ...normalizeSettings(body.settings || {}),
    };
    const counters = normalizeCounters(body.counters || {});
    const pcountsRaw = body.physical_counts || [];
    if (!Array.isArray(pcountsRaw)) throw new Error("Backup 'physical_counts' must be an array.");

    const itemIds = new Set();
    const skus = new Set();
    const items = body.items.map((it) => {
      const id = parseIntStrict(it.id, 'item.id', { min: 1 });
      const sku = String(it.sku || '').trim().toUpperCase();
      const name = String(it.name || '').trim();
      if (!sku || !name) throw new Error(`Item #${id} missing SKU or name.`);
      if (itemIds.has(id)) throw new Error(`Duplicate item ID: ${id}`);
      if (skus.has(sku)) throw new Error(`Duplicate SKU: ${sku}`);
      itemIds.add(id); skus.add(sku);
      const wf = WORKFLOWS[String(it.default_workflow || '').toUpperCase()] ? String(it.default_workflow).toUpperCase() : 'TD';
      return {
        id, sku, name,
        category: String(it.category || 'TD').trim().toUpperCase() || 'TD',
        default_workflow: wf,
        unit: String(it.unit || 'Nos').trim() || 'Nos',
        alt_unit: String(it.alt_unit || '').trim(),
        alt_factor: parseFiniteNum(it.alt_factor, 'item.alt_factor', { min: 0.001, def: 1 }),
        hsn_code: String(it.hsn_code || '').trim(),
        specs: String(it.specs || '').trim(),
        min_stock: parseFiniteNum(it.min_stock, 'item.min_stock', { min: 0, def: 0 }),
        rack_default: String(it.rack_default || '').trim(),
        created_at: String(it.created_at || nowIso()),
      };
    });

    const lotIds = new Set();
    const lotNos = new Set();
    const lots = body.lots.map((l) => {
      const id = parseIntStrict(l.id, 'lot.id', { min: 1 });
      const lot_number = String(l.lot_number || '').trim().toUpperCase();
      const item_id = parseIntStrict(l.item_id, 'lot.item_id', { min: 1 });
      if (!lot_number) throw new Error(`Lot #${id} missing lot_number.`);
      if (lotIds.has(id)) throw new Error(`Duplicate lot ID: ${id}`);
      if (lotNos.has(lot_number)) throw new Error(`Duplicate lot_number: ${lot_number}`);
      if (!itemIds.has(item_id)) throw new Error(`Lot ${lot_number} references missing item_id ${item_id}.`);
      lotIds.add(id); lotNos.add(lot_number);
      const workflow = String(l.workflow || 'TD').trim().toUpperCase();
      if (!WORKFLOWS[workflow]) throw new Error(`Lot ${lot_number} has invalid workflow '${workflow}'.`);
      const received_date = parseIsoDate(l.received_date, `lot ${lot_number} received_date`);
      const mc = mcFor(received_date);
      const parent_lot_id = parseIntStrict(l.parent_lot_id, 'lot.parent_lot_id', { min: 1, allowNull: true });
      return {
        id, lot_number, item_id, workflow,
        lot_type: VALID_LOT_TYPES.includes(String(l.lot_type || '').toUpperCase()) ? String(l.lot_type).toUpperCase() : 'RM',
        stage: String(l.stage || WORKFLOWS[workflow].stages[0]).trim(),
        received_date,
        initial_qty: parseFiniteNum(l.initial_qty, `lot ${lot_number} initial_qty`, { min: 0 }),
        available_qty: parseFiniteNum(l.available_qty, `lot ${lot_number} available_qty`, { min: 0 }),
        pack_unit: String(l.pack_unit || '').trim(),
        pack_qty_per: parseFiniteNum(l.pack_qty_per, 'lot.pack_qty_per', { min: 0, def: 0 }),
        pack_count: parseIntStrict(l.pack_count, 'lot.pack_count', { min: 0, def: 0 }),
        loose_qty: parseFiniteNum(l.loose_qty, 'lot.loose_qty', { min: 0, def: 0 }),
        packing_info: String(l.packing_info || '').trim(),
        party_name: String(l.party_name || '').trim(),
        bill_ref: String(l.bill_ref || '').trim(),
        rack_location: String(l.rack_location || '').trim(),
        specs: String(l.specs || '').trim(),
        color_hex: String(l.color_hex || mc.hex),
        color_name: String(l.color_name || mc.name),
        is_open: l.is_open ? 1 : 0,
        qc_status: VALID_QC.includes(String(l.qc_status || '').toUpperCase()) ? String(l.qc_status).toUpperCase() : 'QC_OK',
        is_void: l.is_void ? 1 : 0,
        parent_lot_id,
        notes: String(l.notes || '').trim(),
        created_at: String(l.created_at || nowIso()),
      };
    });
    lots.forEach((l) => {
      if (l.parent_lot_id !== null && !lotIds.has(l.parent_lot_id)) {
        throw new Error(`Lot ${l.lot_number} references missing parent_lot_id ${l.parent_lot_id}.`);
      }
    });

    const moveIds = new Set();
    const movements = body.movements.map((m) => {
      const id = parseIntStrict(m.id, 'movement.id', { min: 1 });
      const lot_id = parseIntStrict(m.lot_id, 'movement.lot_id', { min: 1 });
      const item_id = parseIntStrict(m.item_id, 'movement.item_id', { min: 1 });
      if (moveIds.has(id)) throw new Error(`Duplicate movement ID: ${id}`);
      if (!lotIds.has(lot_id)) throw new Error(`Movement #${id} references missing lot_id ${lot_id}.`);
      if (!itemIds.has(item_id)) throw new Error(`Movement #${id} references missing item_id ${item_id}.`);
      moveIds.add(id);
      return {
        id,
        movement_date: parseIsoDate(m.movement_date, `movement #${id} date`),
        lot_id, item_id,
        workflow: String(m.workflow || 'TD').trim().toUpperCase(),
        direction: String(m.direction || 'INWARD').trim().toUpperCase(),
        stage_from: String(m.stage_from || '').trim(),
        stage_to: String(m.stage_to || '').trim(),
        qty_in: parseFiniteNum(m.qty_in, 'movement.qty_in', { min: 0, def: 0 }),
        qty_out: parseFiniteNum(m.qty_out, 'movement.qty_out', { min: 0, def: 0 }),
        wastage_qty: parseFiniteNum(m.wastage_qty, 'movement.wastage_qty', { min: 0, def: 0 }),
        party_or_operator: String(m.party_or_operator || '').trim(),
        doc_ref: String(m.doc_ref || '').trim(),
        vehicle_no: String(m.vehicle_no || '').trim(),
        remarks: String(m.remarks || '').trim(),
        created_at: String(m.created_at || nowIso()),
      };
    });

    const plIds = new Set();
    const process_logs = body.process_logs.map((p) => {
      const id = parseIntStrict(p.id, 'process_log.id', { min: 1 });
      const lot_id = parseIntStrict(p.lot_id, 'process_log.lot_id', { min: 1 });
      const output_lot_id = parseIntStrict(p.output_lot_id, 'process_log.output_lot_id', { min: 1, allowNull: true });
      if (plIds.has(id)) throw new Error(`Duplicate process_log ID: ${id}`);
      if (!lotIds.has(lot_id)) throw new Error(`process_log #${id} references missing lot_id ${lot_id}.`);
      if (output_lot_id !== null && !lotIds.has(output_lot_id)) throw new Error(`process_log #${id} references missing output_lot_id ${output_lot_id}.`);
      plIds.add(id);
      return {
        id,
        log_date: parseIsoDate(p.log_date, `process_log #${id} date`),
        workflow: String(p.workflow || 'MFG').trim().toUpperCase(),
        lot_id,
        from_stage: String(p.from_stage || '').trim(),
        to_stage: String(p.to_stage || '').trim(),
        input_qty: parseFiniteNum(p.input_qty, 'process_log.input_qty', { min: 0, def: 0 }),
        output_qty: parseFiniteNum(p.output_qty, 'process_log.output_qty', { min: 0, def: 0 }),
        wastage_qty: parseFiniteNum(p.wastage_qty, 'process_log.wastage_qty', { min: 0, def: 0 }),
        operator_or_party: String(p.operator_or_party || '').trim(),
        doc_ref: String(p.doc_ref || '').trim(),
        output_lot_id,
        remarks: String(p.remarks || '').trim(),
        created_at: String(p.created_at || nowIso()),
      };
    });

    const seenPc = new Set();
    const physical_counts = pcountsRaw.map((pc) => {
      const month = parseIsoMonth(pc.month, 'physical_count.month');
      const item_id = parseIntStrict(pc.item_id, 'physical_count.item_id', { min: 1 });
      if (!itemIds.has(item_id)) throw new Error(`physical_count references missing item_id ${item_id}.`);
      const k = `${month}|${item_id}`;
      if (seenPc.has(k)) throw new Error(`Duplicate physical_count for ${month}, item ${item_id}.`);
      seenPc.add(k);
      return {
        month, item_id,
        physical_qty: parseFiniteNum(pc.physical_qty, 'physical_count.physical_qty', { min: 0 }),
        notes: String(pc.notes || '').trim(),
        updated_at: String(pc.updated_at || nowIso()),
      };
    });

    const rawPieces = body.lot_pieces || [];
    if (!Array.isArray(rawPieces)) throw new Error("Backup 'lot_pieces' must be an array.");
    const seenLp = new Set();
    const lot_pieces = rawPieces.map((lp) => {
      const lot_id = parseIntStrict(lp.lot_id, 'lot_piece.lot_id', { min: 1 });
      const piece_no = parseIntStrict(lp.piece_no, 'lot_piece.piece_no', { min: 1 });
      if (!lotIds.has(lot_id)) throw new Error(`lot_piece references missing lot_id ${lot_id}.`);
      const k = `${lot_id}|${piece_no}`;
      if (seenLp.has(k)) throw new Error(`Duplicate lot_piece for lot ${lot_id} #${piece_no}.`);
      seenLp.add(k);
      const st = String(lp.status || 'IN_STOCK').toUpperCase();
      return {
        lot_id, piece_no,
        qty: parseFiniteNum(lp.qty, 'lot_piece.qty', { min: 0, def: 0 }),
        status: st === 'DISPATCHED' ? 'DISPATCHED' : 'IN_STOCK',
        movement_id: parseIntStrict(lp.movement_id, 'lot_piece.movement_id', { min: 1, allowNull: true }),
        dispatched_date: String(lp.dispatched_date || '').trim(),
        party_name: String(lp.party_name || '').trim(),
        doc_ref: String(lp.doc_ref || '').trim(),
        notes: String(lp.notes || '').trim(),
      };
    });

    const rawCh = body.challans || [];
    const rawCi = body.challan_items || [];
    if (!Array.isArray(rawCh) || !Array.isArray(rawCi)) throw new Error("Backup 'challans'/'challan_items' must be arrays.");
    const chIds = new Set(), chNos = new Set();
    const challans = rawCh.map((c) => {
      const id = parseIntStrict(c.id, 'challan.id', { min: 1 });
      const challan_no = String(c.challan_no || '').trim().toUpperCase();
      if (!challan_no || chIds.has(id) || chNos.has(challan_no)) throw new Error(`Invalid/duplicate challan: ${challan_no}`);
      chIds.add(id); chNos.add(challan_no);
      return {
        id, challan_no,
        challan_date: parseIsoDate(c.challan_date, `challan ${challan_no} date`),
        party_name: String(c.party_name || '').trim(),
        site_or_address: String(c.site_or_address || '').trim(),
        vehicle_no: String(c.vehicle_no || '').trim(),
        driver_name: String(c.driver_name || '').trim(),
        lr_no: String(c.lr_no || '').trim(),
        invoice_ref: String(c.invoice_ref || '').trim(),
        remarks: String(c.remarks || '').trim(),
        total_items: parseIntStrict(c.total_items ?? 0, 'challan.total_items', { min: 0, def: 0 }),
        total_packs: parseIntStrict(c.total_packs ?? 0, 'challan.total_packs', { min: 0, def: 0 }),
        total_gross_wt: parseFiniteNum(c.total_gross_wt ?? 0, 'challan.total_gross_wt', { min: 0, def: 0 }),
        is_cancelled: c.is_cancelled ? 1 : 0,
        created_at: String(c.created_at || nowIso()),
      };
    });
    const ciIds = new Set();
    const challan_items = rawCi.map((ci) => {
      const id = parseIntStrict(ci.id, 'challan_item.id', { min: 1 });
      const challan_id = parseIntStrict(ci.challan_id, 'challan_item.challan_id', { min: 1 });
      const lot_id = parseIntStrict(ci.lot_id, 'challan_item.lot_id', { min: 1 });
      const item_id = parseIntStrict(ci.item_id, 'challan_item.item_id', { min: 1 });
      if (ciIds.has(id) || !chIds.has(challan_id) || !lotIds.has(lot_id) || !itemIds.has(item_id)) {
        throw new Error(`Invalid challan_item #${id} reference.`);
      }
      ciIds.add(id);
      return {
        id, challan_id, lot_id, item_id,
        movement_id: parseIntStrict(ci.movement_id, 'challan_item.movement_id', { min: 1, allowNull: true }),
        lot_number: String(ci.lot_number || '').trim(),
        sku: String(ci.sku || '').trim(),
        item_name: String(ci.item_name || '').trim(),
        unit: String(ci.unit || '').trim(),
        pack_unit: String(ci.pack_unit || '').trim(),
        pack_qty_per: parseFiniteNum(ci.pack_qty_per ?? 0, 'challan_item.pack_qty_per', { min: 0, def: 0 }),
        piece_nos: String(ci.piece_nos || '').trim(),
        piece_count: parseIntStrict(ci.piece_count ?? 0, 'challan_item.piece_count', { min: 0, def: 0 }),
        qty: parseFiniteNum(ci.qty ?? 0, 'challan_item.qty', { min: 0, def: 0 }),
        gross_weight: parseFiniteNum(ci.gross_weight ?? 0, 'challan_item.gross_weight', { min: 0, def: 0 }),
        remarks: String(ci.remarks || '').trim(),
      };
    });

    return {
      schema_version: SCHEMA_VERSION,
      settings,
      items,
      lots,
      movements,
      process_logs,
      physical_counts,
      lot_pieces,
      challans,
      challan_items,
      counters,
      seq: {
        items: Math.max(0, ...items.map((x) => x.id || 0)),
        lots: Math.max(0, ...lots.map((x) => x.id || 0)),
        movements: Math.max(0, ...movements.map((x) => x.id || 0)),
        process_logs: Math.max(0, ...process_logs.map((x) => x.id || 0)),
        challans: Math.max(0, ...challans.map((x) => x.id || 0)),
        challan_items: Math.max(0, ...challan_items.map((x) => x.id || 0)),
      },
    };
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

  function autoCreateLotPieces(db, lotId, totalQty, packQtyPer, packCount, looseQty) {
    const cnt = parseInt(packCount || 0, 10);
    const per = Number(packQtyPer || 0);
    const loose = Number(looseQty || 0);
    if (cnt <= 0 || cnt > 200 || per <= 0) return 0;
    if (Math.abs(round3(cnt * per + loose) - Number(totalQty)) > 0.05) return 0;
    if (!Array.isArray(db.lot_pieces)) db.lot_pieces = [];
    for (let i = 1; i <= cnt; i++) {
      if (!db.lot_pieces.some((p) => p.lot_id === lotId && p.piece_no === i)) {
        db.lot_pieces.push({ lot_id: lotId, piece_no: i, qty: round3(per), status: 'IN_STOCK', movement_id: null, dispatched_date: '', party_name: '', doc_ref: '', notes: '' });
      }
    }
    if (loose > 0 && !db.lot_pieces.some((p) => p.lot_id === lotId && p.piece_no === cnt + 1)) {
      db.lot_pieces.push({ lot_id: lotId, piece_no: cnt + 1, qty: round3(loose), status: 'IN_STOCK', movement_id: null, dispatched_date: '', party_name: '', doc_ref: '', notes: 'Loose' });
    }
    return cnt + (loose > 0 ? 1 : 0);
  }

  function syncLotPackCountsFromPieces(db, lot) {
    const rows = (db.lot_pieces || []).filter((p) => p.lot_id === lot.id && p.status === 'IN_STOCK');
    const per = Number(lot.pack_qty_per || 0);
    let fullCnt = 0, looseSum = 0;
    rows.forEach((r) => {
      const q = Number(r.qty || 0);
      const isLoose = String(r.notes || '').toLowerCase().includes('loose');
      if (per > 0 && Math.abs(q - per) < 1e-3 && !isLoose) fullCnt++;
      else if (per <= 0) fullCnt++;
      else looseSum += q;
    });
    lot.pack_count = fullCnt;
    lot.loose_qty = round3(looseSum);
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.physical_counts)) parsed.physical_counts = [];
        if (!Array.isArray(parsed.lot_pieces)) parsed.lot_pieces = [];
        if (!Array.isArray(parsed.challans)) parsed.challans = [];
        if (!Array.isArray(parsed.challan_items)) parsed.challan_items = [];
        if (!parsed.seq) parsed.seq = { items: 0, lots: 0, movements: 0, process_logs: 0, challans: 0, challan_items: 0 };
        if (parsed.seq.challans === undefined) parsed.seq.challans = Math.max(0, ...parsed.challans.map((x) => x.id || 0));
        if (parsed.seq.challan_items === undefined) parsed.seq.challan_items = Math.max(0, ...parsed.challan_items.map((x) => x.id || 0));
        return parsed;
      }
    } catch {}
    const db = freshDb(!window.UMAPATI_INITIAL_DATA);
    saveDb(db);
    return db;
  }

  function saveDb(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function enrichLot(db, l) {
    const it = db.items.find((x) => x.id === l.item_id) || {};
    const ps = (db.lot_pieces || []).filter((p) => p.lot_id === l.id).sort((a, b) => a.piece_no - b.piece_no);
    const inNos = ps.filter((p) => p.status === 'IN_STOCK').map((p) => p.piece_no);
    const outNos = ps.filter((p) => p.status !== 'IN_STOCK').map((p) => p.piece_no);
    return {
      ...l,
      pack_unit: l.pack_unit || '',
      pack_qty_per: Number(l.pack_qty_per || 0),
      pack_count: Number(l.pack_count || 0),
      loose_qty: Number(l.loose_qty || 0),
      is_void: l.is_void ? 1 : 0,
      sku: it.sku || '',
      item_name: it.name || '',
      unit: it.unit || '',
      alt_unit: it.alt_unit || '',
      alt_factor: it.alt_factor || 1,
      category: it.category || '',
      hsn_code: it.hsn_code || '',
      pieces_total: ps.length,
      pieces_in_stock: inNos.length,
      pieces_dispatched: outNos.length,
      in_stock_nos: inNos,
      dispatched_nos: outNos,
      in_stock_ranges: formatPieceRanges(inNos),
      dispatched_ranges: formatPieceRanges(outNos),
    };
  }

  window.localApi = async function (url, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? (typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body) : {};
    const u = new URL(url, 'http://local');
    const path = u.pathname;
    const qs = u.searchParams;
    const db = loadDb();
    const n = nowIso();

    if (method === 'GET') {
      if (path === '/api/auth/status') {
        return { pin_enabled: false, authenticated: true, is_local: true };
      }
      if (path === '/api/meta') {
        return {
          workflows: WORKFLOWS, month_colors: MONTH_COLORS, settings: db.settings,
          lan_ips: [], port: '', today: localToday(), mode: 'standalone',
          pin_enabled: false, authenticated: true, is_local: true, schema_version: SCHEMA_VERSION,
        };
      }
      if (path === '/api/dashboard') {
        const tm = localToday().slice(0, 7);
        const active = db.lots.filter((l) => l.available_qty > 0 && !l.is_void);
        const mIn = db.movements.filter((m) => m.movement_date.slice(0, 7) === tm).reduce((s, m) => s + Number(m.qty_in || 0), 0);
        const mOut = db.movements.filter((m) => m.movement_date.slice(0, 7) === tm).reduce((s, m) => s + Number(m.qty_out || 0), 0);
        const wf_summary = {};
        Object.keys(WORKFLOWS).forEach((code) => {
          const stages = {};
          WORKFLOWS[code].stages.forEach((st) => {
            const sl = active.filter((l) => l.workflow === code && l.stage === st);
            stages[st] = { lots: sl.length, qty: round3(sl.reduce((s, l) => s + Number(l.available_qty || 0), 0)) };
          });
          wf_summary[code] = { total_active_lots: active.filter((l) => l.workflow === code).length, stages };
        });
        const low_stock = db.items.map((it) => ({
          ...it,
          total_stock: round3(db.lots.filter((l) => l.item_id === it.id && !l.is_void).reduce((s, l) => s + Number(l.available_qty || 0), 0)),
        })).filter((it) => it.min_stock > 0 && it.total_stock <= it.min_stock);
        const recent_movements = [...db.movements].sort((a, b) => b.id - a.id).slice(0, 12).map((m) => {
          const l = db.lots.find((x) => x.id === m.lot_id) || {};
          const it = db.items.find((x) => x.id === m.item_id) || {};
          return { ...m, lot_number: l.lot_number || '', sku: it.sku || '', item_name: it.name || '', unit: it.unit || '' };
        });
        return {
          items_count: db.items.length, active_lots: active.length,
          open_lots: active.filter((l) => l.is_open).length,
          pending_qc: active.filter((l) => l.qc_status === 'PENDING').length,
          month_inward: round3(mIn), month_outward: round3(mOut),
          low_stock, workflow_summary: wf_summary, recent_movements,
        };
      }
      if (path === '/api/items') {
        return [...db.items].sort((a, b) => a.sku.localeCompare(b.sku)).map((it) => {
          const activeLots = db.lots.filter((l) => l.item_id === it.id && l.available_qty > 0 && !l.is_void);
          const allLots = db.lots.filter((l) => l.item_id === it.id);
          return {
            ...it,
            total_stock: round3(activeLots.reduce((s, l) => s + Number(l.available_qty || 0), 0)),
            active_lots: activeLots.length,
            total_lots: allLots.length,
          };
        });
      }
      if (path === '/api/lots') {
        const wf = (qs.get('workflow') || '').toUpperCase();
        const itemId = qs.get('item_id') || '';
        const avail = qs.get('available_only') === '1';
        return db.lots
          .filter((l) => (!wf || l.workflow === wf) && (!itemId || l.item_id === Number(itemId)) && (!avail || (l.available_qty > 0 && !l.is_void)))
          .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id)
          .map((l) => enrichLot(db, l));
      }
      if (path === '/api/movements') {
        const itemId = qs.get('item_id') || '';
        const lotId = qs.get('lot_id') || '';
        const wf = (qs.get('workflow') || '').toUpperCase();
        const dir = (qs.get('direction') || '').toUpperCase();
        const order = (qs.get('order') || 'desc').toLowerCase();
        const bal = {};
        const rows = db.movements
          .filter((m) => (!itemId || m.item_id === Number(itemId)) && (!lotId || m.lot_id === Number(lotId)) && (!wf || m.workflow === wf) && (!dir || m.direction === dir))
          .sort((a, b) => a.movement_date.localeCompare(b.movement_date) || a.id - b.id)
          .map((m) => {
            const l = db.lots.find((x) => x.id === m.lot_id) || {};
            const it = db.items.find((x) => x.id === m.item_id) || {};
            bal[m.lot_id] = round3((bal[m.lot_id] || 0) + Number(m.qty_in || 0) - Number(m.qty_out || 0));
            return { ...m, lot_number: l.lot_number || '', received_date: l.received_date || '', color_hex: l.color_hex || '#0f172a', color_name: l.color_name || 'Navy', sku: it.sku || '', item_name: it.name || '', unit: it.unit || '', running_balance: bal[m.lot_id] };
          });
        if (order === 'desc') rows.reverse();
        return rows;
      }
      if (path === '/api/process-logs') {
        const wf = (qs.get('workflow') || '').toUpperCase();
        return db.process_logs
          .filter((p) => !wf || p.workflow === wf)
          .sort((a, b) => b.id - a.id)
          .map((p) => {
            const l = db.lots.find((x) => x.id === p.lot_id) || {};
            const ol = db.lots.find((x) => x.id === p.output_lot_id) || {};
            const it = db.items.find((x) => x.id === l.item_id) || {};
            return { ...p, lot_number: l.lot_number || '', sku: it.sku || '', item_name: it.name || '', unit: it.unit || '', output_lot_number: ol.lot_number || '' };
          });
      }
      if (path === '/api/monthly-statement') {
        const month = parseIsoMonth(qs.get('month'), 'month');
        const pcMap = {};
        (db.physical_counts || []).filter((p) => p.month === month).forEach((p) => { pcMap[p.item_id] = p; });
        const rows = [...db.items].sort((a, b) => a.sku.localeCompare(b.sku)).map((it) => {
          let opening = 0, inward = 0, outward = 0;
          db.movements.filter((m) => m.item_id === it.id).forEach((m) => {
            const ym = String(m.movement_date || '').slice(0, 7);
            if (ym < month) opening += Number(m.qty_in || 0) - Number(m.qty_out || 0);
            else if (ym === month) { inward += Number(m.qty_in || 0); outward += Number(m.qty_out || 0); }
          });
          opening = round3(opening); inward = round3(inward); outward = round3(outward);
          const pc = pcMap[it.id];
          return {
            item_id: it.id, sku: it.sku, name: it.name, category: it.category, workflow: it.default_workflow,
            unit: it.unit, alt_unit: it.alt_unit, alt_factor: it.alt_factor, rack: it.rack_default,
            opening, inward, outward, closing: round3(opening + inward - outward),
            physical_qty: pc ? pc.physical_qty : null,
            physical_notes: pc ? (pc.notes || '') : '',
            physical_updated_at: pc ? (pc.updated_at || '') : '',
          };
        });
        return { month, rows };
      }
      if (path.startsWith('/api/lots/') && path.endsWith('/pieces')) {
        const lotId = parseIntStrict(path.split('/')[3], 'Lot ID', { min: 1 });
        const lot = db.lots.find((x) => x.id === lotId);
        if (!lot) throw new Error('Lot not found.');
        const pieces = (db.lot_pieces || []).filter((p) => p.lot_id === lotId).sort((a, b) => a.piece_no - b.piece_no);
        return { lot: enrichLot(db, lot), pieces };
      }
      if (path === '/api/challans') {
        const dtFrom = (qs.get('from') || '').trim();
        const dtTo = (qs.get('to') || '').trim();
        const q = (qs.get('q') || '').trim().toLowerCase();
        if (dtFrom) parseIsoDate(dtFrom, 'from date');
        if (dtTo) parseIsoDate(dtTo, 'to date');
        const allCh = (db.challans || []).slice().sort((a, b) => b.challan_date.localeCompare(a.challan_date) || b.id - a.id);
        const allCi = db.challan_items || [];
        return allCh
          .filter((c) => (!dtFrom || c.challan_date >= dtFrom) && (!dtTo || c.challan_date <= dtTo))
          .map((c) => ({ ...c, items: allCi.filter((ci) => ci.challan_id === c.id) }))
          .filter((c) => !q || (c.challan_no + ' ' + c.party_name + ' ' + c.vehicle_no + ' ' + c.lr_no + ' ' + c.invoice_ref + ' ' + c.items.map((i) => i.item_name + ' ' + i.lot_number + ' ' + i.sku).join(' ')).toLowerCase().includes(q));
      }
      if (path.startsWith('/api/challans/')) {
        const cid = parseIntStrict(path.split('/')[3], 'Challan ID', { min: 1 });
        const ch = (db.challans || []).find((x) => x.id === cid);
        if (!ch) throw new Error('Challan not found.');
        return { ...ch, items: (db.challan_items || []).filter((ci) => ci.challan_id === cid) };
      }
      if (path === '/api/backup') {
        return {
          schema_version: SCHEMA_VERSION, exported_at: n,
          settings: db.settings, items: db.items, lots: db.lots,
          movements: db.movements, process_logs: db.process_logs,
          physical_counts: db.physical_counts || [],
          lot_pieces: db.lot_pieces || [],
          challans: db.challans || [],
          challan_items: db.challan_items || [],
          counters: db.counters,
        };
      }
    }

    if (method === 'POST') {
      if (path === '/api/items') {
        const sku = String(body.sku || '').trim().toUpperCase();
        const name = String(body.name || '').trim();
        if (!sku || !name) throw new Error('SKU and Item Name are required.');
        if (db.items.some((x) => x.sku === sku)) throw new Error('SKU already exists.');
        const wf = String(body.default_workflow || 'TD').trim().toUpperCase();
        if (!WORKFLOWS[wf]) throw new Error(`Invalid workflow '${wf}'.`);
        const it = {
          id: ++db.seq.items, sku, name,
          category: String(body.category || 'TD').trim().toUpperCase() || 'TD',
          default_workflow: wf,
          unit: String(body.unit || 'Nos').trim() || 'Nos',
          alt_unit: String(body.alt_unit || '').trim(),
          alt_factor: parseFiniteNum(body.alt_factor, 'Alt Factor', { min: 0.001, def: 1 }),
          hsn_code: String(body.hsn_code || '').trim(),
          specs: String(body.specs || '').trim(),
          min_stock: parseFiniteNum(body.min_stock, 'Min Stock', { min: 0, def: 0 }),
          rack_default: String(body.rack_default || '').trim(),
          created_at: n,
        };
        db.items.push(it); saveDb(db); return it;
      }
      if (path === '/api/inward') {
        const itemId = parseIntStrict(body.item_id, 'Stock Item', { min: 1 });
        const it = db.items.find((x) => x.id === itemId);
        if (!it) throw new Error('Please select a valid Stock Item.');
        const qty = parseFiniteNum(body.qty, 'Inward Quantity', { min: 0.001 });
        const wf = WORKFLOWS[String(body.workflow || '').toUpperCase()] ? String(body.workflow).toUpperCase() : it.default_workflow;
        const lt = VALID_LOT_TYPES.includes(String(body.lot_type || '').toUpperCase()) ? String(body.lot_type).toUpperCase() : 'RM';
        const d = parseIsoDate(body.received_date, 'Received Date', localToday());
        const mc = mcFor(d);
        const lot_number = String(body.lot_number || '').trim().toUpperCase() || nextLotNo(db, wf, lt, d);
        if (db.lots.some((x) => x.lot_number === lot_number)) throw new Error('Lot number already exists.');
        const stage = String(body.stage || WORKFLOWS[wf].stages[0]).trim();
        const pack_unit = String(body.pack_unit || it.alt_unit || '').trim();
        const pack_qty_per = parseFiniteNum(body.pack_qty_per, 'Qty per Pack', { min: 0, def: 0 });
        const pack_count = parseIntStrict(body.pack_count, 'Pack Count', { min: 0, def: 0 });
        const loose_qty = parseFiniteNum(body.loose_qty, 'Loose Qty', { min: 0, def: 0 });
        const packing_info = formatPackInfo(pack_unit, pack_qty_per, pack_count, loose_qty, it.unit, body.packing_info);
        const qc = ['QC_OK', 'PENDING', 'HOLD'].includes(String(body.qc_status || '').toUpperCase()) ? String(body.qc_status).toUpperCase() : 'QC_OK';
        const lot = {
          id: ++db.seq.lots, lot_number, item_id: it.id, workflow: wf, lot_type: lt, stage,
          received_date: d, initial_qty: qty, available_qty: qty,
          pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
          party_name: String(body.party_name || '').trim(),
          bill_ref: String(body.bill_ref || '').trim(),
          rack_location: String(body.rack_location || it.rack_default || '').trim(),
          specs: String(body.specs || it.specs || '').trim(),
          color_hex: mc.hex, color_name: mc.name, is_open: body.is_open ? 1 : 0,
          qc_status: qc, is_void: 0, parent_lot_id: null, notes: String(body.notes || '').trim(), created_at: n,
        };
        db.lots.push(lot);
        autoCreateLotPieces(db, lot.id, qty, pack_qty_per, pack_count, loose_qty);
        db.movements.push({
          id: ++db.seq.movements, movement_date: d, lot_id: lot.id, item_id: it.id, workflow: wf, direction: 'INWARD',
          stage_from: 'Supplier / Opening', stage_to: stage, qty_in: qty, qty_out: 0, wastage_qty: 0,
          party_or_operator: lot.party_name, doc_ref: lot.bill_ref, vehicle_no: String(body.vehicle_no || '').trim(),
          remarks: lot.notes, created_at: n,
        });
        saveDb(db); return enrichLot(db, lot);
      }
      if (path === '/api/outward') {
        const lotId = parseIntStrict(body.lot_id, 'Lot', { min: 1 });
        const pieceNos = Array.isArray(body.piece_nos) && body.piece_nos.length
          ? [...new Set(body.piece_nos.map((p) => parseIntStrict(p, 'piece_no', { min: 1 })))].sort((a, b) => a - b)
          : [];
        let qty = parseFiniteNum(body.qty, 'Outward Quantity', { min: 0.001, allowNull: pieceNos.length > 0 });
        const moveDate = parseIsoDate(body.movement_date, 'Movement Date', localToday());
        const dir = VALID_DIRECTIONS.includes(String(body.direction || '').toUpperCase()) ? String(body.direction).toUpperCase() : 'OUTWARD';
        const lot = db.lots.find((x) => x.id === lotId);
        if (!lot || lot.is_void) throw new Error('Selected lot not found or has been voided.');
        if (!Array.isArray(db.lot_pieces)) db.lot_pieces = [];

        const selectedPieces = [];
        if (pieceNos.length) {
          pieceNos.forEach((pno) => {
            const p = db.lot_pieces.find((x) => x.lot_id === lotId && x.piece_no === pno);
            if (!p) throw new Error(`Piece #${pno} does not exist in this lot.`);
            if (p.status !== 'IN_STOCK') throw new Error(`Piece #${pno} is already dispatched.`);
            selectedPieces.push(p);
          });
          const pieceSum = round3(selectedPieces.reduce((s, p) => s + Number(p.qty || 0), 0));
          if (qty === null) qty = pieceSum;
          else if (Math.abs(qty - pieceSum) > 0.05) {
            throw new Error(`Selected pieces total ${pieceSum}, which does not match qty ${qty}. Clear piece selection for partial qty, or dispatch the exact piece sum.`);
          }
        }
        if (qty === null || qty <= 0) throw new Error('Outward Quantity must be > 0.');
        if (qty > Number(lot.available_qty) + 1e-6) throw new Error(`Insufficient stock in ${lot.lot_number}. Available: ${lot.available_qty}`);

        // FIFO Enforcement
        const oldest = db.lots
          .filter((x) => x.item_id === lot.item_id && x.available_qty > 0 && !x.is_void)
          .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id)[0];
        let remarks = String(body.remarks || '').trim();
        const overrideReason = String(body.override_reason || '').trim();
        if (oldest && oldest.id !== lot.id) {
          const reasonText = overrideReason || remarks;
          if (!body.fifo_override || !reasonText) {
            throw new Error(`FIFO rule: older lot ${oldest.lot_number} (${oldest.received_date}, avail ${oldest.available_qty}) must be dispatched first. Tick 'Override FIFO' with a reason if needed.`);
          }
          const prefix = `[FIFO OVERRIDE (oldest: ${oldest.lot_number}): ${reasonText}]`;
          remarks = overrideReason && remarks && overrideReason !== remarks ? `${prefix} ${remarks}` : prefix;
        }
        if (pieceNos.length) {
          remarks = `[Pieces: ${formatPieceRanges(pieceNos)}] ${remarks}`.trim();
        }

        const oldStage = lot.stage;
        const party_name = String(body.party_name || '').trim();
        const doc_ref = String(body.doc_ref || '').trim();
        lot.available_qty = round3(Math.max(0, Number(lot.available_qty) - qty));
        lot.is_open = (lot.available_qty > 0 && lot.available_qty < Number(lot.initial_qty)) ? 1 : 0;
        if (lot.available_qty === 0) lot.stage = lot.workflow === 'TD' ? 'Outward' : 'Dispatched';
        const mid = ++db.seq.movements;
        db.movements.push({
          id: mid, movement_date: moveDate, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow,
          direction: dir, stage_from: oldStage, stage_to: String(body.stage_to || (dir === 'OUTWARD' ? 'Outward / Dispatch' : dir)),
          qty_in: 0, qty_out: qty, wastage_qty: 0,
          party_or_operator: party_name, doc_ref,
          vehicle_no: String(body.vehicle_no || '').trim(),
          remarks, created_at: n,
        });
        if (selectedPieces.length) {
          selectedPieces.forEach((p) => {
            p.status = 'DISPATCHED';
            p.movement_id = mid;
            p.dispatched_date = moveDate;
            p.party_name = party_name;
            p.doc_ref = doc_ref;
          });
          syncLotPackCountsFromPieces(db, lot);
        }
        saveDb(db); return enrichLot(db, lot);
      }
      if (path === '/api/issue-to-process') {
        const srcId = parseIntStrict(body.source_lot_id, 'Source Lot', { min: 1 });
        const targetWf = String(body.target_workflow || '').trim().toUpperCase();
        if (!['MFG', 'JOB', 'FAB'].includes(targetWf)) throw new Error('Target workflow must be MFG, JOB, or FAB.');
        const issueDate = parseIsoDate(body.log_date, 'Issue Date', localToday());
        const operator = String(body.operator_or_party || '').trim();
        const docRef = String(body.doc_ref || '').trim();
        let remarks = String(body.remarks || '').trim();
        const pieceNos = Array.isArray(body.piece_nos) && body.piece_nos.length
          ? [...new Set(body.piece_nos.map((p) => parseIntStrict(p, 'piece_no', { min: 1 })))].sort((a, b) => a - b)
          : [];
        let qty = parseFiniteNum(body.qty, 'Issue Quantity', { min: 0.001, allowNull: pieceNos.length > 0 });
        const src = db.lots.find((x) => x.id === srcId);
        if (!src || src.is_void) throw new Error('Source lot not found or voided.');
        if (!Array.isArray(db.lot_pieces)) db.lot_pieces = [];

        const selectedPieces = [];
        if (pieceNos.length) {
          pieceNos.forEach((pno) => {
            const p = db.lot_pieces.find((x) => x.lot_id === srcId && x.piece_no === pno);
            if (!p) throw new Error(`Piece #${pno} does not exist on source lot.`);
            if (p.status !== 'IN_STOCK') throw new Error(`Piece #${pno} is already dispatched/issued.`);
            selectedPieces.push(p);
          });
          const pieceSum = round3(selectedPieces.reduce((s, p) => s + Number(p.qty || 0), 0));
          if (qty === null) qty = pieceSum;
          else if (Math.abs(qty - pieceSum) > 0.05) {
            throw new Error(`Selected pieces total ${pieceSum}, which does not match qty ${qty}. Clear piece selection for partial qty, or dispatch the exact piece sum.`);
          }
        }
        if (qty === null || qty <= 0) throw new Error('Issue Quantity must be > 0.');
        if (qty > Number(src.available_qty) + 1e-6) throw new Error(`Insufficient balance in ${src.lot_number}. Available: ${src.available_qty}`);

        const oldest = db.lots
          .filter((x) => x.item_id === src.item_id && x.available_qty > 0 && !x.is_void)
          .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id)[0];
        if (oldest && oldest.id !== src.id) {
          const reasonText = String(body.override_reason || '').trim() || remarks;
          if (!body.fifo_override || !reasonText) {
            throw new Error(`FIFO rule: older lot ${oldest.lot_number} (${oldest.received_date}, avail ${oldest.available_qty}) should be issued first, or tick 'Override FIFO' with a reason.`);
          }
          remarks = `[FIFO OVERRIDE (oldest: ${oldest.lot_number}): ${reasonText}] ${remarks}`.trim();
        }

        const stages = WORKFLOWS[targetWf].stages;
        let targetStage = String(body.to_stage || (stages[1] || stages[0])).trim();
        if (!stages.includes(targetStage) || ['Dispatched', 'Outward'].includes(targetStage)) targetStage = stages[1] || stages[0];

        const wipLotNo = nextLotNo(db, targetWf, 'WIP', issueDate);
        const mc = mcFor(issueDate);
        src.available_qty = round3(Math.max(0, Number(src.available_qty) - qty));
        src.is_open = (src.available_qty > 0 && src.available_qty < Number(src.initial_qty)) ? 1 : 0;

        let outRem = `Issued to ${targetWf} WIP ${wipLotNo}`;
        if (pieceNos.length) outRem = `[Pieces: ${formatPieceRanges(pieceNos)}] ${outRem}`;
        if (remarks) outRem = `${outRem} | ${remarks}`;

        const mid = ++db.seq.movements;
        db.movements.push({
          id: mid, movement_date: issueDate, lot_id: src.id, item_id: src.item_id, workflow: src.workflow,
          direction: 'PROCESS_OUT', stage_from: src.stage, stage_to: `${targetWf}:${targetStage}`,
          qty_in: 0, qty_out: qty, wastage_qty: 0, party_or_operator: operator, doc_ref: docRef, vehicle_no: '', remarks: outRem, created_at: n,
        });
        if (selectedPieces.length) {
          selectedPieces.forEach((p) => {
            p.status = 'DISPATCHED'; p.movement_id = mid; p.dispatched_date = issueDate;
            p.party_name = operator || `${targetWf} WIP`; p.doc_ref = docRef || wipLotNo;
          });
          syncLotPackCountsFromPieces(db, src);
        }
        const wipLot = {
          id: ++db.seq.lots, lot_number: wipLotNo, item_id: src.item_id, workflow: targetWf, lot_type: 'WIP', stage: targetStage,
          received_date: issueDate, initial_qty: qty, available_qty: qty,
          pack_unit: src.pack_unit || '', pack_qty_per: Number(src.pack_qty_per || 0), pack_count: 0, loose_qty: 0,
          packing_info: String(body.packing_info || `From ${src.lot_number}`).trim(),
          party_name: operator || 'In-House Workshop', bill_ref: docRef || src.lot_number,
          rack_location: String(body.rack_location || src.rack_location || '').trim(),
          specs: src.specs || '', color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: 'QC_OK', is_void: 0,
          parent_lot_id: src.id, notes: `Issued from ${src.lot_number} to ${targetWf}. ${remarks}`.trim(), created_at: n,
        };
        db.lots.push(wipLot);
        db.movements.push({
          id: ++db.seq.movements, movement_date: issueDate, lot_id: wipLot.id, item_id: src.item_id, workflow: targetWf,
          direction: 'PROCESS_IN', stage_from: src.lot_number, stage_to: targetStage,
          qty_in: qty, qty_out: 0, wastage_qty: 0, party_or_operator: operator || 'In-House Workshop', doc_ref: docRef || src.lot_number, vehicle_no: '', remarks: `Taken from ${src.lot_number} (no double stock)`, created_at: n,
        });
        db.process_logs.push({
          id: ++db.seq.process_logs, log_date: issueDate, workflow: targetWf, lot_id: src.id, from_stage: src.stage, to_stage: targetStage,
          input_qty: qty, output_qty: qty, wastage_qty: 0, operator_or_party: operator, doc_ref: docRef, output_lot_id: wipLot.id, remarks: `Issued to WIP ${wipLotNo}`, created_at: n,
        });
        saveDb(db);
        return enrichLot(db, wipLot);
      }
      if (path === '/api/process-move') {
        const lotId = parseIntStrict(body.lot_id, 'Source Lot', { min: 1 });
        const lot = db.lots.find((x) => x.id === lotId);
        if (!lot || lot.is_void) throw new Error('Source lot not found or voided.');
        const toStage = String(body.to_stage || '').trim();
        if (!toStage) throw new Error('Select the next process stage.');
        const d = parseIsoDate(body.log_date, 'Process Date', localToday());
        const waste = parseFiniteNum(body.wastage_qty, 'Wastage Qty', { min: 0, def: 0 });
        const op = String(body.operator_or_party || '').trim();
        const docRef = String(body.doc_ref || '').trim();
        const remarks = String(body.remarks || '').trim();

        if (body.fg_item_id) {
          const fgId = parseIntStrict(body.fg_item_id, 'FG Item', { min: 1 });
          const fgIt = db.items.find((x) => x.id === fgId);
          if (!fgIt) throw new Error('Selected Finished Goods item not found.');
          const inQ = parseFiniteNum(body.input_qty, 'Input Qty Consumed', { min: 0.001 });
          const outQ = parseFiniteNum(body.output_qty, 'FG Output Qty', { min: 0.001 });
          const totalDeduct = round3(inQ + waste);
          if (totalDeduct > Number(lot.available_qty) + 1e-6) {
            throw new Error(`Insufficient balance in ${lot.lot_number}. Required (Used ${inQ} + Wastage ${waste}) = ${totalDeduct}, Available: ${lot.available_qty}`);
          }
          const oldStage = lot.stage;
          lot.available_qty = round3(Math.max(0, Number(lot.available_qty) - totalDeduct));
          lot.is_open = (lot.available_qty > 0 && lot.available_qty < Number(lot.initial_qty)) ? 1 : 0;
          const mc = mcFor(d);
          const pack_unit = String(body.pack_unit || fgIt.alt_unit || '').trim();
          const pack_qty_per = parseFiniteNum(body.pack_qty_per, 'Qty per Pack', { min: 0, def: 0 });
          const pack_count = parseIntStrict(body.pack_count, 'Pack Count', { min: 0, def: 0 });
          const loose_qty = parseFiniteNum(body.loose_qty, 'Loose Qty', { min: 0, def: 0 });
          const packing_info = formatPackInfo(pack_unit, pack_qty_per, pack_count, loose_qty, fgIt.unit, body.packing_info);
          const fgLot = {
            id: ++db.seq.lots, lot_number: String(body.fg_lot_number || '').trim().toUpperCase() || nextLotNo(db, lot.workflow, 'FG', d),
            item_id: fgIt.id, workflow: lot.workflow, lot_type: 'FG', stage: 'FG', received_date: d,
            initial_qty: outQ, available_qty: outQ, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
            party_name: op || 'In-House Production', bill_ref: docRef || lot.lot_number,
            rack_location: String(body.rack_location || fgIt.rack_default || '').trim(),
            specs: String(body.specs || fgIt.specs || '').trim(),
            color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: 'QC_OK', is_void: 0,
            parent_lot_id: lot.id, notes: `Produced from ${lot.lot_number} ${remarks}`.trim(), created_at: n,
          };
          const moveRem = waste > 0 ? `Used ${inQ} + Wastage ${waste} = ${totalDeduct}. ${remarks}`.trim() : remarks;
          db.lots.push(fgLot);
          db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow, direction: 'PROCESS_OUT', stage_from: oldStage, stage_to: `FG: ${fgIt.sku}`, qty_in: 0, qty_out: totalDeduct, wastage_qty: waste, party_or_operator: op, doc_ref: docRef, vehicle_no: '', remarks: moveRem, created_at: n });
          db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: fgLot.id, item_id: fgIt.id, workflow: lot.workflow, direction: 'PROCESS_IN', stage_from: oldStage, stage_to: 'FG', qty_in: outQ, qty_out: 0, wastage_qty: 0, party_or_operator: op || 'In-House', doc_ref: docRef || lot.lot_number, vehicle_no: '', remarks: `From ${lot.lot_number}`, created_at: n });
          db.process_logs.push({ id: ++db.seq.process_logs, log_date: d, workflow: lot.workflow, lot_id: lot.id, from_stage: oldStage, to_stage: 'FG', input_qty: totalDeduct, output_qty: outQ, wastage_qty: waste, operator_or_party: op, doc_ref: docRef, output_lot_id: fgLot.id, remarks: moveRem, created_at: n });
          const pcRem = (db.lot_pieces || []).filter((p) => p.lot_id === lot.id && p.status === 'IN_STOCK').length;
          saveDb(db); return { mode: 'FG_CREATED', fg_lot: enrichLot(db, fgLot), piece_sync_warning: pcRem > 0 };
        }

        if (waste > Number(lot.available_qty) + 1e-6) throw new Error(`Wastage (${waste}) exceeds available qty (${lot.available_qty}).`);
        const oldStage = lot.stage;
        const oldAvail = Number(lot.available_qty);
        lot.stage = toStage;
        lot.lot_type = toStage === 'FG' ? 'FG' : (!['RM', 'Inward', 'RM (Pipe) / TD', 'RM / Parts'].includes(toStage) ? 'WIP' : lot.lot_type);
        lot.available_qty = round3(Math.max(0, oldAvail - waste));
        lot.is_open = (lot.available_qty > 0 && lot.available_qty < Number(lot.initial_qty)) ? 1 : 0;
        db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow, direction: 'STAGE_MOVE', stage_from: oldStage, stage_to: toStage, qty_in: 0, qty_out: waste, wastage_qty: waste, party_or_operator: op, doc_ref: docRef, vehicle_no: '', remarks: remarks || `Moved ${oldStage} → ${toStage}`, created_at: n });
        db.process_logs.push({ id: ++db.seq.process_logs, log_date: d, workflow: lot.workflow, lot_id: lot.id, from_stage: oldStage, to_stage: toStage, input_qty: oldAvail, output_qty: lot.available_qty, wastage_qty: waste, operator_or_party: op, doc_ref: docRef, output_lot_id: null, remarks, created_at: n });
        saveDb(db); return { mode: 'STAGE_UPDATED', lot: enrichLot(db, lot) };
      }
      if (path === '/api/assembly') {
        const fgId = parseIntStrict(body.fg_item_id, 'FG Item', { min: 1 });
        const fgIt = db.items.find((x) => x.id === fgId);
        const outQ = parseFiniteNum(body.output_qty, 'Assembled FG Qty', { min: 0.001 });
        const comps = body.components || [];
        if (!fgIt || !Array.isArray(comps) || !comps.length) throw new Error('Select FG item, qty & at least 1 component lot.');
        const agg = {};
        comps.forEach((c) => {
          const clid = parseIntStrict(c.lot_id, 'Component Lot', { min: 1 });
          const cq = parseFiniteNum(c.qty, 'Component Qty', { min: 0.001 });
          agg[clid] = round3((agg[clid] || 0) + cq);
        });
        const validated = Object.entries(agg).map(([clidStr, totalCq]) => {
          const cl = db.lots.find((x) => x.id === Number(clidStr));
          if (!cl || cl.is_void) throw new Error(`Component lot #${clidStr} not found or voided.`);
          if (totalCq > Number(cl.available_qty) + 1e-6) throw new Error(`Insufficient qty in ${cl.lot_number}. Total requested: ${totalCq}, Available: ${cl.available_qty}`);
          return [cl, totalCq];
        });
        const d = parseIsoDate(body.log_date, 'Assembly Date', localToday()), mc = mcFor(d);
        const op = String(body.operator_or_party || 'Assembly Line').trim();
        const docRef = String(body.doc_ref || '').trim();
        const remarks = String(body.remarks || '').trim();
        const fgLot = {
          id: ++db.seq.lots, lot_number: nextLotNo(db, 'ASM', 'FG', d), item_id: fgIt.id, workflow: 'ASM', lot_type: 'FG', stage: 'FG',
          received_date: d, initial_qty: outQ, available_qty: outQ,
          pack_unit: String(body.pack_unit || fgIt.alt_unit || '').trim(), pack_qty_per: parseFiniteNum(body.pack_qty_per, 'Qty per Pack', { min: 0, def: 0 }),
          pack_count: 0, loose_qty: 0, packing_info: String(body.packing_info || '').trim(),
          party_name: op, bill_ref: docRef, rack_location: String(body.rack_location || fgIt.rack_default || '').trim(),
          specs: fgIt.specs || '', color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: 'QC_OK', is_void: 0,
          parent_lot_id: null, notes: remarks || 'Assembled FG lot', created_at: n,
        };
        db.lots.push(fgLot);
        const summary = [];
        validated.forEach(([cl, cq]) => {
          cl.available_qty = round3(Math.max(0, Number(cl.available_qty) - cq));
          cl.is_open = (cl.available_qty > 0 && cl.available_qty < Number(cl.initial_qty)) ? 1 : 0;
          db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: cl.id, item_id: cl.item_id, workflow: cl.workflow, direction: 'PROCESS_OUT', stage_from: cl.stage, stage_to: `ASM→${fgLot.lot_number}`, qty_in: 0, qty_out: cq, wastage_qty: 0, party_or_operator: op, doc_ref: docRef, vehicle_no: '', remarks: `Used for ${fgLot.lot_number}`, created_at: n });
          db.process_logs.push({ id: ++db.seq.process_logs, log_date: d, workflow: 'ASM', lot_id: cl.id, from_stage: cl.stage, to_stage: 'FG', input_qty: cq, output_qty: outQ, wastage_qty: 0, operator_or_party: op, doc_ref: docRef, output_lot_id: fgLot.id, remarks: `Assembled into ${fgLot.lot_number}`, created_at: n });
          summary.push(`${cl.lot_number} (${cq})`);
        });
        db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: fgLot.id, item_id: fgIt.id, workflow: 'ASM', direction: 'PROCESS_IN', stage_from: 'Assembly', stage_to: 'FG', qty_in: outQ, qty_out: 0, wastage_qty: 0, party_or_operator: op, doc_ref: docRef, vehicle_no: '', remarks: 'From: ' + summary.join(', '), created_at: n });
        saveDb(db); return enrichLot(db, fgLot);
      }
      if (path.startsWith('/api/lots/') && path.endsWith('/pieces')) {
        const lotId = parseIntStrict(path.split('/')[3], 'Lot ID', { min: 1 });
        const lot = db.lots.find((x) => x.id === lotId);
        if (!lot) throw new Error('Lot not found.');
        if (!Array.isArray(db.lot_pieces)) db.lot_pieces = [];
        const mode = String(body.mode || 'save').toLowerCase();
        if (mode === 'generate') {
          const cnt = parseIntStrict(body.pack_count, 'Pack Count', { min: 1 });
          if (cnt > 300) throw new Error('Maximum 300 numbered pieces per batch.');
          const per = parseFiniteNum(body.pack_qty_per, 'Qty per Pack', { min: 0.001 });
          const loose = parseFiniteNum(body.loose_qty, 'Loose Qty', { min: 0, def: 0 });
          if (db.lot_pieces.some((p) => p.lot_id === lotId && p.status === 'DISPATCHED')) {
            throw new Error('Cannot regenerate after some pieces are already dispatched. Edit individual pieces instead.');
          }
          db.lot_pieces = db.lot_pieces.filter((p) => p.lot_id !== lotId);
          for (let i = 1; i <= cnt; i++) {
            db.lot_pieces.push({ lot_id: lotId, piece_no: i, qty: per, status: 'IN_STOCK', movement_id: null, dispatched_date: '', party_name: '', doc_ref: '', notes: '' });
          }
          if (loose > 0) {
            db.lot_pieces.push({ lot_id: lotId, piece_no: cnt + 1, qty: loose, status: 'IN_STOCK', movement_id: null, dispatched_date: '', party_name: '', doc_ref: '', notes: 'Loose' });
          }
          syncLotPackCountsFromPieces(db, lot);
        } else if (mode === 'from_list') {
          const vals = body.qtys || [];
          if (!Array.isArray(vals) || !vals.length) throw new Error('Provide a list of piece quantities.');
          if (vals.length > 300) throw new Error('Maximum 300 pieces at once.');
          if (db.lot_pieces.some((p) => p.lot_id === lotId && p.status === 'DISPATCHED')) {
            throw new Error('Cannot replace after some pieces are already dispatched.');
          }
          db.lot_pieces = db.lot_pieces.filter((p) => p.lot_id !== lotId);
          vals.forEach((rawq, idx) => {
            const q = parseFiniteNum(rawq, `Piece #${idx + 1} qty`, { min: 0.001 });
            db.lot_pieces.push({ lot_id: lotId, piece_no: idx + 1, qty: q, status: 'IN_STOCK', movement_id: null, dispatched_date: '', party_name: '', doc_ref: '', notes: '' });
          });
          syncLotPackCountsFromPieces(db, lot);
        } else if (mode === 'toggle') {
          const pno = parseIntStrict(body.piece_no, 'piece_no', { min: 1 });
          const stNew = String(body.status || 'IN_STOCK').toUpperCase() === 'DISPATCHED' ? 'DISPATCHED' : 'IN_STOCK';
          const row = db.lot_pieces.find((p) => p.lot_id === lotId && p.piece_no === pno);
          if (!row) throw new Error(`Piece #${pno} not found.`);
          row.status = stNew;
          row.dispatched_date = body.dispatched_date || (stNew === 'DISPATCHED' ? localToday() : '');
          row.party_name = stNew === 'IN_STOCK' ? '' : String(body.party_name ?? row.party_name ?? '');
          row.doc_ref = stNew === 'IN_STOCK' ? '' : String(body.doc_ref ?? row.doc_ref ?? '');
          syncLotPackCountsFromPieces(db, lot);
        } else {
          const pno = parseIntStrict(body.piece_no, 'piece_no', { min: 1 });
          const qtyVal = parseFiniteNum(body.qty, 'Piece Qty', { min: 0 });
          const notesVal = String(body.notes || '').trim();
          const row = db.lot_pieces.find((p) => p.lot_id === lotId && p.piece_no === pno);
          if (row) { row.qty = qtyVal; row.notes = notesVal; }
          else db.lot_pieces.push({ lot_id: lotId, piece_no: pno, qty: qtyVal, status: 'IN_STOCK', movement_id: null, dispatched_date: '', party_name: '', doc_ref: '', notes: notesVal });
          syncLotPackCountsFromPieces(db, lot);
        }
        saveDb(db);
        return { ok: true, pieces: db.lot_pieces.filter((p) => p.lot_id === lotId).sort((a, b) => a.piece_no - b.piece_no) };
      }
      if (path.startsWith('/api/lots/') && path.endsWith('/void')) {
        const lotId = parseIntStrict(path.split('/')[3], 'Lot ID', { min: 1 });
        const lot = db.lots.find((x) => x.id === lotId);
        if (!lot) throw new Error('Lot not found.');
        if (lot.is_void) throw new Error('Lot is already voided.');
        const reason = String(body.reason || 'Voided by user').trim();
        const vd = parseIsoDate(body.date, 'Void Date', localToday());
        if (lot.available_qty > 0) {
          db.movements.push({ id: ++db.seq.movements, movement_date: vd, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow, direction: 'ADJUSTMENT', stage_from: lot.stage, stage_to: 'VOID', qty_in: 0, qty_out: lot.available_qty, wastage_qty: 0, party_or_operator: 'System', doc_ref: lot.lot_number, vehicle_no: '', remarks: `LOT VOIDED: ${reason}`, created_at: n });
        }
        (db.lot_pieces || []).filter((p) => p.lot_id === lotId && p.status === 'IN_STOCK').forEach((p) => {
          p.status = 'DISPATCHED'; p.dispatched_date = vd; p.notes = `VOIDED: ${reason}`;
        });
        lot.available_qty = 0; lot.is_open = 0; lot.is_void = 1; lot.qc_status = 'VOID';
        lot.notes = `${lot.notes ? lot.notes + ' | ' : ''}VOIDED (${vd}): ${reason}`;
        saveDb(db); return enrichLot(db, lot);
      }
      if (path === '/api/physical-counts') {
        const month = parseIsoMonth(body.month, 'month');
        const entries = Array.isArray(body.counts) ? body.counts : [body];
        if (!Array.isArray(db.physical_counts)) db.physical_counts = [];
        let saved = 0;
        entries.forEach((entry) => {
          const item_id = parseIntStrict(entry.item_id, 'item_id', { min: 1 });
          if (!db.items.some((x) => x.id === item_id)) throw new Error(`Item #${item_id} not found.`);
          const raw = entry.physical_qty;
          db.physical_counts = db.physical_counts.filter((p) => !(p.month === month && p.item_id === item_id));
          if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
            const pqty = parseFiniteNum(raw, 'physical_qty', { min: 0 });
            db.physical_counts.push({ month, item_id, physical_qty: pqty, notes: String(entry.notes || '').trim(), updated_at: n });
            saved += 1;
          }
        });
        saveDb(db); return { ok: true, month, saved };
      }
      if (path === '/api/settings') {
        const next = { ...db.settings };
        Object.entries(body).forEach(([k, v]) => {
          if (k === 'phone') next[k] = validatePhone(v);
          else if (k === 'email') next[k] = validateEmail(v);
          else next[k] = String(v ?? '');
        });
        db.settings = next;
        saveDb(db);
        return { ok: true };
      }
      if (path === '/api/challans') {
        const chDate = parseIsoDate(body.challan_date, 'Challan Date', localToday());
        const party = String(body.party_name || '').trim();
        if (!party) throw new Error('Customer / Party Name is required.');
        const lines = body.lines || [];
        if (!Array.isArray(lines) || !lines.length) throw new Error('Add at least one item / lot line to the challan.');
        if (!Array.isArray(db.challans)) db.challans = [];
        if (!Array.isArray(db.challan_items)) db.challan_items = [];
        if (!Array.isArray(db.lot_pieces)) db.lot_pieces = [];

        const aggQty = {};
        const seenPcs = {};
        const simAvail = {};
        const prepared = [];
        lines.forEach((ln, idx) => {
          const lid = parseIntStrict(ln.lot_id, `Line #${idx + 1} Lot`, { min: 1 });
          const lot = db.lots.find((x) => x.id === lid);
          if (!lot || lot.is_void) throw new Error(`Line #${idx + 1}: Lot not found or voided.`);
          const it = db.items.find((x) => x.id === lot.item_id) || {};
          const pnos = Array.isArray(ln.piece_nos) && ln.piece_nos.length
            ? [...new Set(ln.piece_nos.map((p) => parseIntStrict(p, `Line #${idx + 1} piece_no`, { min: 1 })))].sort((a, b) => a - b)
            : [];
          const gw = parseFiniteNum(ln.gross_weight, `Line #${idx + 1} gross_weight`, { min: 0, def: 0 });
          let lRem = String(ln.remarks || '').trim();
          const fifoOv = !!(ln.fifo_override || body.fifo_override);
          const ovReason = String(ln.override_reason || body.override_reason || '').trim();
          let selPieces = [];
          let lqty;
          if (pnos.length) {
            if (!seenPcs[lid]) seenPcs[lid] = new Set();
            const dup = pnos.filter((p) => seenPcs[lid].has(p));
            if (dup.length) throw new Error(`Line #${idx + 1}: Duplicate piece(s) on ${lot.lot_number}: ${formatPieceRanges(dup)}`);
            pnos.forEach((p) => seenPcs[lid].add(p));
            selPieces = pnos.map((pno) => {
              const pr = db.lot_pieces.find((x) => x.lot_id === lid && x.piece_no === pno);
              if (!pr) throw new Error(`Line #${idx + 1}: Piece #${pno} not found on ${lot.lot_number}.`);
              if (pr.status !== 'IN_STOCK') throw new Error(`Line #${idx + 1}: Piece #${pno} already dispatched on ${lot.lot_number}.`);
              return pr;
            });
            const pieceSum = round3(selPieces.reduce((s, r) => s + Number(r.qty || 0), 0));
            const reqQ = parseFiniteNum(ln.qty, `Line #${idx + 1} qty`, { min: 0.001, allowNull: true });
            if (reqQ !== null && Math.abs(reqQ - pieceSum) > 0.05) {
              throw new Error(`Line #${idx + 1}: Selected pieces total ${pieceSum}, which does not match qty ${reqQ}.`);
            }
            lqty = pieceSum;
          } else {
            lqty = parseFiniteNum(ln.qty, `Line #${idx + 1} qty`, { min: 0.001 });
          }
          aggQty[lid] = round3((aggQty[lid] || 0) + lqty);
          if (aggQty[lid] > Number(lot.available_qty) + 1e-6) {
            throw new Error(`Line #${idx + 1}: Insufficient stock in ${lot.lot_number}. Requested: ${aggQty[lid]}, Available: ${lot.available_qty}`);
          }
          const oldest = db.lots
            .filter((x) => x.item_id === lot.item_id && !x.is_void && (simAvail[x.id] !== undefined ? simAvail[x.id] : Number(x.available_qty)) > 1e-6)
            .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id)[0];
          if (oldest && oldest.id !== lot.id) {
            const reasonText = ovReason || lRem || String(body.remarks || '').trim();
            if (!fifoOv || !reasonText) {
              const remOld = simAvail[oldest.id] !== undefined ? simAvail[oldest.id] : oldest.available_qty;
              throw new Error(`FIFO rule on ${lot.lot_number}: older lot ${oldest.lot_number} (${oldest.received_date}, avail ${remOld}) must be dispatched first (or tick Override FIFO with a reason).`);
            }
            lRem = `[FIFO OVERRIDE (oldest: ${oldest.lot_number}): ${reasonText}] ${lRem}`.trim();
          }
          simAvail[lid] = round3(Math.max(0, (simAvail[lid] !== undefined ? simAvail[lid] : Number(lot.available_qty)) - lqty));
          prepared.push({ lot, it, pnos, selPieces, lqty, gw, lRem });
        });

        const ym = chDate.slice(0, 7).replace('-', '').slice(2);
        const prefix = `DC-${ym}`;
        const customNo = String(body.challan_no || '').trim().toUpperCase();
        if (customNo && db.challans.some((c) => c.challan_no === customNo)) throw new Error(`Challan # ${customNo} already exists.`);
        const challan_no = customNo || (() => { db.counters[prefix] = (db.counters[prefix] || 0) + 1; return `${prefix}-${String(db.counters[prefix]).padStart(3, '0')}`; })();
        const vehicle = String(body.vehicle_no || '').trim();
        const ch = {
          id: ++db.seq.challans, challan_no, challan_date: chDate, party_name: party,
          site_or_address: String(body.site_or_address || '').trim(),
          vehicle_no: vehicle,
          driver_name: String(body.driver_name || '').trim(),
          lr_no: String(body.lr_no || '').trim(),
          invoice_ref: String(body.invoice_ref || '').trim(),
          remarks: String(body.remarks || '').trim(),
          total_items: prepared.length,
          total_packs: prepared.reduce((s, x) => s + x.pnos.length, 0),
          total_gross_wt: round3(prepared.reduce((s, x) => s + x.gw, 0)),
          created_at: n,
        };
        db.challans.push(ch);
        const chItems = [];
        prepared.forEach(({ lot, it, pnos, selPieces, lqty, gw, lRem }) => {
          const oldStage = lot.stage;
          lot.available_qty = round3(Math.max(0, Number(lot.available_qty) - lqty));
          lot.is_open = (lot.available_qty > 0 && lot.available_qty < Number(lot.initial_qty)) ? 1 : 0;
          if (lot.available_qty === 0) lot.stage = lot.workflow === 'TD' ? 'Outward' : 'Dispatched';
          const pRange = pnos.length ? formatPieceRanges(pnos) : '';
          let mRem = `Challan ${challan_no}`;
          if (pRange) mRem += ` [Pieces: ${pRange}]`;
          if (lRem) mRem += ` | ${lRem}`;
          const mid = ++db.seq.movements;
          db.movements.push({
            id: mid, movement_date: chDate, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow,
            direction: 'OUTWARD', stage_from: oldStage, stage_to: 'Outward / Dispatch',
            qty_in: 0, qty_out: lqty, wastage_qty: 0, party_or_operator: party, doc_ref: challan_no, vehicle_no: vehicle, remarks: mRem, created_at: n,
          });
          if (selPieces.length) {
            selPieces.forEach((pr) => {
              pr.status = 'DISPATCHED'; pr.movement_id = mid; pr.dispatched_date = chDate; pr.party_name = party; pr.doc_ref = challan_no;
            });
            syncLotPackCountsFromPieces(db, lot);
          }
          const ci = {
            id: ++db.seq.challan_items, challan_id: ch.id, lot_id: lot.id, item_id: lot.item_id, movement_id: mid,
            lot_number: lot.lot_number, sku: it.sku || '', item_name: it.name || '', unit: it.unit || '',
            pack_unit: lot.pack_unit || '', pack_qty_per: Number(lot.pack_qty_per || 0),
            piece_nos: pRange, piece_count: pnos.length, qty: lqty, gross_weight: gw, remarks: lRem,
          };
          db.challan_items.push(ci);
          chItems.push(ci);
        });
        saveDb(db);
        return { ...ch, items: chItems };
      }
      if (path.startsWith('/api/challans/') && path.endsWith('/cancel')) {
        const cid = parseIntStrict(path.split('/')[3], 'Challan ID', { min: 1 });
        const ch = (db.challans || []).find((x) => x.id === cid);
        if (!ch) throw new Error('Challan not found.');
        if (ch.is_cancelled) throw new Error('Challan is already cancelled.');
        const reason = String(body.reason || 'Cancelled by user').trim();
        const cdate = parseIsoDate(body.date, 'Cancel Date', localToday());
        (db.challan_items || []).filter((ci) => ci.challan_id === cid).forEach((ci) => {
          const lot = db.lots.find((x) => x.id === ci.lot_id);
          if (!lot) return;
          lot.available_qty = round3(Number(lot.available_qty) + Number(ci.qty || 0));
          lot.is_open = (lot.available_qty > 0 && lot.available_qty < Number(lot.initial_qty)) ? 1 : 0;
          if (['Outward', 'Dispatched'].includes(lot.stage) && lot.available_qty > 0) {
            lot.stage = WORKFLOWS[lot.workflow].stages[0];
          }
          db.movements.push({
            id: ++db.seq.movements, movement_date: cdate, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow,
            direction: 'ADJUSTMENT', stage_from: 'CANCELLED', stage_to: lot.stage,
            qty_in: Number(ci.qty || 0), qty_out: 0, wastage_qty: 0,
            party_or_operator: ch.party_name, doc_ref: ch.challan_no, vehicle_no: '', remarks: `CHALLAN CANCELLED: ${reason}`, created_at: n,
          });
          if (ci.movement_id) {
            (db.lot_pieces || []).filter((p) => p.lot_id === lot.id && p.movement_id === ci.movement_id).forEach((p) => {
              p.status = 'IN_STOCK'; p.movement_id = null; p.dispatched_date = ''; p.party_name = ''; p.doc_ref = '';
            });
          }
          syncLotPackCountsFromPieces(db, lot);
        });
        ch.is_cancelled = 1;
        ch.remarks = `${ch.remarks ? ch.remarks + ' | ' : ''}CANCELLED (${cdate}): ${reason}`;
        saveDb(db);
        return { ...ch, items: (db.challan_items || []).filter((ci) => ci.challan_id === cid) };
      }
      if (path === '/api/reset-all') { saveDb(freshDb(true)); return { ok: true }; }
      if (path === '/api/load-demo') {
        if (!db.items.length) {
          if (window.UMAPATI_INITIAL_DATA) {
            saveDb(normalizeAndValidateBackup(window.UMAPATI_INITIAL_DATA));
            return { ok: true, loaded: true };
          }
          return { ok: true, loaded: false, message: 'No initial dataset bundled.' };
        }
        return { ok: true, loaded: false, message: 'Clear data first to reload initial stock.' };
      }
      if (path === '/api/restore') {
        const next = normalizeAndValidateBackup(body);
        saveDb(next);
        return { ok: true, counts: { items: next.items.length, lots: next.lots.length, movements: next.movements.length, physical_counts: next.physical_counts.length } };
      }
    }

    if (method === 'PUT') {
      if (path.startsWith('/api/items/')) {
        const id = parseIntStrict(path.split('/').pop(), 'Item ID', { min: 1 });
        const it = db.items.find((x) => x.id === id);
        if (!it) throw new Error('Item not found.');
        const sku = String(body.sku || it.sku).trim().toUpperCase();
        const name = String(body.name || it.name).trim();
        if (!sku || !name) throw new Error('SKU and Item Name are required.');
        if (db.items.some((x) => x.sku === sku && x.id !== id)) throw new Error('SKU already exists.');
        const wf = String(body.default_workflow || it.default_workflow).trim().toUpperCase();
        if (!WORKFLOWS[wf]) throw new Error(`Invalid workflow '${wf}'.`);
        Object.assign(it, {
          sku, name,
          category: String(body.category || it.category).trim().toUpperCase(),
          default_workflow: wf,
          unit: String(body.unit || it.unit).trim() || 'Nos',
          alt_unit: String(body.alt_unit ?? it.alt_unit).trim(),
          alt_factor: parseFiniteNum(body.alt_factor ?? it.alt_factor, 'Alt Factor', { min: 0.001, def: 1 }),
          hsn_code: String(body.hsn_code ?? it.hsn_code).trim(),
          specs: String(body.specs ?? it.specs).trim(),
          min_stock: parseFiniteNum(body.min_stock ?? it.min_stock, 'Min Stock', { min: 0, def: 0 }),
          rack_default: String(body.rack_default ?? it.rack_default).trim(),
        });
        saveDb(db); return it;
      }
      if (path.startsWith('/api/challans/')) {
        const cid = parseIntStrict(path.split('/').pop(), 'Challan ID', { min: 1 });
        const ch = (db.challans || []).find((x) => x.id === cid);
        if (!ch) throw new Error('Challan not found.');
        Object.assign(ch, {
          invoice_ref: String(body.invoice_ref ?? ch.invoice_ref ?? '').trim(),
          lr_no: String(body.lr_no ?? ch.lr_no ?? '').trim(),
          vehicle_no: String(body.vehicle_no ?? ch.vehicle_no ?? '').trim(),
          driver_name: String(body.driver_name ?? ch.driver_name ?? '').trim(),
          site_or_address: String(body.site_or_address ?? ch.site_or_address ?? '').trim(),
          remarks: String(body.remarks ?? ch.remarks ?? '').trim(),
        });
        saveDb(db);
        return { ...ch, items: (db.challan_items || []).filter((ci) => ci.challan_id === cid) };
      }
      if (path.startsWith('/api/lots/')) {
        const id = parseIntStrict(path.split('/').pop(), 'Lot ID', { min: 1 });
        const lot = db.lots.find((x) => x.id === id);
        if (!lot) throw new Error('Lot not found.');
        const it = db.items.find((x) => x.id === lot.item_id) || {};
        const recv = parseIsoDate(body.received_date ?? lot.received_date, 'Received Date');
        const mc = mcFor(recv);
        const pack_unit = String(body.pack_unit ?? lot.pack_unit ?? '').trim();
        const pack_qty_per = parseFiniteNum(body.pack_qty_per ?? lot.pack_qty_per ?? 0, 'Qty per Pack', { min: 0, def: 0 });
        const pack_count = parseIntStrict(body.pack_count ?? lot.pack_count ?? 0, 'Pack Count', { min: 0, def: 0 });
        const loose_qty = parseFiniteNum(body.loose_qty ?? lot.loose_qty ?? 0, 'Loose Qty', { min: 0, def: 0 });
        let packing_info = 'packing_info' in body ? String(body.packing_info || '').trim() : (lot.packing_info || '');
        if (!packing_info) packing_info = formatPackInfo(pack_unit, pack_qty_per, pack_count, loose_qty, it.unit);

        let nextStage = lot.stage;
        let nextIsOpen = body.is_open !== undefined ? (body.is_open ? 1 : 0) : lot.is_open;
        if ('available_qty' in body && body.available_qty !== null && String(body.available_qty).trim() !== '') {
          const reqAvail = parseFiniteNum(body.available_qty, 'Available Qty', { min: 0 });
          const diff = round3(reqAvail - Number(lot.available_qty));
          if (Math.abs(diff) > 1e-6) {
            if (lot.is_void) throw new Error('Cannot adjust quantity of a voided lot. Create a new inward lot instead.');
            const adjDate = parseIsoDate(body.adjust_date, 'Adjustment Date', localToday());
            db.movements.push({
              id: ++db.seq.movements, movement_date: adjDate, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow,
              direction: 'ADJUSTMENT', stage_from: lot.stage, stage_to: 'ADJUSTMENT',
              qty_in: diff > 0 ? diff : 0, qty_out: diff < 0 ? Math.abs(diff) : 0, wastage_qty: 0,
              party_or_operator: 'Physical Edit', doc_ref: lot.lot_number, vehicle_no: '',
              remarks: String(body.adjust_reason || 'Physical stock edit').trim(), created_at: n,
            });
            lot.available_qty = reqAvail;
            if (reqAvail === 0) {
              nextIsOpen = 0;
              nextStage = lot.workflow === 'TD' ? 'Outward' : 'Dispatched';
            } else if (reqAvail > 0 && ['Outward', 'Dispatched'].includes(nextStage)) {
              nextStage = WORKFLOWS[lot.workflow].stages[0];
            }
          }
        }
        Object.assign(lot, {
          received_date: recv, color_hex: mc.hex, color_name: mc.name, stage: nextStage,
          pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
          party_name: String(body.party_name ?? lot.party_name ?? '').trim(),
          bill_ref: String(body.bill_ref ?? lot.bill_ref ?? '').trim(),
          rack_location: String(body.rack_location ?? lot.rack_location ?? '').trim(),
          specs: String(body.specs ?? lot.specs ?? '').trim(),
          is_open: nextIsOpen,
          qc_status: VALID_QC.includes(String(body.qc_status || '').toUpperCase()) ? String(body.qc_status).toUpperCase() : lot.qc_status,
          notes: String(body.notes ?? lot.notes ?? '').trim(),
        });
        saveDb(db); return enrichLot(db, lot);
      }
    }

    if (method === 'DELETE') {
      if (path.startsWith('/api/items/')) {
        const id = parseIntStrict(path.split('/').pop(), 'Item ID', { min: 1 });
        if (db.lots.some((l) => l.item_id === id)) throw new Error('Cannot delete item that has lot records.');
        db.items = db.items.filter((x) => x.id !== id); saveDb(db); return { ok: true };
      }
      if (path.startsWith('/api/lots/')) {
        const id = parseIntStrict(path.split('/').pop(), 'Lot ID', { min: 1 });
        const hasHist = db.movements.some((m) => m.lot_id === id)
          || db.process_logs.some((p) => p.lot_id === id || p.output_lot_id === id)
          || db.lots.some((l) => l.parent_lot_id === id);
        if (hasHist) throw new Error("Cannot delete lot with ledger history. Use 'Void Lot' instead so monthly opening/closing stays accurate.");
        db.lots = db.lots.filter((x) => x.id !== id); saveDb(db); return { ok: true };
      }
    }

    throw new Error(`Unsupported offline action: ${method} ${path}`);
  };
})();
