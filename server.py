#!/usr/bin/env python3
"""
ANGREEZ GREENHOUSE — Local & LAN Stock, Workflow & A4 Sticker ERP
Zero-dependency Python 3 server (http.server + sqlite3).
Runs locally on PC and is reachable by any mobile browser on the same Wi-Fi.
"""

import json
import os
import socket
import sqlite3
import sys
import traceback
import urllib.parse
from datetime import datetime, date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
DB_PATH = os.path.join(BASE_DIR, "angreez_stock.db")
DEFAULT_PORT = int(os.environ.get("PORT", "5050"))

WORKFLOWS = {
    "MFG": {
        "code": "MFG",
        "label": "Manufacturing",
        "short": "Mfg",
        "color": "#0284c7",
        "stages": ["RM", "Machine Work", "FG", "Dispatched"],
    },
    "JOB": {
        "code": "JOB",
        "label": "Jobwork",
        "short": "Jobwork",
        "color": "#7c3aed",
        "stages": ["RM", "Process - 1", "Process - 2", "Process - 3", "Workshop (P-4)", "FG", "Dispatched"],
    },
    "TD": {
        "code": "TD",
        "label": "Trading",
        "short": "TD",
        "color": "#059669",
        "stages": ["Inward", "Outward"],
    },
    "FAB": {
        "code": "FAB",
        "label": "Fabrication",
        "short": "Fabrication",
        "color": "#d97706",
        "stages": ["RM (Pipe) / TD", "Process - 1", "Process - 2", "Process - 3", "Process - 4", "FG", "Dispatched"],
    },
    "ASM": {
        "code": "ASM",
        "label": "Assembly",
        "short": "Assembly",
        "color": "#e11d48",
        "stages": ["RM / Parts", "Assembly", "FG", "Dispatched"],
    },
}

MONTH_COLORS = {
    1: ("#eab308", "Yellow", "#422006"),
    2: ("#22c55e", "Green", "#052e16"),
    3: ("#3b82f6", "Blue", "#eff6ff"),
    4: ("#f97316", "Orange", "#fff7ed"),
    5: ("#a855f7", "Purple", "#faf5ff"),
    6: ("#14b8a6", "Teal", "#042f2e"),
    7: ("#ec4899", "Pink", "#fdf2f8"),
    8: ("#06b6d4", "Cyan", "#083344"),
    9: ("#84cc16", "Lime", "#1a2e05"),
    10: ("#ef4444", "Red", "#fef2f2"),
    11: ("#6366f1", "Indigo", "#eef2ff"),
    12: ("#0f172a", "Navy", "#ffffff"),
}


def get_conn():
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def get_lan_ips():
    ips = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if not ip.startswith("127.") and ip not in ips:
            ips.insert(0, ip)
    except Exception:
        pass
    return ips


def init_db():
    conn = get_conn()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sku TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'RM',
            default_workflow TEXT NOT NULL DEFAULT 'MFG',
            unit TEXT NOT NULL DEFAULT 'Nos',
            alt_unit TEXT DEFAULT '',
            alt_factor REAL NOT NULL DEFAULT 1,
            hsn_code TEXT DEFAULT '',
            specs TEXT DEFAULT '',
            min_stock REAL NOT NULL DEFAULT 0,
            rack_default TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS lots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lot_number TEXT UNIQUE NOT NULL,
            item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
            workflow TEXT NOT NULL DEFAULT 'MFG',
            lot_type TEXT NOT NULL DEFAULT 'RM',
            stage TEXT NOT NULL DEFAULT 'RM',
            received_date TEXT NOT NULL,
            initial_qty REAL NOT NULL DEFAULT 0,
            available_qty REAL NOT NULL DEFAULT 0,
            packing_info TEXT DEFAULT '',
            party_name TEXT DEFAULT '',
            bill_ref TEXT DEFAULT '',
            rack_location TEXT DEFAULT '',
            specs TEXT DEFAULT '',
            color_hex TEXT DEFAULT '#0f172a',
            color_name TEXT DEFAULT 'Navy',
            is_open INTEGER NOT NULL DEFAULT 0,
            qc_status TEXT NOT NULL DEFAULT 'PENDING',
            parent_lot_id INTEGER,
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS movements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            movement_date TEXT NOT NULL,
            lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
            item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
            workflow TEXT NOT NULL,
            direction TEXT NOT NULL,
            stage_from TEXT DEFAULT '',
            stage_to TEXT DEFAULT '',
            qty_in REAL NOT NULL DEFAULT 0,
            qty_out REAL NOT NULL DEFAULT 0,
            wastage_qty REAL NOT NULL DEFAULT 0,
            party_or_operator TEXT DEFAULT '',
            doc_ref TEXT DEFAULT '',
            vehicle_no TEXT DEFAULT '',
            remarks TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS process_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            log_date TEXT NOT NULL,
            workflow TEXT NOT NULL,
            lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
            from_stage TEXT NOT NULL,
            to_stage TEXT NOT NULL,
            input_qty REAL NOT NULL DEFAULT 0,
            output_qty REAL NOT NULL DEFAULT 0,
            wastage_qty REAL NOT NULL DEFAULT 0,
            operator_or_party TEXT DEFAULT '',
            doc_ref TEXT DEFAULT '',
            output_lot_id INTEGER,
            remarks TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS counters (
            prefix TEXT PRIMARY KEY,
            last_num INTEGER NOT NULL DEFAULT 0
        );
        """
    )

    defaults = {
        "company_name": "ANGREEZ GREENHOUSE",
        "tagline": "Stock • FIFO Lot • Workflow • Sticker ERP",
        "phone": "",
        "address": "",
        "seeded": "0",
    }
    for k, v in defaults.items():
        cur.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

    conn.commit()

    # Seed realistic starter data once on fresh install so all 5 workflows + stickers work immediately
    row = cur.execute("SELECT value FROM settings WHERE key='seeded'").fetchone()
    item_count = cur.execute("SELECT COUNT(*) as c FROM items").fetchone()["c"]
    if row and row["value"] == "0" and item_count == 0:
        seed_demo_data(conn)
        conn.execute("UPDATE settings SET value='1' WHERE key='seeded'")
        conn.commit()
    conn.close()


def next_lot_number(conn, workflow, lot_type="RM", dt_str=None):
    if dt_str:
        try:
            ym = dt_str[:7].replace("-", "")[2:]  # YYMM
        except Exception:
            ym = datetime.now().strftime("%y%m")
    else:
        ym = datetime.now().strftime("%y%m")
    prefix = f"{workflow}-{lot_type}-{ym}"
    row = conn.execute("SELECT last_num FROM counters WHERE prefix=?", (prefix,)).fetchone()
    num = (row["last_num"] + 1) if row else 1
    conn.execute(
        "INSERT INTO counters (prefix, last_num) VALUES (?, ?) ON CONFLICT(prefix) DO UPDATE SET last_num=excluded.last_num",
        (prefix, num),
    )
    return f"{prefix}-{num:03d}"


def month_color_for(dt_str):
    try:
        m = int(str(dt_str).split("-")[1])
    except Exception:
        m = datetime.now().month
    return MONTH_COLORS.get(m, ("#0f172a", "Navy", "#ffffff"))


def seed_demo_data(conn):
    now = datetime.now().isoformat(timespec="seconds")
    today = date.today().isoformat()
    color_hex, color_name, _ = month_color_for(today)

    starter_items = [
        ("RM-001", "GI Pipe 40mm (6m)", "RM", "FAB", "Mtr", "Pipe", 6, "7306", "2mm thickness • Galvanized", 120, "A-01"),
        ("RM-002", "Polycarbonate Sheet 6mm", "RM", "MFG", "Sheet", "Bundle", 10, "3920", "UV Coated Clear", 20, "B-02"),
        ("RM-003", "SS Bolt & Nut 1/2x3", "RM", "ASM", "Kg", "Bag", 25, "7318", "Grade 304 Fastener", 50, "C-01"),
        ("TD-001", "Shade Net 75% Green", "TD", "TD", "Roll", "Mtr", 50, "5608", "3m x 50m HDPE", 10, "D-01"),
        ("RM-004", "MS Angle 50x50x5mm", "RM", "JOB", "Kg", "Length", 30, "7216", "Structural Grade", 200, "A-03"),
        ("FG-001", "Greenhouse Truss Arch", "FG", "FAB", "Nos", "", 1, "7308", "Fabricated & Welded Arch", 10, "FG-01"),
        ("FG-002", "Complete Vent Assembly Kit", "FG", "ASM", "Set", "Box", 1, "7308", "With Bolts & Clamps", 5, "FG-02"),
    ]
    item_ids = {}
    for sku, name, cat, wf, unit, alt_u, alt_f, hsn, specs, min_s, rack in starter_items:
        cur = conn.execute(
            """INSERT INTO items (sku, name, category, default_workflow, unit, alt_unit, alt_factor, hsn_code, specs, min_stock, rack_default, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (sku, name, cat, wf, unit, alt_u, alt_f, hsn, specs, min_s, rack, now),
        )
        item_ids[sku] = cur.lastrowid

    sample_lots = [
        ("RM-001", "FAB", "RM", "RM (Pipe) / TD", 600, "100 Pipes × 6 Mtr", "Patel Steel Traders", "BILL-1042", "A-01", "2mm GI Pipe", "QC_OK"),
        ("RM-002", "MFG", "RM", "Machine Work", 100, "10 Bundles × 10 Sheets", "Shree Plastics", "BILL-1045", "B-02", "6mm UV Clear", "QC_OK"),
        ("RM-003", "ASM", "RM", "RM / Parts", 250, "10 Bags × 25 Kg", "Apex Fasteners", "BILL-1049", "C-01", "SS 304", "QC_OK"),
        ("TD-001", "TD", "TD", "Inward", 25, "25 Rolls × 50 Mtr", "GreenTex Agro", "INV-881", "D-01", "75% UV Green", "QC_OK"),
        ("RM-004", "JOB", "RM", "Process - 1", 900, "30 Lengths × 30 Kg", "Khodiyar Metals", "CH-209", "A-03", "MS Structural", "PENDING"),
        ("FG-001", "FAB", "FG", "FG", 18, "18 Nos Ready", "In-House Workshop", "PROD-001", "FG-01", "Painted & Checked", "QC_OK"),
    ]
    for sku, wf, ltype, stage, qty, pack, party, bill, rack, specs, qc in sample_lots:
        lot_no = next_lot_number(conn, wf, ltype, today)
        cur = conn.execute(
            """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date, initial_qty, available_qty,
               packing_info, party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)""",
            (lot_no, item_ids[sku], wf, ltype, stage, today, qty, qty, pack, party, bill, rack, specs, color_hex, color_name, qc, "Sample starter lot", now),
        )
        lot_id = cur.lastrowid
        conn.execute(
            """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
               qty_in, qty_out, party_or_operator, doc_ref, remarks, created_at)
               VALUES (?, ?, ?, ?, 'INWARD', 'Supplier / Opening', ?, ?, 0, ?, ?, 'Initial sample inward', ?)""",
            (today, lot_id, item_ids[sku], wf, stage, qty, party, bill, now),
        )


def rows_to_dicts(rows):
    return [dict(r) for r in rows]


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    def log_message(self, format, *args):
        # Keep console clean
        pass

    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_error(self, message, status=400):
        self._send_json({"error": str(message)}, status=status)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length == 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw.strip() else {}

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path.startswith("/api/"):
            try:
                return self.handle_api_get(path, qs)
            except Exception as exc:
                traceback.print_exc()
                return self._send_error(str(exc), 500)

        # Serve static files from public/; fallback to index.html for SPA routes
        rel = path.lstrip("/")
        if rel == "":
            rel = "index.html"
        full = os.path.normpath(os.path.join(PUBLIC_DIR, rel))
        if not full.startswith(PUBLIC_DIR) or not os.path.isfile(full):
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send_error("Not found", 404)
        try:
            body = self._read_json()
            return self.handle_api_post(parsed.path, body)
        except ValueError as exc:
            return self._send_error(str(exc), 400)
        except sqlite3.IntegrityError as exc:
            return self._send_error(f"Duplicate or invalid data: {exc}", 400)
        except Exception as exc:
            traceback.print_exc()
            return self._send_error(str(exc), 500)

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send_error("Not found", 404)
        try:
            body = self._read_json()
            return self.handle_api_put(parsed.path, body)
        except ValueError as exc:
            return self._send_error(str(exc), 400)
        except sqlite3.IntegrityError as exc:
            return self._send_error(f"Duplicate or invalid data: {exc}", 400)
        except Exception as exc:
            traceback.print_exc()
            return self._send_error(str(exc), 500)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send_error("Not found", 404)
        try:
            return self.handle_api_delete(parsed.path)
        except Exception as exc:
            traceback.print_exc()
            return self._send_error(str(exc), 500)

    # ---------------- GET ----------------
    def handle_api_get(self, path, qs):
        conn = get_conn()
        try:
            if path == "/api/meta":
                settings = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM settings").fetchall()}
                return self._send_json({
                    "workflows": WORKFLOWS,
                    "month_colors": {str(k): {"hex": v[0], "name": v[1], "text": v[2]} for k, v in MONTH_COLORS.items()},
                    "settings": settings,
                    "lan_ips": get_lan_ips(),
                    "port": self.server.server_port,
                    "today": date.today().isoformat(),
                })

            if path == "/api/dashboard":
                items_count = conn.execute("SELECT COUNT(*) as c FROM items").fetchone()["c"]
                active_lots = conn.execute("SELECT COUNT(*) as c FROM lots WHERE available_qty > 0").fetchone()["c"]
                open_lots = conn.execute("SELECT COUNT(*) as c FROM lots WHERE available_qty > 0 AND is_open = 1").fetchone()["c"]
                pending_qc = conn.execute("SELECT COUNT(*) as c FROM lots WHERE available_qty > 0 AND qc_status = 'PENDING'").fetchone()["c"]
                today_m = date.today().isoformat()[:7]
                m_in = conn.execute("SELECT COALESCE(SUM(qty_in),0) as s FROM movements WHERE substr(movement_date,1,7)=?", (today_m,)).fetchone()["s"]
                m_out = conn.execute("SELECT COALESCE(SUM(qty_out),0) as s FROM movements WHERE substr(movement_date,1,7)=?", (today_m,)).fetchone()["s"]

                low_stock_rows = conn.execute(
                    """SELECT i.id, i.sku, i.name, i.unit, i.min_stock, i.default_workflow,
                              COALESCE(SUM(l.available_qty), 0) as total_stock
                       FROM items i LEFT JOIN lots l ON l.item_id = i.id
                       GROUP BY i.id
                       HAVING i.min_stock > 0 AND total_stock <= i.min_stock
                       ORDER BY total_stock ASC"""
                ).fetchall()

                wf_summary = {}
                for code, meta in WORKFLOWS.items():
                    stage_rows = conn.execute(
                        """SELECT stage, COUNT(*) as lot_count, COALESCE(SUM(available_qty),0) as qty
                           FROM lots WHERE workflow=? AND available_qty > 0 GROUP BY stage""",
                        (code,),
                    ).fetchall()
                    stage_map = {r["stage"]: {"lots": r["lot_count"], "qty": r["qty"]} for r in stage_rows}
                    total_active = sum(r["lot_count"] for r in stage_rows)
                    wf_summary[code] = {
                        "total_active_lots": total_active,
                        "stages": {st: stage_map.get(st, {"lots": 0, "qty": 0}) for st in meta["stages"]},
                    }

                recent_moves = conn.execute(
                    """SELECT m.*, l.lot_number, i.sku, i.name as item_name, i.unit
                       FROM movements m
                       JOIN lots l ON l.id = m.lot_id
                       JOIN items i ON i.id = m.item_id
                       ORDER BY m.id DESC LIMIT 12"""
                ).fetchall()

                return self._send_json({
                    "items_count": items_count,
                    "active_lots": active_lots,
                    "open_lots": open_lots,
                    "pending_qc": pending_qc,
                    "month_inward": round(m_in, 3),
                    "month_outward": round(m_out, 3),
                    "low_stock": rows_to_dicts(low_stock_rows),
                    "workflow_summary": wf_summary,
                    "recent_movements": rows_to_dicts(recent_moves),
                })

            if path == "/api/items":
                rows = conn.execute(
                    """SELECT i.*,
                              COALESCE(SUM(CASE WHEN l.available_qty > 0 THEN l.available_qty ELSE 0 END), 0) as total_stock,
                              COUNT(CASE WHEN l.available_qty > 0 THEN 1 END) as active_lots
                       FROM items i
                       LEFT JOIN lots l ON l.item_id = i.id
                       GROUP BY i.id
                       ORDER BY i.sku ASC"""
                ).fetchall()
                return self._send_json(rows_to_dicts(rows))

            if path == "/api/lots":
                wf = (qs.get("workflow") or [""])[0].strip()
                item_id = (qs.get("item_id") or [""])[0].strip()
                only_avail = (qs.get("available_only") or [""])[0] == "1"
                sql = """
                    SELECT l.*, i.sku, i.name as item_name, i.unit, i.alt_unit, i.alt_factor, i.category, i.hsn_code
                    FROM lots l
                    JOIN items i ON i.id = l.item_id
                    WHERE 1=1
                """
                params = []
                if wf:
                    sql += " AND l.workflow = ?"
                    params.append(wf)
                if item_id:
                    sql += " AND l.item_id = ?"
                    params.append(int(item_id))
                if only_avail:
                    sql += " AND l.available_qty > 0"
                # FIFO order: oldest received_date first, then id
                sql += " ORDER BY l.received_date ASC, l.id ASC"
                rows = conn.execute(sql, params).fetchall()
                return self._send_json(rows_to_dicts(rows))

            if path == "/api/movements":
                item_id = (qs.get("item_id") or [""])[0].strip()
                lot_id = (qs.get("lot_id") or [""])[0].strip()
                wf = (qs.get("workflow") or [""])[0].strip()
                direction = (qs.get("direction") or [""])[0].strip()
                order = (qs.get("order") or ["desc"])[0].lower()
                sql = """
                    SELECT m.*, l.lot_number, l.received_date, l.color_hex, l.color_name,
                           i.sku, i.name as item_name, i.unit
                    FROM movements m
                    JOIN lots l ON l.id = m.lot_id
                    JOIN items i ON i.id = m.item_id
                    WHERE 1=1
                """
                params = []
                if item_id:
                    sql += " AND m.item_id = ?"
                    params.append(int(item_id))
                if lot_id:
                    sql += " AND m.lot_id = ?"
                    params.append(int(lot_id))
                if wf:
                    sql += " AND m.workflow = ?"
                    params.append(wf)
                if direction:
                    sql += " AND m.direction = ?"
                    params.append(direction)
                sql += " ORDER BY m.movement_date ASC, m.id ASC"
                rows = rows_to_dicts(conn.execute(sql, params).fetchall())
                # Compute running balance per lot
                lot_bal = {}
                for r in rows:
                    b = lot_bal.get(r["lot_id"], 0.0) + float(r["qty_in"] or 0) - float(r["qty_out"] or 0)
                    lot_bal[r["lot_id"]] = round(b, 3)
                    r["running_balance"] = lot_bal[r["lot_id"]]
                if order == "desc":
                    rows.reverse()
                return self._send_json(rows)

            if path == "/api/process-logs":
                wf = (qs.get("workflow") or [""])[0].strip()
                sql = """
                    SELECT p.*, l.lot_number, i.sku, i.name as item_name, i.unit,
                           ol.lot_number as output_lot_number
                    FROM process_logs p
                    JOIN lots l ON l.id = p.lot_id
                    JOIN items i ON i.id = l.item_id
                    LEFT JOIN lots ol ON ol.id = p.output_lot_id
                    WHERE 1=1
                """
                params = []
                if wf:
                    sql += " AND p.workflow = ?"
                    params.append(wf)
                sql += " ORDER BY p.id DESC LIMIT 200"
                return self._send_json(rows_to_dicts(conn.execute(sql, params).fetchall()))

            if path == "/api/monthly-statement":
                month = (qs.get("month") or [date.today().isoformat()[:7]])[0][:7]
                items = rows_to_dicts(conn.execute("SELECT * FROM items ORDER BY sku ASC").fetchall())
                moves = conn.execute(
                    "SELECT item_id, substr(movement_date,1,7) as ym, qty_in, qty_out FROM movements"
                ).fetchall()
                agg = {}
                for m in moves:
                    d = agg.setdefault(m["item_id"], {"opening": 0.0, "inward": 0.0, "outward": 0.0})
                    if m["ym"] < month:
                        d["opening"] += float(m["qty_in"] or 0) - float(m["qty_out"] or 0)
                    elif m["ym"] == month:
                        d["inward"] += float(m["qty_in"] or 0)
                        d["outward"] += float(m["qty_out"] or 0)
                result = []
                for it in items:
                    a = agg.get(it["id"], {"opening": 0.0, "inward": 0.0, "outward": 0.0})
                    opening = round(a["opening"], 3)
                    inward = round(a["inward"], 3)
                    outward = round(a["outward"], 3)
                    closing = round(opening + inward - outward, 3)
                    result.append({
                        "item_id": it["id"],
                        "sku": it["sku"],
                        "name": it["name"],
                        "category": it["category"],
                        "workflow": it["default_workflow"],
                        "unit": it["unit"],
                        "rack": it["rack_default"],
                        "opening": opening,
                        "inward": inward,
                        "outward": outward,
                        "closing": closing,
                    })
                return self._send_json({"month": month, "rows": result})

            if path == "/api/backup":
                data = {
                    "exported_at": datetime.now().isoformat(timespec="seconds"),
                    "settings": rows_to_dicts(conn.execute("SELECT * FROM settings").fetchall()),
                    "items": rows_to_dicts(conn.execute("SELECT * FROM items").fetchall()),
                    "lots": rows_to_dicts(conn.execute("SELECT * FROM lots").fetchall()),
                    "movements": rows_to_dicts(conn.execute("SELECT * FROM movements").fetchall()),
                    "process_logs": rows_to_dicts(conn.execute("SELECT * FROM process_logs").fetchall()),
                    "counters": rows_to_dicts(conn.execute("SELECT * FROM counters").fetchall()),
                }
                return self._send_json(data)

            return self._send_error("Endpoint not found", 404)
        finally:
            conn.close()

    # ---------------- POST ----------------
    def handle_api_post(self, path, body):
        conn = get_conn()
        now = datetime.now().isoformat(timespec="seconds")
        try:
            if path == "/api/items":
                sku = str(body.get("sku", "")).strip().upper()
                name = str(body.get("name", "")).strip()
                if not sku or not name:
                    raise ValueError("SKU and Item Name are required.")
                cur = conn.execute(
                    """INSERT INTO items (sku, name, category, default_workflow, unit, alt_unit, alt_factor,
                       hsn_code, specs, min_stock, rack_default, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        sku,
                        name,
                        str(body.get("category", "RM")).strip().upper(),
                        str(body.get("default_workflow", "MFG")).strip().upper(),
                        str(body.get("unit", "Nos")).strip() or "Nos",
                        str(body.get("alt_unit", "")).strip(),
                        float(body.get("alt_factor") or 1),
                        str(body.get("hsn_code", "")).strip(),
                        str(body.get("specs", "")).strip(),
                        float(body.get("min_stock") or 0),
                        str(body.get("rack_default", "")).strip(),
                        now,
                    ),
                )
                conn.commit()
                row = conn.execute("SELECT * FROM items WHERE id=?", (cur.lastrowid,)).fetchone()
                return self._send_json(dict(row), 201)

            if path == "/api/inward":
                item_id = int(body.get("item_id") or 0)
                item = conn.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()
                if not item:
                    raise ValueError("Please select a valid Stock Item.")
                qty = float(body.get("qty") or 0)
                if qty <= 0:
                    raise ValueError("Inward quantity must be greater than 0.")
                wf = str(body.get("workflow", item["default_workflow"])).strip().upper()
                if wf not in WORKFLOWS:
                    wf = "MFG"
                lot_type = str(body.get("lot_type", item["category"] or "RM")).strip().upper()
                if lot_type not in ("RM", "FG", "TD", "WIP"):
                    lot_type = "RM"
                default_stage = WORKFLOWS[wf]["stages"][0]
                stage = str(body.get("stage") or default_stage).strip()
                recv_date = str(body.get("received_date") or date.today().isoformat()).strip()
                lot_no = str(body.get("lot_number") or "").strip().upper()
                if not lot_no:
                    lot_no = next_lot_number(conn, wf, lot_type, recv_date)
                color_hex, color_name, _ = month_color_for(recv_date)

                cur = conn.execute(
                    """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                       initial_qty, available_qty, packing_info, party_name, bill_ref, rack_location,
                       specs, color_hex, color_name, is_open, qc_status, notes, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)""",
                    (
                        lot_no,
                        item_id,
                        wf,
                        lot_type,
                        stage,
                        recv_date,
                        qty,
                        qty,
                        str(body.get("packing_info", "")).strip(),
                        str(body.get("party_name", "")).strip(),
                        str(body.get("bill_ref", "")).strip(),
                        str(body.get("rack_location") or item["rack_default"] or "").strip(),
                        str(body.get("specs") or item["specs"] or "").strip(),
                        color_hex,
                        color_name,
                        str(body.get("qc_status", "QC_OK")).strip().upper(),
                        str(body.get("notes", "")).strip(),
                        now,
                    ),
                )
                lot_id = cur.lastrowid
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                       VALUES (?, ?, ?, ?, 'INWARD', 'Supplier / Inward', ?, ?, 0, ?, ?, ?, ?, ?)""",
                    (
                        recv_date,
                        lot_id,
                        item_id,
                        wf,
                        stage,
                        qty,
                        str(body.get("party_name", "")).strip(),
                        str(body.get("bill_ref", "")).strip(),
                        str(body.get("vehicle_no", "")).strip(),
                        str(body.get("notes", "")).strip(),
                        now,
                    ),
                )
                conn.commit()
                lot = conn.execute(
                    """SELECT l.*, i.sku, i.name as item_name, i.unit, i.alt_unit, i.alt_factor
                       FROM lots l JOIN items i ON i.id = l.item_id WHERE l.id=?""",
                    (lot_id,),
                ).fetchone()
                return self._send_json(dict(lot), 201)

            if path == "/api/outward":
                lot_id = int(body.get("lot_id") or 0)
                qty = float(body.get("qty") or 0)
                if qty <= 0:
                    raise ValueError("Outward quantity must be greater than 0.")
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot:
                    raise ValueError("Selected lot not found.")
                if qty > float(lot["available_qty"]) + 1e-6:
                    raise ValueError(f"Insufficient stock in {lot['lot_number']}. Available: {lot['available_qty']}")
                new_avail = round(max(0.0, float(lot["available_qty"]) - qty), 3)
                is_open = 1 if (0 < new_avail < float(lot["initial_qty"])) else 0
                new_stage = "Dispatched" if new_avail == 0 and lot["workflow"] != "TD" else ("Outward" if new_avail == 0 else lot["stage"])
                move_date = str(body.get("movement_date") or date.today().isoformat()).strip()
                direction = str(body.get("direction") or "OUTWARD").strip().upper()
                if direction not in ("OUTWARD", "ISSUE", "SCRAP", "ADJUSTMENT"):
                    direction = "OUTWARD"
                stage_to = str(body.get("stage_to") or ("Outward / Dispatch" if direction == "OUTWARD" else direction)).strip()

                conn.execute(
                    "UPDATE lots SET available_qty=?, is_open=?, stage=? WHERE id=?",
                    (new_avail, is_open, new_stage, lot_id),
                )
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)""",
                    (
                        move_date,
                        lot_id,
                        lot["item_id"],
                        lot["workflow"],
                        direction,
                        lot["stage"],
                        stage_to,
                        qty,
                        str(body.get("party_name", "")).strip(),
                        str(body.get("doc_ref", "")).strip(),
                        str(body.get("vehicle_no", "")).strip(),
                        str(body.get("remarks", "")).strip(),
                        now,
                    ),
                )
                conn.commit()
                updated = conn.execute(
                    """SELECT l.*, i.sku, i.name as item_name, i.unit
                       FROM lots l JOIN items i ON i.id = l.item_id WHERE l.id=?""",
                    (lot_id,),
                ).fetchone()
                return self._send_json(dict(updated))

            if path == "/api/process-move":
                lot_id = int(body.get("lot_id") or 0)
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot:
                    raise ValueError("Source lot not found.")
                wf = lot["workflow"]
                to_stage = str(body.get("to_stage") or "").strip()
                if not to_stage:
                    raise ValueError("Select the next process stage.")
                log_date = str(body.get("log_date") or date.today().isoformat()).strip()
                operator = str(body.get("operator_or_party", "")).strip()
                doc_ref = str(body.get("doc_ref", "")).strip()
                remarks = str(body.get("remarks", "")).strip()
                wastage = float(body.get("wastage_qty") or 0)
                convert_fg_item_id = body.get("fg_item_id")

                # Mode A: Convert to a brand-new Finished Goods (FG) lot
                if convert_fg_item_id:
                    fg_item = conn.execute("SELECT * FROM items WHERE id=?", (int(convert_fg_item_id),)).fetchone()
                    if not fg_item:
                        raise ValueError("Selected Finished Goods item not found.")
                    consume_qty = float(body.get("input_qty") or 0)
                    out_qty = float(body.get("output_qty") or 0)
                    if consume_qty <= 0 or out_qty <= 0:
                        raise ValueError("Input qty consumed and FG output qty must be greater than 0.")
                    if consume_qty > float(lot["available_qty"]) + 1e-6:
                        raise ValueError(f"Insufficient balance in {lot['lot_number']}. Available: {lot['available_qty']}")
                    new_avail = round(max(0.0, float(lot["available_qty"]) - consume_qty), 3)
                    is_open = 1 if (0 < new_avail < float(lot["initial_qty"])) else 0
                    conn.execute("UPDATE lots SET available_qty=?, is_open=? WHERE id=?", (new_avail, is_open, lot_id))

                    # Log consumption from source lot
                    conn.execute(
                        """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                           qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'PROCESS_OUT', ?, ?, 0, ?, ?, ?, ?, ?, ?)""",
                        (log_date, lot_id, lot["item_id"], wf, lot["stage"], f"FG: {fg_item['sku']}", consume_qty, wastage, operator, doc_ref, remarks, now),
                    )
                    # Create new FG lot
                    fg_lot_no = str(body.get("fg_lot_number") or "").strip().upper() or next_lot_number(conn, wf, "FG", log_date)
                    color_hex, color_name, _ = month_color_for(log_date)
                    cur = conn.execute(
                        """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                           initial_qty, available_qty, packing_info, party_name, bill_ref, rack_location,
                           specs, color_hex, color_name, is_open, qc_status, parent_lot_id, notes, created_at)
                           VALUES (?, ?, ?, 'FG', 'FG', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'QC_OK', ?, ?, ?)""",
                        (
                            fg_lot_no, fg_item["id"], wf, log_date, out_qty, out_qty,
                            str(body.get("packing_info", "")).strip(),
                            operator or "In-House Production",
                            doc_ref or lot["lot_number"],
                            str(body.get("rack_location") or fg_item["rack_default"] or "").strip(),
                            str(body.get("specs") or fg_item["specs"] or "").strip(),
                            color_hex, color_name, lot_id,
                            f"Produced from {lot['lot_number']} {remarks}".strip(),
                            now,
                        ),
                    )
                    fg_lot_id = cur.lastrowid
                    conn.execute(
                        """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                           qty_in, qty_out, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'PROCESS_IN', ?, 'FG', ?, 0, ?, ?, ?, ?)""",
                        (log_date, fg_lot_id, fg_item["id"], wf, lot["stage"], out_qty, operator or "In-House", doc_ref or lot["lot_number"], f"From {lot['lot_number']}", now),
                    )
                    conn.execute(
                        """INSERT INTO process_logs (log_date, workflow, lot_id, from_stage, to_stage, input_qty, output_qty,
                           wastage_qty, operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'FG', ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (log_date, wf, lot_id, lot["stage"], consume_qty, out_qty, wastage, operator, doc_ref, fg_lot_id, remarks, now),
                    )
                    conn.commit()
                    fg_lot = conn.execute(
                        "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                        (fg_lot_id,),
                    ).fetchone()
                    return self._send_json({"mode": "FG_CREATED", "fg_lot": dict(fg_lot)}, 201)

                # Mode B: Advance lot stage (in-place WIP tracking with optional wastage reduction)
                if wastage < 0 or wastage > float(lot["available_qty"]):
                    raise ValueError("Invalid wastage quantity.")
                new_avail = round(max(0.0, float(lot["available_qty"]) - wastage), 3)
                old_stage = lot["stage"]
                new_type = "FG" if to_stage == "FG" else ("WIP" if to_stage not in ("RM", "Inward", "RM (Pipe) / TD", "RM / Parts") else lot["lot_type"])
                conn.execute(
                    "UPDATE lots SET stage=?, lot_type=?, available_qty=? WHERE id=?",
                    (to_stage, new_type, new_avail, lot_id),
                )
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                       VALUES (?, ?, ?, ?, 'STAGE_MOVE', ?, ?, 0, ?, ?, ?, ?, ?, ?)""",
                    (log_date, lot_id, lot["item_id"], wf, old_stage, to_stage, wastage, wastage, operator, doc_ref, remarks or f"Moved {old_stage} → {to_stage}", now),
                )
                conn.execute(
                    """INSERT INTO process_logs (log_date, workflow, lot_id, from_stage, to_stage, input_qty, output_qty,
                       wastage_qty, operator_or_party, doc_ref, remarks, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (log_date, wf, lot_id, old_stage, to_stage, lot["available_qty"], new_avail, wastage, operator, doc_ref, remarks, now),
                )
                conn.commit()
                updated = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (lot_id,),
                ).fetchone()
                return self._send_json({"mode": "STAGE_UPDATED", "lot": dict(updated)})

            if path == "/api/assembly":
                fg_item_id = int(body.get("fg_item_id") or 0)
                fg_item = conn.execute("SELECT * FROM items WHERE id=?", (fg_item_id,)).fetchone()
                if not fg_item:
                    raise ValueError("Select a Finished Goods item to assemble.")
                out_qty = float(body.get("output_qty") or 0)
                if out_qty <= 0:
                    raise ValueError("Assembled FG quantity must be greater than 0.")
                components = body.get("components") or []
                if not components:
                    raise ValueError("Add at least one component lot to assemble.")
                log_date = str(body.get("log_date") or date.today().isoformat()).strip()
                operator = str(body.get("operator_or_party", "Assembly Line")).strip()
                doc_ref = str(body.get("doc_ref", "")).strip()
                remarks = str(body.get("remarks", "")).strip()

                # Validate all component lots first
                validated = []
                for c in components:
                    c_lot = conn.execute("SELECT * FROM lots WHERE id=?", (int(c["lot_id"]),)).fetchone()
                    c_qty = float(c.get("qty") or 0)
                    if not c_lot or c_qty <= 0:
                        raise ValueError("Each component must have a valid lot and qty > 0.")
                    if c_qty > float(c_lot["available_qty"]) + 1e-6:
                        raise ValueError(f"Insufficient qty in {c_lot['lot_number']}. Available: {c_lot['available_qty']}")
                    validated.append((c_lot, c_qty))

                # Create FG Lot
                fg_lot_no = str(body.get("fg_lot_number") or "").strip().upper() or next_lot_number(conn, "ASM", "FG", log_date)
                color_hex, color_name, _ = month_color_for(log_date)
                cur = conn.execute(
                    """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                       initial_qty, available_qty, packing_info, party_name, bill_ref, rack_location,
                       specs, color_hex, color_name, is_open, qc_status, notes, created_at)
                       VALUES (?, ?, 'ASM', 'FG', 'FG', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'QC_OK', ?, ?)""",
                    (
                        fg_lot_no, fg_item_id, log_date, out_qty, out_qty,
                        str(body.get("packing_info", "")).strip(), operator, doc_ref,
                        str(body.get("rack_location") or fg_item["rack_default"] or "").strip(),
                        str(body.get("specs") or fg_item["specs"] or "").strip(),
                        color_hex, color_name, remarks or "Assembled FG lot", now,
                    ),
                )
                fg_lot_id = cur.lastrowid
                comp_summary = []
                for c_lot, c_qty in validated:
                    new_avail = round(max(0.0, float(c_lot["available_qty"]) - c_qty), 3)
                    is_open = 1 if (0 < new_avail < float(c_lot["initial_qty"])) else 0
                    conn.execute("UPDATE lots SET available_qty=?, is_open=? WHERE id=?", (new_avail, is_open, c_lot["id"]))
                    conn.execute(
                        """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                           qty_in, qty_out, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'PROCESS_OUT', ?, ?, 0, ?, ?, ?, ?, ?)""",
                        (log_date, c_lot["id"], c_lot["item_id"], c_lot["workflow"], c_lot["stage"], f"ASM→{fg_lot_no}", c_qty, operator, doc_ref, f"Used for {fg_lot_no}", now),
                    )
                    conn.execute(
                        """INSERT INTO process_logs (log_date, workflow, lot_id, from_stage, to_stage, input_qty, output_qty,
                           operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                           VALUES (?, 'ASM', ?, ?, 'FG', ?, ?, ?, ?, ?, ?, ?)""",
                        (log_date, c_lot["id"], c_lot["stage"], c_qty, out_qty, operator, doc_ref, fg_lot_id, f"Assembled into {fg_lot_no}", now),
                    )
                    comp_summary.append(f"{c_lot['lot_number']} ({c_qty})")
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, party_or_operator, doc_ref, remarks, created_at)
                       VALUES (?, ?, ?, 'ASM', 'PROCESS_IN', 'Assembly', 'FG', ?, 0, ?, ?, ?, ?)""",
                    (log_date, fg_lot_id, fg_item_id, out_qty, operator, doc_ref, "From: " + ", ".join(comp_summary), now),
                )
                conn.commit()
                fg_lot = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (fg_lot_id,),
                ).fetchone()
                return self._send_json(dict(fg_lot), 201)

            if path == "/api/settings":
                for k, v in body.items():
                    conn.execute(
                        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                        (str(k), str(v)),
                    )
                conn.commit()
                return self._send_json({"ok": True})

            if path == "/api/reset-all":
                conn.executescript("DELETE FROM process_logs; DELETE FROM movements; DELETE FROM lots; DELETE FROM items; DELETE FROM counters;")
                conn.execute("UPDATE settings SET value='1' WHERE key='seeded'")
                conn.commit()
                return self._send_json({"ok": True})

            if path == "/api/load-demo":
                c = conn.execute("SELECT COUNT(*) as c FROM items").fetchone()["c"]
                if c == 0:
                    seed_demo_data(conn)
                    conn.commit()
                    return self._send_json({"ok": True, "loaded": True})
                return self._send_json({"ok": True, "loaded": False, "message": "Items already exist. Reset first to load demo."})

            if path == "/api/restore":
                conn.executescript("DELETE FROM process_logs; DELETE FROM movements; DELETE FROM lots; DELETE FROM items; DELETE FROM counters;")
                for s in body.get("settings", []):
                    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (s["key"], s["value"]))
                for it in body.get("items", []):
                    conn.execute(
                        """INSERT INTO items (id, sku, name, category, default_workflow, unit, alt_unit, alt_factor,
                           hsn_code, specs, min_stock, rack_default, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (it["id"], it["sku"], it["name"], it["category"], it["default_workflow"], it["unit"],
                         it.get("alt_unit", ""), it.get("alt_factor", 1), it.get("hsn_code", ""),
                         it.get("specs", ""), it.get("min_stock", 0), it.get("rack_default", ""), it["created_at"]),
                    )
                for l in body.get("lots", []):
                    conn.execute(
                        """INSERT INTO lots (id, lot_number, item_id, workflow, lot_type, stage, received_date,
                           initial_qty, available_qty, packing_info, party_name, bill_ref, rack_location, specs,
                           color_hex, color_name, is_open, qc_status, parent_lot_id, notes, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (l["id"], l["lot_number"], l["item_id"], l["workflow"], l["lot_type"], l["stage"],
                         l["received_date"], l["initial_qty"], l["available_qty"], l.get("packing_info", ""),
                         l.get("party_name", ""), l.get("bill_ref", ""), l.get("rack_location", ""),
                         l.get("specs", ""), l.get("color_hex", "#0f172a"), l.get("color_name", "Navy"),
                         l.get("is_open", 0), l.get("qc_status", "QC_OK"), l.get("parent_lot_id"),
                         l.get("notes", ""), l["created_at"]),
                    )
                for m in body.get("movements", []):
                    conn.execute(
                        """INSERT INTO movements (id, movement_date, lot_id, item_id, workflow, direction, stage_from,
                           stage_to, qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (m["id"], m["movement_date"], m["lot_id"], m["item_id"], m["workflow"], m["direction"],
                         m.get("stage_from", ""), m.get("stage_to", ""), m.get("qty_in", 0), m.get("qty_out", 0),
                         m.get("wastage_qty", 0), m.get("party_or_operator", ""), m.get("doc_ref", ""),
                         m.get("vehicle_no", ""), m.get("remarks", ""), m["created_at"]),
                    )
                for p in body.get("process_logs", []):
                    conn.execute(
                        """INSERT INTO process_logs (id, log_date, workflow, lot_id, from_stage, to_stage, input_qty,
                           output_qty, wastage_qty, operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (p["id"], p["log_date"], p["workflow"], p["lot_id"], p["from_stage"], p["to_stage"],
                         p.get("input_qty", 0), p.get("output_qty", 0), p.get("wastage_qty", 0),
                         p.get("operator_or_party", ""), p.get("doc_ref", ""), p.get("output_lot_id"),
                         p.get("remarks", ""), p["created_at"]),
                    )
                for ct in body.get("counters", []):
                    conn.execute("INSERT OR REPLACE INTO counters (prefix, last_num) VALUES (?, ?)", (ct["prefix"], ct["last_num"]))
                conn.commit()
                return self._send_json({"ok": True})

            return self._send_error("Endpoint not found", 404)
        finally:
            conn.close()

    # ---------------- PUT ----------------
    def handle_api_put(self, path, body):
        conn = get_conn()
        try:
            if path.startswith("/api/items/"):
                item_id = int(path.split("/")[-1])
                conn.execute(
                    """UPDATE items SET sku=?, name=?, category=?, default_workflow=?, unit=?, alt_unit=?,
                       alt_factor=?, hsn_code=?, specs=?, min_stock=?, rack_default=? WHERE id=?""",
                    (
                        str(body.get("sku", "")).strip().upper(),
                        str(body.get("name", "")).strip(),
                        str(body.get("category", "RM")).strip().upper(),
                        str(body.get("default_workflow", "MFG")).strip().upper(),
                        str(body.get("unit", "Nos")).strip() or "Nos",
                        str(body.get("alt_unit", "")).strip(),
                        float(body.get("alt_factor") or 1),
                        str(body.get("hsn_code", "")).strip(),
                        str(body.get("specs", "")).strip(),
                        float(body.get("min_stock") or 0),
                        str(body.get("rack_default", "")).strip(),
                        item_id,
                    ),
                )
                conn.commit()
                return self._send_json(dict(conn.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()))

            if path.startswith("/api/lots/"):
                lot_id = int(path.split("/")[-1])
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot:
                    raise ValueError("Lot not found.")
                conn.execute(
                    """UPDATE lots SET rack_location=?, packing_info=?, specs=?, is_open=?, qc_status=?, notes=?
                       WHERE id=?""",
                    (
                        str(body.get("rack_location", lot["rack_location"])).strip(),
                        str(body.get("packing_info", lot["packing_info"])).strip(),
                        str(body.get("specs", lot["specs"])).strip(),
                        1 if body.get("is_open", lot["is_open"]) else 0,
                        str(body.get("qc_status", lot["qc_status"])).strip().upper(),
                        str(body.get("notes", lot["notes"])).strip(),
                        lot_id,
                    ),
                )
                conn.commit()
                row = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (lot_id,),
                ).fetchone()
                return self._send_json(dict(row))

            return self._send_error("Endpoint not found", 404)
        finally:
            conn.close()

    # ---------------- DELETE ----------------
    def handle_api_delete(self, path):
        conn = get_conn()
        try:
            if path.startswith("/api/items/"):
                item_id = int(path.split("/")[-1])
                has_lots = conn.execute("SELECT COUNT(*) as c FROM lots WHERE item_id=?", (item_id,)).fetchone()["c"]
                if has_lots > 0:
                    return self._send_error("Cannot delete item that has lot records.", 400)
                conn.execute("DELETE FROM items WHERE id=?", (item_id,))
                conn.commit()
                return self._send_json({"ok": True})

            if path.startswith("/api/lots/"):
                lot_id = int(path.split("/")[-1])
                conn.execute("DELETE FROM lots WHERE id=?", (lot_id,))
                conn.commit()
                return self._send_json({"ok": True})

            return self._send_error("Endpoint not found", 404)
        finally:
            conn.close()


def main():
    os.makedirs(PUBLIC_DIR, exist_ok=True)
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", DEFAULT_PORT), AppHandler)
    ips = get_lan_ips()
    print("=" * 60)
    print("  ANGREEZ GREENHOUSE — Stock, Workflow & A4 Sticker ERP")
    print("=" * 60)
    print(f"  Database : {DB_PATH}")
    print(f"  PC URL   : http://localhost:{DEFAULT_PORT}")
    for ip in ips:
        print(f"  Mobile   : http://{ip}:{DEFAULT_PORT}  (Same Wi-Fi)")
    print("=" * 60)
    print("  Keep this window open while using the app. Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()


if __name__ == "__main__":
    main()
