#!/usr/bin/env python3
"""AgentPay for Pi staging server.

Pi Login is verified server-side against Pi Platform API /me.
No Pi payment is created by this prototype yet.
"""

from __future__ import annotations

import json
import math
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
PI_ME_URL = "https://api.minepi.com/v2/me"
# Insertion-ordered dict used as a bounded set (oldest evicted first).
SEEN_NONCES: dict[str, None] = {}
MAX_SEEN_NONCES = 10000

CSP = (
    "default-src 'self'; "
    "script-src 'self' https://sdk.minepi.com; "
    "style-src 'self'; "
    "img-src 'self' data:; "
    "connect-src 'self' https://socialchain.app; "
    "object-src 'none'; "
    "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com; "
    "base-uri 'none'; form-action 'self'"
)


PRICE_IDS = {"usdc": "usd-coin", "usdt": "tether", "btc": "bitcoin", "eth": "ethereum", "zec": "zcash", "bnb": "binancecoin", "sol": "solana", "xrp": "ripple"}
PRICE_FALLBACK = {"usdc": {"usd": 1.0, "change24h": 0.0}, "usdt": {"usd": 0.9993, "change24h": 0.02}, "btc": {"usd": 46671, "change24h": 6.54}, "eth": {"usd": 1444.65, "change24h": 7.65}, "zec": {"usd": 823.39, "change24h": -3.93}, "bnb": {"usd": 462.11, "change24h": 7.5}, "sol": {"usd": 61.91, "change24h": 8.43}, "xrp": {"usd": 0.7758, "change24h": 4.55}}
_price_cache: dict = {}

def get_prices() -> dict:
    """Real market reference prices; balances stay testnet."""
    if _price_cache and time.time() - _price_cache["at"] < 60:
        return _price_cache["payload"]
    try:
        ids = ",".join(PRICE_IDS.values())
        req = urllib.request.Request(
            f"https://api.coingecko.com/api/v3/simple/price?ids={ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true",
            headers={"Accept": "application/json", "User-Agent": "AgentPayWallet/0.1"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        prices = {}
        for key, pid in PRICE_IDS.items():
            usd = data[pid]["usd"]; ch = data[pid].get("usd_24h_change", 0)
            if not isinstance(usd, (int, float)) or usd <= 0:
                raise ValueError("bad price")
            vol = data[pid].get("usd_24h_vol"); prices[key] = {"usd": usd, "change24h": ch if isinstance(ch, (int, float)) else 0, "volume24h": vol if isinstance(vol, (int, float)) else None}
        payload = {"ok": True, "source": "coingecko", "stale": False, "prices": prices}
        _price_cache.update(at=time.time(), payload=payload)
        return payload
    except Exception:
        if _price_cache:
            return {**_price_cache["payload"], "stale": True}
        return {"ok": True, "source": "fallback", "stale": True, "prices": PRICE_FALLBACK}

CANDLE_SYMBOLS = {"usdt": "USDT", "btc": "BTC", "eth": "ETH", "zec": "ZEC", "bnb": "BNB", "sol": "SOL", "xrp": "XRP"}
_candle_cache: dict = {}

def get_candles(symbol_raw: str | None) -> dict | None:
    """Real hourly OHLCV candles from Coinbase public API; cache 60s, stale fallback."""
    symbol = (symbol_raw or "").upper()
    key = symbol.lower()
    if key == "usdc":
        now = int(time.time() // 3600) * 3600
        candles = [{"t": now - (47 - i) * 3600, "o": 1, "h": 1, "l": 1, "c": 1, "v": 0} for i in range(48)]
        return {"ok": True, "symbol": "USDC", "source": "peg", "stale": False, "granularity": 3600, "candles": candles}
    if key not in CANDLE_SYMBOLS:
        return None
    cached = _candle_cache.get(key)
    if cached and time.time() - cached["at"] < 60:
        return cached["payload"]
    try:
        req = urllib.request.Request(
            f"https://api.exchange.coinbase.com/products/{CANDLE_SYMBOLS[key]}-USD/candles?granularity=3600",
            headers={"Accept": "application/json", "User-Agent": "AgentPayWallet/0.1"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
        candles = [
            {"t": r[0], "l": r[1], "h": r[2], "o": r[3], "c": r[4], "v": r[5]}
            for r in rows if isinstance(r, list) and len(r) >= 6 and isinstance(r[4], (int, float)) and r[4] > 0
        ]
        candles = sorted(candles, key=lambda c: c["t"])[-48:]
        if len(candles) < 2:
            raise ValueError("bad candles")
        payload = {"ok": True, "symbol": symbol, "source": "coinbase", "stale": False, "granularity": 3600, "candles": candles}
        _candle_cache[key] = {"at": time.time(), "payload": payload}
        return payload
    except Exception:
        if cached:
            return {**cached["payload"], "stale": True}
        return {"ok": True, "symbol": symbol, "source": "fallback", "stale": True, "granularity": 3600, "candles": []}


def decimal_value(value: object) -> Decimal | None:
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError):
        return None
    return number if number.is_finite() else None


def check_invoice(payload: dict) -> tuple[int, dict]:
    merchant = payload.get("merchant").strip() if isinstance(payload.get("merchant"), str) else ""
    nonce = payload.get("nonce").strip() if isinstance(payload.get("nonce"), str) else ""
    amount = decimal_value(payload.get("amount"))
    limit = decimal_value(payload.get("limit"))
    expires_at = payload.get("expires_at")

    if not merchant or len(merchant) > 80:
        return 400, {"approved": False, "reason": "Merchant tidak valid."}
    if amount is None or amount <= 0:
        return 400, {"approved": False, "reason": "Jumlah harus lebih dari 0."}
    if limit is None or limit <= 0:
        return 400, {"approved": False, "reason": "Batas belanja harus lebih dari 0."}
    if amount > limit:
        return 200, {"approved": False, "reason": "Jumlah melebihi batas belanja."}
    now = time.time()
    if (
        not isinstance(expires_at, (int, float))
        or isinstance(expires_at, bool)
        or not math.isfinite(expires_at)
        or expires_at <= now
    ):
        return 200, {"approved": False, "reason": "Invoice sudah kedaluwarsa."}
    if expires_at > now + 86400:
        return 200, {"approved": False, "reason": "Masa berlaku invoice tidak valid."}
    if not nonce or len(nonce) > 128:
        return 400, {"approved": False, "reason": "Nonce invoice tidak valid."}
    if nonce in SEEN_NONCES:
        return 200, {"approved": False, "reason": "Invoice terdeteksi replay."}

    if len(SEEN_NONCES) >= MAX_SEEN_NONCES:
        SEEN_NONCES.pop(next(iter(SEEN_NONCES)))
    SEEN_NONCES[nonce] = None
    return 200, {
        "approved": True,
        "reason": "Invoice lolos pemeriksaan awal. Pembayaran belum dibuat.",
        "merchant": merchant,
        "amount": str(amount),
        "limit": str(limit),
    }


def verify_pi_token(access_token: str) -> tuple[int, dict]:
    if not access_token or len(access_token) > 4096:
        return 400, {"authenticated": False, "reason": "Access token tidak valid."}
    request = urllib.request.Request(
        PI_ME_URL,
        headers={"Authorization": f"Bearer {access_token}", "Accept": "application/json"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        return 401 if error.code == 401 else 502, {
            "authenticated": False,
            "reason": "Pi menolak atau gagal memverifikasi token.",
        }
    except (urllib.error.URLError, TimeoutError, ValueError):
        return 502, {"authenticated": False, "reason": "Verifikasi Pi tidak dapat dihubungi."}

    uid = data.get("uid")
    if not isinstance(uid, str) or not uid:
        return 502, {"authenticated": False, "reason": "Respons Pi tidak memuat UID."}
    return 200, {
        "authenticated": True,
        "uid": uid,
        "username": data.get("username") if isinstance(data.get("username"), str) else None,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "AgentPayPi/0.1"

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.security_headers()
        self.end_headers()
        self.wfile.write(body)

    def security_headers(self) -> None:
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")

    def read_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > 16384:
            return None
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            return None
        return payload if isinstance(payload, dict) else None

    def do_GET(self) -> None:
        routes = {
            "/": ("index.html", "text/html; charset=utf-8"),
            "/app.js": ("app.js", "text/javascript; charset=utf-8"),
            "/styles.css": ("styles.css", "text/css; charset=utf-8"),
            "/privacy": ("privacy.html", "text/html; charset=utf-8"),
            "/terms": ("terms.html", "text/html; charset=utf-8"),
            "/health": (None, "application/json; charset=utf-8"),
        }
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/candles":
            payload = get_candles(urllib.parse.parse_qs(parsed.query).get("symbol", [None])[0])
            self.send_json(200 if payload else 400, payload or {"error": "unknown_symbol"})
            return
        if self.path == "/api/prices":
            self.send_json(200, get_prices())
            return
        if self.path == "/health":
            self.send_json(200, {"ok": True, "network": "testnet", "payments_enabled": False})
            return
        route = routes.get(self.path)
        if route is None:
            self.send_json(404, {"error": "not_found"})
            return
        filename, content_type = route
        body = (PUBLIC / filename).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.security_headers()
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        payload = self.read_json()
        if payload is None:
            self.send_json(400, {"error": "invalid_json"})
            return
        if self.path == "/api/auth/verify":
            token = payload.get("access_token")
            status, result = verify_pi_token(token if isinstance(token, str) else "")
            self.send_json(status, result)
            return
        if self.path == "/api/invoice/check":
            status, result = check_invoice(payload)
            self.send_json(status, result)
            return
        self.send_json(404, {"error": "not_found"})

    def log_message(self, format: str, *args: object) -> None:
        # Never log request bodies or access tokens.
        print(f"{self.command} {self.path}")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "3000"))
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
