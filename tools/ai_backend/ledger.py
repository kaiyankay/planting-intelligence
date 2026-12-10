"""The persistent usage ledger: how many provider requests were made and what they cost, across restarts.

File: <repo root>/.ai-usage/ledger.json (a dot-directory: ignored by git and never served). The path can be given
to Ledger() in code, which the tests do.

Rules
  - Every request is counted and written to disk BEFORE it is handed to the network (reserve), and charged the
    worst case it could cost. When the reply arrives the worst case is replaced by the real cost (settle). A
    request that failed, timed out or was never settled keeps the worst case, so a failure cannot hide spend.
  - worst case = ceil(request body bytes / 3) input tokens at the input price (no cache hit assumed)
                 + the output limit of the request at the output price.
  - A request is refused (BudgetExhausted, nothing sent) when the request count has reached
    AI_BUDGET_MAX_REQUESTS, or when the recorded cost plus the worst case of this request would exceed AI_BUDGET_USD.
  - A ledger file that exists but cannot be read, or that cannot be written, raises LedgerError: the server then
    refuses to send. A fresh count is never started silently. Only reset() starts a new ledger, and only the
    owner's command (budget.py reset --confirm RESET) calls it.
  - Nothing of the key, the request or the reply text is stored: counts, token numbers, costs, model ids, codes.
"""
import contextlib
import datetime
import decimal
import json
import math
import os
import re
import threading

try:
    import fcntl                     # one writer at a time, also across processes (server and budget.py)
except ImportError:                  # pragma: no cover  (not available on every platform; the thread lock still holds)
    fcntl = None

from ai_backend import config as config_mod

FORMAT = "planting-intelligence/ai-usage-ledger"
VERSION = 1
DEFAULT_DIR = os.path.join(config_mod.REPO_ROOT, ".ai-usage")
DEFAULT_PATH = os.path.join(DEFAULT_DIR, "ledger.json")

USAGE_KEYS = ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")
_COUNTERS = ("requests", "failed", "inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "unknownUsageRequests")
_MODEL = re.compile(r"^[A-Za-z0-9._:@-]{1,100}$")
_CODE = re.compile(r"^[A-Za-z_]{1,40}$")
_MICRO = decimal.Decimal("0.000001")
_MILLION = decimal.Decimal(1000000)


class LedgerError(Exception):
    """The ledger cannot be read or written. The gate closes; nothing is sent."""

    def __init__(self, message):
        Exception.__init__(self, message)
        self.message = message


class BudgetExhausted(Exception):
    """The persistent budget does not allow this request. Nothing was sent."""

    def __init__(self, message):
        Exception.__init__(self, message)
        self.message = message


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _dec(value):
    return decimal.Decimal(str(value))


def clean_usage(usage):
    """The four token counts of a reply, or None when the two basic ones cannot be read."""
    if not isinstance(usage, dict):
        return None
    out = {k: usage[k] for k in USAGE_KEYS if isinstance(usage.get(k), int) and not isinstance(usage.get(k), bool) and usage[k] >= 0}
    if "input_tokens" not in out or "output_tokens" not in out:
        return None
    return out


def clean_model(model):
    """The model id a reply names, or None when it is not a plain id. The reply is untrusted."""
    return model if isinstance(model, str) and _MODEL.match(model) else None


def usage_cost(config, usage):
    """USD (Decimal, 6 decimals) of one reply's usage at the configured prices."""
    p = config.prices()
    total = (_dec(p["input"]) * usage.get("input_tokens", 0) + _dec(p["output"]) * usage.get("output_tokens", 0)
             + _dec(p["cacheRead"]) * usage.get("cache_read_input_tokens", 0)
             + _dec(p["cacheWrite"]) * usage.get("cache_creation_input_tokens", 0)) / _MILLION
    return total.quantize(_MICRO, rounding=decimal.ROUND_HALF_UP)


def worst_case(config, body_bytes, max_output_tokens):
    """USD (Decimal, rounded up) the request could cost at most: every byte as fresh input, the whole output limit used."""
    p = config.prices()
    tokens_in = int(math.ceil(max(0, int(body_bytes)) / 3.0))
    total = (_dec(p["input"]) * tokens_in + _dec(p["output"]) * max(0, int(max_output_tokens))) / _MILLION
    return total.quantize(_MICRO, rounding=decimal.ROUND_UP)


def fresh():
    stamp = now()
    return {"format": FORMAT, "version": VERSION, "createdAt": stamp, "updatedAt": stamp, "requests": 0, "failed": 0,
            "inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0, "cacheWriteTokens": 0, "costUsd": 0.0,
            "unknownUsageRequests": 0, "models": {}, "entries": []}


def _whole(value):
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _valid(state):
    if not isinstance(state, dict) or state.get("format") != FORMAT or state.get("version") != VERSION:
        return False
    if not all(_whole(state.get(k)) for k in _COUNTERS):
        return False
    cost = state.get("costUsd")
    if isinstance(cost, bool) or not isinstance(cost, (int, float)) or not math.isfinite(cost) or cost < 0:
        return False
    if not isinstance(state.get("createdAt"), str) or not isinstance(state.get("models"), dict):
        return False
    entries = state.get("entries")
    if not isinstance(entries, list) or len(entries) != state["requests"]:
        return False                 # a count that disagrees with its own entries is not trusted
    for e in entries:
        c = e.get("costUsd") if isinstance(e, dict) else None
        if isinstance(c, bool) or not isinstance(c, (int, float)) or not math.isfinite(c) or c < 0:
            return False
    return True


class Ledger:
    def __init__(self, path=None):
        self.path = DEFAULT_PATH if path is None else path
        self._thread_lock = threading.Lock()

    # ------------------------------------------------------------------ reading
    def _load(self):
        """The state on disk, or None when there is no ledger yet. Raises LedgerError when a file is there but unusable."""
        if not os.path.lexists(self.path):
            return None
        try:
            with open(self.path, "r", encoding="utf-8") as fh:
                state = json.load(fh)
        except (OSError, ValueError, RecursionError):
            raise LedgerError("The usage ledger exists but could not be read.")
        if not _valid(state):
            raise LedgerError("The usage ledger exists but is not a valid ledger.")
        return state

    def read(self):
        """The state on disk, or what a new ledger would hold (nothing is written). Raises LedgerError."""
        state = self._load()
        return fresh() if state is None else state

    def problem(self):
        """A sentence when the ledger could not be used for the next request, else None. Creates and changes nothing."""
        try:
            self._load()
        except LedgerError as e:
            return e.message
        folder = os.path.dirname(self.path)
        if os.path.lexists(self.path):
            if not os.access(self.path, os.W_OK) or not os.access(folder, os.W_OK | os.X_OK):
                return "The usage ledger cannot be written."
            return None
        probe = folder
        while probe and not os.path.lexists(probe):
            parent = os.path.dirname(probe)
            if parent == probe:
                break
            probe = parent
        if not os.path.isdir(probe) or not os.access(probe, os.W_OK | os.X_OK):
            return "The usage ledger cannot be created (its folder cannot be written)."
        return None

    # ------------------------------------------------------------------ writing
    @contextlib.contextmanager
    def _exclusive(self):
        with self._thread_lock:
            folder = os.path.dirname(self.path)
            handle = None
            try:
                os.makedirs(folder, mode=0o700, exist_ok=True)
                if fcntl is not None:
                    handle = os.open(os.path.join(folder, "ledger.lock"), os.O_CREAT | os.O_RDWR, 0o600)
                    fcntl.flock(handle, fcntl.LOCK_EX)
            except OSError:
                if handle is not None:
                    os.close(handle)
                raise LedgerError("The usage ledger cannot be written.")
            try:
                yield
            finally:
                if handle is not None:
                    try:
                        fcntl.flock(handle, fcntl.LOCK_UN)
                    finally:
                        os.close(handle)

    def _write(self, state):
        """Atomic: a temporary file in the same folder, flushed to disk, then renamed over the ledger."""
        state["updatedAt"] = now()
        folder = os.path.dirname(self.path)
        temp = "%s.tmp-%d-%d" % (self.path, os.getpid(), threading.get_ident())
        try:
            fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(state, fh, indent=1)
                fh.write("\n")
                fh.flush()
                os.fsync(fh.fileno())
            os.replace(temp, self.path)
            try:
                dfd = os.open(folder, os.O_RDONLY)
                try:
                    os.fsync(dfd)
                finally:
                    os.close(dfd)
            except OSError:
                pass                 # the rename itself succeeded
        except (OSError, ValueError, TypeError):
            try:
                os.unlink(temp)
            except OSError:
                pass
            raise LedgerError("The usage ledger cannot be written.")

    @staticmethod
    def _total(entries):
        return float(sum((_dec(e["costUsd"]) for e in entries), decimal.Decimal(0)).quantize(_MICRO))

    def reserve(self, config, body_bytes, max_output_tokens, step, round_no):
        """Count one request before it is sent. Returns its number. Raises BudgetExhausted or LedgerError (nothing sent)."""
        with self._exclusive():
            state = self.read()
            if state["requests"] >= config.budget_max_requests:
                raise BudgetExhausted("The AI budget of this server is used up: all %d requests it allows have been made. "
                                      "Nothing was sent. Only the owner can start a new budget." % config.budget_max_requests)
            cost, worst = _dec(state["costUsd"]), worst_case(config, body_bytes, max_output_tokens)
            if cost + worst > _dec(config.budget_usd):
                raise BudgetExhausted("The AI budget of this server does not cover another request: it could cost up to USD %.4f, "
                                      "USD %.4f of USD %.2f are already recorded. Nothing was sent. Only the owner can start a new budget."
                                      % (worst, cost, config.budget_usd))
            n = state["requests"] + 1
            state["entries"].append({"n": n, "at": now(), "step": step if isinstance(step, str) else None,
                                     "round": round_no if _whole(round_no) else None, "outcome": "pending", "stop": None,
                                     "usage": None, "costUsd": float(worst), "model": None})
            state["requests"] = n
            state["unknownUsageRequests"] += 1
            state["costUsd"] = self._total(state["entries"])
            self._write(state)       # on disk before the network send
            return n

    def settle(self, n, config, outcome, stop=None, usage=None, model=None):
        """Record how request n ended. With usage the worst case is replaced by the real cost; without, it stays charged.

        Returns the cost charged for the request (float). Raises LedgerError when the ledger cannot be updated: the
        request then stays on disk as counted and charged at its worst case.
        """
        usage, model = clean_usage(usage), clean_model(model)
        outcome = outcome if isinstance(outcome, str) and _CODE.match(outcome) else "INTERNAL_ERROR"
        with self._exclusive():
            state = self._load()
            entry = None
            if state is not None:
                entry = next((e for e in reversed(state["entries"]) if isinstance(e, dict) and e.get("n") == n), None)
            if entry is None or entry.get("outcome") != "pending":
                return 0.0           # the ledger was replaced meanwhile (owner's reset): the old one keeps the worst case
            entry["outcome"] = outcome
            entry["stop"] = stop if isinstance(stop, str) and _CODE.match(stop) else None
            entry["model"] = model
            if outcome != "ok":
                state["failed"] += 1
            if usage is not None:
                entry["usage"] = usage
                entry["costUsd"] = float(usage_cost(config, usage))
                state["unknownUsageRequests"] = max(0, state["unknownUsageRequests"] - 1)
                state["inputTokens"] += usage.get("input_tokens", 0)
                state["outputTokens"] += usage.get("output_tokens", 0)
                state["cacheReadTokens"] += usage.get("cache_read_input_tokens", 0)
                state["cacheWriteTokens"] += usage.get("cache_creation_input_tokens", 0)
            if model is not None:
                prior = state["models"].get(model)
                state["models"][model] = (prior if _whole(prior) else 0) + 1
            state["costUsd"] = self._total(state["entries"])
            self._write(state)
            return entry["costUsd"]

    def reset(self):
        """THE OWNER'S ACT (budget.py reset --confirm RESET): archive the ledger as it is and start a new one.

        Returns the path of the archived file, or None when there was no ledger. An unreadable ledger is archived
        as it is, too: this is the way out of a closed gate after the file was damaged.
        """
        with self._exclusive():
            archived = None
            if os.path.lexists(self.path):
                folder = os.path.join(os.path.dirname(self.path), "archive")
                stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
                try:
                    os.makedirs(folder, mode=0o700, exist_ok=True)
                    archived, k = os.path.join(folder, "ledger-%s.json" % stamp), 1
                    while os.path.lexists(archived):
                        k += 1
                        archived = os.path.join(folder, "ledger-%s-%d.json" % (stamp, k))
                    os.replace(self.path, archived)
                except OSError:
                    raise LedgerError("The usage ledger could not be archived; nothing was reset.")
            self._write(fresh())
            return archived

    # ------------------------------------------------------------------ what may be shown
    def summary(self, config, state=None):
        """The public budget summary (health, turn answers, budget.py status). Raises LedgerError."""
        state = self.read() if state is None else state
        used, cost, limit = state["requests"], _dec(state["costUsd"]), _dec(config.budget_usd)
        # the cheapest request this server could still make: an empty body and the smaller of the two output limits
        cheapest = worst_case(config, 0, min(config.max_output_tokens, config.mix_max_output_tokens))
        reason = None
        if used >= config.budget_max_requests:
            reason = "All %d requests of the budget have been made." % config.budget_max_requests
        elif cost + cheapest > limit:
            reason = "The recorded cost leaves no room for another request under the budget of USD %.2f." % config.budget_usd
        return {
            "maxRequests": config.budget_max_requests, "usedRequests": used,
            "remainingRequests": max(0, config.budget_max_requests - used),
            "maxUsd": config.budget_usd, "usedUsd": round(float(cost), 4),
            "remainingUsd": round(max(0.0, float(limit - cost)), 4),
            "exhausted": reason is not None, "reason": reason,
            "unknownUsageRequests": state["unknownUsageRequests"],
            "pricesPerMTok": config.prices(), "since": state["createdAt"],
        }

    def unavailable_summary(self, config, reason):
        """The same shape when the ledger cannot be read: nothing is known, nothing is allowed."""
        return {"maxRequests": config.budget_max_requests, "usedRequests": None, "remainingRequests": 0,
                "maxUsd": config.budget_usd, "usedUsd": None, "remainingUsd": 0.0, "exhausted": True, "reason": reason,
                "unknownUsageRequests": None, "pricesPerMTok": config.prices(), "since": None}

    @staticmethod
    def models_seen(state, configured):
        """(the most recent model id a reply named, whether a successful reply named the configured model)."""
        seen, verified = None, False
        for e in state.get("entries", []):
            model = clean_model(e.get("model")) if isinstance(e, dict) else None
            if model is None:
                continue
            seen = model
            if e.get("outcome") == "ok" and isinstance(configured, str) and configured and model.startswith(configured):
                verified = True
        return seen, verified
