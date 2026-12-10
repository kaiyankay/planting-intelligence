"""Offline tests of what the backend needs before it may be switched on: per-step request profiles, the generated mix
prompt, the persistent budget ledger, the audit trace and its export, cancel, and the run-time off switch.

Same rules as test_backend.py, whose harness this module uses: the network guard, a fixture transport, a key that is
plainly not a key, temporary files for .env, ledger, trace and prompt. Nothing here reaches a provider, the
repository's own .env or its .ai-usage/ folder. Token counts and model ids in replies are invented by the tests.
"""
import hashlib
import io
import json
import os
import re
import sys
import threading
import unittest
import urllib.error
from unittest import mock

TESTS = os.path.dirname(os.path.abspath(__file__))
if TESTS not in sys.path:
    sys.path.insert(0, TESTS)

from test_backend import (BlockedNetwork, FAKE_KEY, FIXTURE_PROMPT_TEXT, FIXTURE_PROMPT_VERSION, GuardedCase, PACKAGE,  # noqa: E402
                          REAL_ENV, REPO, TOTALS, check_suite_totals, live_config, offline_config, write_prompt_file)
from ai_backend import budget as budget_cli  # noqa: E402
from ai_backend import config as config_mod  # noqa: E402
from ai_backend import export_trace  # noqa: E402
from ai_backend import ledger as ledger_mod  # noqa: E402
from ai_backend import provider  # noqa: E402
from ai_backend import server as server_mod  # noqa: E402
from ai_backend import trace as trace_mod  # noqa: E402
import fake_transport as ft  # noqa: E402

MIX_CONTEXT = {"schema": "fixture-context", "step": "mix"}
NEVER_SENT = ("temperature", "top_p", "top_k", "fallbacks", "stream")


class LiveCase(GuardedCase):
    def live(self, replies, **over):
        self.fake = ft.FakeTransport(replies)
        self.cfg = live_config(**over)
        self.start(self.cfg, transport=self.fake)
        return self.fake

    def mix(self, **fields):
        body = {"step": "mix", "text": "a grassy mix for this bed", "context": MIX_CONTEXT}
        body.update(fields)
        return self.turn(**body)

    def health(self):
        return self.api("GET", "/api/ai/health")[1]

    def control(self, action, **kw):
        return self.api("POST", "/api/ai/control", body={"action": action}, **kw)

    def cancel(self, turn_id="t1", step="beds", session="s1", **extra):
        body = {"sessionId": session, "turnId": turn_id, "step": step, "cancel": True}
        body.update(extra)
        return self.api("POST", "/api/ai/turn", body=body)


# ============================================================ A: request profiles and the generated mix prompt
class RequestProfiles(LiveCase):
    def test_the_two_profiles_are_separate(self):
        cfg = config_mod.Config()
        mix, beds = cfg.profile("mix"), cfg.profile("beds")
        self.assertEqual((mix.max_rounds, mix.max_output_tokens, mix.max_body_bytes, mix.max_context_bytes, mix.request_timeout_seconds),
                         (6, 4096, 262144, 196608, 120))
        self.assertEqual((mix.effort, mix.thinking, mix.prompt), ("medium", None, "mix"))
        self.assertEqual((beds.max_rounds, beds.max_output_tokens, beds.max_body_bytes, beds.max_context_bytes, beds.request_timeout_seconds),
                         (3, 1024, 65536, 49152, 30))
        self.assertEqual((beds.effort, beds.thinking, beds.prompt), (None, None, "default"))
        for step in ("site", "conditions"):
            self.assertEqual(cfg.profile(step), beds)
        # changing the mix profile does not change the spatial steps, and the other way round
        changed = offline_config({"AI_MIX_MAX_ROUNDS": "8", "AI_MIX_MAX_OUTPUT_TOKENS": "8000", "AI_MIX_MAX_BODY_BYTES": "500000",
                                  "AI_MIX_REQUEST_TIMEOUT_SECONDS": "300", "AI_MIX_EFFORT": "high", "AI_MIX_THINKING": "between_tools"})
        self.assertEqual(changed.errors, ())
        self.assertEqual(changed.profile("beds"), beds)
        self.assertEqual((changed.profile("mix").max_rounds, changed.profile("mix").max_output_tokens, changed.profile("mix").effort,
                          changed.profile("mix").thinking, changed.profile("mix").request_timeout_seconds), (8, 8000, "high", "between_tools", 300))
        other = offline_config({"AI_MAX_ROUNDS": "2", "AI_MAX_OUTPUT_TOKENS": "512", "AI_REQUEST_TIMEOUT_SECONDS": "10", "AI_MAX_BODY_BYTES": "2048"})
        self.assertEqual(other.profile("mix"), mix)
        self.assertEqual(other.profile("beds").max_rounds, 2)

    def test_invalid_values_of_the_new_keys_fail_closed(self):
        for key, value in (("AI_MIX_MAX_ROUNDS", "9"), ("AI_MIX_MAX_ROUNDS", "0"), ("AI_MIX_MAX_OUTPUT_TOKENS", "16001"), ("AI_MIX_MAX_BODY_BYTES", "12"),
                           ("AI_MIX_REQUEST_TIMEOUT_SECONDS", "301"), ("AI_MIX_EFFORT", "max"), ("AI_MIX_EFFORT", "1"), ("AI_MIX_THINKING", "disabled"),
                           ("AI_MIX_THINKING", "enabled"), ("AI_BUDGET_MAX_REQUESTS", "0"), ("AI_BUDGET_MAX_REQUESTS", "many"), ("AI_BUDGET_USD", "0"),
                           ("AI_BUDGET_USD", "five"), ("AI_BUDGET_USD", "-5"), ("AI_BUDGET_USD", "5,00"), ("AI_BUDGET_USD", "1e3"), ("AI_BUDGET_USD", "5."),
                           ("AI_BUDGET_USD", "10001"), ("AI_BUDGET_USD", "$5"), ("AI_PRICE_INPUT_PER_MTOK", "cheap"), ("AI_PRICE_OUTPUT_PER_MTOK", "1001"),
                           ("AI_PRICE_CACHE_READ_PER_MTOK", "-0.1"), ("AI_PRICE_CACHE_WRITE_PER_MTOK", ".5")):
            cfg = offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, key: value})
            self.assertFalse(cfg.live_ready(), (key, value))
            status, reason = cfg.status()
            self.assertEqual(status, "misconfigured", (key, value))
            self.assertIn(key, reason)
            self.assertNotIn(FAKE_KEY, reason)
        good = offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, "AI_BUDGET_USD": "5", "AI_PRICE_INPUT_PER_MTOK": "0",
                               "AI_PRICE_CACHE_READ_PER_MTOK": "0.10", "AI_MIX_EFFORT": "LOW", "AI_BUDGET_MAX_REQUESTS": "100000"})
        self.assertTrue(good.live_ready())
        self.assertEqual((good.budget_usd, good.price_input_per_mtok, good.price_cache_read_per_mtok, good.mix_effort), (5.0, 0.0, 0.1, "low"))
        # a Config built in code gets the same checks, and an invalid value never stays in use
        built = config_mod.Config(live_enabled=True, api_key=FAKE_KEY, budget_usd="5", mix_effort="max", mix_max_rounds=99)
        self.assertFalse(built.live_ready())
        self.assertEqual((built.budget_usd, built.mix_effort, built.mix_max_rounds), (5.0, "medium", 6))
        for word in ("1", "yes", "on", ""):
            self.assertFalse(offline_config({"AI_TRACE_CONTENT": word}).trace_content)
        self.assertTrue(offline_config({"AI_TRACE_CONTENT": "TRUE"}).trace_content)
        self.assertFalse(config_mod.Config(trace_content="true").trace_content)

    def test_the_request_body_of_each_step(self):
        messages = [{"role": "user", "content": "fixture"}]
        prompt = provider.load_mix_prompt(self.mix_prompt_path)
        cfg = live_config()
        beds = provider.build_request(messages, self.registry.tools_for("beds"), cfg, "beds")
        self.assertEqual(sorted(beds), ["cache_control", "max_tokens", "messages", "model", "system", "tool_choice", "tools"])
        self.assertEqual((beds["model"], beds["max_tokens"], beds["system"], beds["tool_choice"], beds["cache_control"]),
                         ("claude-sonnet-5-5", 1024, provider.SYSTEM_PROMPT, {"type": "auto"}, {"type": "ephemeral"}))
        mix = provider.build_request(messages, self.registry.tools_for("mix"), cfg, "mix", prompt)
        self.assertEqual(sorted(mix), ["cache_control", "max_tokens", "messages", "model", "output_config", "system", "tool_choice", "tools"])
        self.assertEqual((mix["model"], mix["max_tokens"], mix["system"], mix["tool_choice"], mix["cache_control"], mix["output_config"]),
                         ("claude-sonnet-5-5", 4096, FIXTURE_PROMPT_TEXT, {"type": "auto"}, {"type": "ephemeral"}, {"effort": "medium"}))
        self.assertEqual([t["name"] for t in mix["tools"]], ["readMix", "submitMixProposal"])
        between = provider.build_request(messages, self.registry.tools_for("mix"), live_config(mix_thinking="between_tools", mix_effort="low"), "mix", prompt)
        self.assertEqual((between["thinking"], between["output_config"]), ({"type": "between_tools"}, {"effort": "low"}))
        for body in (beds, mix, between):
            for name in NEVER_SENT:
                self.assertNotIn(name, body)
            self.assertNotEqual(body.get("thinking"), {"type": "disabled"})
            provider.check_request(body, cfg)                                    # what the transport would accept
        # the last look before the network refuses anything this module would not build
        for bad in (dict(beds, temperature=0.2), dict(beds, model="claude-opus-5-5"), dict(beds, tool_choice={"type": "any"}),
                    dict(beds, fallbacks=["x"]), dict(beds, max_tokens=64000), "not a body"):
            with self.assertRaises(provider.AIDisabled):
                provider.check_request(bad, cfg)
            with self.assertRaises(provider.AIDisabled):
                provider.VendorTransport().send(bad, cfg, 30)
        for timeout in (0, 301, None, True, 2.5):
            with self.assertRaises(provider.AIDisabled):
                provider.VendorTransport().send(beds, cfg, timeout)
        self.assertEqual(self.guard.attempts, [])

    def test_a_mix_turn_uses_the_mix_profile_and_a_beds_turn_the_default_one(self):
        fake = self.live([ft.tool_use_reply([("toolu_m1", "readMix", {"mixId": "mix.001"})]), ft.end_reply(), ft.end_reply()])
        status, r = self.mix()
        self.assertEqual((status, r["round"], r["stop"], r["roundsRemaining"]), (200, 1, "tool_use", 5))
        status, r = self.results("t1", [{"toolUseId": "toolu_m1", "name": "readMix", "ok": True, "content": {"members": 3}}], step="mix")
        self.assertEqual((status, r["round"], r["stop"], r["roundsRemaining"]), (200, 2, "end", 4))
        status, r = self.turn(turnId="t2")
        self.assertEqual((status, r["round"], r["roundsRemaining"]), (200, 1, 2))
        for body in fake.calls[:2]:
            self.assertEqual((body["max_tokens"], body["system"], body["output_config"], body["cache_control"]),
                             (4096, FIXTURE_PROMPT_TEXT, {"effort": "medium"}, {"type": "ephemeral"}))
            self.assertNotIn("thinking", body)
            self.assertEqual([t["name"] for t in body["tools"]], ["readMix", "submitMixProposal"])
        beds = fake.calls[2]
        self.assertEqual((beds["max_tokens"], beds["system"], beds["cache_control"]), (1024, provider.SYSTEM_PROMPT, {"type": "ephemeral"}))
        self.assertNotIn("output_config", beds)
        self.assertNotIn("thinking", beds)
        self.assertEqual(fake.timeouts, [120, 120, 30])
        for body in fake.calls:
            self.assertEqual(body["model"], "claude-sonnet-5-5")
            for name in NEVER_SENT:
                self.assertNotIn(name, body)
        self.assertKeyNeverShown(self.cfg)

    def test_round_limits_per_step(self):
        fake = self.live([ft.tool_use_reply([("toolu_%d" % i, "readMix", {"mixId": "mix.001"})]) for i in range(8)]
                         + [ft.tool_use_reply([("toolu_b%d" % i, "getContext", {})]) for i in range(4)])
        self.assertEqual(self.mix()[1]["roundsRemaining"], 5)
        for i in range(5):
            status, r = self.results("t1", [{"toolUseId": "toolu_%d" % i, "name": "readMix", "ok": True, "content": {}}], step="mix")
            self.assertEqual((status, r["round"], r["roundsRemaining"]), (200, i + 2, 4 - i))
        over = self.results("t1", [{"toolUseId": "toolu_5", "name": "readMix", "ok": True, "content": {}}], step="mix")
        self.assertError(over, 409, "ROUND_LIMIT")
        self.assertEqual(len(fake.calls), 6, "the seventh round of the mix turn was never sent")
        fake.replies[:] = fake.replies[2:]                                   # drop the two mix replies that were not used
        self.assertEqual(self.turn(turnId="b")[1]["roundsRemaining"], 2)
        for i in range(2):
            self.assertEqual(self.results("b", [{"toolUseId": "toolu_b%d" % i, "name": "getContext", "ok": True, "content": {}}], step="beds")[0], 200)
        self.assertError(self.results("b", [{"toolUseId": "toolu_b2", "name": "getContext", "ok": True, "content": {}}], step="beds"), 409, "ROUND_LIMIT")
        self.assertEqual(len(fake.calls), 9)

    def test_body_and_context_caps_come_from_the_step(self):
        self.start(config_mod.Config(max_body_bytes=4096, mix_max_body_bytes=8192))
        pad = "p" * 5000                                                     # over the default cap, inside the mix cap
        self.assertError(self.turn(context={"pad": pad}), 413, "BODY_TOO_LARGE")
        self.assertError(self.mix(context={"pad": pad}), 503, "AI_DISABLED")          # accepted as a request; stops at the gate
        self.assertError(self.mix(context={"pad": "p" * 6500}), 400, "CONTEXT_TOO_LARGE")   # inside the mix body cap, over three quarters of it
        self.assertError(self.mix(context={"pad": "p" * 9000}), 413, "BODY_TOO_LARGE")
        self.assertError(self.turn(context={"pad": "p" * 3500}), 400, "CONTEXT_TOO_LARGE")
        # a body whose step cannot be read is held to the default cap
        self.assertError(self.api("POST", "/api/ai/turn", raw=b"x" * 5000), 413, "BODY_TOO_LARGE")
        self.assertError(self.api("POST", "/api/ai/turn", raw=json.dumps({"step": ["mix"], "pad": pad}).encode()), 413, "BODY_TOO_LARGE")
        self.assertError(self.api("POST", "/api/ai/turn", raw=b"x" * 3000), 400, "BAD_JSON")
        self.assertError(self.api("POST", "/api/ai/turn", raw=b"x" * 9000), 413, "BODY_TOO_LARGE")

    def test_a_missing_or_damaged_mix_prompt_closes_only_the_mix_step(self):
        folder = self.tmp.name
        cases = {"missing": os.path.join(folder, "nowhere", "mix_prompt.json")}
        for name in ("not-json", "empty-text", "bad-checksum", "no-version", "a-list"):
            cases[name] = os.path.join(folder, name + ".json")
        with open(cases["not-json"], "w", encoding="utf-8") as fh:
            fh.write("{ this is not json")
        write_prompt_file(cases["empty-text"], text="   ")
        write_prompt_file(cases["bad-checksum"], sha256="0" * 64)
        write_prompt_file(cases["no-version"], version="")
        with open(cases["a-list"], "w", encoding="utf-8") as fh:
            fh.write("[1, 2]")
        for name, path in cases.items():
            with self.assertRaises(provider.PromptError):
                provider.load_mix_prompt(path)
            fake = ft.FakeTransport([ft.end_reply()])
            srv = self.start(live_config(), transport=fake, mix_prompt_path=path)
            h = self.health()
            self.assertEqual((h["status"], h["prompts"]["mix"], h["closedSteps"]), ("ready", None, ["mix"]), name)
            self.assertTrue(any("step mix is closed" in w for w in h["warnings"]), name)
            answer = self.mix(turnId="m-" + name)
            self.assertError(answer, 503, "AI_DISABLED")
            self.assertIn("step mix is closed", answer[1]["error"]["message"])
            self.assertIn("Nothing was sent", answer[1]["error"]["message"])
            self.assertEqual(fake.calls, [], name)
            self.assertEqual(self.turn(turnId="b-" + name)[0], 200, name)          # the spatial steps stay usable
            self.assertEqual(len(fake.calls), 1)
            self.assertEqual(fake.calls[0]["system"], provider.SYSTEM_PROMPT)
            self.assertIsNone(srv.ai.mix_prompt)
        # a build without the prompt cannot fall back to another text
        with self.assertRaises(provider.PromptError):
            with mock.patch.object(provider, "MIX_PROMPT_FILE", cases["missing"]):
                provider.build_request([], self.registry.tools_for("mix"), live_config(), "mix")

    def test_the_generated_mix_prompt_file_is_usable_and_matches_the_page(self):
        prompt = provider.load_mix_prompt()                                  # tools/ai_backend/mix_prompt.json, as generated
        self.assertEqual(prompt["sha256"], hashlib.sha256(prompt["text"].encode("utf-8")).hexdigest())
        self.assertGreater(len(prompt["text"]), 1000)
        with open(provider.MIX_PROMPT_FILE, encoding="utf-8") as fh:
            doc = json.load(fh)
        self.assertEqual(sorted(doc), ["generatedBy", "generatedFrom", "sha256", "text", "version"])
        self.assertEqual((doc["generatedFrom"], doc["generatedBy"]), ("src/mix/prompt.js", "tools/phase02_2/export_tool_schemas.py"))
        # the same text as in the page's module (read as text here; export_tool_schemas.py --check evaluates the module itself)
        with open(os.path.join(REPO, "src", "mix", "prompt.js"), encoding="utf-8") as fh:
            source = fh.read()
        version = re.search(r"export const MIX_SYSTEM_PROMPT_VERSION = '([^'\\]+)';", source)
        literal = re.search(r"export const MIX_SYSTEM_PROMPT = `(.*?)`;", source, re.S)
        self.assertTrue(version and literal)
        self.assertEqual(prompt["version"], version.group(1), "mix_prompt.json is older than src/mix/prompt.js: run export_tool_schemas.py")
        if "\\" not in literal.group(1) and "${" not in literal.group(1):
            self.assertEqual(prompt["text"], literal.group(1), "mix_prompt.json differs from src/mix/prompt.js: run export_tool_schemas.py")
        # the real server would send exactly this text in the step mix, and never in a spatial step
        body = provider.build_request([], self.registry.tools_for("mix"), live_config(), "mix")
        self.assertEqual(body["system"], prompt["text"])
        self.assertNotEqual(provider.build_request([], self.registry.tools_for("beds"), live_config(), "beds")["system"], prompt["text"])

    def test_health_reports_profiles_prompts_budget_and_pause(self):
        self.live([ft.end_reply()])
        h = self.health()
        self.assertEqual(h["caps"]["steps"], {
            "default": {"maxRounds": 3, "maxOutputTokens": 1024, "maxBodyBytes": 65536, "maxContextBytes": 49152, "requestTimeoutSeconds": 30},
            "mix": {"maxRounds": 6, "maxOutputTokens": 4096, "maxBodyBytes": 262144, "maxContextBytes": 196608, "requestTimeoutSeconds": 120,
                    "effort": "medium", "thinking": "adaptive"}})
        for key, value in (("maxRounds", 3), ("maxOutputTokens", 1024), ("requestTimeoutSeconds", 30), ("maxBodyBytes", 65536),
                           ("maxContextBytes", 49152), ("maxRequestsPerSession", 20), ("maxRequestsTotal", 100), ("maxTextChars", 2000)):
            self.assertEqual(h["caps"][key], value)                          # the flat keys older pages read
        self.assertEqual(h["prompts"]["mix"], {"version": FIXTURE_PROMPT_VERSION, "sha256": hashlib.sha256(FIXTURE_PROMPT_TEXT.encode()).hexdigest()})
        self.assertEqual(h["prompts"]["default"], {"version": provider.SYSTEM_PROMPT_VERSION, "sha256": provider.SYSTEM_PROMPT_SHA256})
        self.assertEqual((h["status"], h["paused"], h["closedSteps"], h["modelVerified"], h["modelSeen"], h["traceContent"]),
                         ("ready", False, [], False, None, False))
        self.assertEqual(h["budget"], {
            "maxRequests": 50, "usedRequests": 0, "remainingRequests": 50, "maxUsd": 5.0, "usedUsd": 0.0, "remainingUsd": 5.0,
            "exhausted": False, "reason": None, "unknownUsageRequests": 0,
            "pricesPerMTok": {"input": 2.0, "output": 10.0, "cacheRead": 0.1, "cacheWrite": 2.5}, "since": h["budget"]["since"]})
        self.assertFalse(os.path.exists(self.usage_dir), "asking for health creates no ledger and no trace")
        self.assertNotIn(FIXTURE_PROMPT_TEXT, json.dumps(h))                 # the prompt text is never shown, only its version and checksum
        self.assertNotIn(provider.SYSTEM_PROMPT[:40], json.dumps(h))
        self.assertKeyNeverShown(self.cfg)


# ============================================================ B: the turn API: model, budget, truncated, cancel
class TurnAdditions(LiveCase):
    def test_every_round_reports_model_budget_and_truncated(self):
        self.live([ft.with_usage(ft.tool_use_reply([("toolu_1", "getContext", {})]), 1000, 200), ft.with_usage(ft.max_tokens_reply(), 1200, 1024),
                   dict(ft.end_reply(), model=["not", "a", "string"])])
        status, r1 = self.turn()
        self.assertEqual((status, r1["model"], r1["truncated"], r1["roundsRemaining"]), (200, ft.FIXTURE_MODEL, False, 2))
        self.assertEqual((r1["budget"]["usedRequests"], r1["budget"]["remainingRequests"], r1["budget"]["usedUsd"]), (1, 49, 0.004))
        status, r2 = self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="beds")
        self.assertEqual((status, r2["stop"], r2["truncated"], r2["toolCalls"], r2["roundsRemaining"]), (200, "max_tokens", True, [], 1))
        self.assertEqual((r2["budget"]["usedRequests"], r2["budget"]["usedUsd"]), (2, 0.0166))        # 0.004 + (1200*2 + 1024*10) / 1e6
        self.assertError(self.results("t1", [], step="beds"), 409, "UNKNOWN_TURN")                    # a cut-off reply closes the turn, as before
        status, r3 = self.turn(turnId="t2")
        self.assertEqual((status, r3["model"], r3["truncated"]), (200, None, False))                  # a model field that is no id is not passed on
        self.assertEqual(sorted(r3), ["budget", "message", "model", "rejectedCalls", "round", "roundsRemaining", "stop", "toolCalls",
                                      "truncated", "turnId", "usage"])

    def test_cancel_drops_an_open_turn_and_never_sends(self):
        fake = self.live([ft.tool_use_reply([("toolu_1", "getContext", {})])], budget_max_requests=1)
        self.assertEqual(self.cancel(), (200, {"turnId": "t1", "cancelled": False}))                  # nothing open yet
        self.assertEqual(self.turn()[1]["stop"], "tool_use")
        self.assertEqual(self.cancel(session="other"), (200, {"turnId": "t1", "cancelled": False}))   # another session's turn is not touched
        self.assertEqual(self.cancel(), (200, {"turnId": "t1", "cancelled": True}))
        self.assertEqual(self.cancel(), (200, {"turnId": "t1", "cancelled": False}))
        self.assertError(self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="beds"), 409, "UNKNOWN_TURN")
        for extra in ({"text": "x"}, {"toolResults": []}, {"context": {}}, {"cancel": False}, {"cancel": "true"}, {"cancel": 1}):
            self.assertError(self.cancel(**extra), 400, "BAD_REQUEST")
        self.assertError(self.cancel(model="x"), 400, "FIELD_NOT_ALLOWED")
        self.assertError(self.cancel(step="nowhere"), 400, "BAD_STEP")
        # allowed with the budget used up and while paused; it is never a provider request
        self.assertError(self.turn(turnId="t2"), 429, "BUDGET_EXHAUSTED")
        self.assertEqual(self.cancel("t2"), (200, {"turnId": "t2", "cancelled": False}))
        self.assertEqual(self.control("pause")[0], 200)
        self.assertEqual(self.cancel("t2"), (200, {"turnId": "t2", "cancelled": False}))
        self.assertEqual(len(fake.calls), 1)
        self.assertEqual(self.ledger()["requests"], 1)

    def test_cancel_is_answered_while_the_gate_is_closed(self):
        fake = ft.FakeTransport([])
        self.start(offline_config(), transport=fake)
        self.assertEqual(self.cancel(), (200, {"turnId": "t1", "cancelled": False}))
        self.assertEqual(self.cancel(step="mix"), (200, {"turnId": "t1", "cancelled": False}))
        self.assertError(self.api("POST", "/api/ai/turn", body={"sessionId": "s", "turnId": "t", "step": "beds", "cancel": True}, origin=False),
                         403, "ORIGIN_NOT_ALLOWED")
        self.assertEqual(fake.calls, [])
        self.assertFalse(os.path.exists(self.usage_dir))

    def test_a_reply_that_arrives_after_a_cancel_is_discarded_but_counted(self):
        started, release = threading.Event(), threading.Event()

        def slow(body):
            started.set()
            release.wait(10)
            return ft.with_usage(ft.tool_use_reply([("toolu_1", "getContext", {})], text="LATE-REPLY-MARKER"), 500, 100)

        self.live([slow, ft.end_reply()])
        answers = []
        worker = threading.Thread(target=lambda: answers.append(self.turn()))
        worker.start()
        self.assertTrue(started.wait(10))
        self.assertError(self.results("t1", [], step="beds"), 409, "TURN_BUSY")
        self.assertEqual(self.cancel(), (200, {"turnId": "t1", "cancelled": True}))
        release.set()
        worker.join(10)
        self.assertError(answers[0], 409, "TURN_CANCELLED")
        self.assertNotIn("LATE-REPLY-MARKER", json.dumps(answers[0][1]))
        self.assertError(self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="beds"), 409, "UNKNOWN_TURN")
        book = self.ledger()                                                     # the request already made is counted, with its usage
        self.assertEqual((book["requests"], book["failed"], book["unknownUsageRequests"], book["inputTokens"], book["outputTokens"]), (1, 0, 0, 500, 100))
        self.assertEqual(book["costUsd"], 0.002)
        reply = [line for line in self.trace_lines() if line["kind"] == "reply"]
        self.assertEqual((len(reply), reply[0]["discarded"], reply[0]["toolCalls"][0]["name"]), (1, True, "getContext"))
        self.assertEqual(self.turn()[0], 200)                                    # the id is free again
        self.assertEqual(len(self.fake.calls), 2)


# ============================================================ C: the persistent budget ledger
class PersistentBudget(LiveCase):
    def test_a_request_is_on_disk_before_it_is_sent(self):
        seen = {}

        def look(body):
            seen["ledger"] = self.ledger()                                       # the state on disk while the "provider" is answering
            seen["bytes"] = len(provider.encode_request(body))
            return ft.with_usage(ft.end_reply(), 1000, 500, cache_read=2000, cache_write=400)

        self.live([look])
        self.assertFalse(os.path.exists(self.ledger_path))
        status, r = self.turn()
        self.assertEqual(status, 200)
        worst = float(ledger_mod.worst_case(self.cfg, seen["bytes"], 1024))
        during = seen["ledger"]
        self.assertEqual((during["requests"], during["unknownUsageRequests"], during["costUsd"]), (1, 1, worst))
        self.assertEqual(during["entries"], [{"n": 1, "at": during["entries"][0]["at"], "step": "beds", "round": 1, "outcome": "pending",
                                              "stop": None, "usage": None, "costUsd": worst, "model": None}])
        after = self.ledger()
        self.assertEqual((after["format"], after["version"]), ("planting-intelligence/ai-usage-ledger", 1))
        self.assertEqual((after["requests"], after["failed"], after["unknownUsageRequests"]), (1, 0, 0))
        self.assertEqual((after["inputTokens"], after["outputTokens"], after["cacheReadTokens"], after["cacheWriteTokens"]), (1000, 500, 2000, 400))
        self.assertEqual(after["costUsd"], 0.0082)                              # (1000*2 + 500*10 + 2000*0.1 + 400*2.5) / 1e6
        self.assertEqual(after["models"], {ft.FIXTURE_MODEL: 1})
        entry = after["entries"][0]
        self.assertEqual((entry["outcome"], entry["stop"], entry["costUsd"], entry["model"]), ("ok", "end", 0.0082, ft.FIXTURE_MODEL))
        self.assertEqual(entry["usage"], {"input_tokens": 1000, "output_tokens": 500, "cache_read_input_tokens": 2000, "cache_creation_input_tokens": 400})
        self.assertRegex(after["createdAt"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
        self.assertEqual(r["budget"]["usedUsd"], 0.0082)
        self.assertEqual(sorted(os.listdir(self.usage_dir)), ["ledger.json", "ledger.lock", "trace.jsonl"])
        self.assertEqual(os.stat(self.ledger_path).st_mode & 0o077, 0, "the ledger is readable by its owner only")

    def test_the_worst_case_and_the_cost_arithmetic(self):
        cfg = config_mod.Config()
        self.assertEqual(float(ledger_mod.worst_case(cfg, 3001, 1024)), 0.012242)       # ceil(3001/3) = 1001 tokens at 2.00 + 1024 at 10.00
        self.assertEqual(float(ledger_mod.worst_case(cfg, 0, 4096)), 0.04096)
        self.assertEqual(float(ledger_mod.worst_case(cfg, 1, 1)), 0.000012)
        self.assertEqual(float(ledger_mod.usage_cost(cfg, {"input_tokens": 1, "output_tokens": 1})), 0.000012)
        self.assertEqual(float(ledger_mod.usage_cost(cfg, {"input_tokens": 0, "output_tokens": 0, "cache_read_input_tokens": 1000000})), 0.1)
        self.assertIsNone(ledger_mod.clean_usage({"input_tokens": 5}))
        self.assertIsNone(ledger_mod.clean_usage({"input_tokens": True, "output_tokens": 1}))
        self.assertIsNone(ledger_mod.clean_usage({"input_tokens": -1, "output_tokens": 1}))
        self.assertIsNone(ledger_mod.clean_usage("many"))
        self.assertEqual(ledger_mod.clean_usage({"input_tokens": 5, "output_tokens": 1, "server_tool_use": {"x": 1}}), {"input_tokens": 5, "output_tokens": 1})

    def test_the_count_survives_a_restart(self):
        first = self.live([ft.with_usage(ft.end_reply(), 100, 10), ft.with_usage(ft.end_reply(), 100, 10)])
        self.assertEqual(self.turn(turnId="a")[0], 200)
        self.assertEqual(self.turn(turnId="b")[0], 200)
        self.assertEqual((self.health()["budget"]["usedRequests"], self.health()["requestsCounted"]), (2, 2))
        self.srv.shutdown()                                                      # "restart": a second server over the same ledger file
        second = ft.FakeTransport([ft.with_usage(ft.end_reply(), 100, 10)])
        self.start(live_config(), transport=second)
        h = self.health()
        self.assertEqual((h["budget"]["usedRequests"], h["budget"]["remainingRequests"], h["requestsCounted"]), (2, 48, 0))
        status, r = self.turn(turnId="c")
        self.assertEqual((status, r["budget"]["usedRequests"]), (200, 3))
        self.assertEqual([e["n"] for e in self.ledger()["entries"]], [1, 2, 3])
        # and a state object built directly behaves the same
        state = server_mod.AIState(live_config(), ft.FakeTransport([]), self.registry, ledger=ledger_mod.Ledger(self.ledger_path))
        self.assertEqual(state.health()["budget"]["usedRequests"], 3)
        self.assertEqual((len(first.calls), len(second.calls)), (2, 1))

    def test_failed_and_timed_out_requests_are_counted_and_charged_their_worst_case(self):
        fake = self.live([provider.ProviderError("PROVIDER_ERROR", "The provider answered with HTTP 529 (overloaded_error). Nothing was retried.", 529),
                          provider.ProviderError("PROVIDER_TIMEOUT", "The provider did not answer within 30 seconds. Nothing was retried."),
                          ft.with_usage(ft._reply([], "something_new"), 700, 50), {"content": "not a list", "stop_reason": "end_turn"},
                          RuntimeError("unexpected")])
        self.assertError(self.turn(turnId="t1"), 502, "PROVIDER_ERROR")
        self.assertError(self.turn(turnId="t2"), 504, "PROVIDER_TIMEOUT")
        self.assertError(self.turn(turnId="t3"), 502, "BAD_PROVIDER_REPLY")          # a reply that was paid for and could not be used
        self.assertError(self.turn(turnId="t4"), 502, "BAD_PROVIDER_REPLY")
        self.assertError(self.turn(turnId="t5"), 500, "INTERNAL_ERROR")
        book = self.ledger()
        self.assertEqual((book["requests"], book["failed"], book["unknownUsageRequests"]), (5, 5, 4))
        self.assertEqual([e["outcome"] for e in book["entries"]], ["PROVIDER_ERROR", "PROVIDER_TIMEOUT", "BAD_PROVIDER_REPLY", "BAD_PROVIDER_REPLY", "INTERNAL_ERROR"])
        worst = [float(ledger_mod.worst_case(self.cfg, len(provider.encode_request(body)), 1024)) for body in fake.calls]
        self.assertEqual([e["costUsd"] for e in book["entries"]], [worst[0], worst[1], 0.0019, worst[3], worst[4]])
        self.assertTrue(all(w > 0.0102 for w in worst))
        self.assertAlmostEqual(book["costUsd"], worst[0] + worst[1] + 0.0019 + worst[3] + worst[4], places=6)
        self.assertEqual([e["usage"] and (e["usage"]["input_tokens"], e["usage"]["output_tokens"]) for e in book["entries"]],
                         [None, None, (700, 50), None, None])
        h = self.health()
        self.assertEqual((h["budget"]["usedRequests"], h["budget"]["unknownUsageRequests"]), (5, 4))
        errors = [line for line in self.trace_lines() if line["kind"] == "error"]
        self.assertEqual([(e["n"], e["code"], e["status"]) for e in errors],
                         [(1, "PROVIDER_ERROR", 529), (2, "PROVIDER_TIMEOUT", None), (3, "BAD_PROVIDER_REPLY", None),
                          (4, "BAD_PROVIDER_REPLY", None), (5, "INTERNAL_ERROR", None)])

    def test_budget_exhausted_by_the_number_of_requests(self):
        fake = self.live([ft.end_reply() for _ in range(5)], budget_max_requests=2)
        self.assertEqual(self.turn(turnId="a")[0], 200)
        status, r = self.turn(turnId="b", sessionId="other")
        self.assertEqual((status, r["budget"]["remainingRequests"], r["budget"]["exhausted"]), (200, 0, True))
        answer = self.turn(turnId="c", sessionId="third")
        self.assertError(answer, 429, "BUDGET_EXHAUSTED")
        self.assertIn("Nothing was sent", answer[1]["error"]["message"])
        self.assertNotIn("estart", answer[1]["error"]["message"])
        h = self.health()
        self.assertEqual((h["status"], h["budget"]["exhausted"], h["budget"]["usedRequests"]), ("ready", True, 2))
        self.assertIn("budget is used up", h["reason"])
        self.assertEqual(len(fake.calls), 2)
        self.srv.shutdown()                                                      # restarting does not give the budget back
        again = ft.FakeTransport([ft.end_reply()])
        self.start(live_config(budget_max_requests=2), transport=again)
        self.assertError(self.turn(turnId="d"), 429, "BUDGET_EXHAUSTED")
        self.assertEqual(again.calls, [])
        self.assertEqual(self.ledger()["requests"], 2)
        self.assertIn("[ai] POST /api/ai/turn 429 BUDGET_EXHAUSTED\n", self.captured.getvalue())

    def test_budget_exhausted_by_cost_when_the_next_request_could_exceed_it(self):
        # input price 0 makes the worst case of a beds request exactly 1024 output tokens at 10.00 = USD 0.01024, whatever the body
        fake = self.live([ft.with_usage(ft.end_reply(), 300, 500) for _ in range(4)], budget_usd=0.02, price_input_per_mtok=0)
        status, r = self.turn(turnId="a")
        self.assertEqual((status, r["budget"]["usedUsd"], r["budget"]["remainingUsd"], r["budget"]["exhausted"]), (200, 0.005, 0.015, False))
        status, r = self.turn(turnId="b")
        self.assertEqual((status, r["budget"]["usedUsd"], r["budget"]["remainingUsd"]), (200, 0.01, 0.01))
        self.assertTrue(r["budget"]["exhausted"], "USD 0.01 is left, and the cheapest next request could cost USD 0.01024")
        answer = self.turn(turnId="c")
        self.assertError(answer, 429, "BUDGET_EXHAUSTED")                          # USD 0.01 used + 0.01024 possible > 0.02
        self.assertIn("could cost up to USD 0.0102", answer[1]["error"]["message"])
        self.assertEqual((len(fake.calls), self.ledger()["requests"], self.ledger()["costUsd"]), (2, 2, 0.01))
        # the mix step asks for more output, so its worst case is larger: refused earlier than a beds request would be
        self.srv.shutdown()
        other = ft.FakeTransport([ft.end_reply()])
        self.start(live_config(budget_usd=0.05, price_input_per_mtok=0), transport=other, ledger_path=os.path.join(self.usage_dir, "second.json"))
        status, r = self.mix(turnId="m1")                                        # 0 + 0.04096 <= 0.05
        self.assertEqual((status, r["budget"]["usedUsd"]), (200, 0.0))
        book = ledger_mod.Ledger(os.path.join(self.usage_dir, "second.json"))
        n = book.reserve(live_config(budget_usd=0.05, price_input_per_mtok=0), 0, 1024, "beds", 1)         # 0.01024 held, never settled
        self.assertEqual(n, 2)
        self.assertError(self.mix(turnId="m2"), 429, "BUDGET_EXHAUSTED")           # 0.01024 + 0.04096 > 0.05
        self.assertEqual(len(other.calls), 1)

    def test_a_budget_refusal_in_a_later_round_closes_the_turn(self):
        fake = self.live([ft.tool_use_reply([("toolu_1", "getContext", {})]), ft.end_reply()], budget_max_requests=1)
        self.assertEqual(self.turn()[1]["stop"], "tool_use")
        results = [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}]
        self.assertError(self.results("t1", results, step="beds"), 429, "BUDGET_EXHAUSTED")
        self.assertError(self.results("t1", results, step="beds"), 409, "UNKNOWN_TURN")
        self.assertEqual(len(fake.calls), 1)

    def test_a_damaged_ledger_closes_the_gate_and_is_never_replaced(self):
        os.makedirs(self.usage_dir)
        good = ledger_mod.fresh()
        damaged = {
            "not json": "{ this is not a ledger",
            "empty file": "",
            "another format": json.dumps({"format": "something-else", "version": 1}),
            "a list": "[]",
            "count without entries": json.dumps(dict(good, requests=3)),
            "negative count": json.dumps(dict(good, requests=-1)),
            "cost is text": json.dumps(dict(good, costUsd="0")),
            "newer version": json.dumps(dict(good, version=2)),
        }
        for name, text in damaged.items():
            with open(self.ledger_path, "w", encoding="utf-8") as fh:
                fh.write(text)
            fake = ft.FakeTransport([ft.end_reply()])
            self.start(live_config(), transport=fake)
            h = self.health()
            self.assertEqual((h["status"], h["budget"]["exhausted"], h["budget"]["usedRequests"], h["budget"]["remainingRequests"]),
                             ("misconfigured", True, None, 0), name)
            self.assertIn("usage ledger", h["reason"])
            answer = self.turn(turnId="t-" + name.replace(" ", "-"))
            self.assertError(answer, 503, "AI_DISABLED")
            self.assertIn("usage ledger", answer[1]["error"]["message"])
            self.assertIn("Nothing was sent", answer[1]["error"]["message"])
            self.assertEqual(fake.calls, [], name)
            with open(self.ledger_path, encoding="utf-8") as fh:
                self.assertEqual(fh.read(), text, "the damaged file is left exactly as it was")
            self.assertTrue(server_mod.status_line(h).startswith("AI: misconfigured ("))
            self.assertIn("cannot be read", server_mod.budget_line(h))
        self.assertFalse(os.path.exists(os.path.join(self.usage_dir, "archive")))

    def test_a_ledger_that_cannot_be_written_closes_the_gate(self):
        if os.geteuid() == 0:
            self.skipTest("the superuser can write anywhere")
        fake = self.live([ft.end_reply(), ft.end_reply()])
        self.assertEqual(self.turn(turnId="a")[0], 200)
        os.chmod(self.usage_dir, 0o500)
        self.addCleanup(os.chmod, self.usage_dir, 0o700)
        h = self.health()
        self.assertEqual(h["status"], "misconfigured")
        self.assertIn("cannot be written", h["reason"])
        self.assertError(self.turn(turnId="b"), 503, "AI_DISABLED")
        self.assertEqual((len(fake.calls), self.ledger()["requests"]), (1, 1))
        os.chmod(self.usage_dir, 0o700)
        self.assertEqual(self.health()["status"], "ready")
        self.assertEqual(self.turn(turnId="c")[0], 200)
        # a ledger whose folder cannot be created at all
        blocker = os.path.join(self.tmp.name, "a-file")
        with open(blocker, "w", encoding="utf-8") as fh:
            fh.write("x")
        other = ft.FakeTransport([ft.end_reply()])
        self.start(live_config(), transport=other, ledger_path=os.path.join(blocker, "usage", "ledger.json"))
        self.assertEqual(self.health()["status"], "misconfigured")
        self.assertError(self.turn(turnId="d"), 503, "AI_DISABLED")
        self.assertEqual(other.calls, [])

    def test_the_run_limits_stay_and_no_longer_promise_a_reset(self):
        self.live([ft.end_reply() for _ in range(3)], max_requests_total=1)
        self.assertEqual(self.turn(turnId="a")[0], 200)
        answer = self.turn(turnId="b")
        self.assertError(answer, 429, "TOTAL_LIMIT")
        self.assertNotIn("Restart", answer[1]["error"]["message"])
        self.assertIn("not reset by a restart", answer[1]["error"]["message"])
        self.assertEqual(self.ledger()["requests"], 1, "a request refused by a run limit is not counted in the ledger")

    def test_only_the_owners_command_resets(self):
        self.live([ft.with_usage(ft.end_reply(), 100, 10), ft.end_reply()], budget_max_requests=1)
        self.assertEqual(self.turn(turnId="a")[0], 200)
        self.assertError(self.turn(turnId="b"), 429, "BUDGET_EXHAUSTED")
        out = io.StringIO()
        self.assertEqual(budget_cli.main(["status"], config=self.cfg, ledger_path=self.ledger_path, out=out), 0)
        text = out.getvalue()
        for phrase in ("1 of 1 used, 0 left", "USD 0.0003 of 5.00 used", "exhausted         yes", "input 100, output 10", ft.FIXTURE_MODEL + " x1", "model verified    no"):
            self.assertIn(phrase, text)
        self.assertNotIn(FAKE_KEY, text)
        before = self.ledger()
        for argv in (["reset"], ["reset", "--confirm", "reset"], ["reset", "--confirm", "yes"], ["reset", "--confirm", ""], []):
            out = io.StringIO()
            self.assertEqual(budget_cli.main(argv, config=self.cfg, ledger_path=self.ledger_path, out=out), 2)
        self.assertEqual(self.ledger(), before)
        self.assertFalse(os.path.exists(os.path.join(self.usage_dir, "archive")))
        out = io.StringIO()
        self.assertEqual(budget_cli.main(["reset", "--confirm", "RESET"], config=self.cfg, ledger_path=self.ledger_path, out=out), 0)
        archived = os.listdir(os.path.join(self.usage_dir, "archive"))
        self.assertEqual(len(archived), 1)
        self.assertRegex(archived[0], r"^ledger-\d{8}T\d{6}Z\.json$")
        self.assertEqual(self.ledger(os.path.join(self.usage_dir, "archive", archived[0])), before)
        self.assertEqual((self.ledger()["requests"], self.ledger()["costUsd"], self.ledger()["entries"]), (0, 0.0, []))
        self.assertEqual(self.turn(turnId="c")[0], 200)                          # the running server reads the new ledger
        # the way out of a damaged ledger is the same explicit command
        with open(self.ledger_path, "w", encoding="utf-8") as fh:
            fh.write("damaged")
        out = io.StringIO()
        self.assertEqual(budget_cli.main(["status"], config=self.cfg, ledger_path=self.ledger_path, out=out), 1)
        self.assertIn("could not be read", out.getvalue())
        self.assertEqual(budget_cli.main(["reset", "--confirm", "RESET"], config=self.cfg, ledger_path=self.ledger_path, out=io.StringIO()), 0)
        self.assertEqual(len(os.listdir(os.path.join(self.usage_dir, "archive"))), 2)
        self.assertEqual(self.health()["status"], "ready")
        # nothing in the server can reset: the only caller of Ledger.reset is budget.py
        for name in os.listdir(PACKAGE):
            if name.endswith(".py") and name not in ("budget.py", "ledger.py"):
                with open(os.path.join(PACKAGE, name), encoding="utf-8") as fh:
                    self.assertNotIn(".reset(", fh.read(), name)
        self.assertError(self.api("POST", "/api/ai/control", body={"action": "reset"}), 400, "BAD_REQUEST")
        self.assertError(self.api("POST", "/api/ai/budget", body={}), 404, "NOT_FOUND")

    def test_two_writers_over_one_file_do_not_lose_a_request(self):
        cfg = config_mod.Config(budget_max_requests=40)
        books = [ledger_mod.Ledger(self.ledger_path) for _ in range(4)]            # as if several processes shared the ledger
        numbers, refused = [], []

        def work(book):
            for _ in range(15):
                try:
                    n = book.reserve(cfg, 300, 1024, "beds", 1)
                    numbers.append(n)
                    book.settle(n, cfg, "ok", "end", {"input_tokens": 10, "output_tokens": 10}, "fixture-not-a-model")
                except ledger_mod.BudgetExhausted:
                    refused.append(1)

        threads = [threading.Thread(target=work, args=(b,)) for b in books]
        for t in threads:
            t.start()
        for t in threads:
            t.join(30)
        final = self.ledger()
        self.assertEqual((sorted(numbers), len(refused)), (list(range(1, 41)), 20))
        self.assertEqual((final["requests"], final["unknownUsageRequests"], final["failed"], final["costUsd"]), (40, 0, 0, 0.0048))
        self.assertEqual([name for name in os.listdir(self.usage_dir) if ".tmp-" in name], [])


# ============================================================ D: the audit trace and its export
MARKERS = {"text": "USER-TEXT-MARKER", "context": "CONTEXT-MARKER", "argument": "ARGUMENT-VALUE-MARKER", "result": "TOOL-RESULT-MARKER",
           "reply": "REPLY-TEXT-MARKER", "thinking": "THINKING-TEXT-MARKER", "signature": "THINKING-SIGNATURE-MARKER"}


class AuditTrace(LiveCase):
    def run_a_marked_turn(self, **over):
        thinking = {"type": "thinking", "thinking": MARKERS["thinking"], "signature": MARKERS["signature"]}
        first = ft.tool_use_reply([("toolu_1", "readMix", {"mixId": MARKERS["argument"]}), ("toolu_2", "createBed", {"geometry": {}}),
                                   ("toolu_3", "submitMixProposal", {"proposals": [{"name": MARKERS["argument"]}], "note": "n"})], text=MARKERS["reply"])
        first["content"].insert(0, thinking)
        fake = self.live([ft.with_usage(first, 900, 300, cache_write=5000, model="claude-sonnet-5-5-20261001"),
                          ft.with_usage(ft.end_reply(MARKERS["reply"]), 1500, 80, cache_read=5000, model="claude-sonnet-5-5-20261001"),
                          provider.ProviderError("PROVIDER_ERROR", "The provider answered with HTTP 500 (api_error). Nothing was retried.", 500)], **over)
        status, r = self.mix(text=MARKERS["text"] + " " + FAKE_KEY, context=dict(MIX_CONTEXT, note=MARKERS["context"]))
        self.assertEqual((status, [c["name"] for c in r["toolCalls"]]), (200, ["readMix", "submitMixProposal"]))
        status, r = self.results("t1", [{"toolUseId": "toolu_1", "name": "readMix", "ok": True, "content": {"note": MARKERS["result"]}},
                                        {"toolUseId": "toolu_3", "name": "submitMixProposal", "ok": False, "content": MARKERS["result"]}], step="mix")
        self.assertEqual((status, r["stop"]), (200, "end"))
        self.assertError(self.turn(turnId="t2", text=MARKERS["text"]), 502, "PROVIDER_ERROR")
        return fake

    def test_the_trace_holds_names_and_numbers_and_no_content(self):
        fake = self.run_a_marked_turn()
        with open(self.trace_path, encoding="utf-8") as fh:
            raw = fh.read()
        for marker in list(MARKERS.values()) + [FAKE_KEY, FIXTURE_PROMPT_TEXT, provider.SYSTEM_PROMPT[:60], "x-api-key", "sessionId", "turnId"]:
            self.assertNotIn(marker, raw)
        lines = self.trace_lines()
        self.assertEqual([line["kind"] for line in lines], ["request", "reply", "results", "request", "reply", "request", "error"])
        self.assertTrue(all("content" not in line for line in lines))
        turn = hashlib.sha256(b"s1/t1").hexdigest()[:12]
        request, reply, results, request2, reply2, request3, error = lines
        self.assertEqual({k: request[k] for k in request if k != "at"},
                         {"kind": "request", "n": 1, "step": "mix", "turn": turn, "round": 1, "toolsDeclared": 2, "messageCount": 1,
                          "bodyBytes": len(provider.encode_request(fake.calls[0])), "promptVersion": FIXTURE_PROMPT_VERSION})
        self.assertRegex(request["at"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
        self.assertEqual({k: reply[k] for k in reply if k != "at"},
                         {"kind": "reply", "n": 1, "step": "mix", "turn": turn, "round": 1, "stop": "tool_use", "model": "claude-sonnet-5-5-20261001",
                          "usage": {"input_tokens": 900, "output_tokens": 300, "cache_read_input_tokens": 0, "cache_creation_input_tokens": 5000},
                          "costUsd": 0.0173, "textChars": len("[%s] %s" % (ft.LABEL, MARKERS["reply"])),
                          "toolCalls": [{"name": "readMix", "argumentKeys": ["mixId"], "accepted": True, "rejectedCode": None},
                                        {"name": "createBed", "argumentKeys": ["geometry"], "accepted": False, "rejectedCode": "WRONG_STEP"},
                                        {"name": "submitMixProposal", "argumentKeys": ["note", "proposals"], "accepted": True, "rejectedCode": None}]})
        self.assertEqual({k: results[k] for k in results if k != "at"},
                         {"kind": "results", "step": "mix", "turn": turn, "round": 1, "results": [
                             {"name": "readMix", "ok": True, "bytes": len(json.dumps({"note": MARKERS["result"]})), "answeredByServer": False},
                             {"name": "createBed", "ok": False, "bytes": results["results"][1]["bytes"], "answeredByServer": True},
                             {"name": "submitMixProposal", "ok": False, "bytes": len(MARKERS["result"]), "answeredByServer": False}]})
        self.assertEqual((request2["n"], request2["round"], request2["messageCount"], reply2["stop"], reply2["toolCalls"]), (2, 2, 3, "end", []))
        self.assertEqual((request3["step"], request3["promptVersion"], request3["turn"]),
                         ("beds", provider.SYSTEM_PROMPT_VERSION, hashlib.sha256(b"s1/t2").hexdigest()[:12]))
        self.assertEqual({k: error[k] for k in error if k != "at"},
                         {"kind": "error", "n": 3, "step": "beds", "turn": request3["turn"], "round": 1, "code": "PROVIDER_ERROR", "status": 500})
        h = self.health()
        self.assertEqual((h["modelSeen"], h["modelVerified"], h["traceContent"]), ("claude-sonnet-5-5-20261001", True, False))
        self.assertIn("verified by a recorded reply", server_mod.status_line(h))
        self.assertEqual(os.stat(self.trace_path).st_mode & 0o077, 0)
        self.assertKeyNeverShown(self.cfg)

    def test_content_is_recorded_only_with_the_flag_and_never_the_key_or_the_prompt(self):
        self.run_a_marked_turn(trace_content=True)
        with open(self.trace_path, encoding="utf-8") as fh:
            raw = fh.read()
        for marker in (FAKE_KEY, MARKERS["thinking"], MARKERS["signature"], FIXTURE_PROMPT_TEXT, provider.SYSTEM_PROMPT[:60], "x-api-key"):
            self.assertNotIn(marker, raw)
        for name in ("text", "context", "argument", "result", "reply"):
            self.assertIn(MARKERS[name], raw)
        request, reply, results, _request2, reply2, request3, error = self.trace_lines()
        self.assertEqual(request["content"], {"text": MARKERS["text"] + " [removed]", "context": dict(MIX_CONTEXT, note=MARKERS["context"])})
        self.assertEqual(reply["content"][0], {"type": "thinking", "omitted": True})
        self.assertEqual(reply["content"][2], {"type": "tool_use", "id": "toolu_1", "name": "readMix", "input": {"mixId": MARKERS["argument"]}})
        self.assertEqual(results["content"][1], {"toolUseId": "toolu_3", "name": "submitMixProposal", "ok": False, "content": MARKERS["result"]})
        self.assertEqual(reply2["content"], [{"type": "text", "text": "[%s] %s" % (ft.LABEL, MARKERS["reply"])}])
        self.assertEqual(request3["content"]["text"], MARKERS["text"])
        self.assertIn("HTTP 500", error["content"]["message"])
        h = self.health()
        self.assertTrue(h["traceContent"])
        self.assertTrue(any("AI_TRACE_CONTENT is true" in w for w in h["warnings"]))
        # the thinking block itself is still handed back to the provider unchanged in the next round
        self.assertEqual(self.fake.calls[1]["messages"][1]["content"][0],
                         {"type": "thinking", "thinking": MARKERS["thinking"], "signature": MARKERS["signature"]})

    def test_the_export_never_emits_content(self):
        self.run_a_marked_turn(trace_content=True)
        with open(self.trace_path, "a", encoding="utf-8") as fh:                # lines nobody should trust: free text where names belong
            fh.write(json.dumps({"kind": "request", "n": 9, "turn": "0123456789ab", "step": "HOSTILE-STEP-MARKER", "round": 1,
                                 "promptVersion": "<script>HOSTILE</script>", "content": {"text": "HOSTILE-CONTENT-MARKER"},
                                 "extra": "HOSTILE-EXTRA-MARKER"}) + "\n")
            fh.write(json.dumps({"kind": "reply", "n": 9, "stop": "HOSTILE-STOP-MARKER", "model": "a model with spaces HOSTILE", "usage": {"input_tokens": "many"},
                                 "costUsd": "HOSTILE", "toolCalls": [{"name": "HOSTILE NAME MARKER", "argumentKeys": ["HOSTILE KEY MARKER"], "accepted": "yes",
                                                                      "rejectedCode": "hostile code", "content": "HOSTILE"}], "textChars": "HOSTILE"}) + "\n")
            fh.write("this line is not json HOSTILE-LINE-MARKER\n")
            fh.write(json.dumps(["a list"]) + "\n")
        target = os.path.join(self.tmp.name, "summary.json")
        out = io.StringIO()
        self.assertEqual(export_trace.main(["--out", target, "--trace", self.trace_path], out=out), 0)
        with open(target, encoding="utf-8") as fh:
            text = fh.read()
        for marker in list(MARKERS.values()) + [FAKE_KEY, "HOSTILE", "content", FIXTURE_PROMPT_TEXT, "[removed]"]:
            self.assertNotIn(marker, text)
        self.assertNotIn(FAKE_KEY, out.getvalue())
        summary = json.loads(text)
        self.assertEqual((summary["format"], summary["version"], summary["skippedLines"]), ("planting-intelligence/ai-trace-summary", 1, 2))
        self.assertEqual([(t["step"], len(t["rounds"])) for t in summary["turns"]], [("mix", 2), ("beds", 1), (None, 1)])
        mix = summary["turns"][0]
        self.assertEqual(mix["turn"], hashlib.sha256(b"s1/t1").hexdigest()[:12])
        first, second = mix["rounds"]
        self.assertEqual((first["round"], first["n"], first["outcome"], first["stop"], first["model"], first["costUsd"], first["toolsDeclared"]),
                         (1, 1, "ok", "tool_use", "claude-sonnet-5-5-20261001", 0.0173, 2))
        self.assertEqual([(c["name"], c["accepted"], c["rejectedCode"]) for c in first["toolCalls"]],
                         [("readMix", True, None), ("createBed", False, "WRONG_STEP"), ("submitMixProposal", True, None)])
        self.assertEqual([(r["name"], r["ok"]) for r in first["results"]], [("readMix", True), ("createBed", False), ("submitMixProposal", False)])
        self.assertEqual((second["stop"], second["toolCalls"], second["results"], second["usage"]["cache_read_input_tokens"]), ("end", [], None, 5000))
        failed = summary["turns"][1]["rounds"][0]
        self.assertEqual((failed["outcome"], failed["error"], failed["usage"]), ("failed", {"code": "PROVIDER_ERROR", "status": 500}, None))
        hostile = summary["turns"][2]["rounds"][0]
        self.assertEqual((hostile["promptVersion"], hostile["stop"], hostile["model"], hostile["usage"], hostile["costUsd"], hostile["textChars"]),
                         (None, None, None, None, None, None))
        self.assertEqual(hostile["toolCalls"], [{"name": "(invalid)", "argumentKeys": ["(invalid)"], "accepted": False, "rejectedCode": None}])
        totals = summary["totals"]
        self.assertEqual((totals["requests"], totals["failed"], totals["inputTokens"], totals["outputTokens"], totals["cacheReadTokens"], totals["cacheWriteTokens"]),
                         (4, 1, 2400, 380, 5000, 5000))
        self.assertEqual(totals["costUsd"], round(0.0173 + 0.0043, 6))
        self.assertEqual(totals["models"], {"claude-sonnet-5-5-20261001": 2})
        self.assertEqual(totals["toolsUsed"], {"(invalid)": {"called": 1, "accepted": 0, "rejected": 1}, "createBed": {"called": 1, "accepted": 0, "rejected": 1},
                                               "readMix": {"called": 1, "accepted": 1, "rejected": 0},
                                               "submitMixProposal": {"called": 1, "accepted": 1, "rejected": 0}})
        self.assertEqual(totals["unknownUsageRequests"], 2)
        # printed instead of written, and a trace that does not exist
        out = io.StringIO()
        self.assertEqual(export_trace.main(["--trace", os.path.join(self.tmp.name, "no-trace.jsonl")], out=out), 0)
        self.assertEqual((json.loads(out.getvalue())["turns"], json.loads(out.getvalue())["totals"]["requests"]), ([], 0))

    def test_a_trace_that_cannot_be_written_does_not_break_the_turn(self):
        blocker = os.path.join(self.tmp.name, "a-file")
        with open(blocker, "w", encoding="utf-8") as fh:
            fh.write("x")
        fake = ft.FakeTransport([ft.end_reply()])
        self.start(live_config(), transport=fake, trace_path=os.path.join(blocker, "trace.jsonl"))
        self.assertEqual(self.health()["warnings"], [])
        status, r = self.turn()
        self.assertEqual((status, r["stop"]), (200, "end"))
        h = self.health()
        self.assertEqual(h["status"], "ready")
        self.assertTrue(any("audit trace could not be written" in w for w in h["warnings"]))
        self.assertEqual(self.ledger()["requests"], 1)

    def test_a_tool_name_or_key_that_is_free_text_is_not_written(self):
        odd = ft.tool_use_reply([("toolu_1", "a name with spaces " + MARKERS["argument"], {}), ("toolu_2", "queryAt", {MARKERS["argument"] + " key": 1, "x": 1})])
        self.live([ft.max_tokens_reply(), odd])
        self.assertEqual(self.turn(turnId="a")[1]["truncated"], True)
        self.assertEqual(self.turn(turnId="b")[0], 200)
        replies = [line for line in self.trace_lines() if line["kind"] == "reply"]
        self.assertEqual(replies[0]["toolCalls"], [{"name": "queryAt", "argumentKeys": ["x"], "accepted": False, "rejectedCode": "NOT_FORWARDED"}])
        self.assertEqual(replies[1]["toolCalls"], [{"name": "(invalid)", "argumentKeys": [], "accepted": False, "rejectedCode": "NO_TOOL"},
                                                   {"name": "queryAt", "argumentKeys": ["(invalid)", "x"], "accepted": False, "rejectedCode": "BAD_ARGUMENTS"}])
        with open(self.trace_path, encoding="utf-8") as fh:
            self.assertNotIn(MARKERS["argument"], fh.read())


# ============================================================ E: the off switch at run time
class OffSwitch(LiveCase):
    def test_pause_stops_everything_before_the_ledger_and_resume_gives_it_back(self):
        fake = self.live([ft.tool_use_reply([("toolu_1", "getContext", {})]), ft.end_reply()])
        self.assertEqual(self.turn()[1]["stop"], "tool_use")
        before = self.ledger()
        self.assertEqual(self.control("pause"), (200, {"paused": True, "status": "paused"}))
        self.assertEqual(self.control("pause"), (200, {"paused": True, "status": "paused"}))
        h = self.health()
        self.assertEqual((h["status"], h["paused"], h["liveEnabled"]), ("paused", True, True))
        self.assertEqual(server_mod.status_line(h), "AI: paused (live mode is configured; nothing is sent until it is resumed)")
        for answer in (self.turn(turnId="t2"), self.mix(turnId="t3"),
                       self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="beds")):
            self.assertError(answer, 503, "AI_PAUSED")
            self.assertEqual(answer[1]["error"]["message"], "AI is paused on this server. Nothing was sent.")
        self.assertEqual((len(fake.calls), self.ledger()), (1, before))
        self.assertEqual(self.control("resume"), (200, {"paused": False, "status": "ready"}))
        status, r = self.results("t1", [{"toolUseId": "toolu_1", "name": "getContext", "ok": True, "content": {}}], step="beds")
        self.assertEqual((status, r["stop"]), (200, "end"))                    # the open turn was kept while paused
        log = self.captured.getvalue()
        self.assertIn("[ai] POST /api/ai/control 200 -\n", log)
        self.assertIn("[ai] POST /api/ai/turn 503 AI_PAUSED\n", log)

    def test_resume_can_never_turn_live_mode_on(self):
        for cfg in (offline_config(), offline_config({"ANTHROPIC_API_KEY": FAKE_KEY}), offline_config({"AI_LIVE_ENABLED": "true"}),
                    offline_config({"AI_LIVE_ENABLED": "true", "ANTHROPIC_API_KEY": FAKE_KEY, "AI_BUDGET_USD": "lots"})):
            fake = ft.FakeTransport([ft.end_reply()])
            self.start(cfg, transport=fake)
            base = self.health()["status"]
            self.assertIn(base, ("offline", "misconfigured"))
            answer = self.control("resume")
            self.assertError(answer, 409, "RESUME_REFUSED")
            self.assertIn("Only the owner's configuration", answer[1]["error"]["message"])
            self.assertError(self.turn(), 503, "AI_DISABLED")
            self.assertEqual(self.control("pause"), (200, {"paused": True, "status": base}))
            self.assertError(self.control("resume"), 409, "RESUME_REFUSED")
            h = self.health()
            self.assertEqual((h["status"], h["paused"], h["liveEnabled"]), (base, True, cfg.live_enabled))
            self.assertError(self.turn(), 503, "AI_PAUSED")
            self.assertEqual(fake.calls, [])
            self.assertKeyNeverShown(cfg)
        self.assertFalse(os.path.exists(self.usage_dir))

    def test_the_control_endpoint_is_guarded_like_the_turn_endpoint(self):
        self.live([])
        ok = "http://127.0.0.1:%d" % self.port
        self.assertError(self.control("pause", origin=False), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.control("pause", headers={"Origin": "http://evil.example"}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.control("pause", headers={"Host": "evil.example:%d" % self.port}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.control("pause", headers={"Origin": ok, "Sec-Fetch-Site": "cross-site"}), 403, "ORIGIN_NOT_ALLOWED")
        self.assertError(self.api("GET", "/api/ai/control"), 405, "METHOD_NOT_ALLOWED")
        self.assertError(self.api("POST", "/api/ai/control", raw=b'{"action":"pause"}', headers={"Content-Type": "text/plain"}), 415, "UNSUPPORTED_MEDIA_TYPE")
        self.assertError(self.api("POST", "/api/ai/control", raw=b"{not json"), 400, "BAD_JSON")
        self.assertError(self.api("POST", "/api/ai/control", raw=json.dumps({"action": "pause", "pad": "p" * 2000}).encode()), 413, "BODY_TOO_LARGE")
        for body in ({}, {"action": "stop"}, {"action": "pause", "force": True}, {"action": ["pause"]}, {"action": None}, ["pause"], "pause",
                     {"action": "enable"}, {"action": "resume", "liveEnabled": True}, {"paused": False}):
            self.assertError(self.api("POST", "/api/ai/control", body=body), 400, "BAD_REQUEST")
        h = self.health()
        self.assertEqual((h["status"], h["paused"]), ("ready", False), "none of the refused requests changed anything")


# ============================================================ F: the key, the real .env and the real usage folder
class SecretsAndIsolation(LiveCase):
    def test_the_key_never_reaches_ledger_trace_health_logs_or_errors(self):
        echo = "The provider answered with HTTP 401 (authentication_error): invalid x-api-key %s. Nothing was retried." % FAKE_KEY
        self.live([provider.ProviderError("PROVIDER_ERROR", echo, 401), ft.end_reply("the key is " + FAKE_KEY)], trace_content=True)
        answer = self.turn(turnId="a", text="my key is " + FAKE_KEY, context={"note": FAKE_KEY})
        self.assertError(answer, 502, "PROVIDER_ERROR")
        self.assertIn("[removed]", answer[1]["error"]["message"])
        status, r = self.turn(turnId="b", text="again " + FAKE_KEY)
        self.assertEqual((status, r["message"]), (200, "[%s] the key is [removed]" % ft.LABEL))
        self.health()
        self.control("pause")
        self.control("resume")
        out = io.StringIO()
        budget_cli.main(["status"], config=self.cfg, ledger_path=self.ledger_path, out=out)
        export_trace.main(["--trace", self.trace_path], out=out)
        self.assertNotIn(FAKE_KEY, out.getvalue())
        self.assertNotIn(FAKE_KEY, server_mod.status_line(self.health()) + server_mod.budget_line(self.health()))
        produced = sorted(os.listdir(self.usage_dir))
        self.assertEqual(produced, ["ledger.json", "ledger.lock", "trace.jsonl"])
        with open(self.trace_path, encoding="utf-8") as fh:
            self.assertEqual(fh.read().count("[removed]"), 5)                     # turn a: text, context, error text; turn b: text, reply text
        self.assertKeyNeverShown(self.cfg)                                        # every answer to the page, the log, the ledger, the trace
        self.assertNotIn(FAKE_KEY, json.dumps(self.health()))

    def test_an_http_error_that_echoes_the_key_is_cleaned_by_the_adapter(self):
        body = json.dumps({"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key: %s" % FAKE_KEY}}).encode()
        error = urllib.error.HTTPError("http://127.0.0.1/", 401, "Unauthorized", {}, io.BytesIO(body))
        text = provider._describe_http_error(error, live_config())
        self.assertEqual(text, "The provider answered with HTTP 401 (authentication_error): invalid x-api-key: [removed]. Nothing was retried.")

    def test_no_test_can_reach_the_real_env_file_or_the_real_usage_folder(self):
        # the defaults a forgotten argument would fall back to all point into this test's temporary folder
        self.assertTrue(config_mod.ENV_FILE.startswith(self.tmp.name))
        self.assertTrue(ledger_mod.Ledger().path.startswith(self.tmp.name))
        self.assertTrue(trace_mod.Trace().path.startswith(self.tmp.name))
        for name in config_mod.KNOWN_KEYS:
            self.assertNotIn(name, os.environ)
        cfg = config_mod.load()                                                  # no arguments: still nothing real is read
        self.assertEqual((cfg.status()[0], cfg.key_present, cfg.errors), ("offline", False, ()))
        srv = server_mod.make_server(0, root=self.site())                        # no arguments either
        self.addCleanup(srv.server_close)
        self.assertEqual((srv.ai.health()["status"], srv.ai.transport), ("offline", None))
        self.assertTrue(srv.ai.ledger.path.startswith(self.tmp.name))
        # and the guard itself refuses the repository's own .env, by any spelling, before the file is touched
        before = TOTALS["realEnvOpens"]
        for path in (REAL_ENV, os.path.join(REPO, "tools", "..", ".env"), REAL_ENV.encode()):
            with self.assertRaises(BlockedNetwork):
                open(path)
            with self.assertRaises(BlockedNetwork):
                os.open(path, os.O_RDONLY)
        self.assertEqual(TOTALS["realEnvOpens"] - before, 6)
        TOTALS["realEnvOpens"] = before                                          # deliberate, blocked, and not counted
        self.assertEqual(self.guard.attempts, [])

    def test_the_usage_folder_is_ignored_by_git_and_never_served(self):
        root = self.site()
        for rel in (".ai-usage/ledger.json", ".ai-usage/trace.jsonl", ".ai-usage/archive/ledger-20261201T000000Z.json"):
            path = os.path.join(root, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("FIXTURE-USAGE-CONTENT")
        self.start(root=root)
        for url in ("/.ai-usage/ledger.json", "/.ai-usage/trace.jsonl", "/.ai-usage/", "/.ai-usage/archive/ledger-20261201T000000Z.json", "/%2eai-usage/ledger.json"):
            status, data = self.http("GET", url, origin=False)
            self.assertEqual(status, 404, url)
            self.assertNotIn(b"FIXTURE-USAGE-CONTENT", data)
        self.assertEqual(os.path.dirname(ledger_mod.DEFAULT_DIR), REPO)
        self.assertEqual(os.path.basename(ledger_mod.DEFAULT_DIR), ".ai-usage")
        with open(os.path.join(REPO, ".gitignore"), encoding="utf-8") as fh:
            self.assertIn(".ai-usage/", [line.strip() for line in fh])


def tearDownModule():
    check_suite_totals()


if __name__ == "__main__":
    unittest.main(verbosity=2)
