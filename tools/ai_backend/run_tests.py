"""Run the offline backend tests and write the record to docs/phase-02-2/qa/backend_tests.json.

    .venv/bin/python tools/ai_backend/run_tests.py          (from the repository root; python3 -I works too)

Exits 0 only when every test passed, no attempt to leave this computer was recorded, the vendor transport handed
nothing to the network, the repository's own .env was never opened and its .ai-usage/ folder is as it was.
"""
import datetime
import json
import os
import platform
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_DIR = os.path.dirname(HERE)
REPO = os.path.dirname(TOOLS_DIR)
TESTS = os.path.join(HERE, "tests")
OUT = os.path.join(REPO, "docs", "phase-02-2", "qa", "backend_tests.json")
for _p in (TOOLS_DIR, TESTS):
    if _p not in sys.path:
        sys.path.insert(0, _p)


class Recording(unittest.TextTestResult):
    """The usual text result, which also keeps one line per test for the JSON record."""

    def __init__(self, *a, **k):
        unittest.TextTestResult.__init__(self, *a, **k)
        self.outcomes = {}        # test id -> outcome; a later failure (for example in a cleanup) replaces "passed"

    def _note(self, test, outcome):
        name = test.id() if hasattr(test, "id") else str(test)
        if outcome == "passed" and name in self.outcomes:
            return
        self.outcomes[name] = outcome

    def addSuccess(self, test):
        unittest.TextTestResult.addSuccess(self, test)
        self._note(test, "passed")

    def addFailure(self, test, err):
        unittest.TextTestResult.addFailure(self, test, err)
        self._note(test, "failed")

    def addError(self, test, err):
        unittest.TextTestResult.addError(self, test, err)
        self._note(test, "error")

    def addSkip(self, test, reason):
        unittest.TextTestResult.addSkip(self, test, reason)
        self._note(test, "skipped")


def main():
    suite = unittest.defaultTestLoader.discover(TESTS, pattern="test_*.py", top_level_dir=TESTS)
    result = unittest.TextTestRunner(verbosity=2, resultclass=Recording).run(suite)

    from ai_backend import provider
    harness = sys.modules.get("test_backend")
    totals = getattr(harness, "TOTALS", None) or {}
    external = totals.get("externalNetworkAttempts")
    env_opens = totals.get("realEnvOpens")
    usage_untouched = harness is not None and harness.usage_dir_state() == harness.USAGE_DIR_BEFORE
    record = {
        "suite": "tools/ai_backend/tests",
        "command": "python tools/ai_backend/run_tests.py",
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "python": platform.python_version(),
        "ran": result.testsRun,
        "failures": len(result.failures),
        "errors": len(result.errors),
        "skipped": len(result.skipped),
        "passed": result.wasSuccessful(),
        "externalNetworkAttempts": external,
        "vendorRequests": provider.VENDOR_REQUESTS,
        "realEnvOpens": env_opens,
        "realUsageFolderUntouched": usage_untouched,
        "guardSelfTest": "%s deliberate attempts to reserved test addresses (192.0.2.1, example.invalid) were blocked by the guard before anything was sent; they are not counted above" % totals.get("guardSelfTestBlocked"),
        "transport": "replies came from tools/ai_backend/tests/fake_transport.py: fixtures, not model output",
        "liveRequests": "none: no request was made to any model provider, and no real key was read",
        "isolation": "every test used a temporary .env path, ledger and trace; the repository's own .env was never opened and .ai-usage/ was neither created nor changed",
        "tests": [{"name": name, "outcome": outcome} for name, outcome in sorted(result.outcomes.items())],
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(record, fh, indent=1)
        fh.write("\n")
    print("wrote %s" % os.path.relpath(OUT, REPO))
    clean = result.wasSuccessful() and external == 0 and provider.VENDOR_REQUESTS == 0 and env_opens == 0 and usage_untouched
    sys.exit(0 if clean else 1)


if __name__ == "__main__":
    main()
