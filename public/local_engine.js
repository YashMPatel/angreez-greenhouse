/* =====================================================================
 * ANGREEZ GREENHOUSE — Offline / Browser-Standalone Storage Engine
 * Activates automatically whenever server.py is NOT running (e.g. when
 * hosted on Netlify / GitHub Pages / Vercel or opened as a shared file
 * via WhatsApp / Email on any PC, Laptop, Android or iPhone!).
 * ===================================================================== */

(function () {
  const DB_KEY = 'angreez_greenhouse_db_v1';

  const WORKFLOWS = {
    MFG: { code: 'MFG', label: 'Manufacturing', short: 'Mfg', color: '#0284c7', stages: ['RM', 'Machine Work', 'FG', 'Dispatched'] },
    JOB: { code: 'JOB', label: 'Jobwork', short: 'Jobwork', color: '#7c3aed', stages: ['RM', 'Process - 1', 'Process - 2', 'Process - 3', 'Workshop (P-4)', 'FG', 'Dispatched'] },
    TD:  { code: 'TD',  label: 'Trading', short: 'TD', color: '#059669', stages: ['Inward', 'Outward'] },
    FAB: { code: 'FAB', label: 'Fabrication', short: 'Fabrication', color: '#d97706', stages: ['RM (Pipe) / TD', 'Process - 1', 'Process - 2', 'Process - 3', 'Process - 4', 'FG', 'Dispatched'] },
    ASM: { code: 'ASM', label: 'Assembly', short: 'Assembly', color: '#e11d48', stages: ['RM / Parts', 'Assembly', 'FG', 'Dispatched'] },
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

  const today = () => new Date().toISOString().slice(0, 10);
  const nowIso = () => new Date().toISOString().slice(0, 19);
  const mcFor = (d) => MONTH_COLORS[String(parseInt(String(d || today()).split('-')[1] || '12', 10))] || MONTH_COLORS['12'];

  function nextLotNo(db, wf, ltype, dt) {
    const ym = String(dt || today()).slice(0, 7).replace('-', '').slice(2);
    const prefix = `${wf}-${ltype}-${ym}`;
    db.counters[prefix] = (db.counters[prefix] || 0) + 1;
    return `${prefix}-${String(db.counters[prefix]).padStart(3, '0')}`;
  }

  function freshDb(withDemo = true) {
    const db = {
      settings: { company_name: 'ANGREEZ GREENHOUSE', tagline: 'Stock • FIFO Lot • Workflow • Sticker ERP', phone: '', address: '' },
      items: [], lots: [], movements: [], process_logs: [], counters: {}, seq: { items: 0, lots: 0, movements: 0, process_logs: 0 },
    };
    if (withDemo) seedInto(db);
    return db;
  }

  function seedInto(db) {
    const d = today(), n = nowIso(), mc = mcFor(d);
    const starter = [
      ['RM-001', 'GI Pipe 40mm (6m)', 'RM', 'FAB', 'Mtr', 'Pipe', 6, '7306', '2mm thickness • Galvanized', 120, 'A-01'],
      ['RM-002', 'Polycarbonate Sheet 6mm', 'RM', 'MFG', 'Sheet', 'Bundle', 10, '3920', 'UV Coated Clear', 20, 'B-02'],
      ['RM-003', 'SS Bolt & Nut 1/2x3', 'RM', 'ASM', 'Kg', 'Bag', 25, '7318', 'Grade 304 Fastener', 50, 'C-01'],
      ['TD-001', 'Shade Net 75% Green', 'TD', 'TD', 'Roll', 'Mtr', 50, '5608', '3m x 50m HDPE', 10, 'D-01'],
      ['RM-004', 'MS Angle 50x50x5mm', 'RM', 'JOB', 'Kg', 'Length', 30, '7216', 'Structural Grade', 200, 'A-03'],
      ['FG-001', 'Greenhouse Truss Arch', 'FG', 'FAB', 'Nos', '', 1, '7308', 'Fabricated & Welded Arch', 10, 'FG-01'],
      ['FG-002', 'Complete Vent Assembly Kit', 'FG', 'ASM', 'Set', 'Box', 1, '7308', 'With Bolts & Clamps', 5, 'FG-02'],
    ];
    const idMap = {};
    starter.forEach(([sku, name, cat, wf, unit, alt_u, alt_f, hsn, specs, min_s, rack]) => {
      const id = ++db.seq.items;
      idMap[sku] = id;
      db.items.push({ id, sku, name, category: cat, default_workflow: wf, unit, alt_unit: alt_u, alt_factor: alt_f, hsn_code: hsn, specs, min_stock: min_s, rack_default: rack, created_at: n });
    });
    [
      ['RM-001', 'FAB', 'RM', 'RM (Pipe) / TD', 600, '100 Pipes × 6 Mtr', 'Patel Steel Traders', 'BILL-1042', 'A-01', '2mm GI Pipe', 'QC_OK'],
      ['RM-002', 'MFG', 'RM', 'Machine Work', 100, '10 Bundles × 10 Sheets', 'Shree Plastics', 'BILL-1045', 'B-02', '6mm UV Clear', 'QC_OK'],
      ['RM-003', 'ASM', 'RM', 'RM / Parts', 250, '10 Bags × 25 Kg', 'Apex Fasteners', 'BILL-1049', 'C-01', 'SS 304', 'QC_OK'],
      ['TD-001', 'TD', 'TD', 'Inward', 25, '25 Rolls × 50 Mtr', 'GreenTex Agro', 'INV-881', 'D-01', '75% UV Green', 'QC_OK'],
      ['RM-004', 'JOB', 'RM', 'Process - 1', 900, '30 Lengths × 30 Kg', 'Khodiyar Metals', 'CH-209', 'A-03', 'MS Structural', 'PENDING'],
      ['FG-001', 'FAB', 'FG', 'FG', 18, '18 Nos Ready', 'In-House Workshop', 'PROD-001', 'FG-01', 'Painted & Checked', 'QC_OK'],
    ].forEach(([sku, wf, lt, st, qty, pack, party, bill, rack, specs, qc]) => {
      const lid = ++db.seq.lots;
      db.lots.push({
        id: lid, lot_number: nextLotNo(db, wf, lt, d), item_id: idMap[sku], workflow: wf, lot_type: lt, stage: st,
        received_date: d, initial_qty: qty, available_qty: qty, packing_info: pack, party_name: party, bill_ref: bill,
        rack_location: rack, specs, color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: qc, parent_lot_id: null, notes: 'Starter sample lot', created_at: n,
      });
      db.movements.push({
        id: ++db.seq.movements, movement_date: d, lot_id: lid, item_id: idMap[sku], workflow: wf, direction: 'INWARD',
        stage_from: 'Supplier / Opening', stage_to: st, qty_in: qty, qty_out: 0, wastage_qty: 0,
        party_or_operator: party, doc_ref: bill, vehicle_no: '', remarks: 'Initial sample inward', created_at: n,
      });
    });
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    const db = freshDb(true);
    saveDb(db);
    return db;
  }

  function saveDb(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function enrichLot(db, l) {
    const it = db.items.find((x) => x.id === l.item_id) || {};
    return { ...l, sku: it.sku || '', item_name: it.name || '', unit: it.unit || '', alt_unit: it.alt_unit || '', alt_factor: it.alt_factor || 1, category: it.category || '', hsn_code: it.hsn_code || '' };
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
      if (path === '/api/meta') {
        return { workflows: WORKFLOWS, month_colors: MONTH_COLORS, settings: db.settings, lan_ips: [], port: '', today: today(), mode: 'standalone' };
      }
      if (path === '/api/dashboard') {
        const tm = today().slice(0, 7);
        const active = db.lots.filter((l) => l.available_qty > 0);
        const mIn = db.movements.filter((m) => m.movement_date.slice(0, 7) === tm).reduce((s, m) => s + Number(m.qty_in || 0), 0);
        const mOut = db.movements.filter((m) => m.movement_date.slice(0, 7) === tm).reduce((s, m) => s + Number(m.qty_out || 0), 0);
        const wf_summary = {};
        Object.keys(WORKFLOWS).forEach((code) => {
          const stages = {};
          WORKFLOWS[code].stages.forEach((st) => {
            const sl = active.filter((l) => l.workflow === code && l.stage === st);
            stages[st] = { lots: sl.length, qty: sl.reduce((s, l) => s + Number(l.available_qty || 0), 0) };
          });
          wf_summary[code] = { total_active_lots: active.filter((l) => l.workflow === code).length, stages };
        });
        const low_stock = db.items.map((it) => ({
          ...it, total_stock: db.lots.filter((l) => l.item_id === it.id).reduce((s, l) => s + Number(l.available_qty || 0), 0),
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
          month_inward: Math.round(mIn * 1000) / 1000, month_outward: Math.round(mOut * 1000) / 1000,
          low_stock, workflow_summary: wf_summary, recent_movements,
        };
      }
      if (path === '/api/items') {
        return [...db.items].sort((a, b) => a.sku.localeCompare(b.sku)).map((it) => {
          const ls = db.lots.filter((l) => l.item_id === it.id && l.available_qty > 0);
          return { ...it, total_stock: ls.reduce((s, l) => s + Number(l.available_qty || 0), 0), active_lots: ls.length };
        });
      }
      if (path === '/api/lots') {
        const wf = qs.get('workflow') || '';
        const itemId = qs.get('item_id') || '';
        const avail = qs.get('available_only') === '1';
        return db.lots
          .filter((l) => (!wf || l.workflow === wf) && (!itemId || l.item_id === Number(itemId)) && (!avail || l.available_qty > 0))
          .sort((a, b) => a.received_date.localeCompare(b.received_date) || a.id - b.id)
          .map((l) => enrichLot(db, l));
      }
      if (path === '/api/movements') {
        const itemId = qs.get('item_id') || '';
        const wf = qs.get('workflow') || '';
        const dir = qs.get('direction') || '';
        const order = (qs.get('order') || 'desc').toLowerCase();
        const bal = {};
        const rows = db.movements
          .filter((m) => (!itemId || m.item_id === Number(itemId)) && (!wf || m.workflow === wf) && (!dir || m.direction === dir))
          .sort((a, b) => a.movement_date.localeCompare(b.movement_date) || a.id - b.id)
          .map((m) => {
            const l = db.lots.find((x) => x.id === m.lot_id) || {};
            const it = db.items.find((x) => x.id === m.item_id) || {};
            bal[m.lot_id] = Math.round(((bal[m.lot_id] || 0) + Number(m.qty_in || 0) - Number(m.qty_out || 0)) * 1000) / 1000;
            return { ...m, lot_number: l.lot_number || '', received_date: l.received_date || '', color_hex: l.color_hex || '#0f172a', color_name: l.color_name || 'Navy', sku: it.sku || '', item_name: it.name || '', unit: it.unit || '', running_balance: bal[m.lot_id] };
          });
        if (order === 'desc') rows.reverse();
        return rows;
      }
      if (path === '/api/process-logs') {
        const wf = qs.get('workflow') || '';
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
        const month = (qs.get('month') || today().slice(0, 7)).slice(0, 7);
        const rows = [...db.items].sort((a, b) => a.sku.localeCompare(b.sku)).map((it) => {
          let opening = 0, inward = 0, outward = 0;
          db.movements.filter((m) => m.item_id === it.id).forEach((m) => {
            const ym = String(m.movement_date || '').slice(0, 7);
            if (ym < month) opening += Number(m.qty_in || 0) - Number(m.qty_out || 0);
            else if (ym === month) { inward += Number(m.qty_in || 0); outward += Number(m.qty_out || 0); }
          });
          opening = Math.round(opening * 1000) / 1000;
          inward = Math.round(inward * 1000) / 1000;
          outward = Math.round(outward * 1000) / 1000;
          return { item_id: it.id, sku: it.sku, name: it.name, category: it.category, workflow: it.default_workflow, unit: it.unit, rack: it.rack_default, opening, inward, outward, closing: Math.round((opening + inward - outward) * 1000) / 1000 };
        });
        return { month, rows };
      }
      if (path === '/api/backup') {
        return { exported_at: n, ...db };
      }
    }

    if (method === 'POST') {
      if (path === '/api/items') {
        const sku = String(body.sku || '').trim().toUpperCase();
        if (!sku || !body.name) throw new Error('SKU and Item Name are required.');
        if (db.items.some((x) => x.sku === sku)) throw new Error('SKU already exists.');
        const it = { id: ++db.seq.items, sku, name: String(body.name).trim(), category: String(body.category || 'RM').toUpperCase(), default_workflow: String(body.default_workflow || 'MFG').toUpperCase(), unit: body.unit || 'Nos', alt_unit: body.alt_unit || '', alt_factor: Number(body.alt_factor || 1), hsn_code: body.hsn_code || '', specs: body.specs || '', min_stock: Number(body.min_stock || 0), rack_default: body.rack_default || '', created_at: n };
        db.items.push(it); saveDb(db); return it;
      }
      if (path === '/api/inward') {
        const it = db.items.find((x) => x.id === Number(body.item_id));
        if (!it) throw new Error('Please select a valid Stock Item.');
        const qty = Number(body.qty || 0);
        if (qty <= 0) throw new Error('Quantity must be greater than 0.');
        const wf = WORKFLOWS[body.workflow] ? body.workflow : it.default_workflow;
        const lt = ['RM', 'FG', 'TD', 'WIP'].includes(body.lot_type) ? body.lot_type : 'RM';
        const d = body.received_date || today();
        const mc = mcFor(d);
        const lot_number = (body.lot_number || '').trim().toUpperCase() || nextLotNo(db, wf, lt, d);
        if (db.lots.some((x) => x.lot_number === lot_number)) throw new Error('Lot number already exists.');
        const stage = body.stage || WORKFLOWS[wf].stages[0];
        const lot = { id: ++db.seq.lots, lot_number, item_id: it.id, workflow: wf, lot_type: lt, stage, received_date: d, initial_qty: qty, available_qty: qty, packing_info: body.packing_info || '', party_name: body.party_name || '', bill_ref: body.bill_ref || '', rack_location: body.rack_location || it.rack_default || '', specs: body.specs || it.specs || '', color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: body.qc_status || 'QC_OK', parent_lot_id: null, notes: body.notes || '', created_at: n };
        db.lots.push(lot);
        db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: lot.id, item_id: it.id, workflow: wf, direction: 'INWARD', stage_from: 'Supplier / Inward', stage_to: stage, qty_in: qty, qty_out: 0, wastage_qty: 0, party_or_operator: body.party_name || '', doc_ref: body.bill_ref || '', vehicle_no: '', remarks: body.notes || '', created_at: n });
        saveDb(db); return enrichLot(db, lot);
      }
      if (path === '/api/outward') {
        const lot = db.lots.find((x) => x.id === Number(body.lot_id));
        const qty = Number(body.qty || 0);
        if (!lot) throw new Error('Lot not found.');
        if (qty <= 0 || qty > lot.available_qty + 1e-6) throw new Error(`Insufficient stock in ${lot.lot_number}. Available: ${lot.available_qty}`);
        lot.available_qty = Math.round(Math.max(0, lot.available_qty - qty) * 1000) / 1000;
        lot.is_open = (lot.available_qty > 0 && lot.available_qty < lot.initial_qty) ? 1 : 0;
        if (lot.available_qty === 0) lot.stage = lot.workflow === 'TD' ? 'Outward' : 'Dispatched';
        db.movements.push({ id: ++db.seq.movements, movement_date: body.movement_date || today(), lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow, direction: body.direction || 'OUTWARD', stage_from: lot.stage, stage_to: 'Outward / Dispatch', qty_in: 0, qty_out: qty, wastage_qty: 0, party_or_operator: body.party_name || '', doc_ref: body.doc_ref || '', vehicle_no: body.vehicle_no || '', remarks: body.remarks || '', created_at: n });
        saveDb(db); return enrichLot(db, lot);
      }
      if (path === '/api/process-move') {
        const lot = db.lots.find((x) => x.id === Number(body.lot_id));
        if (!lot) throw new Error('Source lot not found.');
        const d = body.log_date || today();
        const waste = Number(body.wastage_qty || 0);
        if (body.fg_item_id) {
          const fgIt = db.items.find((x) => x.id === Number(body.fg_item_id));
          const inQ = Number(body.input_qty || 0), outQ = Number(body.output_qty || 0);
          if (!fgIt || inQ <= 0 || outQ <= 0 || inQ > lot.available_qty + 1e-6) throw new Error('Invalid consumption or FG output qty.');
          lot.available_qty = Math.round(Math.max(0, lot.available_qty - inQ) * 1000) / 1000;
          lot.is_open = (lot.available_qty > 0 && lot.available_qty < lot.initial_qty) ? 1 : 0;
          const mc = mcFor(d);
          const fgLot = { id: ++db.seq.lots, lot_number: nextLotNo(db, lot.workflow, 'FG', d), item_id: fgIt.id, workflow: lot.workflow, lot_type: 'FG', stage: 'FG', received_date: d, initial_qty: outQ, available_qty: outQ, packing_info: body.packing_info || '', party_name: body.operator_or_party || 'In-House', bill_ref: lot.lot_number, rack_location: body.rack_location || fgIt.rack_default || '', specs: fgIt.specs || '', color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: 'QC_OK', parent_lot_id: lot.id, notes: '', created_at: n };
          db.lots.push(fgLot);
          db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow, direction: 'PROCESS_OUT', stage_from: lot.stage, stage_to: `FG: ${fgIt.sku}`, qty_in: 0, qty_out: inQ, wastage_qty: waste, party_or_operator: body.operator_or_party || '', doc_ref: body.doc_ref || '', vehicle_no: '', remarks: '', created_at: n });
          db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: fgLot.id, item_id: fgIt.id, workflow: lot.workflow, direction: 'PROCESS_IN', stage_from: lot.stage, stage_to: 'FG', qty_in: outQ, qty_out: 0, wastage_qty: 0, party_or_operator: body.operator_or_party || 'In-House', doc_ref: lot.lot_number, vehicle_no: '', remarks: `From ${lot.lot_number}`, created_at: n });
          db.process_logs.push({ id: ++db.seq.process_logs, log_date: d, workflow: lot.workflow, lot_id: lot.id, from_stage: lot.stage, to_stage: 'FG', input_qty: inQ, output_qty: outQ, wastage_qty: waste, operator_or_party: body.operator_or_party || '', doc_ref: body.doc_ref || '', output_lot_id: fgLot.id, remarks: '', created_at: n });
          saveDb(db); return { mode: 'FG_CREATED', fg_lot: enrichLot(db, fgLot) };
        }
        const oldStage = lot.stage;
        lot.stage = body.to_stage;
        lot.available_qty = Math.round(Math.max(0, lot.available_qty - waste) * 1000) / 1000;
        db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: lot.id, item_id: lot.item_id, workflow: lot.workflow, direction: 'STAGE_MOVE', stage_from: oldStage, stage_to: body.to_stage, qty_in: 0, qty_out: waste, wastage_qty: waste, party_or_operator: body.operator_or_party || '', doc_ref: body.doc_ref || '', vehicle_no: '', remarks: body.remarks || '', created_at: n });
        db.process_logs.push({ id: ++db.seq.process_logs, log_date: d, workflow: lot.workflow, lot_id: lot.id, from_stage: oldStage, to_stage: body.to_stage, input_qty: lot.available_qty + waste, output_qty: lot.available_qty, wastage_qty: waste, operator_or_party: body.operator_or_party || '', doc_ref: body.doc_ref || '', output_lot_id: null, remarks: body.remarks || '', created_at: n });
        saveDb(db); return { mode: 'STAGE_UPDATED', lot: enrichLot(db, lot) };
      }
      if (path === '/api/assembly') {
        const fgIt = db.items.find((x) => x.id === Number(body.fg_item_id));
        const outQ = Number(body.output_qty || 0);
        const comps = body.components || [];
        if (!fgIt || outQ <= 0 || !comps.length) throw new Error('Select FG item, qty & at least 1 component lot.');
        const validated = comps.map((c) => {
          const cl = db.lots.find((x) => x.id === Number(c.lot_id));
          const cq = Number(c.qty || 0);
          if (!cl || cq <= 0 || cq > cl.available_qty + 1e-6) throw new Error(`Invalid component qty for ${cl ? cl.lot_number : 'lot'}`);
          return [cl, cq];
        });
        const d = body.log_date || today(), mc = mcFor(d);
        const fgLot = { id: ++db.seq.lots, lot_number: nextLotNo(db, 'ASM', 'FG', d), item_id: fgIt.id, workflow: 'ASM', lot_type: 'FG', stage: 'FG', received_date: d, initial_qty: outQ, available_qty: outQ, packing_info: '', party_name: body.operator_or_party || 'Assembly Line', bill_ref: '', rack_location: fgIt.rack_default || '', specs: fgIt.specs || '', color_hex: mc.hex, color_name: mc.name, is_open: 0, qc_status: 'QC_OK', parent_lot_id: null, notes: body.remarks || '', created_at: n };
        db.lots.push(fgLot);
        validated.forEach(([cl, cq]) => {
          cl.available_qty = Math.round(Math.max(0, cl.available_qty - cq) * 1000) / 1000;
          cl.is_open = (cl.available_qty > 0 && cl.available_qty < cl.initial_qty) ? 1 : 0;
          db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: cl.id, item_id: cl.item_id, workflow: cl.workflow, direction: 'PROCESS_OUT', stage_from: cl.stage, stage_to: `ASM→${fgLot.lot_number}`, qty_in: 0, qty_out: cq, wastage_qty: 0, party_or_operator: body.operator_or_party || '', doc_ref: '', vehicle_no: '', remarks: '', created_at: n });
          db.process_logs.push({ id: ++db.seq.process_logs, log_date: d, workflow: 'ASM', lot_id: cl.id, from_stage: cl.stage, to_stage: 'FG', input_qty: cq, output_qty: outQ, wastage_qty: 0, operator_or_party: body.operator_or_party || '', doc_ref: '', output_lot_id: fgLot.id, remarks: '', created_at: n });
        });
        db.movements.push({ id: ++db.seq.movements, movement_date: d, lot_id: fgLot.id, item_id: fgIt.id, workflow: 'ASM', direction: 'PROCESS_IN', stage_from: 'Assembly', stage_to: 'FG', qty_in: outQ, qty_out: 0, wastage_qty: 0, party_or_operator: body.operator_or_party || 'Assembly Line', doc_ref: '', vehicle_no: '', remarks: body.remarks || '', created_at: n });
        saveDb(db); return enrichLot(db, fgLot);
      }
      if (path === '/api/settings') { db.settings = { ...db.settings, ...body }; saveDb(db); return { ok: true }; }
      if (path === '/api/reset-all') { saveDb(freshDb(false)); return { ok: true }; }
      if (path === '/api/load-demo') { if (!db.items.length) { seedInto(db); saveDb(db); return { ok: true, loaded: true }; } return { ok: true, loaded: false, message: 'Clear data first to load demo.' }; }
      if (path === '/api/restore') {
        const next = freshDb(false);
        next.settings = Array.isArray(body.settings) ? Object.fromEntries(body.settings.map((s) => [s.key, s.value])) : (body.settings || next.settings);
        next.items = body.items || []; next.lots = body.lots || []; next.movements = body.movements || []; next.process_logs = body.process_logs || [];
        next.counters = Array.isArray(body.counters) ? Object.fromEntries(body.counters.map((c) => [c.prefix, c.last_num])) : (body.counters || {});
        next.seq = {
          items: Math.max(0, ...next.items.map((x) => x.id || 0)),
          lots: Math.max(0, ...next.lots.map((x) => x.id || 0)),
          movements: Math.max(0, ...next.movements.map((x) => x.id || 0)),
          process_logs: Math.max(0, ...next.process_logs.map((x) => x.id || 0)),
        };
        saveDb(next); return { ok: true };
      }
    }

    if (method === 'PUT' && path.startsWith('/api/items/')) {
      const id = Number(path.split('/').pop());
      const it = db.items.find((x) => x.id === id);
      if (!it) throw new Error('Item not found.');
      Object.assign(it, { sku: String(body.sku || it.sku).toUpperCase(), name: body.name || it.name, category: body.category || it.category, default_workflow: body.default_workflow || it.default_workflow, unit: body.unit || it.unit, alt_unit: body.alt_unit || '', alt_factor: Number(body.alt_factor || 1), hsn_code: body.hsn_code || '', specs: body.specs || '', min_stock: Number(body.min_stock || 0), rack_default: body.rack_default || '' });
      saveDb(db); return it;
    }

    if (method === 'DELETE' && path.startsWith('/api/items/')) {
      const id = Number(path.split('/').pop());
      if (db.lots.some((l) => l.item_id === id)) throw new Error('Cannot delete item that has lot records.');
      db.items = db.items.filter((x) => x.id !== id); saveDb(db); return { ok: true };
    }

    throw new Error(`Unsupported offline action: ${method} ${path}`);
  };
})();
