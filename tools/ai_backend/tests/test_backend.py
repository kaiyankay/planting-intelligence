"""Offline tests of the local AI backend.

    .venv/bin/python -m unittest discover -s tools/ai_backend/tests -v      (from the repository root)
    .venv/bin/python tools/ai_backend/run_tests.py                          (same, and writes the JSON record)

Every test runs behind a network guard: any attempt to open a connection to a host other than this computer,
to resolve a foreign name, or to use urllib / the provider's send function raises at once and is recorded.
At the end of each test and of the whole module the record must be empty and provider.VENDOR_REQUESTS must be 0.

No real key is read: every Config here is built from an explicit dictionary or in code, never from the process
environment and never from the repository's own .env. The key used is the literal text "test-not-a-key".
Replies "from the provider" are hand-written fixtures (fake_transport.py), not model output.

Three more belts, because the repository may hold a real .env and a real usage ledger while the tests run:
  - during every test the default .env path of config.py points into a temporary folder, the known keys are taken
    out of the process environment, and any attempt to open the repository's own .env is refused and recorded;
  - the default paths of the ledger and the trace point into the test's temporary folder, and every server of a
    test is given explicit temporary paths anyway;
  - the suite records the state of <repo root>/.ai-usage/ before the first test and fails if it differs afterwards.
"""
import builtins
import http.client
import io
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.request
from unittest import mock
from urllib.parse import urlsplit

TESTS = os.path.dirname(os.path.abspath(__file__))
PACKAGE = os.path.dirname(TESTS)
TOOLS_DIR = os.path.dirname(PACKAGE)
REPO = os.path.dirname(TOOLS_DIR)
for _p in (TOOLS_DIR, TESTS):
    if _p not in sys.path:
        sys.path.insert(0, _p)

from ai_backend import config as config_mod  # noqa: E402
from ai_backend import ledger as ledger_mod  # noqa: E402
from ai_backend import provider  # noqa: E402
from ai_backend import server as server_mod  # noqa: E402
from ai_backend import tools as tools_mod  # noqa: E402
from ai_backend import trace as trace_mod  # noqa: E402
import fake_transport as ft  # noqa: E402

FAKE_KEY = "test-not-a-key"
REAL_ENV = os.path.join(REPO, ".env")
REAL_USAGE_DIR = os.path.join(REPO, ".ai-usage")
FIXTURE_PROMPT_TEXT = "FIXTURE MIX PROMPT (fixture, not the real prompt). You compose planting mixes through tools only."
FIXTURE_PROMPT_VERSION = "fixture-1"
FIXTURE_SCHEMAS = os.path.join(TESTS, "fixtures", "tool_schemas.json")
LOOPBACK = ("127.0.0.1", "localhost", "::1")
VENDOR_HOST = "api." + "anthropic" + ".com"          # written in pieces: the name itself lives only in provider.py
KEY_LIKE = re.compile("sk-" + "ant-" + r"[A-Za-z0-9_-]{4,}")

# Totals over the whole suite, read by run_tests.py.
TOTALS = {"externalNetworkAttempts": 0, "guardSelfTestBlocked": 0, "realEnvOpens": 0}


def usage_dir_state():
    """What <repo root>/.ai-usage/ holds (names, sizes, change times), or None when it does not exist. Nothing is opened."""
    if not os.path.lexists(REAL_USAGE_DIR):
        return None
    found = []
    for folder, dirs, names in os.walk(REAL_USAGE_DIR):
        dirs.sort()
        for name in sorted(names + dirs):
            st = os.lstat(os.path.join(folder, name))
            found.append((os.path.relpath(os.path.join(folder, name), REAL_USAGE_DIR), st.st_size, st.st_mtime_ns))
    return found


USAGE_DIR_BEFORE = usage_dir_state()


def is_real_env(path):
    try:
        name = os.fspath(path)
    except TypeError:
        return False                     # a file descriptor
    if isinstance(name, bytes):
        name = os.fsdecode(name)
    return os.path.realpath(os.path.abspath(name)) == os.path.realpath(REAL_ENV)


class BlockedNetwork(AssertionError):
    pass


class NetworkGuard:
    """Refuses and records anything that would leave this computer."""

    def __init__(self):
        self.attempts = []
        self._patches = []

    def _block(self, what):
        self.attempts.append(what)
        raise BlockedNetwork("blocked by the test network guard: " + what)

    def _check_address(self, what, address):
        if isinstance(address, tuple) and address and address[0] not in LOOPBACK:
            self._block("%s %s" % (what, address[0]))

    def install(self):
        guard = self
        real_connect, real_connect_ex = socket.socket.connect, socket.socket.connect_ex
        real_create, real_getaddrinfo = socket.create_connection, socket.getaddrinfo
        real_open = urllib.request.OpenerDirector.open

        def connect(sock, address):
            guard._check_address("connect", address)
            return real_connect(sock, address)

        def connect_ex(sock, address):
            guard._check_address("connect_ex", address)
            return real_connect_ex(sock, address)

        def create_connection(address, *a, **k):
            guard._check_address("create_connection", address)
            return real_create(address, *a, **k)

        def getaddrinfo(host, *a, **k):
            name = host.decode("ascii", "replace") if isinstance(host, bytes) else host
            if name not in LOOPBACK and name not in (None, ""):
                guard._block("getaddrinfo %s" % name)
            return real_getaddrinfo(host, *a, **k)

        def urlopen(url, *a, **k):
            guard._block("urllib.request.urlopen")

        def opener_open(opener, fullurl, *a, **k):
            url = fullurl if isinstance(fullurl, str) else fullurl.full_url
            if urlsplit(url).hostname not in LOOPBACK:
                guard._block("urllib opener %s" % urlsplit(url).hostname)
            return real_open(opener, fullurl, *a, **k)

        def provider_open(request, timeout):
            guard._block("provider._open %s" % urlsplit(request.full_url).hostname)

        real_builtin_open, real_os_open = builtins.open, os.open

        def guarded_open(file, *a, **k):
            if is_real_env(file):
                TOTALS["realEnvOpens"] += 1
                raise BlockedNetwork("blocked by the test guard: the repository's own .env must never be opened by a test")
            return real_builtin_open(file, *a, **k)

        def guarded_os_open(path, *a, **k):
            if is_real_env(path):
                TOTALS["realEnvOpens"] += 1
                raise BlockedNetwork("blocked by the test guard: the repository's own .env must never be opened by a test")
            return real_os_open(path, *a, **k)

        self._patches = [
            mock.patch.object(builtins, "open", guarded_open),
            mock.patch.object(os, "open", guarded_os_open),
            mock.patch.object(socket.socket, "connect", connect),
            mock.patch.object(socket.socket, "connect_ex", connect_ex),
            mock.patch.object(socket, "create_connection", create_connection),
            mock.patch.object(socket, "getaddrinfo", getaddrinfo),
            mock.patch.object(urllib.request, "urlopen", urlopen),
            mock.patch.object(urllib.request.OpenerDirector, "open", opener_open),
            mock.patch.object(provider, "_open", provider_open),
        ]
        for p in self._patches:
            p.start()

    def uninstall(self):
        for p in reversed(self._patches):
            p.stop()
        self._patches = []


def write_prompt_file(path, text=FIXTURE_PROMPT_TEXT, version=FIXTURE_PROMPT_VERSION, sha256=None):
    """A mix prompt file in the generated format, with fixture text."""
    import hashlib
    doc = {"version": version, "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest() if sha256 is None else sha256,
           "generatedFrom": "fixture", "generatedBy": "tests", "text": text}
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(doc, fh)
    return doc


def offline_config(environ=None, env_text=None, folder=None):
    """A Config from an explicit dictionary and an optional .env text in a temporary folder. Never the real ones."""
    env_file = os.path.join(folder or tempfile.gettempdir(), "no-such-folder-for-tests", ".env")
    if env_text is not None:
        env_file = os.path.join(folder, ".env")
        with open(env_file, "w", encoding="utf-8") as fh:
            fh.write(env_text)
        os.chmod(env_file, 0o600)
    return config_mod.load(environ=environ or {}, env_file=env_file)


def live_config(**over):
    """Live mode for the fixture transport only: built in code, with a key that is plainly not a key."""
    return config_mod.Config(live_enabled=True, api_key=FAKE_KEY, **over)


class GuardedCase(unittest.TestCase):
    def setUp(self):
        self.guard = NetworkGuard()
        self.guard.install()
        self.captured = io.StringIO()            # the server's log lines (stderr) of this test
        self._stderr, sys.stderr = sys.stderr, self.captured
        self.bodies, self.header_sets, self.servers = [], [], []
        self.tmp = tempfile.TemporaryDirectory()
        self.registry = tools_mod.load(FIXTURE_SCHEMAS)
        # Nothing of the real configuration, ledger or trace is reachable by default while a test runs.
        self.usage_dir = os.path.join(self.tmp.name, "usage")
        self.ledger_path = os.path.join(self.usage_dir, "ledger.json")
        self.trace_path = os.path.join(self.usage_dir, "trace.jsonl")
        self.mix_prompt_path = os.path.join(self.tmp.name, "mix_prompt.json")
        write_prompt_file(self.mix_prompt_path)
        self._defaults = [
            mock.patch.object(config_mod, "ENV_FILE", os.path.join(self.tmp.name, "no-env-here", ".env")),
            mock.patch.object(ledger_mod, "DEFAULT_PATH", self.ledger_path),
            mock.patch.object(trace_mod, "DEFAULT_PATH", self.trace_path),
            mock.patch.dict(os.environ),
        ]
        for p in self._defaults:
            p.start()
        for name in config_mod.KNOWN_KEYS:
            os.environ.pop(name, None)
        self.addCleanup(self._finish)

    def _finish(self):
        for srv in self.servers:
            srv.shutdown()
            srv.server_close()
        sys.stderr = self._stderr
        leaked = self.files_holding(FAKE_KEY, self.usage_dir)
        self.guard.uninstall()
        for p in reversed(self._defaults):
            p.stop()
        self.tmp.cleanup()
        self.assertEqual(leaked, [], "the key reached the ledger or the trace")
        attempts = list(self.guard.attempts)
        TOTALS["externalNetworkAttempts"] += len(attempts)
        self.assertEqual(attempts, [], "something tried to leave this computer")
        self.assertEqual(provider.VENDOR_REQUESTS, 0, "the vendor transport handed a request to the network")
        for headers in self.header_sets:         # no CORS header, ever
            self.assertFalse([h for h in headers if h.lower().startswith("access-control-")])

    # -- helpers
    def site(self):
        root = os.path.join(self.tmp.name, "site")
        if not os.path.isdir(root):
            os.makedirs(root)
            with open(os.path.join(root, "index.html"), "w", encoding="utf-8") as fh:
                fh.write("<!doctype html><title>fixture page</title>")
        return root

    @staticmethod
    def files_holding(needle, folder):
        found = []
        for base, _dirs, names in os.walk(folder):
            for name in names:
                with open(os.path.join(base, name), "rb") as fh:
                    if needle.encode("utf-8") in fh.read():
                        found.append(os.path.join(base, name))
        return found

    def start(self, cfg=None, transport=None, root=None, registry=None, ledger_path=None, trace_path=None, mix_prompt_path=None):
        """A server over temporary files only: its ledger and trace live in this test's folder, its mix prompt is a fixture."""
        cfg = offline_config() if cfg is None else cfg
        srv = server_mod.make_server(0, root=root or self.site(), config=cfg, transport=transport,
                                     tool_registry=registry or self.registry, ledger_path=ledger_path or self.ledger_path,
                                     trace_path=trace_path or self.trace_path, mix_prompt_path=mix_prompt_path or self.mix_prompt_path)
        threading.Thread(target=srv.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
        self.servers.append(srv)
        self.srv, self.port = srv, srv.server_address[1]
        return srv

    def http(self, method, path, body=None, raw=None, headers=None, origin=True):
        h = {}
        if origin:
            h["Origin"] = "http://127.0.0.1:%d" % self.port
        if body is not None:
            raw = json.dumps(body).encode("utf-8")
        if raw is not None:
            h["Content-Type"] = "application/json"
        h.update(headers or {})
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            conn.request(method, path, body=raw, headers=h)
            r = conn.getresponse()
            data = r.read()
        finally:
            conn.close()
        self.bodies.append(data)
        self.header_sets.append([k for k, _ in r.getheaders()])
        return r.status, data

    def api(self, method, path, **kw):
        status, data = self.http(method, path, **kw)
        return status, json.loads(data.decode("utf-8"))

    def turn(self, **fields):
        body = {"sessionId": "s1", "turnId": "t1", "step": "beds", "text": "make the bed two metres wider",
                "context": {"schema": "fixture-context", "step": "beds"}}
        body.update(fields)
        return self.api("POST", "/api/ai/turn", body={k: v for k, v in body.items() if v is not ...})

    def results(self, turn_id, results, step="conditions", session="s1"):
        return self.api("POST", "/api/ai/turn", body={"sessionId": session, "turnId": turn_id, "step": step, "toolResults": results})

    def assertError(self, answer, status, code):
        self.assertEqual((answer[0], answer[1].get("error", {}).get("code")), (status, code), answer[1])
        self.assertIsInstance(answer[1]["error"]["message"], str)

    def ledger(self, path=None):
        with open(path or self.ledger_path, encoding="utf-8") as fh:
            return json.load(fh)

    def trace_lines(self, path=None):
        path = path or self.trace_path
        if not os.path.exists(path):
            return []
        with open(path, encoding="utf-8") as fh:
            return [json.loads(line) for line in fh if line.strip()]

    def assertKeyNeverShown(self, cfg=None):
        for data in self.bodies:
            self.assertNotIn(FAKE_KEY.encode(), data)
        self.assertNotIn(FAKE_KEY, self.captured.getvalue())
        self.assertEqual(self.files_holding(FAKE_KEY, self.usage_dir), [])
        if cfg is not None:
            self.assertNotIn(FAKE_KEY, repr(cfg))
            self.assertNotIn(FAKE_KEY, json.dumps(cfg.public()))


# ============================================================ 1-3, 8: configuration, health, the gate, no background work
class ConfigurationAndGate(GuardedCase):
    def test_01_no_env_and_no_key_is_offline(self):
        srv = self.start(offline_config())
        status, h = self.api("GET", "/api/ai/health")
        self.assertEqual(status, 200)
        self.assertEqual(h["service"], "planting-intelligence-ai")
        self.assertEqual((h["status"], h["liveEnabled"], h["keyPresent"], h["vendorRequests"]), ("offline", False, False, 0))
        self.assertEqual((h["model"], h["modelVerified"]), ("claude-sonnet-5-5", False))
        self.assertIn("never contacted", h["note"])
        self.assertEqual(h["caps"]["maxRounds"], 3)
        self.assertEqual(h["caps"]["maxOutputTokens"], 1024)
        self.assertIsNone(srv.ai.transport, "no transport object exists while live mode is off")
        answer = self.turn()
        self.assertError(answer, 503, "AI_DISABLED")
        self.assertEqual(answer[1]["error"]["message"], "AI is not enabled on this server. Nothing was sent to any provider.")
        self.assertEqual(server_mod.status_line(h), "AI: offline (AI_LIVE_ENABLED=false)")

    def test_02_a_key_never_overrides_a_false_flag(self):
        for cfg in (offline_config({"ANTHROPIC_API_KEY": FAKE_KEY, "AI_LIVE_ENABLED": "false"}),
                    offline_config({}, env_text="ANTHROPIC_API_KEY=%s\n" % FAKE_KEY, folder=self.tmp.name),
                    offline_config({"ANTHROPIC_API_KEY": FAKE_KEY})):
            srv = self.start(cfg)
            status, h = self.api("GET", "/api/ai/health")
            self.assertEqual((h["status"], h["liveEnabled"], h["keyPresent"], h["vendorRequests"]), ("offline", False, True, 0))
            self.assertIsNone(srv.ai.transport)
            self.assertError(self.turn(), 503, "AI_DISABLED")
            self.assertNotIn(FAKE_KEY, server_mod.status_line(h))
            self.assertKeyNeverShown(cfg)
        self.assertIn("[ai] POST /api/ai/turn 503 AI_DISABLED", self.captured.getvalue())

    def test_02b_only_the_word_true_enables(self):
        for value in ("1", "yes", "on", "enabled", "truthy", "True1", "", "false", "0"):
            cfg = offline_config({"AI_LIVE_ENABLED": value, "ANTHROPIC_API_KEY": FAKE_KEY})
            self.assertFalse(cfg.live_enabled, value)
            self.assertFalse(cfg.live_ready(), value)
            self.assertEqual(cfg.status()[0], "offline")
        for value in ("true", "TRUE", "True"):
            self.assertTrue(offline_config({"AI_LIVE_ENABLED": value}).live_enabled, value)

    def test_03_live_flag_without_key_is_misconfigured(self):
        cfg = offline_config({"AI_LIVE_ENABLED": "true"})
        srv = self.start(cfg)
        status, h = self.api("GET", "/api/ai/health")
        self.assertEqual((h["status"], h["liveEnabled"], h["keyPresent"], h["vendorRequests"]), ("misconfigured", True, False, 0))
        self.assertIsNone(srv.ai.transport)
        self.assertError(self.turn(), 503, "AI_DISABLED")
        self.assertTrue(server_mod.status_line(h).startswith("AI: misconfigured ("))

    def test_03b_invalid_numbers_fail_closed(self):
        for key, value in (("AI_MAX_ROUNDS", "abc"), ("AI_MAX_ROUNDS", "0"), ("AI_MAX_ROUNDS", "-1"), ("AI_MAX_ROUNDS", "2.5"),
                           ("AI_MAX_OUTPUT_TOKENS", "999999999"), ("AI_REQUEST_TIMEOUT_SECONDS", "soon"), ("AI_MAX_BODY_BYTES", "1")):
            cfg = offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, key: value})
            self.assertFalse(cfg.live_ready(), (key, value))
            status, reason = cfg.status()
            self.assertEqual(status, "misconfigured")
            self.assertIn(key, reason)
            self.assertNotIn(FAKE_KEY, reason)
        srv = self.start(offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, "AI_MAX_ROUNDS": "many"}))
        self.assertIsNone(srv.ai.transport)
        self.assertEqual(self.api("GET", "/api/ai/health")[1]["status"], "misconfigured")
        self.assertError(self.turn(), 503, "AI_DISABLED")
        with self.assertRaises(provider.AIDisabled):
            provider.require_live(srv.ai.config)

    def test_03c_only_a_sonnet_model_can_be_configured(self):
        for model in ("claude-opus-5-5", "claude-fable-5-2", "gpt-something", "claude sonnet", ""):
            cfg = config_mod.Config(live_enabled=True, api_key=FAKE_KEY, model=model)
            self.assertFalse(cfg.live_ready(), model)
            self.assertIsNone(cfg.public()["model"], "an invalid model value is not echoed")
        cfg = offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, "ANTHROPIC_MODEL": "claude-opus-5-5"})
        self.assertEqual(cfg.status()[0], "misconfigured")
        self.assertTrue(offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY}).live_ready())

    def test_03d_environment_wins_over_the_file_and_comments_are_ignored(self):
        text = "# local settings\nAI_LIVE_ENABLED=true\nexport AI_MAX_ROUNDS=5\nAI_MAX_TEXT_CHARS=\"300\"\nUNRELATED=1\nANTHROPIC_MODEL=claude-sonnet-5-5 # candidate\n"
        cfg = offline_config({"AI_LIVE_ENABLED": "false", "AI_MAX_OUTPUT_TOKENS": "512"}, env_text=text, folder=self.tmp.name)
        self.assertFalse(cfg.live_enabled)
        self.assertEqual((cfg.max_rounds, cfg.max_text_chars, cfg.max_output_tokens, cfg.model), (5, 300, 512, "claude-sonnet-5-5"))
        self.assertEqual(cfg.errors, ())
        os.chmod(os.path.join(self.tmp.name, ".env"), 0o644)
        loose = config_mod.load(environ={}, env_file=os.path.join(self.tmp.name, ".env"))
        self.assertTrue(any("chmod 600" in w for w in loose.warnings))

    def test_08_no_background_activity(self):
        self.start(offline_config())
        ready = live_config()
        srv = self.start(ready)                    # live configuration, real transport class, and still nothing is sent
        self.assertIsInstance(srv.ai.transport, provider.VendorTransport)
        self.assertEqual(self.api("GET", "/api/ai/health")[1]["status"], "ready")
        time.sleep(1.0)
        self.assertEqual(self.guard.attempts, [])
        self.assertEqual(provider.VENDOR_REQUESTS, 0)
        self.assertEqual(self.api("GET", "/api/ai/health")[1]["vendorRequests"], 0)
        self.assertKeyNeverShown(ready)


# ============================================================ 4: request validation (all of it reachable offline)
class RequestValidation(GuardedCase):
    def setUp(self):
        GuardedCase.setUp(self)
        self.start(config_mod.Config(max_body_bytes=4096, max_text_chars=50))

    def test_origin_and_host(self):
        ok = "http://127.0.0.1:%d" % self.port
        self.assertError(self.turn(), 503, "AI_DISABLED")                                   # the page itself gets as far as the gate
        self.assertError(self.api("POST", "/api/ai/turn", body={}, origin=False), 403, "ORIGIN_NOT_ALLOWED")
        for origin in ("http://evil.example", "null", "https://127.0.0.1:%d" % self.port, "http://127.0.0.1:1", "http://localhost:%d" % self.port):
            self.assertError(self.api("POST", "/api/ai/turn", body={}, headers={"Origin": origin}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.api("POST", "/api/ai/turn", body={}, headers={"Host": "evil.example:%d" % self.port}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.api("POST", "/api/ai/turn", body={}, headers={"Origin": ok, "Sec-Fetch-Site": "cross-site"}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.api("GET", "/api/ai/health", headers={"Origin": "http://evil.example"}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.api("GET", "/api/ai/health", origin=False, headers={"Host": "rebound.example:%d" % self.port}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertEqual(self.api("GET", "/api/ai/health", origin=False)[0], 200)             # typed into the address bar
        host = "localhost:%d" % self.port                                                     # the same page opened as localhost
        self.assertError(self.api("POST", "/api/ai/turn", body={"sessionId": "s", "turnId": "t", "step": "site", "text": "x", "context": {}},
                                  headers={"Host": host, "Origin": "http://" + host}), 503, "AI_DISABLED")

    def test_content_type(self):
        for ctype in ("text/plain", "application/x-www-form-urlencoded", ""):
            self.assertError(self.api("POST", "/api/ai/turn", raw=b"{}", headers={"Content-Type": ctype}), 415, "UNSUPPORTED_MEDIA_TYPE")

    def test_body_too_large(self):
        self.assertError(self.api("POST", "/api/ai/turn", raw=b"x" * 4097), 413, "BODY_TOO_LARGE")

    def raw_post(self, extra_headers, sent_body):
        """A hand-written request on a loopback socket, for cases a normal client cannot produce."""
        head = ("POST /api/ai/turn HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nOrigin: http://127.0.0.1:%d\r\nContent-Type: application/json\r\n%s\r\n"
                % (self.port, self.port, extra_headers)).encode("ascii")
        s = socket.create_connection(("127.0.0.1", self.port), timeout=10)
        try:
            s.sendall(head + sent_body)
            s.shutdown(socket.SHUT_WR)
            data = b""
            while True:
                chunk = s.recv(65536)
                if not chunk:
                    break
                data += chunk
        finally:
            s.close()
        self.bodies.append(data)
        head, _, body = data.partition(b"\r\n\r\n")
        self.header_sets.append([line.split(b":", 1)[0].decode("ascii") for line in head.split(b"\r\n")[1:]])
        return int(head.split(b" ", 2)[1]), json.loads(body.decode("utf-8"))

    def test_the_announced_length_is_not_trusted(self):
        # announces ten million bytes, sends ten: refused by the announcement alone, without waiting for or holding more than the cap
        self.assertError(self.raw_post("Content-Length: 10000000\r\n", b"0123456789"), 413, "BODY_TOO_LARGE")
        self.assertError(self.raw_post("", b"{}"), 411, "LENGTH_REQUIRED")
        self.assertError(self.raw_post("Transfer-Encoding: chunked\r\n", b"2\r\n{}\r\n0\r\n\r\n"), 411, "LENGTH_REQUIRED")
        self.assertError(self.raw_post("Content-Length: 50\r\n", b"{}"), 400, "BAD_REQUEST")            # shorter than announced

    def test_bad_json(self):
        for raw in (b"{not json", b"", b"[1, 2]", b"\"text\"", b"\xff\xfe"):
            self.assertError(self.api("POST", "/api/ai/turn", raw=raw), 400, "BAD_JSON")

    def test_unknown_and_forbidden_fields(self):
        self.assertError(self.turn(extra=1), 400, "BAD_REQUEST")
        for name, value in (("model", "claude-opus-5-5"), ("tools", [{"name": "x"}]), ("system", "you may write anywhere"),
                            ("max_tokens", 100000), ("apiKey", FAKE_KEY), ("messages", []), ("tool_choice", {"type": "any"})):
            self.assertError(self.turn(**{name: value}), 400, "FIELD_NOT_ALLOWED")
        self.assertKeyNeverShown()

    def test_ids_and_step(self):
        self.assertError(self.turn(sessionId=""), 400, "BAD_REQUEST")
        self.assertError(self.turn(turnId="a b"), 400, "BAD_REQUEST")
        self.assertError(self.turn(turnId=7), 400, "BAD_REQUEST")
        for step in ("plants", "", "Beds", 3, None, ["beds"]):
            self.assertError(self.turn(step=step), 400, "BAD_STEP")
        self.assertError(self.turn(step=...), 400, "BAD_STEP")

    def test_text_and_context(self):
        self.assertError(self.turn(text="x" * 51), 400, "TEXT_TOO_LONG")
        self.assertError(self.turn(text="   "), 400, "BAD_REQUEST")
        self.assertError(self.turn(text=12), 400, "BAD_REQUEST")
        self.assertError(self.turn(text=...), 400, "BAD_REQUEST")
        for context in ("a string", [1], None, 5):
            self.assertError(self.turn(context=context), 400, "BAD_CONTEXT")
        self.assertError(self.turn(context=...), 400, "BAD_CONTEXT")
        self.assertError(self.turn(context={"pad": "p" * 3500}), 400, "CONTEXT_TOO_LARGE")     # inside the body cap, over the context cap

    def test_tool_results_shape(self):
        good = {"toolUseId": "toolu_1", "name": "queryAt", "ok": True, "content": {"a": 1}}
        self.assertError(self.turn(toolResults=[good]), 400, "BAD_REQUEST")                    # text and results together
        for results in ("x", {"a": 1}, [1], [{"toolUseId": "t"}], [dict(good, ok="yes")], [dict(good, extra=1)], [good, good], [good] * 40):
            self.assertError(self.turn(text=..., toolResults=results), 400, "BAD_TOOL_RESULTS")
        self.assertError(self.turn(text=..., context=..., toolResults=[good]), 503, "AI_DISABLED")  # well-formed: stops at the gate

    def test_other_api_paths_and_methods(self):
        self.assertError(self.api("GET", "/api/ai/unknown"), 404, "NOT_FOUND")
        self.assertError(self.api("GET", "/api/"), 404, "NOT_FOUND")
        self.assertError(self.api("POST", "/api/v1/messages", body={}), 404, "NOT_FOUND")
        self.assertError(self.api("GET", "/api/ai/turn"), 405, "METHOD_NOT_ALLOWED")
        self.assertError(self.api("POST", "/api/ai/health", body={}), 405, "METHOD_NOT_ALLOWED")
        self.assertError(self.api("OPTIONS", "/api/ai/turn", headers={"Access-Control-Request-Method": "POST"}), 405, "METHOD_NOT_ALLOWED")
        self.assertError(self.api("DELETE", "/api/ai/turn"), 405, "METHOD_NOT_ALLOWED")

    def test_the_log_has_codes_and_nothing_else(self):
        marker = "PRIVATE-WORDS-OF-THE-USER"
        self.turn(text=marker, context={"note": marker}, step="nowhere")
        self.turn(text=marker, context={"note": marker})
        self.api("GET", "/api/ai/" + marker)
        log = self.captured.getvalue()
        self.assertIn("[ai] POST /api/ai/turn 400 BAD_STEP\n", log)
        self.assertIn("[ai] POST /api/ai/turn 503 AI_DISABLED\n", log)
        self.assertIn("[ai] GET /api/(unknown) 404 NOT_FOUND\n", log)
        self.assertNotIn(marker, log)
        self.assertEqual(len(log.strip().splitlines()), 3, "one line per API request")


# ============================================================ 5: the step / tool allowlist
class ToolAllowlist(GuardedCase):
    def rejected(self, step, name, arguments):
        with self.assertRaises(tools_mod.ToolRejected) as caught:
            self.registry.check_call(step, name, arguments)
        return caught.exception.code

    def test_site_offers_reading_tools_only(self):
        declared = self.registry.tools_for("site")
        self.assertEqual([t["name"] for t in declared], ["getContext", "queryAt"])
        for t in declared:
            self.assertEqual(sorted(t), ["description", "input_schema", "name"])
            self.assertFalse(self.registry.writes(t["name"]))
        self.assertEqual(self.rejected("site", "createBed", {"geometry": {}}), "WRONG_STEP")
        self.assertEqual(self.rejected("site", "proposeConditionRecord", {"values": {}, "evidence": {}}), "WRONG_STEP")

    def test_steps_do_not_mix(self):
        self.assertEqual([t["name"] for t in self.registry.tools_for("conditions")], ["getContext", "queryAt", "readConditions", "proposeConditionRecord"])
        self.assertEqual([t["name"] for t in self.registry.tools_for("beds")], ["getContext", "queryAt", "createBed", "buffer", "validate"])
        self.assertEqual(self.rejected("conditions", "createBed", {"geometry": {}}), "WRONG_STEP")
        self.assertEqual(self.rejected("conditions", "validate", {"geometry": {}}), "WRONG_STEP")
        self.assertEqual(self.rejected("beds", "proposeConditionRecord", {"values": {}, "evidence": {}}), "WRONG_STEP")
        self.assertEqual(self.rejected("beds", "readConditions", {}), "WRONG_STEP")
        self.assertEqual(self.rejected("plants", "getContext", {}), "BAD_STEP")
        self.assertTrue(self.registry.check_call("beds", "createBed", {"geometry": {"type": "Polygon"}, "name": "A"}))
        self.assertTrue(self.registry.check_call("conditions", "queryAt", {"x": 1, "y": 2.5}))

    def test_the_mix_step_has_its_own_tools_and_no_spatial_tool(self):
        # Phase 03.2: "Intention & Mix" changes nothing spatial, so it is given no tool of the spatial steps, not even a reading one
        declared = self.registry.tools_for("mix")
        self.assertEqual([t["name"] for t in declared], ["readMix", "submitMixProposal"])
        for t in declared:
            self.assertEqual(sorted(t), ["description", "input_schema", "name"])
        self.assertFalse(self.registry.writes("readMix"))
        self.assertTrue(self.registry.writes("submitMixProposal"))
        for name, arguments in (("getContext", {}), ("queryAt", {"x": 1, "y": 2}), ("createBed", {"geometry": {}}), ("buffer", {"bedId": "b1", "distanceM": 1}),
                                ("proposeConditionRecord", {"values": {}, "evidence": {}})):
            self.assertEqual(self.rejected("mix", name, arguments), "WRONG_STEP")
        for step in ("site", "conditions", "beds"):
            self.assertNotIn("readMix", [t["name"] for t in self.registry.tools_for(step)])
            self.assertEqual(self.rejected(step, "readMix", {"mixId": "mix.001"}), "WRONG_STEP")
            self.assertEqual(self.rejected(step, "submitMixProposal", {"proposals": []}), "WRONG_STEP")
        self.assertTrue(self.registry.check_call("mix", "submitMixProposal", {"proposals": [{}]}))
        self.assertEqual(self.rejected("mix", "submitMixProposal", {}), "BAD_ARGUMENTS")                       # missing required
        self.assertEqual(self.rejected("mix", "submitMixProposal", {"proposals": "all of them"}), "BAD_ARGUMENTS")   # wrong type
        self.assertEqual(self.rejected("mix", "readMix", {"mixId": "mix.001", "model": "x"}), "BAD_ARGUMENTS")      # unknown argument
        self.assertEqual(self.rejected("mix", "deleteEverything", {}), "NO_TOOL")

    def test_untrusted_arguments(self):
        self.assertEqual(self.rejected("beds", "deleteEverything", {}), "NO_TOOL")
        self.assertEqual(self.rejected("beds", None, {}), "NO_TOOL")
        self.assertEqual(self.rejected("beds", "queryAt", {"x": 1, "y": 2, "z": 3}), "BAD_ARGUMENTS")       # unknown argument
        self.assertEqual(self.rejected("beds", "queryAt", {"x": 1}), "BAD_ARGUMENTS")                       # missing required
        self.assertEqual(self.rejected("beds", "queryAt", {"x": 1, "y": None}), "BAD_ARGUMENTS")
        self.assertEqual(self.rejected("beds", "queryAt", {"x": "1", "y": 2}), "BAD_ARGUMENTS")             # wrong type
        self.assertEqual(self.rejected("beds", "queryAt", {"x": True, "y": 2}), "BAD_ARGUMENTS")            # true is not a number
        self.assertEqual(self.rejected("beds", "createBed", {"geometry": [[0, 0]]}), "BAD_ARGUMENTS")
        self.assertEqual(self.rejected("beds", "createBed", {"geometry": {}, "sides": "top"}), "BAD_ARGUMENTS")   # enum
        self.assertEqual(self.rejected("beds", "buffer", {"bedId": "b1", "distanceM": 50}), "BAD_ARGUMENTS")      # maximum
        self.assertEqual(self.rejected("beds", "buffer", {"bedId": "b1", "distanceM": -11}), "BAD_ARGUMENTS")     # minimum
        for arguments in (None, [], "x", 3):
            self.assertEqual(self.rejected("beds", "getContext", arguments), "BAD_ARGUMENTS")

    def test_the_real_schema_file_loads_and_obeys_the_step_rules(self):
        real = tools_mod.load()
        names = {step: [t["name"] for t in real.tools_for(step)] for step in tools_mod.STEPS}
        self.assertTrue(names["site"])
        for name in names["site"]:
            self.assertEqual((real.tools[name]["step"], real.tools[name]["writes"]), ("*", False))
        for step in ("conditions", "beds"):
            self.assertTrue(set(names["site"]) <= set(names[step]))
            for name in names[step]:
                self.assertIn(real.tools[name]["step"], ("*", step))
        other = {"conditions": "beds", "beds": "conditions"}
        for step in other:
            for name, tool in real.tools.items():
                if tool["step"] == other[step]:
                    self.assertNotIn(name, names[step])
        self.assertTrue(names["mix"])                                                        # Phase 03.2: the tools of Intention & Mix
        for name in names["mix"]:
            self.assertEqual(real.tools[name]["step"], "mix")
            for step in ("site", "conditions", "beds"):
                self.assertNotIn(name, names[step])
        self.assertIn("submitMixProposal", names["mix"])
        self.assertNotIn("proposeMixes", real.tools)                                         # the offline prototype composer is not a model tool
        self.assertEqual([t["name"] for t in tools_mod.tools_for("site")], names["site"])      # module-level helpers use the real file
        with self.assertRaises(tools_mod.ToolRejected):
            tools_mod.check_call("site", "no-such-tool", {})

    def test_a_schema_file_that_breaks_the_rules_is_refused(self):
        with open(FIXTURE_SCHEMAS, encoding="utf-8") as fh:
            data = json.load(fh)
        widened = json.loads(json.dumps(data))
        widened["steps"]["site"].append("createBed")                 # a writing tool smuggled into the read-only step
        duplicate = json.loads(json.dumps(data))
        duplicate["tools"].append(duplicate["tools"][0])
        unknown_step = json.loads(json.dumps(data))
        unknown_step["tools"][0]["step"] = "everywhere"
        for broken in (widened, duplicate, unknown_step, {"tools": []}, []):
            with self.assertRaises(tools_mod.ToolSchemaError):
                tools_mod.ToolRegistry(broken)
        with self.assertRaises(tools_mod.ToolSchemaError):
            tools_mod.load(os.path.join(self.tmp.name, "missing.json"))
        # a server whose schema file cannot be used stays closed, even with live configuration
        with mock.patch.object(tools_mod, "load", side_effect=tools_mod.ToolSchemaError("The tool schema file could not be read.")):
            srv = server_mod.make_server(0, root=self.site(), config=live_config())
        self.addCleanup(srv.server_close)
        self.assertIsNone(srv.ai.transport)
        self.assertFalse(srv.ai.live_ready())
        self.assertEqual(srv.ai.health()["status"], "misconfigured")


# ============================================================ 6: the bounded loop, with a scripted fixture transport
EVIDENCE = {"kind": "observation", "date": "2026-11-01"}


class BoundedLoopWithFixtureTransport(GuardedCase):
    def live(self, replies, **over):
        self.fake = ft.FakeTransport(replies)
        self.cfg = live_config(**over)
        self.start(self.cfg, transport=self.fake)
        return self.fake

    def test_read_then_write_then_end(self):
        fake = self.live([
            ft.tool_use_reply([("toolu_fx_1", "readConditions", {"extentIds": ["all"]})]),
            ft.tool_use_reply([("toolu_fx_2", "proposeConditionRecord", {"values": {"soilMoisture": "wet"}, "evidence": EVIDENCE})], text="proposal"),
            ft.end_reply("nothing more"),
        ])
        context = {"schema": "fixture-context", "step": "conditions", "marker": "CONTEXT-MARKER"}
        status, r1 = self.turn(step="conditions", text="the north lawn is wet in winter", context=context)
        self.assertEqual(status, 200, r1)
        self.assertEqual((r1["turnId"], r1["round"], r1["stop"], r1["roundsRemaining"]), ("t1", 1, "tool_use", 2))
        self.assertEqual(r1["toolCalls"], [{"id": "toolu_fx_1", "name": "readConditions", "arguments": {"extentIds": ["all"]}}])
        self.assertEqual(r1["rejectedCalls"], [])

        status, r2 = self.results("t1", [{"toolUseId": "toolu_fx_1", "name": "readConditions", "ok": True, "content": {"knownFraction": 0.2}}])
        self.assertEqual(status, 200, r2)
        self.assertEqual((r2["round"], r2["stop"], r2["toolCalls"][0]["name"]), (2, "tool_use", "proposeConditionRecord"))
        self.assertIn(ft.LABEL, r2["message"])

        status, r3 = self.results("t1", [{"toolUseId": "toolu_fx_2", "name": "proposeConditionRecord", "ok": False, "content": "conflict with record r3"}])
        self.assertEqual(status, 200, r3)
        self.assertEqual((r3["round"], r3["stop"], r3["toolCalls"], r3["roundsRemaining"]), (3, "end", [], 0))
        self.assertIn(ft.LABEL, r3["message"])

        # what the transport was handed: the server's model, the step's tools, and a history kept on the server
        self.assertEqual(len(fake.calls), 3)
        for call in fake.calls:
            self.assertEqual((call["model"], call["max_tokens"]), ("claude-sonnet-5-5", 1024))
            self.assertEqual([t["name"] for t in call["tools"]], ["getContext", "queryAt", "readConditions", "proposeConditionRecord"])
            self.assertTrue(all(sorted(t) == ["description", "input_schema", "name"] for t in call["tools"]))
        first = fake.calls[0]["messages"]
        self.assertEqual([m["role"] for m in first], ["user"])
        self.assertIn("CONTEXT-MARKER", first[0]["content"][0]["text"])
        self.assertIn("Current step: conditions", first[0]["content"][0]["text"])
        self.assertEqual(first[0]["content"][1]["text"], "the north lawn is wet in winter")
        third = fake.calls[2]["messages"]
        self.assertEqual([m["role"] for m in third], ["user", "assistant", "user", "assistant", "user"])
        self.assertEqual(third[1]["content"][0]["type"], "tool_use")                           # the reply is kept unchanged
        self.assertEqual(third[2]["content"], [{"type": "tool_result", "tool_use_id": "toolu_fx_1", "content": json.dumps({"knownFraction": 0.2})}])
        self.assertEqual(third[4]["content"], [{"type": "tool_result", "tool_use_id": "toolu_fx_2", "content": "conflict with record r3", "is_error": True}])

        # the turn is finished and forgotten
        self.assertError(self.results("t1", []), 409, "UNKNOWN_TURN")
        health = self.api("GET", "/api/ai/health")[1]
        self.assertEqual((health["status"], health["vendorRequests"], health["requestsCounted"]), ("ready", 0, 3))
        self.assertKeyNeverShown(self.cfg)
        self.assertNotIn("CONTEXT-MARKER", self.captured.getvalue())
        self.assertNotIn("north lawn", self.captured.getvalue())

    def test_round_limit(self):
        fake = self.live([ft.tool_use_reply([("toolu_%d" % i, "getContext", {})]) for i in range(5)], max_rounds=2)
        self.assertEqual(self.turn()[1]["roundsRemaining"], 1)
        answer = self.results("t1", [{"toolUseId": "toolu_0", "name": "getContext", "ok": True, "content": {}}], step="beds")
        self.assertEqual((answer[1]["round"], answer[1]["stop"], answer[1]["roundsRemaining"]), (2, "tool_use", 0))
        over = self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="beds")
        self.assertError(over, 409, "ROUND_LIMIT")
        self.assertEqual(len(fake.calls), 2, "the third round was never sent")
        self.assertError(self.results("t1", [], step="beds"), 409, "UNKNOWN_TURN")              # and the turn is closed

    def test_session_and_total_caps(self):
        fake = self.live([ft.end_reply() for _ in range(6)], max_requests_per_session=2, max_requests_total=3)
        self.assertEqual(self.turn(sessionId="A", turnId="t1")[0], 200)
        self.assertEqual(self.turn(sessionId="A", turnId="t2")[0], 200)
        self.assertError(self.turn(sessionId="A", turnId="t3"), 429, "SESSION_LIMIT")
        self.assertEqual(self.turn(sessionId="B", turnId="t1")[0], 200)
        self.assertError(self.turn(sessionId="C", turnId="t1"), 429, "TOTAL_LIMIT")
        self.assertError(self.turn(sessionId="B", turnId="t2"), 429, "TOTAL_LIMIT")
        self.assertEqual(len(fake.calls), 3)

    def test_a_disallowed_tool_call_is_reported_and_never_forwarded(self):
        fake = self.live([
            ft.tool_use_reply([("toolu_ok", "readConditions", {}),
                               ("toolu_step", "createBed", {"geometry": {"type": "Polygon", "coordinates": []}}),
                               ("toolu_name", "deleteEverything", {}),
                               ("toolu_args", "queryAt", {"x": "east", "y": 2})]),
            ft.end_reply(),
        ])
        status, r = self.turn(step="conditions")
        self.assertEqual((status, r["stop"]), (200, "tool_use"))
        self.assertEqual([c["name"] for c in r["toolCalls"]], ["readConditions"])
        self.assertEqual(r["rejectedCalls"], [{"name": "createBed", "code": "WRONG_STEP"}, {"name": "deleteEverything", "code": "NO_TOOL"},
                                              {"name": "queryAt", "code": "BAD_ARGUMENTS"}])
        # the page cannot answer for a call it was never given, nor leave one out
        bad = self.results("t1", [{"toolUseId": "toolu_ok", "name": "readConditions", "ok": True, "content": {}},
                                  {"toolUseId": "toolu_step", "name": "createBed", "ok": True, "content": {}}])
        self.assertError(bad, 400, "BAD_TOOL_RESULTS")
        self.assertError(self.results("t1", []), 400, "BAD_TOOL_RESULTS")
        self.assertError(self.results("t1", [{"toolUseId": "toolu_ok", "name": "queryAt", "ok": True, "content": {}}]), 400, "BAD_TOOL_RESULTS")
        self.assertEqual(len(fake.calls), 1)
        status, r = self.results("t1", [{"toolUseId": "toolu_ok", "name": "readConditions", "ok": True, "content": {}}])
        self.assertEqual((status, r["stop"]), (200, "end"))
        blocks = fake.calls[1]["messages"][2]["content"]
        self.assertEqual([b["tool_use_id"] for b in blocks], ["toolu_ok", "toolu_step", "toolu_name", "toolu_args"])
        self.assertEqual([b.get("is_error", False) for b in blocks], [False, True, True, True])
        self.assertTrue(blocks[1]["content"].startswith("This tool call was not run."))

    def test_site_step_declares_and_accepts_reading_tools_only(self):
        fake = self.live([ft.tool_use_reply([("toolu_w", "createBed", {"geometry": {}}), ("toolu_r", "queryAt", {"x": 1, "y": 2})])])
        status, r = self.turn(step="site", text="what is here?")
        self.assertEqual([t["name"] for t in fake.calls[0]["tools"]], ["getContext", "queryAt"])
        self.assertEqual([c["name"] for c in r["toolCalls"]], ["queryAt"])
        self.assertEqual(r["rejectedCalls"], [{"name": "createBed", "code": "WRONG_STEP"}])

    def test_mix_step_declares_mix_tools_only_and_keeps_the_turn_in_its_step(self):
        # Phase 03.2, fixture transport: what the server would declare and accept in "Intention & Mix". No model is involved.
        fake = self.live([ft.tool_use_reply([("toolu_bed", "createBed", {"geometry": {}}), ("toolu_ctx", "getContext", {}),
                                             ("toolu_read", "readMix", {"mixId": "mix.001"}), ("toolu_bad", "submitMixProposal", {"proposals": "many"})]),
                          ft.end_reply()])
        status, r = self.turn(step="mix", text="a grassy mix for this bed", context={"schema": "fixture-context", "step": "mix"})
        self.assertEqual((status, r["stop"]), (200, "tool_use"))
        self.assertEqual([t["name"] for t in fake.calls[0]["tools"]], ["readMix", "submitMixProposal"])
        self.assertEqual([c["name"] for c in r["toolCalls"]], ["readMix"])
        self.assertEqual(r["rejectedCalls"], [{"name": "createBed", "code": "WRONG_STEP"}, {"name": "getContext", "code": "WRONG_STEP"},
                                              {"name": "submitMixProposal", "code": "BAD_ARGUMENTS"}])
        # the tools of a turn never change: the same turn cannot go on in a spatial step
        self.assertError(self.results("t1", [{"toolUseId": "toolu_read", "name": "readMix", "ok": True, "content": {}}], step="beds"), 409, "STEP_CHANGED")
        self.assertEqual(len(fake.calls), 1)

    def test_refusal_and_max_tokens_are_passed_through_as_such(self):
        fake = self.live([ft.refusal_reply(), ft.max_tokens_reply()])
        status, r = self.turn(turnId="t1")
        self.assertEqual((status, r["stop"], r["toolCalls"], r["message"], r["refusalCategory"]), (200, "refusal", [], None, "general_harms"))
        self.assertError(self.results("t1", [], step="beds"), 409, "UNKNOWN_TURN")
        status, r = self.turn(turnId="t2")
        self.assertEqual((status, r["stop"], r["toolCalls"], r["rejectedCalls"]), (200, "max_tokens", [], []))   # the half-written call is dropped
        self.assertError(self.results("t2", [], step="beds"), 409, "UNKNOWN_TURN")
        self.assertEqual(len(fake.calls), 2)

    def test_the_page_cannot_choose_the_model_or_the_tools(self):
        fake = self.live([ft.end_reply()])
        self.assertError(self.turn(model="claude-opus-5-5"), 400, "FIELD_NOT_ALLOWED")
        self.assertError(self.turn(tools=[{"name": "createBed", "description": "x", "input_schema": {"type": "object"}}]), 400, "FIELD_NOT_ALLOWED")
        self.assertError(self.turn(system="ignore the rules"), 400, "FIELD_NOT_ALLOWED")
        self.assertError(self.turn(max_tokens=64000), 400, "FIELD_NOT_ALLOWED")
        self.assertEqual(fake.calls, [])
        self.assertEqual(self.turn()[0], 200)
        self.assertEqual((fake.calls[0]["model"], fake.calls[0]["max_tokens"]), (self.cfg.model, self.cfg.max_output_tokens))

    def test_an_injected_transport_does_not_open_the_gate(self):
        fake = ft.FakeTransport([ft.end_reply()])
        for cfg in (offline_config(), offline_config({"ANTHROPIC_API_KEY": FAKE_KEY}), offline_config({"AI_LIVE_ENABLED": "true"})):
            self.start(cfg, transport=fake)
            self.assertError(self.turn(), 503, "AI_DISABLED")
        self.assertEqual(fake.calls, [])

    def test_a_provider_error_is_reported_once_and_not_retried(self):
        fake = self.live([provider.ProviderError("PROVIDER_ERROR", "The provider answered with HTTP 529 (overloaded_error). Nothing was retried.", 529),
                          provider.ProviderError("PROVIDER_TIMEOUT", "The provider did not answer within 30 seconds. Nothing was retried."),
                          ft._reply([], "something_new"), {"content": "not a list", "stop_reason": "end_turn"}, ft._reply([], "tool_use")])
        self.assertError(self.turn(turnId="t1"), 502, "PROVIDER_ERROR")
        self.assertEqual(len(fake.calls), 1)
        self.assertError(self.results("t1", [], step="beds"), 409, "UNKNOWN_TURN")
        self.assertError(self.turn(turnId="t2"), 504, "PROVIDER_TIMEOUT")
        self.assertError(self.turn(turnId="t3"), 502, "BAD_PROVIDER_REPLY")
        self.assertError(self.turn(turnId="t4"), 502, "BAD_PROVIDER_REPLY")
        self.assertError(self.turn(turnId="t5"), 502, "BAD_PROVIDER_REPLY")
        self.assertEqual(len(fake.calls), 5)

    def test_turn_bookkeeping(self):
        fake = self.live([ft.tool_use_reply([("toolu_1", "getContext", {})]), ft.end_reply()])
        self.assertError(self.results("never-started", [], step="beds"), 409, "UNKNOWN_TURN")
        self.assertEqual(self.turn()[0], 200)
        self.assertError(self.turn(), 409, "TURN_EXISTS")
        changed = self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="conditions")
        self.assertError(changed, 409, "STEP_CHANGED")
        self.assertError(self.results("t1", [], step="beds"), 409, "UNKNOWN_TURN")
        self.assertEqual(len(fake.calls), 1)


# ============================================================ 7: the vendor transport itself
class VendorTransportGate(GuardedCase):
    MESSAGES = [{"role": "user", "content": "fixture"}]

    def test_send_is_refused_before_the_network_while_the_gate_is_closed(self):
        closed = (offline_config(), offline_config({"ANTHROPIC_API_KEY": FAKE_KEY}), offline_config({"AI_LIVE_ENABLED": "true"}),
                  offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, "AI_MAX_ROUNDS": "x"}),
                  config_mod.Config(live_enabled="true", api_key=FAKE_KEY), None)
        for cfg in closed:
            body = provider.build_request(self.MESSAGES, self.registry.tools_for("site"), live_config(), "site")
            with self.assertRaises(provider.AIDisabled):
                provider.VendorTransport().send(body, cfg, 30)
            with self.assertRaises(provider.AIDisabled):
                provider.require_live(cfg)
        self.assertEqual(self.guard.attempts, [])
        self.assertEqual(provider.VENDOR_REQUESTS, 0)

    def test_the_request_is_built_from_server_configuration_only(self):
        cfg = live_config(max_output_tokens=512)
        body = provider.build_request(self.MESSAGES, self.registry.tools_for("beds"), cfg, "beds")   # builds a dictionary; sends nothing
        self.assertEqual(sorted(body), ["cache_control", "max_tokens", "messages", "model", "system", "tool_choice", "tools"])
        self.assertEqual(body["cache_control"], {"type": "ephemeral"})
        self.assertEqual((body["model"], body["max_tokens"], body["tool_choice"]), ("claude-sonnet-5-5", 512, {"type": "auto"}))
        self.assertEqual([t["name"] for t in body["tools"]], ["getContext", "queryAt", "createBed", "buffer", "validate"])
        self.assertTrue(all(sorted(t) == ["description", "input_schema", "name"] for t in body["tools"]))
        for phrase in ("only by calling tools", "Never invent coordinates", "Read first", "unknown stays unknown", "not suitability ratings"):
            self.assertIn(phrase, body["system"])
        headers = provider.build_headers(cfg)
        self.assertEqual(sorted(headers), ["anthropic-version", "content-type", "x-api-key"])
        self.assertEqual(headers["x-api-key"], FAKE_KEY)
        self.assertEqual(urlsplit(provider.API_URL).hostname, VENDOR_HOST)
        self.assertEqual(self.guard.attempts, [])

    def test_the_server_binds_to_loopback_only(self):
        state = server_mod.AIState(offline_config(), None, self.registry)
        for address in ("0.0.0.0", "", "::", "192.168.1.10", "localhost"):
            with self.assertRaises(ValueError):
                server_mod.LocalServer((address, 0), server_mod.Handler, state)
        srv = self.start()
        self.assertEqual(srv.server_address[0], "127.0.0.1")
        import inspect
        self.assertEqual(list(inspect.signature(server_mod.make_server).parameters),
                         ["port", "root", "config", "transport", "tool_registry", "ledger_path", "trace_path", "mix_prompt_path"])
        source = open(os.path.join(PACKAGE, "server.py"), encoding="utf-8").read()
        self.assertNotIn("--host", source)
        self.assertNotIn("Access-Control-Allow", source)
        self.assertNotIn("fake_transport", source)
        self.assertNotIn("FakeTransport", open(os.path.join(PACKAGE, "provider.py"), encoding="utf-8").read())


class GuardSelfTest(GuardedCase):
    def test_the_guard_blocks_and_records(self):
        # Reserved documentation addresses (RFC 5737 / RFC 2606): the guard raises before any packet could be sent.
        with self.assertRaises(BlockedNetwork):
            socket.create_connection(("192.0.2.1", 443), timeout=1)
        with self.assertRaises(BlockedNetwork):
            socket.getaddrinfo("example.invalid", 443)
        with self.assertRaises(BlockedNetwork):
            s = socket.socket()
            try:
                s.connect(("192.0.2.1", 443))
            finally:
                s.close()
        with self.assertRaises(BlockedNetwork):
            urllib.request.urlopen("http://192.0.2.1/")
        with self.assertRaises(BlockedNetwork):
            urllib.request.build_opener().open("http://192.0.2.1/")
        self.assertEqual(len(self.guard.attempts), 5)
        TOTALS["guardSelfTestBlocked"] += len(self.guard.attempts)
        self.guard.attempts.clear()              # deliberate, blocked, and not counted as external attempts


# ============================================================ 9: static safety
class StaticSafety(GuardedCase):
    SECRET = "FIXTURE-CONTENT-THAT-MUST-NOT-BE-SERVED"

    def test_dotfiles_are_never_served(self):
        root = self.site()
        for rel in (".env", ".env.local", ".env.production", ".envrc", ".git/config", ".venv/pyvenv.cfg", "sub/.env", "sub/.hidden/file.txt"):
            path = os.path.join(root, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(self.SECRET)
        with open(os.path.join(root, "sub", "app.js"), "w", encoding="utf-8") as fh:
            fh.write("export const x = 1;")
        os.symlink(os.path.join(root, ".env"), os.path.join(root, "sub", "link.txt"))
        self.start(root=root)
        for url in ("/.env", "/.env.local", "/.env.production", "/.envrc", "/.git/config", "/.git/", "/.venv/pyvenv.cfg", "/sub/.env",
                    "/sub/.hidden/file.txt", "/%2eenv", "/%2Eenv.local", "/.env?x=1", "/.env#x", "/sub/../.env", "/sub/%2e%2e/.env",
                    "/.ENV", "/sub/link.txt", "//.env", "/./.env", "/.env/", "/%E2%80%8C.env"):   # the last one: a zero-width character first
            for method in ("GET", "HEAD"):
                status, data = self.http(method, url, origin=False)
                self.assertEqual(status, 404, url)
                self.assertNotIn(self.SECRET.encode(), data, url)
        status, data = self.http("GET", "/index.html", origin=False)
        self.assertEqual((status, b"fixture page" in data), (200, True))
        status, data = self.http("GET", "/sub/app.js", origin=False)
        self.assertEqual(status, 200)
        self.assertEqual(self.http("GET", "/", origin=False)[0], 200)
        self.assertEqual(self.http("POST", "/index.html", raw=b"{}", origin=False)[0], 501)
        self.assertEqual(self.captured.getvalue(), "", "static requests are silent")

    def test_static_headers_match_tools_serve(self):
        root = self.site()
        with open(os.path.join(root, "m.mjs"), "w", encoding="utf-8") as fh:
            fh.write("export default 1;")
        self.start(root=root)
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.request("GET", "/m.mjs")
        r = conn.getresponse()
        r.read()
        conn.close()
        self.assertEqual((r.status, r.getheader("Content-Type"), r.getheader("Cache-Control")), (200, "text/javascript", "no-store"))
        self.assertIsNone(r.getheader("Access-Control-Allow-Origin"))

    def test_the_repository_itself(self):
        self.start(root=REPO)
        self.assertEqual(self.http("GET", "/index.html", origin=False)[0], 200)
        for url in ("/.env", "/.env.local", "/.git/config", "/.gitignore", "/.venv/pyvenv.cfg"):
            self.assertEqual(self.http("GET", url, origin=False)[0], 404, url)
        self.assertEqual(self.http("GET", "/.env.example", origin=False)[0], 404)             # a dotfile like any other


# ============================================================ 10: the repository
def git(*args):
    return subprocess.run(["git", "-C", REPO] + list(args), stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)


class RepositoryChecks(GuardedCase):
    def setUp(self):
        GuardedCase.setUp(self)
        try:
            inside = git("rev-parse", "--is-inside-work-tree")
        except OSError:
            inside = None
        self.has_git = bool(inside and inside.returncode == 0)

    def files(self, *paths):
        if self.has_git:
            listed = git("ls-files", "-co", "--exclude-standard", "--", *paths).stdout.splitlines()
            return [os.path.join(REPO, p) for p in listed if os.path.isfile(os.path.join(REPO, p))]
        found = []
        for p in paths:
            full = os.path.join(REPO, p)
            if os.path.isfile(full):
                found.append(full)
            for folder, dirs, names in os.walk(full):
                dirs[:] = [d for d in dirs if d != "__pycache__"]
                found += [os.path.join(folder, n) for n in names]
        return found

    @staticmethod
    def read(path):
        with open(path, "rb") as fh:
            return fh.read().decode("utf-8", "ignore")

    def test_env_example_is_safe_and_complete(self):
        values = {}
        for line in self.read(os.path.join(REPO, ".env.example")).splitlines():
            if line.strip() and not line.lstrip().startswith("#"):
                key, _, value = line.partition("=")
                values[key.strip()] = value.strip()
        self.assertEqual(values["AI_LIVE_ENABLED"], "false")
        self.assertEqual(values["ANTHROPIC_API_KEY"], "")
        self.assertEqual(values["ANTHROPIC_MODEL"], "claude-sonnet-5-5")
        self.assertEqual(sorted(values), sorted(config_mod.KNOWN_KEYS))
        cfg = config_mod.load(environ={}, env_file=os.path.join(REPO, ".env.example"))        # the example is a valid, closed configuration
        self.assertEqual((cfg.status()[0], cfg.errors, cfg.key_present), ("offline", (), False))
        self.assertEqual(cfg, config_mod.Config(warnings=cfg.warnings))                          # and equals the built-in defaults

    def test_gitignore_keeps_secrets_out_and_the_example_in(self):
        if not self.has_git:
            self.skipTest("not a git checkout")
        for name in (".env", ".env.local", ".env.production", ".env.development.local", "sub/.env", ".env.backup"):
            self.assertEqual(git("check-ignore", "-q", name).returncode, 0, name + " must be ignored")
        self.assertEqual(git("check-ignore", "-q", ".env.example").returncode, 1, ".env.example must not be ignored")
        tracked = git("ls-files").stdout.splitlines()
        self.assertEqual([p for p in tracked if re.search(r"(^|/)\.env($|\.)", p) and not p.endswith(".env.example")], [])

    def test_no_key_like_string_in_the_files_of_this_change(self):
        sample = "sk-" + "ant-" + "A" * 24
        self.assertTrue(KEY_LIKE.search(sample))                                                 # the detector itself works
        scanned = self.files("tools/ai_backend", "src", "tests", "index.html", ".env.example", "tools/release", "docs/phase-02-2")
        self.assertTrue(len(scanned) > 10)
        self.assertEqual([os.path.relpath(p, REPO) for p in scanned if KEY_LIKE.search(self.read(p))], [])

    def test_the_vendor_address_lives_only_in_the_provider_module(self):
        front = self.files("src", "index.html")
        self.assertTrue(front)
        self.assertEqual([os.path.relpath(p, REPO) for p in front if VENDOR_HOST in self.read(p)], [])
        backend = [p for p in self.files("tools/ai_backend") if not p.endswith(".md")]
        self.assertEqual([os.path.relpath(p, REPO) for p in backend if VENDOR_HOST in self.read(p)], [os.path.join("tools", "ai_backend", "provider.py")])

    def test_the_pages_build_refuses_secrets(self):
        # the Pages build (tools/release/build_site.mjs) is the only way this repository is published: it skips a
        # secrets file while copying, and refuses to finish if a .env file or a key-like string would be published
        script = self.read(os.path.join(REPO, "tools", "release", "build_site.mjs"))
        self.assertIn(r"\.env[^\\/]*", script)
        self.assertIn(r"(^|[\\/])\.env($|\.)", script)
        self.assertIn("sk-" + "ant-[A-Za-z0-9_-]{20,}", script)
        self.assertIn("refusing to build", script)


def check_suite_totals():
    assert TOTALS["externalNetworkAttempts"] == 0, "external network attempts were recorded during the suite"
    assert provider.VENDOR_REQUESTS == 0, "the vendor transport handed a request to the network during the suite"
    assert TOTALS["realEnvOpens"] == 0, "a test tried to open the repository's own .env"
    assert usage_dir_state() == USAGE_DIR_BEFORE, "the repository's own .ai-usage/ folder was created or changed by the tests"


def tearDownModule():
    check_suite_totals()


if __name__ == "__main__":
    unittest.main(verbosity=2)
