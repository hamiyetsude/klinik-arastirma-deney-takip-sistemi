"""
Klinik Araştırma ve Deney Takip Sistemi — Sıfır Bağımlılıklı Yerel API & Web Sunucusu.

Kullanım:
    python backend/server.py --port 8000
    python backend/server.py --port 8000 --mssql --mssql-conn "DRIVER={ODBC Driver 18 for SQL Server};SERVER=localhost;DATABASE=KlinikArastirmaDB;Trusted_Connection=yes;TrustServerCertificate=yes;"
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import sqlite3
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT_DIR / "docs"
SCHEMA_FILE = Path(__file__).resolve().parent / "schema_sqlite.sql"
DEFAULT_DB_FILE = Path(__file__).resolve().parent / "klinik_arastirma.db"

ALLOWED_VIEWS = {
    "vw_KlinikDeneyOzeti",
    "vw_HastaGuvenlikTakibi",
    "vw_KritikGuvenlikUyarilari",
}

ALLOWED_TABLES = {
    "Hastalar",
    "Doktorlar",
    "Ilaclar",
    "KlinikDeneyler",
    "HastaDeneyKayitlari",
    "IlacDozlari",
    "DozAsimlari",
    "YanEtkilerVeTepkiler",
}

mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/javascript", ".js")


class DatabaseBackend:
    """SQLite veya opsiyonel pyodbc SQL Server bağlantı yöneticisi."""

    def __init__(self, db_path: Path, use_mssql: bool = False, mssql_conn: str = "") -> None:
        self.db_path = db_path
        self.use_mssql = use_mssql
        self.mssql_conn = mssql_conn
        self.lock = threading.Lock()
        self.engine_name = "mssql" if use_mssql else "sqlite"

        if self.use_mssql:
            try:
                import pyodbc  # type: ignore
            except ImportError as exc:
                raise RuntimeError("MSSQL modu için 'pyodbc' paketi gereklidir: pip install pyodbc") from exc
            self._pyodbc = pyodbc
        else:
            self._init_sqlite()

    def _init_sqlite(self) -> None:
        if not self.db_path.exists():
            schema_sql = SCHEMA_FILE.read_text(encoding="utf-8")
            with sqlite3.connect(self.db_path) as conn:
                conn.executescript(schema_sql)
                conn.commit()

    def _connect(self):
        if self.use_mssql:
            return self._pyodbc.connect(self.mssql_conn)
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def fetch_all(self, sql: str, params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
        with self.lock:
            with self._connect() as conn:
                cur = conn.cursor()
                cur.execute(sql, params)
                cols = [d[0] for d in cur.description] if cur.description else []
                return [dict(zip(cols, row)) for row in cur.fetchall()]

    def fetch_scalar(self, sql: str, params: tuple[Any, ...] = ()) -> Any:
        rows = self.fetch_all(sql, params)
        if not rows:
            return None
        first = rows[0]
        return next(iter(first.values()))

    def add_dose(self, kayit_id: int, verilen_doz: float, personel: str, mudahale_notu: str | None = None) -> dict[str, Any]:
        with self.lock:
            with self._connect() as conn:
                cur = conn.cursor()
                if self.use_mssql:
                    cur.execute(
                        "EXEC dbo.sp_IlacDozKaydiEkle @KayitID=?, @VerilenDozMG=?, @UygulayanPersonel=?, @MudahaleNotu=?",
                        (kayit_id, verilen_doz, personel, mudahale_notu),
                    )
                    row = cur.fetchone()
                    conn.commit()
                    return {
                        "eklenenDozTakipID": int(row[0]),
                        "hesaplananAsimMG": float(row[1]),
                        "maksimumGuvenliDozMG": float(row[2]),
                    }

                cur.execute(
                    """
                    SELECT kd.IlacID, i.MaksimumGuvenliDozMG
                    FROM HastaDeneyKayitlari hdk
                    INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
                    INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
                    WHERE hdk.KayitID = ?
                    """,
                    (kayit_id,),
                )
                meta = cur.fetchone()
                if not meta:
                    raise ValueError("Geçersiz KayitID değeri.")
                max_doz = float(meta[1])

                cur.execute(
                    """
                    INSERT INTO IlacDozlari (KayitID, VerilenDozMG, VerilmeZamani, UygulayanPersonel)
                    VALUES (?, ?, datetime('now', 'localtime'), ?)
                    """,
                    (kayit_id, verilen_doz, personel),
                )
                doz_id = int(cur.lastrowid)
                asim = round(verilen_doz - max_doz, 2) if verilen_doz > max_doz else 0.0

                if asim > 0 and mudahale_notu:
                    cur.execute(
                        "UPDATE DozAsimlari SET MudahaleEdildiMi = 1, MudahaleNotu = ? WHERE DozTakipID = ?",
                        (mudahale_notu, doz_id),
                    )
                conn.commit()
                return {
                    "eklenenDozTakipID": doz_id,
                    "hesaplananAsimMG": asim,
                    "maksimumGuvenliDozMG": max_doz,
                    "triggerFired": asim > 0,
                }

    def add_side_effect(self, doz_takip_id: int, belirti: str, ciddiyet: str) -> dict[str, Any]:
        with self.lock:
            with self._connect() as conn:
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO YanEtkilerVeTepkiler (DozTakipID, Belirti, CiddiyetSeviyesi, DozDurdurulduMu)
                    VALUES (?, ?, ?, 0)
                    """,
                    (doz_takip_id, belirti, ciddiyet),
                )
                yan_etki_id = int(cur.lastrowid) if not self.use_mssql else None
                conn.commit()
                return {
                    "yanEtkiID": yan_etki_id,
                    "ciddiyet": ciddiyet,
                    "triggerFired": ciddiyet == "Kritik",
                }


class KlinikRequestHandler(SimpleHTTPRequestHandler):
    backend: DatabaseBackend

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DOCS_DIR), **kwargs)

    def _send_json(self, payload: Any, status: int = HTTPStatus.OK) -> None:
        raw = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json({"status": "ok", "engine": self.backend.engine_name})
            return

        if path == "/api/summary":
            counts = {tbl: self.backend.fetch_scalar(f"SELECT COUNT(*) FROM {tbl}") for tbl in ALLOWED_TABLES}
            self._send_json({"engine": self.backend.engine_name, "counts": counts})
            return

        if path.startswith("/api/views/"):
            view_name = path.removeprefix("/api/views/")
            if view_name not in ALLOWED_VIEWS:
                self._send_json({"error": "Geçersiz view adı."}, HTTPStatus.NOT_FOUND)
                return
            rows = self.backend.fetch_all(f"SELECT * FROM {view_name}")
            self._send_json({"view": view_name, "count": len(rows), "rows": rows})
            return

        if path.startswith("/api/tables/"):
            table_name = path.removeprefix("/api/tables/")
            if table_name not in ALLOWED_TABLES:
                self._send_json({"error": "Geçersiz tablo adı."}, HTTPStatus.NOT_FOUND)
                return
            rows = self.backend.fetch_all(f"SELECT * FROM {table_name}")
            self._send_json({"table": table_name, "count": len(rows), "rows": rows})
            return

        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            data = self._read_json_body()
            if path == "/api/query":
                sql = str(data.get("sql", "")).strip()
                if not sql.upper().startswith("SELECT"):
                    self._send_json({"error": "API konsolunda yalnızca SELECT sorgularına izin verilir."}, HTTPStatus.BAD_REQUEST)
                    return
                rows = self.backend.fetch_all(sql)
                self._send_json({"count": len(rows), "rows": rows})
                return

            if path == "/api/sp/add-dose":
                res = self.backend.add_dose(
                    kayit_id=int(data["kayitId"]),
                    verilen_doz=float(data["verilenDozMg"]),
                    personel=str(data["uygulayanPersonel"]),
                    mudahale_notu=data.get("mudahaleNotu"),
                )
                self._send_json(res, HTTPStatus.CREATED)
                return

            if path == "/api/side-effects":
                res = self.backend.add_side_effect(
                    doz_takip_id=int(data["dozTakipId"]),
                    belirti=str(data["belirti"]),
                    ciddiyet=str(data["ciddiyetSeviyesi"]),
                )
                self._send_json(res, HTTPStatus.CREATED)
                return

            self._send_json({"error": "Bilinmeyen API uç noktası."}, HTTPStatus.NOT_FOUND)
        except Exception as exc:
            self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)


def main() -> None:
    parser = argparse.ArgumentParser(description="Klinik Araştırma ve Deney Takip Sistemi Sunucusu")
    parser.add_argument("--host", default="127.0.0.1", help="Dinlenecek IP adresi (varsayılan: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="Port numarası (varsayılan: 8000)")
    parser.add_argument("--db", default=str(DEFAULT_DB_FILE), help="SQLite veritabanı dosya yolu")
    parser.add_argument("--mssql", action="store_true", help="SQLite yerine SQL Server (pyodbc) kullan")
    parser.add_argument("--mssql-conn", default="", help="SQL Server ODBC bağlantı dizesi")
    args = parser.parse_args()

    backend = DatabaseBackend(Path(args.db), use_mssql=args.mssql, mssql_conn=args.mssql_conn)

    class BoundHandler(KlinikRequestHandler):
        pass

    BoundHandler.backend = backend
    server = ThreadingHTTPServer((args.host, args.port), BoundHandler)
    print(f"KlinikArastirmaDB sunucusu çalışıyor: http://{args.host}:{args.port} (Motor: {backend.engine_name})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu durduruluyor...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
