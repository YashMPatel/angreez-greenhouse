#!/usr/bin/env python3
"""
UMAPATI GREENEQUIP INDIA LLP — Local & LAN Stock, Workflow & A4 Sticker ERP
Zero-dependency Python 3 server (http.server + sqlite3).
Runs locally on PC and is reachable by any mobile browser on the same Wi-Fi.
"""

import hashlib
import hmac
import json
import math
import os
import secrets
import socket
import sqlite3
import time
import traceback
import urllib.parse
from datetime import datetime, date
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
DB_PATH = os.path.join(BASE_DIR, "angreez_stock.db")
DEFAULT_PORT = int(os.environ.get("PORT", "5050"))
DEFAULT_COMPANY_NAME = "Umapati Greenequip India LLP"
SCHEMA_VERSION = 2

WORKFLOWS = {
    "MFG": {
        "code": "MFG",
        "label": "Manufacturing",
        "short": "Mfg",
        "color": "#0284c7",
        "desc": "In-house production from Raw Material to Finished Goods",
        "stages": ["RM", "Machine Work", "FG", "Dispatched"],
    },
    "JOB": {
        "code": "JOB",
        "label": "Jobwork",
        "short": "Jobwork",
        "color": "#7c3aed",
        "desc": "Material sent outside for jobwork processes & returned for QC",
        "stages": ["RM", "Process - 1", "Process - 2", "Process - 3", "Workshop (P-4)", "FG", "Dispatched"],
    },
    "TD": {
        "code": "TD",
        "label": "Trading",
        "short": "TD",
        "color": "#059669",
        "desc": "Direct purchase, store stock & dispatch / sale (no conversion)",
        "stages": ["Inward", "Outward"],
    },
    "FAB": {
        "code": "FAB",
        "label": "Fabrication",
        "short": "Fabrication",
        "color": "#d97706",
        "desc": "Pipe/sheet cutting, bending, welding & coating to ready structure",
        "stages": ["RM (Pipe) / TD", "Process - 1", "Process - 2", "Process - 3", "Process - 4", "FG", "Dispatched"],
    },
    "ASM": {
        "code": "ASM",
        "label": "Assembly",
        "short": "Assembly",
        "color": "#e11d48",
        "desc": "Combine multiple RM/TD part lots into a ready FG kit/assembly",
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

VALID_LOT_TYPES = ("RM", "FG", "TD", "WIP")
VALID_DIRECTIONS = ("OUTWARD", "ISSUE", "SCRAP", "ADJUSTMENT")
VALID_QC = ("QC_OK", "PENDING", "HOLD", "REJECT", "VOID")
SECRET_SETTING_KEYS = ("admin_pin_hash", "admin_pin_salt")

# Login brute-force throttle (per IP)
_FAILED_LOGINS = {}
MAX_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 60


# ---------------- Validation Helpers ----------------
def safe_round(val, digits=3):
    return round(float(val), digits)


def validate_phone(val):
    s = str(val or "").strip()
    if not s:
        return ""
    allowed = set("0123456789+- ()")
    if any(ch not in allowed for ch in s):
        raise ValueError("Invalid phone number: only digits, spaces, +, -, () are allowed.")
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) < 10 or len(digits) > 12:
        raise ValueError(f"Invalid phone number ({len(digits)} digits). Enter a valid 10-digit mobile or 10–12 digit number with STD/91 code.")
    if len(set(digits)) == 1:
        raise ValueError("Invalid phone number: all digits cannot be the same.")
    if len(digits) == 11 and not digits.startswith("0"):
        raise ValueError("Invalid 11-digit phone number (use 10-digit mobile, 0-prefix, or 91-prefix 12-digit number).")
    if len(digits) == 12 and not digits.startswith("91"):
        raise ValueError("Invalid 12-digit phone number (use 10-digit mobile or 91-prefix number).")
    return s


def validate_email(val):
    s = str(val or "").strip()
    if not s:
        return ""
    if " " in s or "@" not in s:
        raise ValueError("Invalid email address.")
    local, _, domain = s.partition("@")
    if not local or not domain or "@" in domain or "." not in domain:
        raise ValueError("Invalid email address (e.g. name@company.com).")
    tld = domain.rsplit(".", 1)[-1]
    if len(tld) < 2 or not tld.isalpha():
        raise ValueError("Invalid email domain.")
    return s


def parse_iso_date(val, field_name="Date", allow_empty=False, default=None):
    if val is None or str(val).strip() == "":
        if allow_empty:
            return ""
        if default is not None:
            return default
        raise ValueError(f"{field_name} is required (YYYY-MM-DD).")
    s = str(val).strip()[:10]
    try:
        date.fromisoformat(s)
    except ValueError:
        raise ValueError(f"Invalid {field_name}: '{s}'. Expected YYYY-MM-DD.")
    return s


def parse_iso_month(val, field_name="Month", default=None):
    if val is None or str(val).strip() == "":
        if default is not None:
            return default
        return date.today().isoformat()[:7]
    s = str(val).strip()[:7]
    if len(s) != 7 or s[4] != "-":
        raise ValueError(f"Invalid {field_name}: '{s}'. Expected YYYY-MM.")
    try:
        date.fromisoformat(f"{s}-01")
    except ValueError:
        raise ValueError(f"Invalid {field_name}: '{s}'. Expected YYYY-MM.")
    return s


def parse_finite_float(val, field_name="Value", min_val=None, max_val=None, default=None, allow_none=False):
    if val is None or (isinstance(val, str) and val.strip() == ""):
        if allow_none:
            return None
        if default is not None:
            return float(default)
        raise ValueError(f"{field_name} is required.")
    if isinstance(val, bool):
        raise ValueError(f"Invalid numeric value for {field_name}.")
    try:
        num = float(val)
    except (TypeError, ValueError):
        raise ValueError(f"Invalid numeric value for {field_name}: '{val}'.")
    if not math.isfinite(num):
        raise ValueError(f"{field_name} must be a finite number.")
    if min_val is not None and num < min_val - 1e-9:
        raise ValueError(f"{field_name} must be >= {min_val}.")
    if max_val is not None and num > max_val + 1e-9:
        raise ValueError(f"{field_name} must be <= {max_val}.")
    return safe_round(num, 3)


def parse_int(val, field_name="ID", min_val=None, default=None, allow_none=False):
    if val is None or (isinstance(val, str) and val.strip() == ""):
        if allow_none:
            return None
        if default is not None:
            return int(default)
        raise ValueError(f"{field_name} is required.")
    if isinstance(val, bool):
        raise ValueError(f"Invalid integer value for {field_name}.")
    try:
        if isinstance(val, float) and (not math.isfinite(val) or not val.is_integer()):
            raise ValueError()
        num = int(val)
    except (TypeError, ValueError):
        raise ValueError(f"Invalid integer value for {field_name}: '{val}'.")
    if min_val is not None and num < min_val:
        raise ValueError(f"{field_name} must be >= {min_val}.")
    return num


def format_pack_info(pack_unit="", pack_qty_per=0, pack_count=0, loose_qty=0, unit="", fallback=""):
    pack_unit = str(pack_unit or "").strip()
    qty_per = float(pack_qty_per or 0)
    cnt = int(pack_count or 0)
    loose = float(loose_qty or 0)
    unit = str(unit or "").strip()
    if fallback and str(fallback).strip():
        return str(fallback).strip()
    parts = []
    if pack_unit and qty_per > 0:
        qty_str = str(int(qty_per)) if qty_per.is_integer() else f"{qty_per:g}"
        parts.append(f"1 {pack_unit} = {qty_str} {unit}".strip())
    if cnt > 0 and pack_unit:
        if loose > 0:
            lstr = str(int(loose)) if loose.is_integer() else f"{loose:g}"
            parts.append(f"{cnt} {pack_unit} + {lstr} {unit} loose".strip())
        else:
            parts.append(f"{cnt} {pack_unit}")
    elif loose > 0 and not parts:
        lstr = str(int(loose)) if loose.is_integer() else f"{loose:g}"
        parts.append(f"Loose: {lstr} {unit}".strip())
    return " | ".join(parts)


# ---------------- Security / Auth Helpers ----------------
def hash_pin(pin, salt_hex=None):
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", str(pin).encode("utf-8"), salt, 120000)
    return digest.hex(), salt.hex()


def verify_pin(pin, expected_hash, salt_hex):
    if not expected_hash or not salt_hex:
        return False
    digest, _ = hash_pin(pin, salt_hex)
    return hmac.compare_digest(digest, expected_hash)


def get_setting(conn, key, default=""):
    row = conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    return row["value"] if row else default


def is_pin_enabled(conn):
    return bool(get_setting(conn, "admin_pin_hash", "")) and bool(get_setting(conn, "admin_pin_salt", ""))


def get_conn():
    conn = sqlite3.connect(DB_PATH, timeout=15, isolation_level=None)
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


def _ensure_column(conn, table, column, definition):
    cols = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db():
    conn = get_conn()
    try:
        conn.executescript(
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
                default_workflow TEXT NOT NULL DEFAULT 'TD',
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
                workflow TEXT NOT NULL DEFAULT 'TD',
                lot_type TEXT NOT NULL DEFAULT 'TD',
                stage TEXT NOT NULL DEFAULT 'Inward',
                received_date TEXT NOT NULL,
                initial_qty REAL NOT NULL DEFAULT 0,
                available_qty REAL NOT NULL DEFAULT 0,
                pack_unit TEXT DEFAULT '',
                pack_qty_per REAL NOT NULL DEFAULT 0,
                pack_count INTEGER NOT NULL DEFAULT 0,
                loose_qty REAL NOT NULL DEFAULT 0,
                packing_info TEXT DEFAULT '',
                party_name TEXT DEFAULT '',
                bill_ref TEXT DEFAULT '',
                rack_location TEXT DEFAULT '',
                specs TEXT DEFAULT '',
                color_hex TEXT DEFAULT '#0f172a',
                color_name TEXT DEFAULT 'Navy',
                is_open INTEGER NOT NULL DEFAULT 0,
                qc_status TEXT NOT NULL DEFAULT 'QC_OK',
                is_void INTEGER NOT NULL DEFAULT 0,
                parent_lot_id INTEGER,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS movements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                movement_date TEXT NOT NULL,
                lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
                item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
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
                lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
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

            CREATE TABLE IF NOT EXISTS physical_counts (
                month TEXT NOT NULL,
                item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
                physical_qty REAL NOT NULL,
                notes TEXT DEFAULT '',
                updated_at TEXT NOT NULL,
                PRIMARY KEY (month, item_id)
            );

            CREATE TABLE IF NOT EXISTS lan_sessions (
                token TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                last_seen TEXT NOT NULL,
                ip TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS lot_pieces (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
                piece_no INTEGER NOT NULL,
                qty REAL NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'IN_STOCK',
                movement_id INTEGER,
                dispatched_date TEXT DEFAULT '',
                party_name TEXT DEFAULT '',
                doc_ref TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                UNIQUE(lot_id, piece_no)
            );

            CREATE TABLE IF NOT EXISTS challans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challan_no TEXT UNIQUE NOT NULL,
                challan_date TEXT NOT NULL,
                party_name TEXT NOT NULL,
                site_or_address TEXT DEFAULT '',
                vehicle_no TEXT DEFAULT '',
                driver_name TEXT DEFAULT '',
                lr_no TEXT DEFAULT '',
                invoice_ref TEXT DEFAULT '',
                remarks TEXT DEFAULT '',
                total_items INTEGER NOT NULL DEFAULT 0,
                total_packs INTEGER NOT NULL DEFAULT 0,
                total_gross_wt REAL NOT NULL DEFAULT 0,
                is_cancelled INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS challan_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challan_id INTEGER NOT NULL REFERENCES challans(id) ON DELETE CASCADE,
                lot_id INTEGER NOT NULL REFERENCES lots(id) ON DELETE RESTRICT,
                item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
                movement_id INTEGER,
                lot_number TEXT NOT NULL,
                sku TEXT NOT NULL,
                item_name TEXT NOT NULL,
                unit TEXT NOT NULL,
                pack_unit TEXT DEFAULT '',
                pack_qty_per REAL NOT NULL DEFAULT 0,
                piece_nos TEXT DEFAULT '',
                piece_count INTEGER NOT NULL DEFAULT 0,
                qty REAL NOT NULL DEFAULT 0,
                gross_weight REAL NOT NULL DEFAULT 0,
                remarks TEXT DEFAULT ''
            );
            """
        )

        # Safe column migrations for older DB files
        _ensure_column(conn, "lots", "pack_unit", "TEXT DEFAULT ''")
        _ensure_column(conn, "lots", "pack_qty_per", "REAL NOT NULL DEFAULT 0")
        _ensure_column(conn, "lots", "pack_count", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "lots", "loose_qty", "REAL NOT NULL DEFAULT 0")
        _ensure_column(conn, "lots", "is_void", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "challans", "is_cancelled", "INTEGER NOT NULL DEFAULT 0")

        defaults = {
            "company_name": DEFAULT_COMPANY_NAME,
            "tagline": "Stock • FIFO Lot • Workflow • Sticker ERP",
            "phone": "",
            "address": "",
            "seeded": "1",
        }
        conn.execute("BEGIN")
        for k, v in defaults.items():
            conn.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))
        conn.execute("COMMIT")
    finally:
        conn.close()


def next_lot_number(conn, workflow, lot_type="RM", dt_str=None):
    if dt_str:
        try:
            ym = str(dt_str)[:7].replace("-", "")[2:]
        except Exception:
            ym = datetime.now().strftime("%y%m")
    else:
        ym = datetime.now().strftime("%y%m")
    wf_up = str(workflow or "TD").strip().upper()
    lt_up = str(lot_type or "RM").strip().upper()
    prefix = f"{wf_up}-{ym}" if wf_up == lt_up else f"{wf_up}-{lt_up}-{ym}"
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
        ("TD-001", "Shade Net 75% Green", "TD", "TD", "Mtr", "Roll", 50, "5608", "3m x 50m HDPE", 500, "D-01"),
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
        ("RM-001", "FAB", "RM", "RM (Pipe) / TD", 600, "Pipe", 6, 100, 0, "Patel Steel Traders", "BILL-1042", "A-01", "2mm GI Pipe", "QC_OK", "Mtr"),
        ("RM-002", "MFG", "RM", "Machine Work", 100, "Bundle", 10, 10, 0, "Shree Plastics", "BILL-1045", "B-02", "6mm UV Clear", "QC_OK", "Sheet"),
        ("RM-003", "ASM", "RM", "RM / Parts", 250, "Bag", 25, 10, 0, "Apex Fasteners", "BILL-1049", "C-01", "SS 304", "QC_OK", "Kg"),
        ("TD-001", "TD", "TD", "Inward", 1250, "Roll", 50, 25, 0, "GreenTex Agro", "INV-881", "D-01", "75% UV Green", "QC_OK", "Mtr"),
        ("RM-004", "JOB", "RM", "Process - 1", 900, "Length", 30, 30, 0, "Khodiyar Metals", "CH-209", "A-03", "MS Structural", "PENDING", "Kg"),
        ("FG-001", "FAB", "FG", "FG", 18, "Nos", 1, 18, 0, "In-House Workshop", "PROD-001", "FG-01", "Painted & Checked", "QC_OK", "Nos"),
    ]
    for sku, wf, ltype, stage, qty, pu, pq, pc, lq, party, bill, rack, specs, qc, unit in sample_lots:
        lot_no = next_lot_number(conn, wf, ltype, today)
        pack_info = format_pack_info(pu, pq, pc, lq, unit)
        cur = conn.execute(
            """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date, initial_qty, available_qty,
               pack_unit, pack_qty_per, pack_count, loose_qty, packing_info, party_name, bill_ref, rack_location,
               specs, color_hex, color_name, is_open, qc_status, is_void, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?)""",
            (lot_no, item_ids[sku], wf, ltype, stage, today, qty, qty, pu, pq, pc, lq, pack_info, party, bill, rack, specs, color_hex, color_name, qc, "Sample starter lot", now),
        )
        lot_id = cur.lastrowid
        conn.execute(
            """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
               qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
               VALUES (?, ?, ?, ?, 'INWARD', 'Supplier / Opening', ?, ?, 0, 0, ?, ?, 'Initial sample inward', ?)""",
            (today, lot_id, item_ids[sku], wf, stage, qty, party, bill, now),
        )


def rows_to_dicts(rows):
    return [dict(r) for r in rows]


def public_settings(conn):
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    return {r["key"]: r["value"] for r in rows if r["key"] not in SECRET_SETTING_KEYS}


def _format_piece_ranges(nums):
    if not nums:
        return ""
    s = sorted({int(x) for x in nums})
    ranges = []
    start = prev = s[0]
    for n in s[1:]:
        if n == prev + 1:
            prev = n
        else:
            ranges.append(f"{start}-{prev}" if prev > start else str(start))
            start = prev = n
    ranges.append(f"{start}-{prev}" if prev > start else str(start))
    return ", ".join(ranges)


def _auto_create_lot_pieces(conn, lot_id, total_qty, pack_qty_per, pack_count, loose_qty):
    """Auto-create numbered /1, /2, ... pieces when packing math matches total_qty cleanly."""
    cnt = int(pack_count or 0)
    per = float(pack_qty_per or 0)
    loose = float(loose_qty or 0)
    if cnt <= 0 or cnt > 200 or per <= 0:
        return 0
    expected = safe_round(cnt * per + loose)
    if abs(expected - float(total_qty)) > 0.05:
        return 0
    created = 0
    for i in range(1, cnt + 1):
        conn.execute(
            "INSERT OR IGNORE INTO lot_pieces (lot_id, piece_no, qty, status) VALUES (?, ?, ?, 'IN_STOCK')",
            (lot_id, i, safe_round(per)),
        )
        created += 1
    if loose > 0:
        conn.execute(
            "INSERT OR IGNORE INTO lot_pieces (lot_id, piece_no, qty, status, notes) VALUES (?, ?, ?, 'IN_STOCK', 'Loose')",
            (lot_id, cnt + 1, safe_round(loose)),
        )
        created += 1
    return created


def _attach_piece_summaries(conn, lot_dicts):
    if not lot_dicts:
        return lot_dicts
    ids = [l["id"] for l in lot_dicts]
    placeholders = ",".join("?" for _ in ids)
    rows = conn.execute(
        f"SELECT lot_id, piece_no, qty, status FROM lot_pieces WHERE lot_id IN ({placeholders}) ORDER BY piece_no ASC",
        ids,
    ).fetchall()
    by_lot = {}
    for r in rows:
        by_lot.setdefault(r["lot_id"], []).append(r)
    for l in lot_dicts:
        ps = by_lot.get(l["id"], [])
        in_nos = [r["piece_no"] for r in ps if r["status"] == "IN_STOCK"]
        out_nos = [r["piece_no"] for r in ps if r["status"] != "IN_STOCK"]
        l["pieces_total"] = len(ps)
        l["pieces_in_stock"] = len(in_nos)
        l["pieces_dispatched"] = len(out_nos)
        l["in_stock_nos"] = in_nos
        l["dispatched_nos"] = out_nos
        l["in_stock_ranges"] = _format_piece_ranges(in_nos)
        l["dispatched_ranges"] = _format_piece_ranges(out_nos)
    return lot_dicts


def _sync_lot_pack_counts_from_pieces(conn, lot_id):
    lot = conn.execute("SELECT pack_qty_per, pack_unit, loose_qty FROM lots WHERE id=?", (lot_id,)).fetchone()
    if not lot:
        return
    rows = conn.execute(
        "SELECT qty, notes FROM lot_pieces WHERE lot_id=? AND status='IN_STOCK'",
        (lot_id,),
    ).fetchall()
    per = float(lot["pack_qty_per"] or 0)
    full_cnt = 0
    loose_sum = 0.0
    for r in rows:
        q = float(r["qty"] or 0)
        is_loose_note = "loose" in str(r["notes"] or "").lower()
        if per > 0 and abs(q - per) < 1e-3 and not is_loose_note:
            full_cnt += 1
        elif per <= 0:
            full_cnt += 1
        else:
            loose_sum += q
    conn.execute(
        "UPDATE lots SET pack_count=?, loose_qty=? WHERE id=?",
        (full_cnt, safe_round(loose_sum), lot_id),
    )


def _normalize_settings(raw):
    if isinstance(raw, list):
        out = {}
        for item in raw:
            if not isinstance(item, dict) or "key" not in item:
                raise ValueError("Invalid settings entry in backup.")
            k = str(item["key"])
            if k not in SECRET_SETTING_KEYS:
                out[k] = str(item.get("value", ""))
        return out
    if isinstance(raw, dict):
        return {str(k): str(v) for k, v in raw.items() if str(k) not in SECRET_SETTING_KEYS}
    raise ValueError("Backup 'settings' must be an object or array.")


def _normalize_counters(raw):
    if isinstance(raw, list):
        out = {}
        for item in raw:
            if not isinstance(item, dict) or "prefix" not in item:
                raise ValueError("Invalid counter entry in backup.")
            out[str(item["prefix"])] = parse_int(item.get("last_num", 0), "counter last_num", min_val=0)
        return out
    if isinstance(raw, dict):
        return {str(k): parse_int(v, f"counter '{k}'", min_val=0) for k, v in raw.items()}
    raise ValueError("Backup 'counters' must be an object or array.")


def _validate_backup_payload(body):
    if not isinstance(body, dict):
        raise ValueError("Backup file must be a JSON object.")
    for key in ("items", "lots", "movements", "process_logs"):
        if key not in body or not isinstance(body[key], list):
            raise ValueError(f"Backup missing valid '{key}' array.")
    settings = _normalize_settings(body.get("settings", {}))
    counters = _normalize_counters(body.get("counters", {}))
    physical_counts = body.get("physical_counts", [])
    if not isinstance(physical_counts, list):
        raise ValueError("Backup 'physical_counts' must be an array.")

    items = []
    item_ids = set()
    skus = set()
    for it in body["items"]:
        if not isinstance(it, dict):
            raise ValueError("Invalid item record in backup.")
        iid = parse_int(it.get("id"), "item.id", min_val=1)
        sku = str(it.get("sku", "")).strip().upper()
        name = str(it.get("name", "")).strip()
        if not sku or not name:
            raise ValueError(f"Item #{iid} missing SKU or name.")
        if iid in item_ids:
            raise ValueError(f"Duplicate item ID in backup: {iid}")
        if sku in skus:
            raise ValueError(f"Duplicate SKU in backup: {sku}")
        item_ids.add(iid)
        skus.add(sku)
        wf = str(it.get("default_workflow", "TD")).strip().upper()
        if wf not in WORKFLOWS:
            wf = "TD"
        items.append({
            "id": iid,
            "sku": sku,
            "name": name,
            "category": str(it.get("category", "RM")).strip().upper() or "RM",
            "default_workflow": wf,
            "unit": str(it.get("unit", "Nos")).strip() or "Nos",
            "alt_unit": str(it.get("alt_unit", "")).strip(),
            "alt_factor": parse_finite_float(it.get("alt_factor", 1), "item.alt_factor", min_val=0.001, default=1),
            "hsn_code": str(it.get("hsn_code", "")).strip(),
            "specs": str(it.get("specs", "")).strip(),
            "min_stock": parse_finite_float(it.get("min_stock", 0), "item.min_stock", min_val=0, default=0),
            "rack_default": str(it.get("rack_default", "")).strip(),
            "created_at": str(it.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        })

    lots = []
    lot_ids = set()
    lot_numbers = set()
    for l in body["lots"]:
        if not isinstance(l, dict):
            raise ValueError("Invalid lot record in backup.")
        lid = parse_int(l.get("id"), "lot.id", min_val=1)
        lno = str(l.get("lot_number", "")).strip().upper()
        liid = parse_int(l.get("item_id"), "lot.item_id", min_val=1)
        if not lno:
            raise ValueError(f"Lot #{lid} missing lot_number.")
        if lid in lot_ids:
            raise ValueError(f"Duplicate lot ID in backup: {lid}")
        if lno in lot_numbers:
            raise ValueError(f"Duplicate lot_number in backup: {lno}")
        if liid not in item_ids:
            raise ValueError(f"Lot {lno} references missing item_id {liid}.")
        lot_ids.add(lid)
        lot_numbers.add(lno)
        wf = str(l.get("workflow", "TD")).strip().upper()
        if wf not in WORKFLOWS:
            raise ValueError(f"Lot {lno} has invalid workflow '{wf}'.")
        lt = str(l.get("lot_type", "RM")).strip().upper()
        if lt not in VALID_LOT_TYPES:
            lt = "RM"
        recv = parse_iso_date(l.get("received_date"), f"lot {lno} received_date")
        mc_hex, mc_name, _ = month_color_for(recv)
        init_q = parse_finite_float(l.get("initial_qty", 0), f"lot {lno} initial_qty", min_val=0)
        avail_q = parse_finite_float(l.get("available_qty", 0), f"lot {lno} available_qty", min_val=0)
        qc = str(l.get("qc_status", "QC_OK")).strip().upper()
        if qc not in VALID_QC:
            qc = "QC_OK"
        parent_id = parse_int(l.get("parent_lot_id"), "lot.parent_lot_id", min_val=1, allow_none=True)
        lots.append({
            "id": lid,
            "lot_number": lno,
            "item_id": liid,
            "workflow": wf,
            "lot_type": lt,
            "stage": str(l.get("stage") or WORKFLOWS[wf]["stages"][0]).strip(),
            "received_date": recv,
            "initial_qty": init_q,
            "available_qty": avail_q,
            "pack_unit": str(l.get("pack_unit", "")).strip(),
            "pack_qty_per": parse_finite_float(l.get("pack_qty_per", 0), "lot.pack_qty_per", min_val=0, default=0),
            "pack_count": parse_int(l.get("pack_count", 0), "lot.pack_count", min_val=0, default=0),
            "loose_qty": parse_finite_float(l.get("loose_qty", 0), "lot.loose_qty", min_val=0, default=0),
            "packing_info": str(l.get("packing_info", "")).strip(),
            "party_name": str(l.get("party_name", "")).strip(),
            "bill_ref": str(l.get("bill_ref", "")).strip(),
            "rack_location": str(l.get("rack_location", "")).strip(),
            "specs": str(l.get("specs", "")).strip(),
            "color_hex": str(l.get("color_hex") or mc_hex),
            "color_name": str(l.get("color_name") or mc_name),
            "is_open": 1 if l.get("is_open") else 0,
            "qc_status": qc,
            "is_void": 1 if l.get("is_void") else 0,
            "parent_lot_id": parent_id,
            "notes": str(l.get("notes", "")).strip(),
            "created_at": str(l.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        })

    for l in lots:
        if l["parent_lot_id"] is not None and l["parent_lot_id"] not in lot_ids:
            raise ValueError(f"Lot {l['lot_number']} references missing parent_lot_id {l['parent_lot_id']}.")

    movements = []
    move_ids = set()
    for m in body["movements"]:
        if not isinstance(m, dict):
            raise ValueError("Invalid movement record in backup.")
        mid = parse_int(m.get("id"), "movement.id", min_val=1)
        mlid = parse_int(m.get("lot_id"), "movement.lot_id", min_val=1)
        miid = parse_int(m.get("item_id"), "movement.item_id", min_val=1)
        if mid in move_ids:
            raise ValueError(f"Duplicate movement ID in backup: {mid}")
        if mlid not in lot_ids:
            raise ValueError(f"Movement #{mid} references missing lot_id {mlid}.")
        if miid not in item_ids:
            raise ValueError(f"Movement #{mid} references missing item_id {miid}.")
        move_ids.add(mid)
        movements.append({
            "id": mid,
            "movement_date": parse_iso_date(m.get("movement_date"), f"movement #{mid} date"),
            "lot_id": mlid,
            "item_id": miid,
            "workflow": str(m.get("workflow", "TD")).strip().upper(),
            "direction": str(m.get("direction", "INWARD")).strip().upper(),
            "stage_from": str(m.get("stage_from", "")).strip(),
            "stage_to": str(m.get("stage_to", "")).strip(),
            "qty_in": parse_finite_float(m.get("qty_in", 0), "movement.qty_in", min_val=0, default=0),
            "qty_out": parse_finite_float(m.get("qty_out", 0), "movement.qty_out", min_val=0, default=0),
            "wastage_qty": parse_finite_float(m.get("wastage_qty", 0), "movement.wastage_qty", min_val=0, default=0),
            "party_or_operator": str(m.get("party_or_operator", "")).strip(),
            "doc_ref": str(m.get("doc_ref", "")).strip(),
            "vehicle_no": str(m.get("vehicle_no", "")).strip(),
            "remarks": str(m.get("remarks", "")).strip(),
            "created_at": str(m.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        })

    process_logs = []
    pl_ids = set()
    for p in body["process_logs"]:
        if not isinstance(p, dict):
            raise ValueError("Invalid process_log record in backup.")
        pid = parse_int(p.get("id"), "process_log.id", min_val=1)
        plid = parse_int(p.get("lot_id"), "process_log.lot_id", min_val=1)
        out_lid = parse_int(p.get("output_lot_id"), "process_log.output_lot_id", min_val=1, allow_none=True)
        if pid in pl_ids:
            raise ValueError(f"Duplicate process_log ID in backup: {pid}")
        if plid not in lot_ids:
            raise ValueError(f"process_log #{pid} references missing lot_id {plid}.")
        if out_lid is not None and out_lid not in lot_ids:
            raise ValueError(f"process_log #{pid} references missing output_lot_id {out_lid}.")
        pl_ids.add(pid)
        process_logs.append({
            "id": pid,
            "log_date": parse_iso_date(p.get("log_date"), f"process_log #{pid} date"),
            "workflow": str(p.get("workflow", "MFG")).strip().upper(),
            "lot_id": plid,
            "from_stage": str(p.get("from_stage", "")).strip(),
            "to_stage": str(p.get("to_stage", "")).strip(),
            "input_qty": parse_finite_float(p.get("input_qty", 0), "process_log.input_qty", min_val=0, default=0),
            "output_qty": parse_finite_float(p.get("output_qty", 0), "process_log.output_qty", min_val=0, default=0),
            "wastage_qty": parse_finite_float(p.get("wastage_qty", 0), "process_log.wastage_qty", min_val=0, default=0),
            "operator_or_party": str(p.get("operator_or_party", "")).strip(),
            "doc_ref": str(p.get("doc_ref", "")).strip(),
            "output_lot_id": out_lid,
            "remarks": str(p.get("remarks", "")).strip(),
            "created_at": str(p.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        })

    pcounts = []
    seen_pc = set()
    for pc in physical_counts:
        if not isinstance(pc, dict):
            raise ValueError("Invalid physical_count entry in backup.")
        month = parse_iso_month(pc.get("month"), "physical_count.month")
        piid = parse_int(pc.get("item_id"), "physical_count.item_id", min_val=1)
        if piid not in item_ids:
            raise ValueError(f"physical_count for {month} references missing item_id {piid}.")
        if (month, piid) in seen_pc:
            raise ValueError(f"Duplicate physical_count for {month}, item {piid}.")
        seen_pc.add((month, piid))
        pcounts.append({
            "month": month,
            "item_id": piid,
            "physical_qty": parse_finite_float(pc.get("physical_qty", 0), "physical_count.physical_qty", min_val=0),
            "notes": str(pc.get("notes", "")).strip(),
            "updated_at": str(pc.get("updated_at") or datetime.now().isoformat(timespec="seconds")),
        })

    return settings, items, lots, movements, process_logs, counters, pcounts, _validate_lot_pieces(body.get("lot_pieces", []), lot_ids)


def _next_challan_no(conn, dt_str=None):
    try:
        ym = str(dt_str)[:7].replace("-", "")[2:] if dt_str else datetime.now().strftime("%y%m")
    except Exception:
        ym = datetime.now().strftime("%y%m")
    prefix = f"DC-{ym}"
    row = conn.execute("SELECT last_num FROM counters WHERE prefix=?", (prefix,)).fetchone()
    num = (row["last_num"] + 1) if row else 1
    conn.execute(
        "INSERT INTO counters (prefix, last_num) VALUES (?, ?) ON CONFLICT(prefix) DO UPDATE SET last_num=excluded.last_num",
        (prefix, num),
    )
    return f"{prefix}-{num:03d}"


def _validate_challans(raw_challans, raw_items, lot_ids, item_ids):
    if raw_challans is None:
        raw_challans = []
    if raw_items is None:
        raw_items = []
    if not isinstance(raw_challans, list) or not isinstance(raw_items, list):
        raise ValueError("Backup 'challans'/'challan_items' must be arrays.")
    ch_out, ci_out = [], []
    ch_ids, ch_nos = set(), set()
    for c in raw_challans:
        if not isinstance(c, dict):
            raise ValueError("Invalid challan record in backup.")
        cid = parse_int(c.get("id"), "challan.id", min_val=1)
        cno = str(c.get("challan_no", "")).strip().upper()
        if not cno:
            raise ValueError(f"Challan #{cid} missing challan_no.")
        if cid in ch_ids or cno in ch_nos:
            raise ValueError(f"Duplicate challan in backup: {cno}")
        ch_ids.add(cid); ch_nos.add(cno)
        ch_out.append({
            "id": cid, "challan_no": cno,
            "challan_date": parse_iso_date(c.get("challan_date"), f"challan {cno} date"),
            "party_name": str(c.get("party_name", "")).strip(),
            "site_or_address": str(c.get("site_or_address", "")).strip(),
            "vehicle_no": str(c.get("vehicle_no", "")).strip(),
            "driver_name": str(c.get("driver_name", "")).strip(),
            "lr_no": str(c.get("lr_no", "")).strip(),
            "invoice_ref": str(c.get("invoice_ref", "")).strip(),
            "remarks": str(c.get("remarks", "")).strip(),
            "total_items": parse_int(c.get("total_items", 0), "challan.total_items", min_val=0, default=0),
            "total_packs": parse_int(c.get("total_packs", 0), "challan.total_packs", min_val=0, default=0),
            "total_gross_wt": parse_finite_float(c.get("total_gross_wt", 0), "challan.total_gross_wt", min_val=0, default=0),
            "is_cancelled": 1 if c.get("is_cancelled") else 0,
            "created_at": str(c.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        })
    ci_ids = set()
    for ci in raw_items:
        if not isinstance(ci, dict):
            raise ValueError("Invalid challan_item record in backup.")
        ciid = parse_int(ci.get("id"), "challan_item.id", min_val=1)
        cid = parse_int(ci.get("challan_id"), "challan_item.challan_id", min_val=1)
        lid = parse_int(ci.get("lot_id"), "challan_item.lot_id", min_val=1)
        iid = parse_int(ci.get("item_id"), "challan_item.item_id", min_val=1)
        if ciid in ci_ids or cid not in ch_ids or lid not in lot_ids or iid not in item_ids:
            raise ValueError(f"Invalid challan_item #{ciid} reference in backup.")
        ci_ids.add(ciid)
        ci_out.append({
            "id": ciid, "challan_id": cid, "lot_id": lid, "item_id": iid,
            "movement_id": parse_int(ci.get("movement_id"), "challan_item.movement_id", min_val=1, allow_none=True),
            "lot_number": str(ci.get("lot_number", "")).strip(),
            "sku": str(ci.get("sku", "")).strip(),
            "item_name": str(ci.get("item_name", "")).strip(),
            "unit": str(ci.get("unit", "")).strip(),
            "pack_unit": str(ci.get("pack_unit", "")).strip(),
            "pack_qty_per": parse_finite_float(ci.get("pack_qty_per", 0), "challan_item.pack_qty_per", min_val=0, default=0),
            "piece_nos": str(ci.get("piece_nos", "")).strip(),
            "piece_count": parse_int(ci.get("piece_count", 0), "challan_item.piece_count", min_val=0, default=0),
            "qty": parse_finite_float(ci.get("qty", 0), "challan_item.qty", min_val=0, default=0),
            "gross_weight": parse_finite_float(ci.get("gross_weight", 0), "challan_item.gross_weight", min_val=0, default=0),
            "remarks": str(ci.get("remarks", "")).strip(),
        })
    return ch_out, ci_out


def _validate_lot_pieces(raw_pieces, lot_ids):
    if raw_pieces is None:
        return []
    if not isinstance(raw_pieces, list):
        raise ValueError("Backup 'lot_pieces' must be an array.")
    out = []
    seen = set()
    for lp in raw_pieces:
        if not isinstance(lp, dict):
            raise ValueError("Invalid lot_piece entry in backup.")
        lid = parse_int(lp.get("lot_id"), "lot_piece.lot_id", min_val=1)
        pno = parse_int(lp.get("piece_no"), "lot_piece.piece_no", min_val=1)
        if lid not in lot_ids:
            raise ValueError(f"lot_piece references missing lot_id {lid}.")
        if (lid, pno) in seen:
            raise ValueError(f"Duplicate lot_piece for lot {lid} #{pno}.")
        seen.add((lid, pno))
        st = str(lp.get("status", "IN_STOCK")).strip().upper()
        if st not in ("IN_STOCK", "DISPATCHED"):
            st = "IN_STOCK"
        out.append({
            "lot_id": lid,
            "piece_no": pno,
            "qty": parse_finite_float(lp.get("qty", 0), "lot_piece.qty", min_val=0, default=0),
            "status": st,
            "movement_id": parse_int(lp.get("movement_id"), "lot_piece.movement_id", min_val=1, allow_none=True),
            "dispatched_date": str(lp.get("dispatched_date") or "").strip(),
            "party_name": str(lp.get("party_name") or "").strip(),
            "doc_ref": str(lp.get("doc_ref") or "").strip(),
            "notes": str(lp.get("notes") or "").strip(),
        })
    return out


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    def log_message(self, format, *args):
        pass

    def _is_localhost(self):
        ip = self.client_address[0] if self.client_address else ""
        return ip in ("127.0.0.1", "::1", "localhost")

    def _get_session_token(self):
        hdr = (self.headers.get("X-Auth-Token") or "").strip()
        if hdr:
            return hdr
        raw_cookie = self.headers.get("Cookie") or ""
        if raw_cookie:
            cookie = SimpleCookie()
            try:
                cookie.load(raw_cookie)
                m = cookie.get("ug_session")
                if m:
                    return m.value
            except Exception:
                pass
        return ""

    def _is_authenticated(self, conn):
        if not is_pin_enabled(conn):
            return True
        tok = self._get_session_token()
        if not tok:
            return False
        row = conn.execute("SELECT token FROM lan_sessions WHERE token=?", (tok,)).fetchone()
        if not row:
            return False
        conn.execute("UPDATE lan_sessions SET last_seen=? WHERE token=?", (datetime.now().isoformat(timespec="seconds"), tok))
        return True

    def _require_auth(self, conn, destructive=False):
        if is_pin_enabled(conn):
            if not self._is_authenticated(conn):
                raise PermissionError("LAN PIN login required. Open Settings → Unlock.")
            return
        if destructive and not self._is_localhost():
            if (self.headers.get("X-Confirm-Destructive") or "").upper() != "YES":
                raise PermissionError("Destructive action from Wi-Fi device requires LAN PIN setup or confirmation.")

    def _send_security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "same-origin")

    def _send_json(self, data, status=200, extra_headers=None):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_security_headers()
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_error(self, message, status=400):
        self._send_json({"error": str(message)}, status=status)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length < 0 or length > 25 * 1024 * 1024:
            raise ValueError("Payload size exceeds allowed limit.")
        if length == 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        if not raw.strip():
            return {}
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object.")
        return data

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path.startswith("/api/"):
            try:
                return self.handle_api_get(path, qs)
            except PermissionError as exc:
                return self._send_error(str(exc), 401)
            except ValueError as exc:
                return self._send_error(str(exc), 400)
            except Exception as exc:
                traceback.print_exc()
                return self._send_error(str(exc), 500)

        rel = path.lstrip("/") or "index.html"
        full = os.path.normpath(os.path.join(PUBLIC_DIR, rel))
        try:
            in_pub = os.path.commonpath([PUBLIC_DIR, full]) == PUBLIC_DIR
        except ValueError:
            in_pub = False
        if not in_pub or not os.path.isfile(full):
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send_error("Not found", 404)
        try:
            body = self._read_json()
            return self.handle_api_post(parsed.path, body)
        except PermissionError as exc:
            return self._send_error(str(exc), 401)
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
        except PermissionError as exc:
            return self._send_error(str(exc), 401)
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
        except PermissionError as exc:
            return self._send_error(str(exc), 401)
        except ValueError as exc:
            return self._send_error(str(exc), 400)
        except Exception as exc:
            traceback.print_exc()
            return self._send_error(str(exc), 500)

    # ---------------- GET ----------------
    def handle_api_get(self, path, qs):
        conn = get_conn()
        try:
            if path == "/api/auth/status":
                pin_on = is_pin_enabled(conn)
                return self._send_json({
                    "pin_enabled": pin_on,
                    "authenticated": self._is_authenticated(conn),
                    "is_local": self._is_localhost(),
                })

            if path == "/api/meta":
                settings = public_settings(conn)
                pin_on = is_pin_enabled(conn)
                return self._send_json({
                    "workflows": WORKFLOWS,
                    "month_colors": {str(k): {"hex": v[0], "name": v[1], "text": v[2]} for k, v in MONTH_COLORS.items()},
                    "settings": settings,
                    "lan_ips": get_lan_ips(),
                    "port": self.server.server_port,
                    "today": date.today().isoformat(),
                    "mode": "server",
                    "pin_enabled": pin_on,
                    "authenticated": self._is_authenticated(conn),
                    "is_local": self._is_localhost(),
                    "schema_version": SCHEMA_VERSION,
                })

            # Protect all sensitive data GET endpoints when LAN PIN is enabled
            if is_pin_enabled(conn) and not self._is_authenticated(conn):
                raise PermissionError("LAN PIN login required. Open Settings → Unlock.")

            if path == "/api/dashboard":
                items_count = conn.execute("SELECT COUNT(*) as c FROM items").fetchone()["c"]
                active_lots = conn.execute("SELECT COUNT(*) as c FROM lots WHERE available_qty > 0 AND is_void = 0").fetchone()["c"]
                open_lots = conn.execute("SELECT COUNT(*) as c FROM lots WHERE available_qty > 0 AND is_void = 0 AND is_open = 1").fetchone()["c"]
                pending_qc = conn.execute("SELECT COUNT(*) as c FROM lots WHERE available_qty > 0 AND is_void = 0 AND qc_status = 'PENDING'").fetchone()["c"]
                today_m = date.today().isoformat()[:7]
                m_in = conn.execute("SELECT COALESCE(SUM(qty_in),0) as s FROM movements WHERE substr(movement_date,1,7)=?", (today_m,)).fetchone()["s"]
                m_out = conn.execute("SELECT COALESCE(SUM(qty_out),0) as s FROM movements WHERE substr(movement_date,1,7)=?", (today_m,)).fetchone()["s"]

                low_stock_rows = conn.execute(
                    """SELECT i.id, i.sku, i.name, i.unit, i.min_stock, i.default_workflow,
                              COALESCE(SUM(CASE WHEN l.is_void = 0 THEN l.available_qty ELSE 0 END), 0) as total_stock
                       FROM items i LEFT JOIN lots l ON l.item_id = i.id
                       GROUP BY i.id
                       HAVING i.min_stock > 0 AND total_stock <= i.min_stock
                       ORDER BY total_stock ASC"""
                ).fetchall()

                wf_summary = {}
                for code, meta in WORKFLOWS.items():
                    stage_rows = conn.execute(
                        """SELECT stage, COUNT(*) as lot_count, COALESCE(SUM(available_qty),0) as qty
                           FROM lots WHERE workflow=? AND available_qty > 0 AND is_void = 0 GROUP BY stage""",
                        (code,),
                    ).fetchall()
                    stage_map = {r["stage"]: {"lots": r["lot_count"], "qty": safe_round(r["qty"])} for r in stage_rows}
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
                    "month_inward": safe_round(m_in),
                    "month_outward": safe_round(m_out),
                    "low_stock": rows_to_dicts(low_stock_rows),
                    "workflow_summary": wf_summary,
                    "recent_movements": rows_to_dicts(recent_moves),
                })

            if path == "/api/items":
                rows = conn.execute(
                    """SELECT i.*,
                              COALESCE(SUM(CASE WHEN l.available_qty > 0 AND l.is_void = 0 THEN l.available_qty ELSE 0 END), 0) as total_stock,
                              COUNT(CASE WHEN l.available_qty > 0 AND l.is_void = 0 THEN 1 END) as active_lots,
                              COUNT(l.id) as total_lots
                       FROM items i
                       LEFT JOIN lots l ON l.item_id = i.id
                       GROUP BY i.id
                       ORDER BY i.sku ASC"""
                ).fetchall()
                return self._send_json(rows_to_dicts(rows))

            if path == "/api/lots":
                wf = (qs.get("workflow") or [""])[0].strip().upper()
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
                    params.append(parse_int(item_id, "item_id", min_val=1))
                if only_avail:
                    sql += " AND l.available_qty > 0 AND l.is_void = 0"
                sql += " ORDER BY l.received_date ASC, l.id ASC"
                rows = rows_to_dicts(conn.execute(sql, params).fetchall())
                return self._send_json(_attach_piece_summaries(conn, rows))

            if path.startswith("/api/lots/") and path.endswith("/pieces"):
                parts = path.strip("/").split("/")
                lot_id = parse_int(parts[2], "Lot ID", min_val=1)
                lot = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (lot_id,),
                ).fetchone()
                if not lot:
                    return self._send_error("Lot not found", 404)
                pieces = rows_to_dicts(conn.execute(
                    "SELECT * FROM lot_pieces WHERE lot_id=? ORDER BY piece_no ASC", (lot_id,)
                ).fetchall())
                return self._send_json({"lot": dict(lot), "pieces": pieces})

            if path == "/api/movements":
                item_id = (qs.get("item_id") or [""])[0].strip()
                lot_id = (qs.get("lot_id") or [""])[0].strip()
                wf = (qs.get("workflow") or [""])[0].strip().upper()
                direction = (qs.get("direction") or [""])[0].strip().upper()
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
                    params.append(parse_int(item_id, "item_id", min_val=1))
                if lot_id:
                    sql += " AND m.lot_id = ?"
                    params.append(parse_int(lot_id, "lot_id", min_val=1))
                if wf:
                    sql += " AND m.workflow = ?"
                    params.append(wf)
                if direction:
                    sql += " AND m.direction = ?"
                    params.append(direction)
                sql += " ORDER BY m.movement_date ASC, m.id ASC"
                rows = rows_to_dicts(conn.execute(sql, params).fetchall())
                lot_bal = {}
                for r in rows:
                    b = lot_bal.get(r["lot_id"], 0.0) + float(r["qty_in"] or 0) - float(r["qty_out"] or 0)
                    lot_bal[r["lot_id"]] = safe_round(b)
                    r["running_balance"] = lot_bal[r["lot_id"]]
                if order == "desc":
                    rows.reverse()
                return self._send_json(rows)

            if path == "/api/process-logs":
                wf = (qs.get("workflow") or [""])[0].strip().upper()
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
                month = parse_iso_month((qs.get("month") or [date.today().isoformat()[:7]])[0], "month")
                items = rows_to_dicts(conn.execute("SELECT * FROM items ORDER BY sku ASC").fetchall())
                moves = conn.execute(
                    "SELECT item_id, substr(movement_date,1,7) as ym, qty_in, qty_out FROM movements"
                ).fetchall()
                pc_rows = conn.execute(
                    "SELECT item_id, physical_qty, notes, updated_at FROM physical_counts WHERE month=?",
                    (month,),
                ).fetchall()
                pc_map = {r["item_id"]: dict(r) for r in pc_rows}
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
                    opening = safe_round(a["opening"])
                    inward = safe_round(a["inward"])
                    outward = safe_round(a["outward"])
                    closing = safe_round(opening + inward - outward)
                    pc = pc_map.get(it["id"])
                    result.append({
                        "item_id": it["id"],
                        "sku": it["sku"],
                        "name": it["name"],
                        "category": it["category"],
                        "workflow": it["default_workflow"],
                        "unit": it["unit"],
                        "alt_unit": it["alt_unit"],
                        "alt_factor": it["alt_factor"],
                        "rack": it["rack_default"],
                        "opening": opening,
                        "inward": inward,
                        "outward": outward,
                        "closing": closing,
                        "physical_qty": pc["physical_qty"] if pc else None,
                        "physical_notes": pc["notes"] if pc else "",
                        "physical_updated_at": pc["updated_at"] if pc else "",
                    })
                return self._send_json({"month": month, "rows": result})

            if path == "/api/challans":
                dt_from = (qs.get("from") or [""])[0].strip()
                dt_to = (qs.get("to") or [""])[0].strip()
                q = (qs.get("q") or [""])[0].strip().lower()
                sql = "SELECT * FROM challans WHERE 1=1"
                params = []
                if dt_from:
                    sql += " AND challan_date >= ?"
                    params.append(parse_iso_date(dt_from, "from date"))
                if dt_to:
                    sql += " AND challan_date <= ?"
                    params.append(parse_iso_date(dt_to, "to date"))
                sql += " ORDER BY challan_date DESC, id DESC"
                ch_rows = rows_to_dicts(conn.execute(sql, params).fetchall())
                if ch_rows:
                    ids = [c["id"] for c in ch_rows]
                    ph = ",".join("?" for _ in ids)
                    it_rows = rows_to_dicts(conn.execute(
                        f"SELECT * FROM challan_items WHERE challan_id IN ({ph}) ORDER BY id ASC", ids
                    ).fetchall())
                    by_ch = {}
                    for ir in it_rows:
                        by_ch.setdefault(ir["challan_id"], []).append(ir)
                    for c in ch_rows:
                        c["items"] = by_ch.get(c["id"], [])
                if q:
                    ch_rows = [
                        c for c in ch_rows
                        if q in (c["challan_no"] + " " + c["party_name"] + " " + c["vehicle_no"] + " " + c["lr_no"] + " " + c["invoice_ref"] + " " + " ".join(i["item_name"] + " " + i["lot_number"] + " " + i["sku"] for i in c.get("items", []))).lower()
                    ]
                return self._send_json(ch_rows)

            if path.startswith("/api/challans/"):
                cid = parse_int(path.strip("/").split("/")[2], "Challan ID", min_val=1)
                ch = conn.execute("SELECT * FROM challans WHERE id=?", (cid,)).fetchone()
                if not ch:
                    return self._send_error("Challan not found", 404)
                res = dict(ch)
                res["items"] = rows_to_dicts(conn.execute("SELECT * FROM challan_items WHERE challan_id=? ORDER BY id ASC", (cid,)).fetchall())
                return self._send_json(res)

            if path == "/api/backup":
                if is_pin_enabled(conn) and not self._is_authenticated(conn):
                    return self._send_error("LAN PIN login required to download backup.", 401)
                counters = {r["prefix"]: r["last_num"] for r in conn.execute("SELECT * FROM counters").fetchall()}
                data = {
                    "schema_version": SCHEMA_VERSION,
                    "exported_at": datetime.now().isoformat(timespec="seconds"),
                    "settings": public_settings(conn),
                    "items": rows_to_dicts(conn.execute("SELECT * FROM items ORDER BY id ASC").fetchall()),
                    "lots": rows_to_dicts(conn.execute("SELECT * FROM lots ORDER BY id ASC").fetchall()),
                    "movements": rows_to_dicts(conn.execute("SELECT * FROM movements ORDER BY id ASC").fetchall()),
                    "process_logs": rows_to_dicts(conn.execute("SELECT * FROM process_logs ORDER BY id ASC").fetchall()),
                    "physical_counts": rows_to_dicts(conn.execute("SELECT * FROM physical_counts ORDER BY month ASC, item_id ASC").fetchall()),
                    "lot_pieces": rows_to_dicts(conn.execute("SELECT * FROM lot_pieces ORDER BY lot_id ASC, piece_no ASC").fetchall()),
                    "challans": rows_to_dicts(conn.execute("SELECT * FROM challans ORDER BY id ASC").fetchall()),
                    "challan_items": rows_to_dicts(conn.execute("SELECT * FROM challan_items ORDER BY id ASC").fetchall()),
                    "counters": counters,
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
            # --- Auth endpoints ---
            if path == "/api/auth/login":
                ip = self.client_address[0] if self.client_address else "unknown"
                rec = _FAILED_LOGINS.get(ip)
                if rec and rec["count"] >= MAX_LOGIN_ATTEMPTS and (time.time() - rec["ts"]) < LOGIN_LOCK_SECONDS:
                    wait = int(LOGIN_LOCK_SECONDS - (time.time() - rec["ts"]))
                    return self._send_error(f"Too many wrong PIN attempts. Wait {wait}s.", 429)
                pin = str(body.get("pin", "")).strip()
                if not is_pin_enabled(conn):
                    return self._send_json({"ok": True, "pin_enabled": False})
                if not verify_pin(pin, get_setting(conn, "admin_pin_hash"), get_setting(conn, "admin_pin_salt")):
                    if not rec or (time.time() - rec["ts"]) >= LOGIN_LOCK_SECONDS:
                        _FAILED_LOGINS[ip] = {"count": 1, "ts": time.time()}
                    else:
                        rec["count"] += 1
                        rec["ts"] = time.time()
                    return self._send_error("Wrong PIN.", 401)
                _FAILED_LOGINS.pop(ip, None)
                tok = secrets.token_hex(32)
                conn.execute("BEGIN")
                conn.execute("INSERT INTO lan_sessions (token, created_at, last_seen, ip) VALUES (?, ?, ?, ?)", (tok, now, now, ip))
                conn.execute("COMMIT")
                cookie_hdr = ("Set-Cookie", f"ug_session={tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800")
                return self._send_json({"ok": True, "token": tok}, extra_headers=[cookie_hdr])

            if path == "/api/auth/logout":
                tok = self._get_session_token()
                if tok:
                    conn.execute("BEGIN")
                    conn.execute("DELETE FROM lan_sessions WHERE token=?", (tok,))
                    conn.execute("COMMIT")
                cookie_hdr = ("Set-Cookie", "ug_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0")
                return self._send_json({"ok": True}, extra_headers=[cookie_hdr])

            if path == "/api/auth/set-pin":
                if is_pin_enabled(conn) and not self._is_authenticated(conn):
                    raise PermissionError("Unlock with current PIN first.")
                if not is_pin_enabled(conn) and not self._is_localhost():
                    raise PermissionError("Initial LAN PIN must be set from the host PC.")
                new_pin = str(body.get("pin", "")).strip()
                conn.execute("BEGIN")
                if new_pin == "":
                    conn.execute("DELETE FROM settings WHERE key IN ('admin_pin_hash', 'admin_pin_salt')")
                    conn.execute("DELETE FROM lan_sessions")
                    conn.execute("COMMIT")
                    return self._send_json({"ok": True, "pin_enabled": False})
                if len(new_pin) < 4:
                    conn.execute("ROLLBACK")
                    raise ValueError("PIN/Password must be at least 4 characters.")
                h, s = hash_pin(new_pin)
                conn.execute("INSERT INTO settings (key, value) VALUES ('admin_pin_hash', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (h,))
                conn.execute("INSERT INTO settings (key, value) VALUES ('admin_pin_salt', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (s,))
                conn.execute("DELETE FROM lan_sessions")
                tok = secrets.token_hex(32)
                ip = self.client_address[0] if self.client_address else ""
                conn.execute("INSERT INTO lan_sessions (token, created_at, last_seen, ip) VALUES (?, ?, ?, ?)", (tok, now, now, ip))
                conn.execute("COMMIT")
                cookie_hdr = ("Set-Cookie", f"ug_session={tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800")
                return self._send_json({"ok": True, "pin_enabled": True, "token": tok}, extra_headers=[cookie_hdr])

            # All remaining POST endpoints require auth if PIN is enabled
            destructive = path in ("/api/reset-all", "/api/restore", "/api/load-demo")
            self._require_auth(conn, destructive=destructive)

            if path == "/api/items":
                sku = str(body.get("sku", "")).strip().upper()
                name = str(body.get("name", "")).strip()
                if not sku or not name:
                    raise ValueError("SKU and Item Name are required.")
                wf = str(body.get("default_workflow", "TD")).strip().upper()
                if wf not in WORKFLOWS:
                    raise ValueError(f"Invalid workflow '{wf}'.")
                cat = str(body.get("category", "TD")).strip().upper() or "TD"
                alt_factor = parse_finite_float(body.get("alt_factor"), "Alt Factor", min_val=0.001, default=1)
                min_stock = parse_finite_float(body.get("min_stock"), "Min Stock", min_val=0, default=0)
                conn.execute("BEGIN")
                cur = conn.execute(
                    """INSERT INTO items (sku, name, category, default_workflow, unit, alt_unit, alt_factor,
                       hsn_code, specs, min_stock, rack_default, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        sku, name, cat, wf,
                        str(body.get("unit", "Nos")).strip() or "Nos",
                        str(body.get("alt_unit", "")).strip(),
                        alt_factor,
                        str(body.get("hsn_code", "")).strip(),
                        str(body.get("specs", "")).strip(),
                        min_stock,
                        str(body.get("rack_default", "")).strip(),
                        now,
                    ),
                )
                conn.execute("COMMIT")
                row = conn.execute("SELECT * FROM items WHERE id=?", (cur.lastrowid,)).fetchone()
                return self._send_json(dict(row), 201)

            if path == "/api/inward":
                item_id = parse_int(body.get("item_id"), "Stock Item", min_val=1)
                item = conn.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()
                if not item:
                    raise ValueError("Please select a valid Stock Item.")
                qty = parse_finite_float(body.get("qty"), "Inward Quantity", min_val=0.001)
                wf = str(body.get("workflow", item["default_workflow"])).strip().upper()
                if wf not in WORKFLOWS:
                    raise ValueError(f"Invalid workflow '{wf}'.")
                lot_type = str(body.get("lot_type", item["category"] or "RM")).strip().upper()
                if lot_type not in VALID_LOT_TYPES:
                    lot_type = "RM"
                default_stage = WORKFLOWS[wf]["stages"][0]
                stage = str(body.get("stage") or default_stage).strip()
                recv_date = parse_iso_date(body.get("received_date"), "Received Date", default=date.today().isoformat())
                qc = str(body.get("qc_status", "QC_OK")).strip().upper()
                if qc not in ("QC_OK", "PENDING", "HOLD"):
                    qc = "QC_OK"
                pack_unit = str(body.get("pack_unit") or item["alt_unit"] or "").strip()
                pack_qty_per = parse_finite_float(body.get("pack_qty_per"), "Qty per Pack", min_val=0, default=0)
                pack_count = parse_int(body.get("pack_count"), "Pack Count", min_val=0, default=0)
                loose_qty = parse_finite_float(body.get("loose_qty"), "Loose Qty", min_val=0, default=0)
                pack_info = format_pack_info(pack_unit, pack_qty_per, pack_count, loose_qty, item["unit"], body.get("packing_info", ""))

                conn.execute("BEGIN IMMEDIATE")
                lot_no = str(body.get("lot_number") or "").strip().upper()
                if not lot_no:
                    lot_no = next_lot_number(conn, wf, lot_type, recv_date)
                color_hex, color_name, _ = month_color_for(recv_date)
                cur = conn.execute(
                    """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                       initial_qty, available_qty, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
                       party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, is_void, notes, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)""",
                    (
                        lot_no, item_id, wf, lot_type, stage, recv_date, qty, qty,
                        pack_unit, pack_qty_per, pack_count, loose_qty, pack_info,
                        str(body.get("party_name", "")).strip(),
                        str(body.get("bill_ref", "")).strip(),
                        str(body.get("rack_location") or item["rack_default"] or "").strip(),
                        str(body.get("specs") or item["specs"] or "").strip(),
                        color_hex, color_name,
                        1 if body.get("is_open") else 0,
                        qc,
                        str(body.get("notes", "")).strip(),
                        now,
                    ),
                )
                lot_id = cur.lastrowid
                _auto_create_lot_pieces(conn, lot_id, qty, pack_qty_per, pack_count, loose_qty)
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                       VALUES (?, ?, ?, ?, 'INWARD', 'Supplier / Opening', ?, ?, 0, 0, ?, ?, ?, ?, ?)""",
                    (
                        recv_date, lot_id, item_id, wf, stage, qty,
                        str(body.get("party_name", "")).strip(),
                        str(body.get("bill_ref", "")).strip(),
                        str(body.get("vehicle_no", "")).strip(),
                        str(body.get("notes", "")).strip(),
                        now,
                    ),
                )
                conn.execute("COMMIT")
                lot = conn.execute(
                    """SELECT l.*, i.sku, i.name as item_name, i.unit, i.alt_unit, i.alt_factor
                       FROM lots l JOIN items i ON i.id = l.item_id WHERE l.id=?""",
                    (lot_id,),
                ).fetchone()
                return self._send_json(dict(lot), 201)

            if path == "/api/outward":
                lot_id = parse_int(body.get("lot_id"), "Lot", min_val=1)
                raw_piece_nos = body.get("piece_nos")
                piece_nos = []
                if isinstance(raw_piece_nos, list) and raw_piece_nos:
                    piece_nos = sorted({parse_int(p, "piece_no", min_val=1) for p in raw_piece_nos})
                qty_raw = body.get("qty")
                qty = parse_finite_float(qty_raw, "Outward Quantity", min_val=0.001, allow_none=bool(piece_nos))
                move_date = parse_iso_date(body.get("movement_date"), "Movement Date", default=date.today().isoformat())
                direction = str(body.get("direction") or "OUTWARD").strip().upper()
                if direction not in VALID_DIRECTIONS:
                    direction = "OUTWARD"
                fifo_override = bool(body.get("fifo_override"))
                override_reason = str(body.get("override_reason") or "").strip()
                remarks = str(body.get("remarks", "")).strip()
                party_name = str(body.get("party_name", "")).strip()
                doc_ref = str(body.get("doc_ref", "")).strip()

                conn.execute("BEGIN IMMEDIATE")
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot or lot["is_void"]:
                    conn.execute("ROLLBACK")
                    raise ValueError("Selected lot not found or has been voided.")

                selected_pieces = []
                if piece_nos:
                    placeholders = ",".join("?" for _ in piece_nos)
                    found = conn.execute(
                        f"SELECT * FROM lot_pieces WHERE lot_id=? AND piece_no IN ({placeholders}) ORDER BY piece_no ASC",
                        [lot_id, *piece_nos],
                    ).fetchall()
                    if len(found) != len(piece_nos):
                        conn.execute("ROLLBACK")
                        raise ValueError("One or more selected piece numbers do not exist in this lot.")
                    already_out = [r["piece_no"] for r in found if r["status"] != "IN_STOCK"]
                    if already_out:
                        conn.execute("ROLLBACK")
                        raise ValueError(f"Piece(s) already dispatched: {_format_piece_ranges(already_out)}")
                    selected_pieces = found
                    piece_sum = safe_round(sum(float(r["qty"] or 0) for r in found))
                    if qty is None:
                        qty = piece_sum
                    elif abs(float(qty) - piece_sum) > 0.05:
                        conn.execute("ROLLBACK")
                        raise ValueError(
                            f"Selected pieces total {piece_sum}, which does not match qty {qty}. "
                            f"Clear piece selection for partial qty dispatch, or dispatch the exact piece sum."
                        )
                if qty is None or qty <= 0:
                    conn.execute("ROLLBACK")
                    raise ValueError("Outward Quantity must be > 0.")
                if qty > float(lot["available_qty"]) + 1e-6:
                    conn.execute("ROLLBACK")
                    raise ValueError(f"Insufficient stock in {lot['lot_number']}. Available: {lot['available_qty']}")

                # FIFO Enforcement: check if an older available lot exists for the same item
                oldest = conn.execute(
                    """SELECT id, lot_number, received_date, available_qty
                       FROM lots
                       WHERE item_id=? AND available_qty > 0 AND is_void = 0
                       ORDER BY received_date ASC, id ASC LIMIT 1""",
                    (lot["item_id"],),
                ).fetchone()
                if oldest and oldest["id"] != lot["id"]:
                    reason_text = override_reason or remarks
                    if not fifo_override or not reason_text:
                        conn.execute("ROLLBACK")
                        raise ValueError(
                            f"FIFO rule: older lot {oldest['lot_number']} ({oldest['received_date']}, "
                            f"avail {oldest['available_qty']}) must be dispatched first. "
                            f"Tick 'Override FIFO' with a reason if a specific lot is required."
                        )
                    prefix = f"[FIFO OVERRIDE (oldest: {oldest['lot_number']}): {reason_text}]"
                    remarks = f"{prefix} {remarks}".strip() if override_reason and remarks and override_reason != remarks else prefix

                if piece_nos:
                    ptag = f"[Pieces: {_format_piece_ranges(piece_nos)}]"
                    remarks = f"{ptag} {remarks}".strip()

                old_stage = lot["stage"]
                new_avail = safe_round(max(0.0, float(lot["available_qty"]) - qty))
                is_open = 1 if (0 < new_avail < float(lot["initial_qty"])) else 0
                new_stage = ("Outward" if lot["workflow"] == "TD" else "Dispatched") if new_avail == 0 else old_stage
                stage_to = str(body.get("stage_to") or ("Outward / Dispatch" if direction == "OUTWARD" else direction)).strip()

                conn.execute(
                    "UPDATE lots SET available_qty=?, is_open=?, stage=? WHERE id=?",
                    (new_avail, is_open, new_stage, lot_id),
                )
                mcur = conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?, ?, ?)""",
                    (
                        move_date, lot_id, lot["item_id"], lot["workflow"], direction, old_stage, stage_to,
                        qty, party_name, doc_ref,
                        str(body.get("vehicle_no", "")).strip(),
                        remarks,
                        now,
                    ),
                )
                if selected_pieces:
                    mid = mcur.lastrowid
                    placeholders = ",".join("?" for _ in piece_nos)
                    conn.execute(
                        f"""UPDATE lot_pieces SET status='DISPATCHED', movement_id=?, dispatched_date=?, party_name=?, doc_ref=?
                            WHERE lot_id=? AND piece_no IN ({placeholders})""",
                        [mid, move_date, party_name, doc_ref, lot_id, *piece_nos],
                    )
                    _sync_lot_pack_counts_from_pieces(conn, lot_id)
                conn.execute("COMMIT")
                updated = dict(conn.execute(
                    """SELECT l.*, i.sku, i.name as item_name, i.unit
                       FROM lots l JOIN items i ON i.id = l.item_id WHERE l.id=?""",
                    (lot_id,),
                ).fetchone())
                _attach_piece_summaries(conn, [updated])
                return self._send_json(updated)

            if path == "/api/issue-to-process":
                source_lot_id = parse_int(body.get("source_lot_id"), "Source Lot", min_val=1)
                target_wf = str(body.get("target_workflow") or "").strip().upper()
                if target_wf not in ("MFG", "JOB", "FAB"):
                    raise ValueError("Target workflow must be MFG, JOB, or FAB.")
                issue_date = parse_iso_date(body.get("log_date"), "Issue Date", default=date.today().isoformat())
                operator = str(body.get("operator_or_party") or "").strip()
                doc_ref = str(body.get("doc_ref") or "").strip()
                remarks = str(body.get("remarks") or "").strip()
                fifo_override = bool(body.get("fifo_override"))
                override_reason = str(body.get("override_reason") or "").strip()
                raw_piece_nos = body.get("piece_nos")
                piece_nos = sorted({parse_int(p, "piece_no", min_val=1) for p in raw_piece_nos}) if isinstance(raw_piece_nos, list) and raw_piece_nos else []
                qty = parse_finite_float(body.get("qty"), "Issue Quantity", min_val=0.001, allow_none=bool(piece_nos))

                conn.execute("BEGIN IMMEDIATE")
                src = conn.execute("SELECT * FROM lots WHERE id=?", (source_lot_id,)).fetchone()
                if not src or src["is_void"]:
                    conn.execute("ROLLBACK")
                    raise ValueError("Source lot not found or voided.")

                selected_pieces = []
                if piece_nos:
                    placeholders = ",".join("?" for _ in piece_nos)
                    found = conn.execute(
                        f"SELECT * FROM lot_pieces WHERE lot_id=? AND piece_no IN ({placeholders}) ORDER BY piece_no ASC",
                        [source_lot_id, *piece_nos],
                    ).fetchall()
                    if len(found) != len(piece_nos):
                        conn.execute("ROLLBACK")
                        raise ValueError("One or more selected pieces do not exist on source lot.")
                    already_out = [r["piece_no"] for r in found if r["status"] != "IN_STOCK"]
                    if already_out:
                        conn.execute("ROLLBACK")
                        raise ValueError(f"Piece(s) already dispatched/issued: {_format_piece_ranges(already_out)}")
                    selected_pieces = found
                    piece_sum_ip = safe_round(sum(float(r["qty"] or 0) for r in found))
                    if qty is None:
                        qty = piece_sum_ip
                    elif abs(float(qty) - piece_sum_ip) > 0.05:
                        conn.execute("ROLLBACK")
                        raise ValueError(f"Selected pieces total {piece_sum_ip}, which does not match qty {qty}.")
                if qty is None or qty <= 0:
                    conn.execute("ROLLBACK")
                    raise ValueError("Issue Quantity must be > 0.")
                if qty > float(src["available_qty"]) + 1e-6:
                    conn.execute("ROLLBACK")
                    raise ValueError(f"Insufficient balance in {src['lot_number']}. Available: {src['available_qty']}")

                # FIFO check on source item
                oldest = conn.execute(
                    """SELECT id, lot_number, received_date, available_qty FROM lots
                       WHERE item_id=? AND available_qty > 0 AND is_void = 0
                       ORDER BY received_date ASC, id ASC LIMIT 1""",
                    (src["item_id"],),
                ).fetchone()
                if oldest and oldest["id"] != src["id"]:
                    reason_text = override_reason or remarks
                    if not fifo_override or not reason_text:
                        conn.execute("ROLLBACK")
                        raise ValueError(
                            f"FIFO rule: older lot {oldest['lot_number']} ({oldest['received_date']}, avail {oldest['available_qty']}) "
                            f"should be issued first, or tick 'Override FIFO' with a reason."
                        )
                    remarks = f"[FIFO OVERRIDE (oldest: {oldest['lot_number']}): {reason_text}] {remarks}".strip()

                target_stages = WORKFLOWS[target_wf]["stages"]
                target_stage = str(body.get("to_stage") or (target_stages[1] if len(target_stages) > 1 else target_stages[0])).strip()
                if target_stage not in target_stages or target_stage in ("Dispatched", "Outward"):
                    target_stage = target_stages[1] if len(target_stages) > 1 else target_stages[0]

                wip_lot_no = next_lot_number(conn, target_wf, "WIP", issue_date)
                mc_hex, mc_name, _ = month_color_for(issue_date)
                src_new_avail = safe_round(max(0.0, float(src["available_qty"]) - qty))
                src_is_open = 1 if (0 < src_new_avail < float(src["initial_qty"])) else 0
                conn.execute("UPDATE lots SET available_qty=?, is_open=? WHERE id=?", (src_new_avail, src_is_open, source_lot_id))

                out_rem = f"Issued to {target_wf} WIP {wip_lot_no}"
                if piece_nos:
                    out_rem = f"[Pieces: {_format_piece_ranges(piece_nos)}] {out_rem}"
                if remarks:
                    out_rem = f"{out_rem} | {remarks}"

                mcur = conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                       VALUES (?, ?, ?, ?, 'PROCESS_OUT', ?, ?, 0, ?, 0, ?, ?, ?, ?)""",
                    (issue_date, source_lot_id, src["item_id"], src["workflow"], src["stage"], f"{target_wf}:{target_stage}", qty, operator, doc_ref, out_rem, now),
                )
                if selected_pieces:
                    mid = mcur.lastrowid
                    placeholders = ",".join("?" for _ in piece_nos)
                    conn.execute(
                        f"""UPDATE lot_pieces SET status='DISPATCHED', movement_id=?, dispatched_date=?, party_name=?, doc_ref=?
                            WHERE lot_id=? AND piece_no IN ({placeholders})""",
                        [mid, issue_date, operator or f"{target_wf} WIP", doc_ref or wip_lot_no, source_lot_id, *piece_nos],
                    )
                    _sync_lot_pack_counts_from_pieces(conn, source_lot_id)

                wcur = conn.execute(
                    """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                       initial_qty, available_qty, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
                       party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, is_void,
                       parent_lot_id, notes, created_at)
                       VALUES (?, ?, ?, 'WIP', ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, 0, 'QC_OK', 0, ?, ?, ?)""",
                    (
                        wip_lot_no, src["item_id"], target_wf, target_stage, issue_date, qty, qty,
                        src["pack_unit"], src["pack_qty_per"],
                        str(body.get("packing_info") or f"From {src['lot_number']}").strip(),
                        operator or "In-House Workshop",
                        doc_ref or src["lot_number"],
                        str(body.get("rack_location") or src["rack_location"] or "").strip(),
                        src["specs"], mc_hex, mc_name, source_lot_id,
                        f"Issued from {src['lot_number']} to {target_wf}. {remarks}".strip(),
                        now,
                    ),
                )
                wip_lot_id = wcur.lastrowid
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                       VALUES (?, ?, ?, ?, 'PROCESS_IN', ?, ?, ?, 0, 0, ?, ?, ?, ?)""",
                    (issue_date, wip_lot_id, src["item_id"], target_wf, src["lot_number"], target_stage, qty, operator or "In-House Workshop", doc_ref or src["lot_number"], f"Taken from {src['lot_number']} (no double stock)", now),
                )
                conn.execute(
                    """INSERT INTO process_logs (log_date, workflow, lot_id, from_stage, to_stage, input_qty, output_qty,
                       wastage_qty, operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)""",
                    (issue_date, target_wf, source_lot_id, src["stage"], target_stage, qty, qty, operator, doc_ref, wip_lot_id, f"Issued to WIP {wip_lot_no}", now),
                )
                conn.execute("COMMIT")
                wip_lot = dict(conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit, i.alt_unit, i.alt_factor FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (wip_lot_id,),
                ).fetchone())
                _attach_piece_summaries(conn, [wip_lot])
                return self._send_json(wip_lot, 201)

            if path == "/api/process-move":
                lot_id = parse_int(body.get("lot_id"), "Source Lot", min_val=1)
                to_stage = str(body.get("to_stage") or "").strip()
                if not to_stage:
                    raise ValueError("Select the next process stage.")
                log_date = parse_iso_date(body.get("log_date"), "Process Date", default=date.today().isoformat())
                operator = str(body.get("operator_or_party", "")).strip()
                doc_ref = str(body.get("doc_ref", "")).strip()
                remarks = str(body.get("remarks", "")).strip()
                wastage = parse_finite_float(body.get("wastage_qty"), "Wastage Qty", min_val=0, default=0)
                convert_fg_item_id = body.get("fg_item_id")

                conn.execute("BEGIN IMMEDIATE")
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot or lot["is_void"]:
                    conn.execute("ROLLBACK")
                    raise ValueError("Source lot not found or voided.")
                wf = lot["workflow"]

                # Mode A: Convert RM/WIP lot into a brand-new FG lot (DEDUCT input_qty + wastage!)
                if convert_fg_item_id:
                    fg_id = parse_int(convert_fg_item_id, "Finished Goods Item", min_val=1)
                    fg_item = conn.execute("SELECT * FROM items WHERE id=?", (fg_id,)).fetchone()
                    if not fg_item:
                        conn.execute("ROLLBACK")
                        raise ValueError("Selected Finished Goods item not found.")
                    consume_qty = parse_finite_float(body.get("input_qty"), "Input Qty Consumed", min_val=0.001)
                    out_qty = parse_finite_float(body.get("output_qty"), "FG Output Qty", min_val=0.001)
                    total_deduct = safe_round(consume_qty + wastage)
                    if total_deduct > float(lot["available_qty"]) + 1e-6:
                        conn.execute("ROLLBACK")
                        raise ValueError(
                            f"Insufficient balance in {lot['lot_number']}. "
                            f"Required (Used {consume_qty} + Wastage {wastage}) = {total_deduct}, Available: {lot['available_qty']}"
                        )
                    new_avail = safe_round(max(0.0, float(lot["available_qty"]) - total_deduct))
                    is_open = 1 if (0 < new_avail < float(lot["initial_qty"])) else 0
                    conn.execute("UPDATE lots SET available_qty=?, is_open=? WHERE id=?", (new_avail, is_open, lot_id))

                    move_rem = remarks
                    if wastage > 0:
                        move_rem = f"Used {consume_qty} + Wastage {wastage} = {total_deduct}. {remarks}".strip()
                    conn.execute(
                        """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                           qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'PROCESS_OUT', ?, ?, 0, ?, ?, ?, ?, ?, ?)""",
                        (log_date, lot_id, lot["item_id"], wf, lot["stage"], f"FG: {fg_item['sku']}", total_deduct, wastage, operator, doc_ref, move_rem, now),
                    )
                    fg_lot_no = str(body.get("fg_lot_number") or "").strip().upper() or next_lot_number(conn, wf, "FG", log_date)
                    color_hex, color_name, _ = month_color_for(log_date)
                    pack_unit = str(body.get("pack_unit") or fg_item["alt_unit"] or "").strip()
                    pack_qty_per = parse_finite_float(body.get("pack_qty_per"), "Qty per Pack", min_val=0, default=0)
                    pack_count = parse_int(body.get("pack_count"), "Pack Count", min_val=0, default=0)
                    loose_qty = parse_finite_float(body.get("loose_qty"), "Loose Qty", min_val=0, default=0)
                    pack_info = format_pack_info(pack_unit, pack_qty_per, pack_count, loose_qty, fg_item["unit"], body.get("packing_info", ""))
                    cur = conn.execute(
                        """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                           initial_qty, available_qty, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
                           party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, is_void, parent_lot_id, notes, created_at)
                           VALUES (?, ?, ?, 'FG', 'FG', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'QC_OK', 0, ?, ?, ?)""",
                        (
                            fg_lot_no, fg_item["id"], wf, log_date, out_qty, out_qty,
                            pack_unit, pack_qty_per, pack_count, loose_qty, pack_info,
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
                           qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'PROCESS_IN', ?, 'FG', ?, 0, 0, ?, ?, ?, ?)""",
                        (log_date, fg_lot_id, fg_item["id"], wf, lot["stage"], out_qty, operator or "In-House", doc_ref or lot["lot_number"], f"From {lot['lot_number']}", now),
                    )
                    conn.execute(
                        """INSERT INTO process_logs (log_date, workflow, lot_id, from_stage, to_stage, input_qty, output_qty,
                           wastage_qty, operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'FG', ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (log_date, wf, lot_id, lot["stage"], total_deduct, out_qty, wastage, operator, doc_ref, fg_lot_id, move_rem, now),
                    )
                    conn.execute("COMMIT")
                    fg_lot = conn.execute(
                        "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                        (fg_lot_id,),
                    ).fetchone()
                    pc_rem = conn.execute(
                        "SELECT COUNT(*) as c FROM lot_pieces WHERE lot_id=? AND status='IN_STOCK'",
                        (lot_id,),
                    ).fetchone()["c"]
                    return self._send_json({"mode": "FG_CREATED", "fg_lot": dict(fg_lot), "piece_sync_warning": pc_rem > 0}, 201)

                # Mode B: Advance lot stage (in-place WIP tracking with optional wastage reduction)
                if wastage > float(lot["available_qty"]) + 1e-6:
                    conn.execute("ROLLBACK")
                    raise ValueError(f"Wastage ({wastage}) exceeds available qty ({lot['available_qty']}).")
                old_avail = float(lot["available_qty"])
                new_avail = safe_round(max(0.0, old_avail - wastage))
                old_stage = lot["stage"]
                new_type = "FG" if to_stage == "FG" else ("WIP" if to_stage not in ("RM", "Inward", "RM (Pipe) / TD", "RM / Parts") else lot["lot_type"])
                is_open = 1 if (0 < new_avail < float(lot["initial_qty"])) else 0
                conn.execute(
                    "UPDATE lots SET stage=?, lot_type=?, available_qty=?, is_open=? WHERE id=?",
                    (to_stage, new_type, new_avail, is_open, lot_id),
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
                    (log_date, wf, lot_id, old_stage, to_stage, old_avail, new_avail, wastage, operator, doc_ref, remarks, now),
                )
                conn.execute("COMMIT")
                updated = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (lot_id,),
                ).fetchone()
                return self._send_json({"mode": "STAGE_UPDATED", "lot": dict(updated)})

            if path == "/api/assembly":
                fg_item_id = parse_int(body.get("fg_item_id"), "Finished Goods Item", min_val=1)
                out_qty = parse_finite_float(body.get("output_qty"), "Assembled FG Qty", min_val=0.001)
                components = body.get("components") or []
                if not isinstance(components, list) or not components:
                    raise ValueError("Add at least one component lot to assemble.")
                log_date = parse_iso_date(body.get("log_date"), "Assembly Date", default=date.today().isoformat())
                operator = str(body.get("operator_or_party", "Assembly Line")).strip()
                doc_ref = str(body.get("doc_ref", "")).strip()
                remarks = str(body.get("remarks", "")).strip()

                # Aggregate duplicate component lot IDs BEFORE validating!
                agg_qty = {}
                for c in components:
                    if not isinstance(c, dict):
                        raise ValueError("Invalid component entry.")
                    clid = parse_int(c.get("lot_id"), "Component Lot", min_val=1)
                    cq = parse_finite_float(c.get("qty"), "Component Qty", min_val=0.001)
                    agg_qty[clid] = safe_round(agg_qty.get(clid, 0.0) + cq)

                conn.execute("BEGIN IMMEDIATE")
                fg_item = conn.execute("SELECT * FROM items WHERE id=?", (fg_item_id,)).fetchone()
                if not fg_item:
                    conn.execute("ROLLBACK")
                    raise ValueError("Select a valid Finished Goods item to assemble.")

                validated = []
                for clid, total_cqty in agg_qty.items():
                    c_lot = conn.execute("SELECT * FROM lots WHERE id=?", (clid,)).fetchone()
                    if not c_lot or c_lot["is_void"]:
                        conn.execute("ROLLBACK")
                        raise ValueError(f"Component lot #{clid} not found or voided.")
                    if total_cqty > float(c_lot["available_qty"]) + 1e-6:
                        conn.execute("ROLLBACK")
                        raise ValueError(
                            f"Insufficient qty in {c_lot['lot_number']}. "
                            f"Total requested: {total_cqty}, Available: {c_lot['available_qty']}"
                        )
                    validated.append((c_lot, total_cqty))

                fg_lot_no = str(body.get("fg_lot_number") or "").strip().upper() or next_lot_number(conn, "ASM", "FG", log_date)
                color_hex, color_name, _ = month_color_for(log_date)
                pack_unit = str(body.get("pack_unit") or fg_item["alt_unit"] or "").strip()
                pack_qty_per = parse_finite_float(body.get("pack_qty_per"), "Qty per Pack", min_val=0, default=0)
                pack_count = parse_int(body.get("pack_count"), "Pack Count", min_val=0, default=0)
                loose_qty = parse_finite_float(body.get("loose_qty"), "Loose Qty", min_val=0, default=0)
                pack_info = format_pack_info(pack_unit, pack_qty_per, pack_count, loose_qty, fg_item["unit"], body.get("packing_info", ""))
                cur = conn.execute(
                    """INSERT INTO lots (lot_number, item_id, workflow, lot_type, stage, received_date,
                       initial_qty, available_qty, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
                       party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, is_void, notes, created_at)
                       VALUES (?, ?, 'ASM', 'FG', 'FG', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'QC_OK', 0, ?, ?)""",
                    (
                        fg_lot_no, fg_item_id, log_date, out_qty, out_qty,
                        pack_unit, pack_qty_per, pack_count, loose_qty, pack_info,
                        operator, doc_ref,
                        str(body.get("rack_location") or fg_item["rack_default"] or "").strip(),
                        str(body.get("specs") or fg_item["specs"] or "").strip(),
                        color_hex, color_name, remarks or "Assembled FG lot", now,
                    ),
                )
                fg_lot_id = cur.lastrowid
                comp_summary = []
                for c_lot, c_qty in validated:
                    new_avail = safe_round(max(0.0, float(c_lot["available_qty"]) - c_qty))
                    is_open = 1 if (0 < new_avail < float(c_lot["initial_qty"])) else 0
                    conn.execute("UPDATE lots SET available_qty=?, is_open=? WHERE id=?", (new_avail, is_open, c_lot["id"]))
                    conn.execute(
                        """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                           qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'PROCESS_OUT', ?, ?, 0, ?, 0, ?, ?, ?, ?)""",
                        (log_date, c_lot["id"], c_lot["item_id"], c_lot["workflow"], c_lot["stage"], f"ASM→{fg_lot_no}", c_qty, operator, doc_ref, f"Used for {fg_lot_no}", now),
                    )
                    conn.execute(
                        """INSERT INTO process_logs (log_date, workflow, lot_id, from_stage, to_stage, input_qty, output_qty,
                           wastage_qty, operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                           VALUES (?, 'ASM', ?, ?, 'FG', ?, ?, 0, ?, ?, ?, ?, ?)""",
                        (log_date, c_lot["id"], c_lot["stage"], c_qty, out_qty, operator, doc_ref, fg_lot_id, f"Assembled into {fg_lot_no}", now),
                    )
                    comp_summary.append(f"{c_lot['lot_number']} ({c_qty})")
                conn.execute(
                    """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                       qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                       VALUES (?, ?, ?, 'ASM', 'PROCESS_IN', 'Assembly', 'FG', ?, 0, 0, ?, ?, ?, ?)""",
                    (log_date, fg_lot_id, fg_item_id, out_qty, operator, doc_ref, "From: " + ", ".join(comp_summary), now),
                )
                conn.execute("COMMIT")
                fg_lot = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (fg_lot_id,),
                ).fetchone()
                return self._send_json(dict(fg_lot), 201)

            if path.startswith("/api/lots/") and path.endswith("/pieces"):
                parts = path.strip("/").split("/")
                lot_id = parse_int(parts[2], "Lot ID", min_val=1)
                conn.execute("BEGIN IMMEDIATE")
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot:
                    conn.execute("ROLLBACK")
                    raise ValueError("Lot not found.")
                mode = str(body.get("mode") or "save").strip().lower()
                if mode == "generate":
                    cnt = parse_int(body.get("pack_count"), "Pack Count", min_val=1)
                    if cnt > 300:
                        conn.execute("ROLLBACK")
                        raise ValueError("Maximum 300 numbered pieces per generate batch.")
                    per = parse_finite_float(body.get("pack_qty_per"), "Qty per Pack", min_val=0.001)
                    loose = parse_finite_float(body.get("loose_qty"), "Loose Qty", min_val=0, default=0)
                    already = conn.execute("SELECT COUNT(*) as c FROM lot_pieces WHERE lot_id=? AND status='DISPATCHED'", (lot_id,)).fetchone()["c"]
                    if already > 0:
                        conn.execute("ROLLBACK")
                        raise ValueError("Cannot regenerate after some pieces are already dispatched. Edit individual pieces instead.")
                    conn.execute("DELETE FROM lot_pieces WHERE lot_id=?", (lot_id,))
                    for i in range(1, cnt + 1):
                        conn.execute("INSERT INTO lot_pieces (lot_id, piece_no, qty, status) VALUES (?, ?, ?, 'IN_STOCK')", (lot_id, i, per))
                    if loose > 0:
                        conn.execute("INSERT INTO lot_pieces (lot_id, piece_no, qty, status, notes) VALUES (?, ?, ?, 'IN_STOCK', 'Loose')", (lot_id, cnt + 1, loose))
                    _sync_lot_pack_counts_from_pieces(conn, lot_id)
                elif mode == "from_list":
                    vals = body.get("qtys") or []
                    if not isinstance(vals, list) or not vals:
                        conn.execute("ROLLBACK")
                        raise ValueError("Provide a list of piece quantities.")
                    if len(vals) > 300:
                        conn.execute("ROLLBACK")
                        raise ValueError("Maximum 300 pieces at once.")
                    already = conn.execute("SELECT COUNT(*) as c FROM lot_pieces WHERE lot_id=? AND status='DISPATCHED'", (lot_id,)).fetchone()["c"]
                    if already > 0:
                        conn.execute("ROLLBACK")
                        raise ValueError("Cannot replace after some pieces are already dispatched.")
                    conn.execute("DELETE FROM lot_pieces WHERE lot_id=?", (lot_id,))
                    for idx, rawq in enumerate(vals, start=1):
                        q = parse_finite_float(rawq, f"Piece #{idx} qty", min_val=0.001)
                        conn.execute("INSERT INTO lot_pieces (lot_id, piece_no, qty, status) VALUES (?, ?, ?, 'IN_STOCK')", (lot_id, idx, q))
                    _sync_lot_pack_counts_from_pieces(conn, lot_id)
                elif mode == "toggle":
                    pno = parse_int(body.get("piece_no"), "piece_no", min_val=1)
                    st_new = str(body.get("status", "IN_STOCK")).strip().upper()
                    if st_new not in ("IN_STOCK", "DISPATCHED"):
                        st_new = "IN_STOCK"
                    row = conn.execute("SELECT * FROM lot_pieces WHERE lot_id=? AND piece_no=?", (lot_id, pno)).fetchone()
                    if not row:
                        conn.execute("ROLLBACK")
                        raise ValueError(f"Piece #{pno} not found.")
                    conn.execute(
                        "UPDATE lot_pieces SET status=?, dispatched_date=?, party_name=?, doc_ref=? WHERE lot_id=? AND piece_no=?",
                        (
                            st_new,
                            str(body.get("dispatched_date") or (date.today().isoformat() if st_new == "DISPATCHED" else "")),
                            str(body.get("party_name") or ("" if st_new == "IN_STOCK" else row["party_name"])),
                            str(body.get("doc_ref") or ("" if st_new == "IN_STOCK" else row["doc_ref"])),
                            lot_id, pno,
                        ),
                    )
                    _sync_lot_pack_counts_from_pieces(conn, lot_id)
                else:
                    pno = parse_int(body.get("piece_no"), "piece_no", min_val=1)
                    qty_val = parse_finite_float(body.get("qty"), "Piece Qty", min_val=0)
                    notes_val = str(body.get("notes") or "").strip()
                    conn.execute(
                        """INSERT INTO lot_pieces (lot_id, piece_no, qty, status, notes) VALUES (?, ?, ?, 'IN_STOCK', ?)
                           ON CONFLICT(lot_id, piece_no) DO UPDATE SET qty=excluded.qty, notes=excluded.notes""",
                        (lot_id, pno, qty_val, notes_val),
                    )
                    _sync_lot_pack_counts_from_pieces(conn, lot_id)
                conn.execute("COMMIT")
                pieces = rows_to_dicts(conn.execute("SELECT * FROM lot_pieces WHERE lot_id=? ORDER BY piece_no ASC", (lot_id,)).fetchall())
                return self._send_json({"ok": True, "pieces": pieces})

            if path.startswith("/api/lots/") and path.endswith("/void"):
                parts = path.strip("/").split("/")
                lot_id = parse_int(parts[2], "Lot ID", min_val=1)
                reason = str(body.get("reason") or "Voided by user").strip()
                void_date = parse_iso_date(body.get("date"), "Void Date", default=date.today().isoformat())
                conn.execute("BEGIN IMMEDIATE")
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot:
                    conn.execute("ROLLBACK")
                    raise ValueError("Lot not found.")
                if lot["is_void"]:
                    conn.execute("ROLLBACK")
                    raise ValueError("Lot is already voided.")
                rem = float(lot["available_qty"])
                if rem > 0:
                    conn.execute(
                        """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                           qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                           VALUES (?, ?, ?, ?, 'ADJUSTMENT', ?, 'VOID', 0, ?, 0, 'System', ?, ?, ?)""",
                        (void_date, lot_id, lot["item_id"], lot["workflow"], lot["stage"], rem, lot["lot_number"], f"LOT VOIDED: {reason}", now),
                    )
                conn.execute(
                    "UPDATE lot_pieces SET status='DISPATCHED', dispatched_date=?, notes=? WHERE lot_id=? AND status='IN_STOCK'",
                    (void_date, f"VOIDED: {reason}", lot_id),
                )
                note = f"{lot['notes']} | VOIDED ({void_date}): {reason}".strip(" |")
                conn.execute(
                    "UPDATE lots SET available_qty=0, is_open=0, is_void=1, qc_status='VOID', notes=? WHERE id=?",
                    (note, lot_id),
                )
                conn.execute("COMMIT")
                updated = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                    (lot_id,),
                ).fetchone()
                return self._send_json(dict(updated))

            if path == "/api/physical-counts":
                month = parse_iso_month(body.get("month"), "month")
                entries = body.get("counts") if isinstance(body.get("counts"), list) else [body]
                conn.execute("BEGIN IMMEDIATE")
                saved = 0
                for entry in entries:
                    if not isinstance(entry, dict):
                        continue
                    item_id = parse_int(entry.get("item_id"), "item_id", min_val=1)
                    if not conn.execute("SELECT id FROM items WHERE id=?", (item_id,)).fetchone():
                        conn.execute("ROLLBACK")
                        raise ValueError(f"Item #{item_id} not found.")
                    raw_qty = entry.get("physical_qty")
                    notes = str(entry.get("notes", "")).strip()
                    if raw_qty is None or (isinstance(raw_qty, str) and raw_qty.strip() == ""):
                        conn.execute("DELETE FROM physical_counts WHERE month=? AND item_id=?", (month, item_id))
                    else:
                        pqty = parse_finite_float(raw_qty, "physical_qty", min_val=0)
                        conn.execute(
                            """INSERT INTO physical_counts (month, item_id, physical_qty, notes, updated_at)
                               VALUES (?, ?, ?, ?, ?)
                               ON CONFLICT(month, item_id) DO UPDATE SET
                                   physical_qty=excluded.physical_qty,
                                   notes=excluded.notes,
                                   updated_at=excluded.updated_at""",
                            (month, item_id, pqty, notes, now),
                        )
                        saved += 1
                conn.execute("COMMIT")
                return self._send_json({"ok": True, "month": month, "saved": saved})

            if path == "/api/settings":
                conn.execute("BEGIN")
                for k, v in body.items():
                    key = str(k).strip()
                    if key in SECRET_SETTING_KEYS or not key:
                        continue
                    val = str(v)
                    if key == "phone":
                        val = validate_phone(val)
                    elif key == "email":
                        val = validate_email(val)
                    conn.execute(
                        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                        (key, val),
                    )
                conn.execute("COMMIT")
                return self._send_json({"ok": True})

            if path == "/api/challans":
                ch_date = parse_iso_date(body.get("challan_date"), "Challan Date", default=date.today().isoformat())
                party = str(body.get("party_name") or "").strip()
                if not party:
                    raise ValueError("Customer / Party Name is required.")
                site = str(body.get("site_or_address") or "").strip()
                vehicle = str(body.get("vehicle_no") or "").strip()
                driver = str(body.get("driver_name") or "").strip()
                lr_no = str(body.get("lr_no") or "").strip()
                inv_ref = str(body.get("invoice_ref") or "").strip()
                ch_rem = str(body.get("remarks") or "").strip()
                custom_no = str(body.get("challan_no") or "").strip().upper()
                lines = body.get("lines") or []
                if not isinstance(lines, list) or not lines:
                    raise ValueError("Add at least one item / lot line to the challan.")

                conn.execute("BEGIN IMMEDIATE")
                try:
                    # Aggregate validations per lot (prevents duplicate lot/piece double-spend!)
                    agg_qty = {}
                    seen_pcs = {}
                    sim_avail = {}
                    prepared = []
                    for idx, ln in enumerate(lines, start=1):
                        if not isinstance(ln, dict):
                            raise ValueError(f"Line #{idx} is invalid.")
                        lid = parse_int(ln.get("lot_id"), f"Line #{idx} Lot", min_val=1)
                        lot = conn.execute(
                            "SELECT l.*, i.sku, i.name as item_name, i.unit FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
                            (lid,),
                        ).fetchone()
                        if not lot or lot["is_void"]:
                            raise ValueError(f"Line #{idx}: Lot not found or voided.")
                        raw_pnos = ln.get("piece_nos")
                        pnos = sorted({parse_int(p, f"Line #{idx} piece_no", min_val=1) for p in raw_pnos}) if isinstance(raw_pnos, list) and raw_pnos else []
                        l_rem = str(ln.get("remarks") or "").strip()
                        gw = parse_finite_float(ln.get("gross_weight"), f"Line #{idx} gross_weight", min_val=0, default=0)
                        fifo_ov = bool(ln.get("fifo_override") or body.get("fifo_override"))
                        ov_reason = str(ln.get("override_reason") or body.get("override_reason") or "").strip()

                        if pnos:
                            used_set = seen_pcs.setdefault(lid, set())
                            dup = [p for p in pnos if p in used_set]
                            if dup:
                                raise ValueError(f"Line #{idx}: Duplicate piece(s) selected on {lot['lot_number']}: {_format_piece_ranges(dup)}")
                            used_set.update(pnos)
                            ph = ",".join("?" for _ in pnos)
                            prows = conn.execute(
                                f"SELECT * FROM lot_pieces WHERE lot_id=? AND piece_no IN ({ph}) ORDER BY piece_no ASC",
                                [lid, *pnos],
                            ).fetchall()
                            if len(prows) != len(pnos):
                                raise ValueError(f"Line #{idx}: Piece number not found on {lot['lot_number']}.")
                            already = [r["piece_no"] for r in prows if r["status"] != "IN_STOCK"]
                            if already:
                                raise ValueError(f"Line #{idx}: Piece(s) already dispatched on {lot['lot_number']}: {_format_piece_ranges(already)}")
                            piece_sum = safe_round(sum(float(r["qty"] or 0) for r in prows))
                            lqty = parse_finite_float(ln.get("qty"), f"Line #{idx} qty", min_val=0.001, allow_none=True)
                            if lqty is None:
                                lqty = piece_sum
                            elif abs(float(lqty) - piece_sum) > 0.05:
                                raise ValueError(f"Line #{idx}: Selected pieces total {piece_sum}, which does not match qty {lqty}.")
                        else:
                            lqty = parse_finite_float(ln.get("qty"), f"Line #{idx} qty", min_val=0.001)

                        agg_qty[lid] = safe_round(agg_qty.get(lid, 0.0) + lqty)
                        if agg_qty[lid] > float(lot["available_qty"]) + 1e-6:
                            raise ValueError(f"Line #{idx}: Insufficient stock in {lot['lot_number']}. Requested total: {agg_qty[lid]}, Available: {lot['available_qty']}")

                        # FIFO check accounting for earlier lines in this SAME challan
                        item_lots = conn.execute(
                            """SELECT id, lot_number, received_date, available_qty FROM lots
                               WHERE item_id=? AND available_qty > 0 AND is_void = 0
                               ORDER BY received_date ASC, id ASC""",
                            (lot["item_id"],),
                        ).fetchall()
                        oldest = next((il for il in item_lots if sim_avail.get(il["id"], float(il["available_qty"])) > 1e-6), None)
                        if oldest and oldest["id"] != lot["id"]:
                            if not (fifo_ov and (ov_reason or l_rem or ch_rem)):
                                rem_old = safe_round(sim_avail.get(oldest["id"], float(oldest["available_qty"])))
                                raise ValueError(
                                    f"FIFO rule on {lot['lot_number']}: older lot {oldest['lot_number']} "
                                    f"({oldest['received_date']}, avail {rem_old}) must be dispatched first "
                                    f"(or tick Override FIFO with a reason)."
                                )
                            l_rem = f"[FIFO OVERRIDE (oldest: {oldest['lot_number']}): {ov_reason or l_rem or ch_rem}] {l_rem}".strip()

                        sim_avail[lid] = safe_round(max(0.0, sim_avail.get(lid, float(lot["available_qty"])) - lqty))
                        prepared.append((lot, pnos, lqty, gw, l_rem))

                    ch_no = custom_no or _next_challan_no(conn, ch_date)
                    total_packs = sum(len(pnos) for _, pnos, _, _, _ in prepared)
                    total_gw = safe_round(sum(gw for _, _, _, gw, _ in prepared))
                    cur = conn.execute(
                        """INSERT INTO challans (challan_no, challan_date, party_name, site_or_address, vehicle_no,
                           driver_name, lr_no, invoice_ref, remarks, total_items, total_packs, total_gross_wt, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (ch_no, ch_date, party, site, vehicle, driver, lr_no, inv_ref, ch_rem, len(prepared), total_packs, total_gw, now),
                    )
                    ch_id = cur.lastrowid

                    for lot, pnos, lqty, gw, l_rem in prepared:
                        cur_lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot["id"],)).fetchone()
                        old_stage = cur_lot["stage"]
                        new_avail = safe_round(max(0.0, float(cur_lot["available_qty"]) - lqty))
                        is_open = 1 if (0 < new_avail < float(cur_lot["initial_qty"])) else 0
                        new_stage = ("Outward" if cur_lot["workflow"] == "TD" else "Dispatched") if new_avail == 0 else old_stage
                        conn.execute("UPDATE lots SET available_qty=?, is_open=?, stage=? WHERE id=?", (new_avail, is_open, new_stage, lot["id"]))

                        p_range = _format_piece_ranges(pnos) if pnos else ""
                        m_rem = f"Challan {ch_no}"
                        if p_range:
                            m_rem += f" [Pieces: {p_range}]"
                        if l_rem:
                            m_rem += f" | {l_rem}"
                        mcur = conn.execute(
                            """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                               qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                               VALUES (?, ?, ?, ?, 'OUTWARD', ?, 'Outward / Dispatch', 0, ?, 0, ?, ?, ?, ?, ?)""",
                            (ch_date, lot["id"], lot["item_id"], cur_lot["workflow"], old_stage, lqty, party, ch_no, vehicle, m_rem, now),
                        )
                        mid = mcur.lastrowid
                        if pnos:
                            ph = ",".join("?" for _ in pnos)
                            conn.execute(
                                f"""UPDATE lot_pieces SET status='DISPATCHED', movement_id=?, dispatched_date=?, party_name=?, doc_ref=?
                                    WHERE lot_id=? AND piece_no IN ({ph})""",
                                [mid, ch_date, party, ch_no, lot["id"], *pnos],
                            )
                            _sync_lot_pack_counts_from_pieces(conn, lot["id"])

                        conn.execute(
                            """INSERT INTO challan_items (challan_id, lot_id, item_id, movement_id, lot_number, sku,
                               item_name, unit, pack_unit, pack_qty_per, piece_nos, piece_count, qty, gross_weight, remarks)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (ch_id, lot["id"], lot["item_id"], mid, lot["lot_number"], lot["sku"], lot["item_name"],
                             lot["unit"], lot["pack_unit"], lot["pack_qty_per"], p_range, len(pnos), lqty, gw, l_rem),
                        )
                    conn.execute("COMMIT")
                    res = dict(conn.execute("SELECT * FROM challans WHERE id=?", (ch_id,)).fetchone())
                    res["items"] = rows_to_dicts(conn.execute("SELECT * FROM challan_items WHERE challan_id=? ORDER BY id ASC", (ch_id,)).fetchall())
                    return self._send_json(res, 201)
                except Exception:
                    conn.execute("ROLLBACK")
                    raise

            if path == "/api/reset-all":
                conn.execute("BEGIN IMMEDIATE")
                conn.execute("DELETE FROM challan_items")
                conn.execute("DELETE FROM challans")
                conn.execute("DELETE FROM lot_pieces")
                conn.execute("DELETE FROM physical_counts")
                conn.execute("DELETE FROM process_logs")
                conn.execute("DELETE FROM movements")
                conn.execute("DELETE FROM lots")
                conn.execute("DELETE FROM items")
                conn.execute("DELETE FROM counters")
                conn.execute("INSERT INTO settings (key, value) VALUES ('seeded', '1') ON CONFLICT(key) DO UPDATE SET value='1'")
                conn.execute("COMMIT")
                return self._send_json({"ok": True})

            if path == "/api/load-demo":
                conn.execute("BEGIN IMMEDIATE")
                c = conn.execute("SELECT COUNT(*) as c FROM items").fetchone()["c"]
                if c > 0:
                    conn.execute("ROLLBACK")
                    return self._send_json({"ok": True, "loaded": False, "message": "Items already exist. Reset first to reload initial stock."})
                seed_js_path = os.path.join(PUBLIC_DIR, "seed_data.js")
                if os.path.isfile(seed_js_path):
                    raw_js = open(seed_js_path, "r", encoding="utf-8").read()
                    marker = "window.UMAPATI_INITIAL_DATA ="
                    idx = raw_js.find(marker)
                    if idx != -1:
                        json_part = raw_js[idx + len(marker):].strip().rstrip(";").strip()
                        payload = json.loads(json_part)
                        settings, items, lots, movements, process_logs, counters, pcounts, lpieces = _validate_backup_payload(payload)
                        for k, v in settings.items():
                            conn.execute("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, v))
                        for it in items:
                            conn.execute(
                                """INSERT INTO items (id, sku, name, category, default_workflow, unit, alt_unit, alt_factor,
                                   hsn_code, specs, min_stock, rack_default, created_at)
                                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                                (it["id"], it["sku"], it["name"], it["category"], it["default_workflow"], it["unit"],
                                 it["alt_unit"], it["alt_factor"], it["hsn_code"], it["specs"], it["min_stock"],
                                 it["rack_default"], it["created_at"]),
                            )
                        for l in lots:
                            conn.execute(
                                """INSERT INTO lots (id, lot_number, item_id, workflow, lot_type, stage, received_date,
                                   initial_qty, available_qty, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
                                   party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, is_void,
                                   parent_lot_id, notes, created_at)
                                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                                (l["id"], l["lot_number"], l["item_id"], l["workflow"], l["lot_type"], l["stage"],
                                 l["received_date"], l["initial_qty"], l["available_qty"], l["pack_unit"], l["pack_qty_per"],
                                 l["pack_count"], l["loose_qty"], l["packing_info"], l["party_name"], l["bill_ref"],
                                 l["rack_location"], l["specs"], l["color_hex"], l["color_name"], l["is_open"],
                                 l["qc_status"], l["is_void"], l["parent_lot_id"], l["notes"], l["created_at"]),
                            )
                        for m in movements:
                            conn.execute(
                                """INSERT INTO movements (id, movement_date, lot_id, item_id, workflow, direction, stage_from,
                                   stage_to, qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                                (m["id"], m["movement_date"], m["lot_id"], m["item_id"], m["workflow"], m["direction"],
                                 m["stage_from"], m["stage_to"], m["qty_in"], m["qty_out"], m["wastage_qty"],
                                 m["party_or_operator"], m["doc_ref"], m["vehicle_no"], m["remarks"], m["created_at"]),
                            )
                        for lp in lpieces:
                            conn.execute(
                                """INSERT INTO lot_pieces (lot_id, piece_no, qty, status, movement_id, dispatched_date, party_name, doc_ref, notes)
                                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                                (lp["lot_id"], lp["piece_no"], lp["qty"], lp["status"], lp["movement_id"],
                                 lp["dispatched_date"], lp["party_name"], lp["doc_ref"], lp["notes"]),
                            )
                        for prefix, last_num in counters.items():
                            conn.execute("INSERT OR REPLACE INTO counters (prefix, last_num) VALUES (?, ?)", (prefix, last_num))
                        conn.execute("COMMIT")
                        return self._send_json({"ok": True, "loaded": True})
                seed_demo_data(conn)
                conn.execute("COMMIT")
                return self._send_json({"ok": True, "loaded": True})

            if path.startswith("/api/challans/") and path.endswith("/cancel"):
                cid = parse_int(path.strip("/").split("/")[2], "Challan ID", min_val=1)
                reason = str(body.get("reason") or "Cancelled by user").strip()
                cdate = parse_iso_date(body.get("date"), "Cancel Date", default=date.today().isoformat())
                conn.execute("BEGIN IMMEDIATE")
                try:
                    ch = conn.execute("SELECT * FROM challans WHERE id=?", (cid,)).fetchone()
                    if not ch:
                        conn.execute("ROLLBACK")
                        raise ValueError("Challan not found.")
                    if ch["is_cancelled"]:
                        conn.execute("ROLLBACK")
                        raise ValueError("Challan is already cancelled.")
                    items = conn.execute("SELECT * FROM challan_items WHERE challan_id=?", (cid,)).fetchall()
                    for ci in items:
                        lot = conn.execute("SELECT * FROM lots WHERE id=?", (ci["lot_id"],)).fetchone()
                        if lot:
                            new_avail = safe_round(float(lot["available_qty"]) + float(ci["qty"] or 0))
                            is_open = 1 if (0 < new_avail < float(lot["initial_qty"])) else 0
                            new_stage = lot["stage"]
                            if new_stage in ("Outward", "Dispatched") and new_avail > 0:
                                new_stage = WORKFLOWS[lot["workflow"]]["stages"][0]
                            conn.execute(
                                "UPDATE lots SET available_qty=?, is_open=?, stage=? WHERE id=?",
                                (new_avail, is_open, new_stage, lot["id"]),
                            )
                            conn.execute(
                                """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                                   qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                                   VALUES (?, ?, ?, ?, 'ADJUSTMENT', 'CANCELLED', ?, ?, 0, 0, ?, ?, ?, ?)""",
                                (cdate, lot["id"], lot["item_id"], lot["workflow"], new_stage, float(ci["qty"] or 0),
                                 ch["party_name"], ch["challan_no"], f"CHALLAN CANCELLED: {reason}", now),
                            )
                            if ci["movement_id"]:
                                conn.execute(
                                    "UPDATE lot_pieces SET status='IN_STOCK', movement_id=NULL, dispatched_date='', party_name='', doc_ref='' WHERE lot_id=? AND movement_id=?",
                                    (lot["id"], ci["movement_id"]),
                                )
                            _sync_lot_pack_counts_from_pieces(conn, lot["id"])
                    new_rem = f"{ch['remarks']} | CANCELLED ({cdate}): {reason}".strip(" |")
                    conn.execute("UPDATE challans SET is_cancelled=1, remarks=? WHERE id=?", (new_rem, cid))
                    conn.execute("COMMIT")
                    res = dict(conn.execute("SELECT * FROM challans WHERE id=?", (cid,)).fetchone())
                    res["items"] = rows_to_dicts(conn.execute("SELECT * FROM challan_items WHERE challan_id=? ORDER BY id ASC", (cid,)).fetchall())
                    return self._send_json(res)
                except Exception:
                    conn.execute("ROLLBACK")
                    raise

            if path == "/api/restore":
                # Validate EVERYTHING before touching DB, then restore atomically!
                settings, items, lots, movements, process_logs, counters, pcounts, lpieces = _validate_backup_payload(body)
                lot_id_set = {l["id"] for l in lots}
                item_id_set = {it["id"] for it in items}
                challans_bk, challan_items_bk = _validate_challans(body.get("challans"), body.get("challan_items"), lot_id_set, item_id_set)
                conn.execute("BEGIN IMMEDIATE")
                try:
                    # Keep existing PIN hash/salt intact
                    conn.execute("DELETE FROM challan_items")
                    conn.execute("DELETE FROM challans")
                    conn.execute("DELETE FROM lot_pieces")
                    conn.execute("DELETE FROM physical_counts")
                    conn.execute("DELETE FROM process_logs")
                    conn.execute("DELETE FROM movements")
                    conn.execute("DELETE FROM lots")
                    conn.execute("DELETE FROM items")
                    conn.execute("DELETE FROM counters")
                    for k, v in settings.items():
                        conn.execute(
                            "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                            (k, v),
                        )
                    for it in items:
                        conn.execute(
                            """INSERT INTO items (id, sku, name, category, default_workflow, unit, alt_unit, alt_factor,
                               hsn_code, specs, min_stock, rack_default, created_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (it["id"], it["sku"], it["name"], it["category"], it["default_workflow"], it["unit"],
                             it["alt_unit"], it["alt_factor"], it["hsn_code"], it["specs"], it["min_stock"],
                             it["rack_default"], it["created_at"]),
                        )
                    for l in lots:
                        conn.execute(
                            """INSERT INTO lots (id, lot_number, item_id, workflow, lot_type, stage, received_date,
                               initial_qty, available_qty, pack_unit, pack_qty_per, pack_count, loose_qty, packing_info,
                               party_name, bill_ref, rack_location, specs, color_hex, color_name, is_open, qc_status, is_void,
                               parent_lot_id, notes, created_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (l["id"], l["lot_number"], l["item_id"], l["workflow"], l["lot_type"], l["stage"],
                             l["received_date"], l["initial_qty"], l["available_qty"], l["pack_unit"], l["pack_qty_per"],
                             l["pack_count"], l["loose_qty"], l["packing_info"], l["party_name"], l["bill_ref"],
                             l["rack_location"], l["specs"], l["color_hex"], l["color_name"], l["is_open"],
                             l["qc_status"], l["is_void"], l["parent_lot_id"], l["notes"], l["created_at"]),
                        )
                    for m in movements:
                        conn.execute(
                            """INSERT INTO movements (id, movement_date, lot_id, item_id, workflow, direction, stage_from,
                               stage_to, qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, vehicle_no, remarks, created_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (m["id"], m["movement_date"], m["lot_id"], m["item_id"], m["workflow"], m["direction"],
                             m["stage_from"], m["stage_to"], m["qty_in"], m["qty_out"], m["wastage_qty"],
                             m["party_or_operator"], m["doc_ref"], m["vehicle_no"], m["remarks"], m["created_at"]),
                        )
                    for p in process_logs:
                        conn.execute(
                            """INSERT INTO process_logs (id, log_date, workflow, lot_id, from_stage, to_stage, input_qty,
                               output_qty, wastage_qty, operator_or_party, doc_ref, output_lot_id, remarks, created_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (p["id"], p["log_date"], p["workflow"], p["lot_id"], p["from_stage"], p["to_stage"],
                             p["input_qty"], p["output_qty"], p["wastage_qty"], p["operator_or_party"],
                             p["doc_ref"], p["output_lot_id"], p["remarks"], p["created_at"]),
                        )
                    for prefix, last_num in counters.items():
                        conn.execute("INSERT OR REPLACE INTO counters (prefix, last_num) VALUES (?, ?)", (prefix, last_num))
                    for pc in pcounts:
                        conn.execute(
                            "INSERT INTO physical_counts (month, item_id, physical_qty, notes, updated_at) VALUES (?, ?, ?, ?, ?)",
                            (pc["month"], pc["item_id"], pc["physical_qty"], pc["notes"], pc["updated_at"]),
                        )
                    for lp in lpieces:
                        conn.execute(
                            """INSERT INTO lot_pieces (lot_id, piece_no, qty, status, movement_id, dispatched_date, party_name, doc_ref, notes)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (lp["lot_id"], lp["piece_no"], lp["qty"], lp["status"], lp["movement_id"],
                             lp["dispatched_date"], lp["party_name"], lp["doc_ref"], lp["notes"]),
                        )
                    for ch in challans_bk:
                        conn.execute(
                            """INSERT INTO challans (id, challan_no, challan_date, party_name, site_or_address, vehicle_no,
                               driver_name, lr_no, invoice_ref, remarks, total_items, total_packs, total_gross_wt, is_cancelled, created_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (ch["id"], ch["challan_no"], ch["challan_date"], ch["party_name"], ch["site_or_address"],
                             ch["vehicle_no"], ch["driver_name"], ch["lr_no"], ch["invoice_ref"], ch["remarks"],
                             ch["total_items"], ch["total_packs"], ch["total_gross_wt"], ch["is_cancelled"], ch["created_at"]),
                        )
                    for ci in challan_items_bk:
                        conn.execute(
                            """INSERT INTO challan_items (id, challan_id, lot_id, item_id, movement_id, lot_number, sku,
                               item_name, unit, pack_unit, pack_qty_per, piece_nos, piece_count, qty, gross_weight, remarks)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                            (ci["id"], ci["challan_id"], ci["lot_id"], ci["item_id"], ci["movement_id"], ci["lot_number"],
                             ci["sku"], ci["item_name"], ci["unit"], ci["pack_unit"], ci["pack_qty_per"], ci["piece_nos"],
                             ci["piece_count"], ci["qty"], ci["gross_weight"], ci["remarks"]),
                        )
                    conn.execute("COMMIT")
                except Exception:
                    conn.execute("ROLLBACK")
                    raise
                return self._send_json({"ok": True, "counts": {
                    "items": len(items), "lots": len(lots), "movements": len(movements), "physical_counts": len(pcounts), "challans": len(challans_bk),
                }})

            return self._send_error("Endpoint not found", 404)
        finally:
            conn.close()

    # ---------------- PUT ----------------
    def handle_api_put(self, path, body):
        conn = get_conn()
        now = datetime.now().isoformat(timespec="seconds")
        try:
            self._require_auth(conn)

            if path.startswith("/api/items/"):
                item_id = parse_int(path.split("/")[-1], "Item ID", min_val=1)
                existing = conn.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()
                if not existing:
                    raise ValueError("Item not found.")
                sku = str(body.get("sku", existing["sku"])).strip().upper()
                name = str(body.get("name", existing["name"])).strip()
                if not sku or not name:
                    raise ValueError("SKU and Item Name are required.")
                wf = str(body.get("default_workflow", existing["default_workflow"])).strip().upper()
                if wf not in WORKFLOWS:
                    raise ValueError(f"Invalid workflow '{wf}'.")
                alt_factor = parse_finite_float(body.get("alt_factor", existing["alt_factor"]), "Alt Factor", min_val=0.001, default=1)
                min_stock = parse_finite_float(body.get("min_stock", existing["min_stock"]), "Min Stock", min_val=0, default=0)
                conn.execute("BEGIN")
                conn.execute(
                    """UPDATE items SET sku=?, name=?, category=?, default_workflow=?, unit=?, alt_unit=?,
                       alt_factor=?, hsn_code=?, specs=?, min_stock=?, rack_default=? WHERE id=?""",
                    (
                        sku, name,
                        str(body.get("category", existing["category"])).strip().upper(),
                        wf,
                        str(body.get("unit", existing["unit"])).strip() or "Nos",
                        str(body.get("alt_unit", existing["alt_unit"])).strip(),
                        alt_factor,
                        str(body.get("hsn_code", existing["hsn_code"])).strip(),
                        str(body.get("specs", existing["specs"])).strip(),
                        min_stock,
                        str(body.get("rack_default", existing["rack_default"])).strip(),
                        item_id,
                    ),
                )
                conn.execute("COMMIT")
                return self._send_json(dict(conn.execute("SELECT * FROM items WHERE id=?", (item_id,)).fetchone()))

            if path.startswith("/api/challans/"):
                cid = parse_int(path.split("/")[-1], "Challan ID", min_val=1)
                conn.execute("BEGIN")
                ch = conn.execute("SELECT * FROM challans WHERE id=?", (cid,)).fetchone()
                if not ch:
                    conn.execute("ROLLBACK")
                    raise ValueError("Challan not found.")
                conn.execute(
                    """UPDATE challans SET invoice_ref=?, lr_no=?, vehicle_no=?, driver_name=?, site_or_address=?, remarks=?
                       WHERE id=?""",
                    (
                        str(body.get("invoice_ref", ch["invoice_ref"])).strip(),
                        str(body.get("lr_no", ch["lr_no"])).strip(),
                        str(body.get("vehicle_no", ch["vehicle_no"])).strip(),
                        str(body.get("driver_name", ch["driver_name"])).strip(),
                        str(body.get("site_or_address", ch["site_or_address"])).strip(),
                        str(body.get("remarks", ch["remarks"])).strip(),
                        cid,
                    ),
                )
                conn.execute("COMMIT")
                res = dict(conn.execute("SELECT * FROM challans WHERE id=?", (cid,)).fetchone())
                res["items"] = rows_to_dicts(conn.execute("SELECT * FROM challan_items WHERE challan_id=? ORDER BY id ASC", (cid,)).fetchall())
                return self._send_json(res)

            if path.startswith("/api/lots/"):
                lot_id = parse_int(path.split("/")[-1], "Lot ID", min_val=1)
                conn.execute("BEGIN IMMEDIATE")
                lot = conn.execute("SELECT * FROM lots WHERE id=?", (lot_id,)).fetchone()
                if not lot:
                    conn.execute("ROLLBACK")
                    raise ValueError("Lot not found.")
                item = conn.execute("SELECT * FROM items WHERE id=?", (lot["item_id"],)).fetchone()
                unit = item["unit"] if item else ""

                recv_date = parse_iso_date(body.get("received_date", lot["received_date"]), "Received Date")
                mc_hex, mc_name, _ = month_color_for(recv_date)
                qc = str(body.get("qc_status", lot["qc_status"])).strip().upper()
                if qc not in VALID_QC:
                    qc = lot["qc_status"]
                pack_unit = str(body.get("pack_unit", lot["pack_unit"])).strip()
                pack_qty_per = parse_finite_float(body.get("pack_qty_per", lot["pack_qty_per"]), "Qty per Pack", min_val=0, default=0)
                pack_count = parse_int(body.get("pack_count", lot["pack_count"]), "Pack Count", min_val=0, default=0)
                loose_qty = parse_finite_float(body.get("loose_qty", lot["loose_qty"]), "Loose Qty", min_val=0, default=0)
                pack_info_in = str(body.get("packing_info", "")).strip() if "packing_info" in body else lot["packing_info"]
                if not pack_info_in:
                    pack_info_in = format_pack_info(pack_unit, pack_qty_per, pack_count, loose_qty, unit)

                new_avail = float(lot["available_qty"])
                new_stage = lot["stage"]
                is_open = 1 if body.get("is_open", lot["is_open"]) else 0
                if "available_qty" in body and body.get("available_qty") is not None and str(body.get("available_qty")).strip() != "":
                    req_avail = parse_finite_float(body.get("available_qty"), "Available Qty", min_val=0)
                    diff = safe_round(req_avail - new_avail)
                    if abs(diff) > 1e-6:
                        if lot["is_void"]:
                            conn.execute("ROLLBACK")
                            raise ValueError("Cannot adjust quantity of a voided lot. Create a new inward lot instead.")
                        adj_date = parse_iso_date(body.get("adjust_date"), "Adjustment Date", default=date.today().isoformat())
                        adj_reason = str(body.get("adjust_reason") or "Physical stock edit").strip()
                        qty_in = diff if diff > 0 else 0.0
                        qty_out = abs(diff) if diff < 0 else 0.0
                        conn.execute(
                            """INSERT INTO movements (movement_date, lot_id, item_id, workflow, direction, stage_from, stage_to,
                               qty_in, qty_out, wastage_qty, party_or_operator, doc_ref, remarks, created_at)
                               VALUES (?, ?, ?, ?, 'ADJUSTMENT', ?, 'ADJUSTMENT', ?, ?, 0, 'Physical Edit', ?, ?, ?)""",
                            (adj_date, lot_id, lot["item_id"], lot["workflow"], lot["stage"], qty_in, qty_out, lot["lot_number"], adj_reason, now),
                        )
                        new_avail = req_avail
                        if new_avail == 0:
                            is_open = 0
                            new_stage = "Outward" if lot["workflow"] == "TD" else "Dispatched"
                        elif new_avail > 0 and new_stage in ("Outward", "Dispatched"):
                            new_stage = WORKFLOWS[lot["workflow"]]["stages"][0]

                conn.execute(
                    """UPDATE lots SET received_date=?, color_hex=?, color_name=?, available_qty=?, stage=?,
                       pack_unit=?, pack_qty_per=?, pack_count=?, loose_qty=?, packing_info=?,
                       party_name=?, bill_ref=?, rack_location=?, specs=?, is_open=?, qc_status=?, notes=?
                       WHERE id=?""",
                    (
                        recv_date, mc_hex, mc_name, new_avail, new_stage,
                        pack_unit, pack_qty_per, pack_count, loose_qty, pack_info_in,
                        str(body.get("party_name", lot["party_name"])).strip(),
                        str(body.get("bill_ref", lot["bill_ref"])).strip(),
                        str(body.get("rack_location", lot["rack_location"])).strip(),
                        str(body.get("specs", lot["specs"])).strip(),
                        is_open, qc,
                        str(body.get("notes", lot["notes"])).strip(),
                        lot_id,
                    ),
                )
                conn.execute("COMMIT")
                row = conn.execute(
                    "SELECT l.*, i.sku, i.name as item_name, i.unit, i.alt_unit, i.alt_factor FROM lots l JOIN items i ON i.id=l.item_id WHERE l.id=?",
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
            self._require_auth(conn, destructive=True)

            if path.startswith("/api/items/"):
                item_id = parse_int(path.split("/")[-1], "Item ID", min_val=1)
                has_lots = conn.execute("SELECT COUNT(*) as c FROM lots WHERE item_id=?", (item_id,)).fetchone()["c"]
                if has_lots > 0:
                    return self._send_error("Cannot delete item that has lot records.", 400)
                conn.execute("BEGIN")
                conn.execute("DELETE FROM items WHERE id=?", (item_id,))
                conn.execute("COMMIT")
                return self._send_json({"ok": True})

            if path.startswith("/api/lots/"):
                lot_id = parse_int(path.split("/")[-1], "Lot ID", min_val=1)
                has_hist = (
                    conn.execute("SELECT COUNT(*) as c FROM movements WHERE lot_id=?", (lot_id,)).fetchone()["c"]
                    + conn.execute("SELECT COUNT(*) as c FROM process_logs WHERE lot_id=? OR output_lot_id=?", (lot_id, lot_id)).fetchone()["c"]
                    + conn.execute("SELECT COUNT(*) as c FROM lots WHERE parent_lot_id=?", (lot_id,)).fetchone()["c"]
                )
                if has_hist > 0:
                    return self._send_error(
                        "Cannot delete lot with ledger history. Use 'Void Lot' instead so monthly opening/closing stays accurate.",
                        400,
                    )
                conn.execute("BEGIN")
                conn.execute("DELETE FROM lots WHERE id=?", (lot_id,))
                conn.execute("COMMIT")
                return self._send_json({"ok": True})

            return self._send_error("Endpoint not found", 404)
        finally:
            conn.close()


def main():
    os.makedirs(PUBLIC_DIR, exist_ok=True)
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", DEFAULT_PORT), AppHandler)
    ips = get_lan_ips()
    print("=" * 64)
    print(f"  {DEFAULT_COMPANY_NAME} — Stock, Workflow & A4 Sticker ERP")
    print("=" * 64)
    print(f"  Database : {DB_PATH}")
    print(f"  PC URL   : http://localhost:{DEFAULT_PORT}")
    for ip in ips:
        print(f"  Mobile   : http://{ip}:{DEFAULT_PORT}  (Same Wi-Fi)")
    print("=" * 64)
    print("  Keep this window open while using the app. Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()


if __name__ == "__main__":
    main()
