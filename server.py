#!/usr/bin/env python3
"""AgentPay for Pi LOCAL DEV-ONLY server (127.0.0.1).

Not the deployed server: live Testnet payments/invoice binding run on
Cloudflare Pages Functions (functions/_lib.js), fail-closed without a
server-side PI_API_KEY secret. This file never creates a Pi payment,
never reads PI_API_KEY, and its invoice check is a local prototype only
(server cap 1 Test Pi, in-memory nonce) — do not expose it publicly.
Pi Login is verified server-side against Pi Platform API /me.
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


# Aligned with functions/_lib.js: Coinbase Exchange public stats (no key).
# No fabricated/stale numeric fallback: upstream failure => usd None,
# stale True (USDC $1 peg reference only), UI keeps last known values.
PRICE_SYMBOLS = {"usdt": "USDT", "btc": "BTC", "eth": "ETH", "zec": "ZEC", "bnb": "BNB", "sol": "SOL", "xrp": "XRP"}
PRICE_FALLBACK = {"usdc": {"usd": 1.0, "change24h": 0.0}, **{k: {"usd": None, "change24h": None} for k in PRICE_SYMBOLS}}
_price_cache: dict = {}

def get_prices() -> dict:
    """Real market reference prices (Coinbase); balances stay testnet."""
    if _price_cache and time.time() - _price_cache["at"] < 60:
        return _price_cache["payload"]
    prices = {"usdc": {"usd": 1.0, "change24h": 0.0}}
    stale = False
    for key, sym in PRICE_SYMBOLS.items():
        try:
            req = urllib.request.Request(
                f"https://api.exchange.coinbase.com/products/{sym}-USD/stats",
                headers={"Accept": "application/json", "User-Agent": "AgentPayWallet/0.1"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            usd, open_ = float(data["last"]), float(data["open"])
            if usd <= 0:
                raise ValueError("bad price")
            vol = data.get("volume")
            prices[key] = {"usd": usd, "change24h": (usd / open_ - 1) * 100 if open_ > 0 else 0,
                           "volume24h": float(vol) if vol is not None else None}
        except Exception:
            stale = True
            prices[key] = dict(PRICE_FALLBACK[key])
    payload = {"ok": True, "source": "coinbase", "stale": stale, "prices": prices}
    if not stale:
        _price_cache.update(at=time.time(), payload=payload)
    elif _price_cache:
        return {**_price_cache["payload"], "stale": True}
    return payload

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
    effective_limit = min(limit, Decimal("1"))  # server cap: 1 Test Pi
    if amount > effective_limit:
        return 200, {"approved": False, "reason": "Jumlah melebihi batas belanja server (maks 1 Test Pi).", "server_limit": "1"}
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
        "reason": "Invoice lolos pemeriksaan lokal (dev-only). Pembayaran hanya via server Pages Testnet.",
        "merchant": merchant,
        "amount": str(amount),
        "limit": str(effective_limit),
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
            "/pi-env.js": ("pi-env.js", "text/javascript; charset=utf-8"),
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
            self.send_json(200, {"ok": True, "network": "testnet", "payment_network": "Pi Testnet", "payments_enabled": False, "max_test_pi_amount": "1", "kv_bound": False, "fail_closed": True, "dev_only": True})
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
