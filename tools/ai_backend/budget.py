"""The owner's view of the persistent AI budget, and the only way to start a new one.

    python3 -I tools/ai_backend/budget.py status
    python3 -I tools/ai_backend/budget.py reset --confirm RESET

status  prints the budget summary of <repo root>/.ai-usage/ledger.json: requests, tokens, cost, limits. No secret
        is read into the output: the key is never printed, only whether live mode is configured.
reset   moves the current ledger to .ai-usage/archive/ledger-<UTC timestamp>.json and starts a new, empty one. It
        needs the literal word RESET. This is the owner's explicit act; nothing else resets the count: not a restart
        of the server, not the server itself, not the page. A damaged ledger is archived as it is, which reopens a
        gate that the damage closed.

Nothing here contacts a provider.
"""
import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_DIR = os.path.dirname(HERE)
if TOOLS_DIR not in sys.path:          # `python3 -I` does not put the script folder on the path
    sys.path.insert(0, TOOLS_DIR)

from ai_backend import config as config_mod  # noqa: E402
from ai_backend import ledger as ledger_mod  # noqa: E402


def status_text(cfg, ledger):
    """The lines of `status`. Raises LedgerError when the ledger cannot be read."""
    state = ledger.read()
    b = ledger.summary(cfg, state)
    seen, verified = ledger_mod.Ledger.models_seen(state, cfg.model if config_mod.model_problem(cfg.model) is None else None)
    exists = os.path.lexists(ledger.path)
    lines = [
        "ledger            %s%s" % (ledger.path, "" if exists else "  (not created yet: no request has been made)"),
        "since             %s" % (b["since"] if exists else "-"),
        "requests          %d of %d used, %d left" % (b["usedRequests"], b["maxRequests"], b["remainingRequests"]),
        "cost              USD %.4f of %.2f used, %.4f left" % (b["usedUsd"], b["maxUsd"], b["remainingUsd"]),
        "failed requests   %d" % state["failed"],
        "unknown usage     %d request(s) charged at their worst case" % b["unknownUsageRequests"],
        "tokens            input %d, output %d, cache read %d, cache write %d" % (
            state["inputTokens"], state["outputTokens"], state["cacheReadTokens"], state["cacheWriteTokens"]),
        "prices per MTok   input %(input)g, output %(output)g, cache read %(cacheRead)g, cache write %(cacheWrite)g (USD, configured)" % b["pricesPerMTok"],
        "models seen       %s" % (", ".join("%s x%d" % (m, c) for m, c in sorted(state["models"].items())) or "-"),
        "model verified    %s (configured: %s, most recent reply: %s)" % ("yes" if verified else "no", cfg.model, seen or "-"),
        "exhausted         %s" % ("yes: " + b["reason"] if b["exhausted"] else "no"),
        "live mode         %s" % cfg.status()[0],
    ]
    return "\n".join(lines)


def main(argv=None, config=None, ledger_path=None, out=None):
    out = sys.stdout if out is None else out
    ap = argparse.ArgumentParser(description="Status and owner's reset of the persistent AI budget (local file, no network).")
    sub = ap.add_subparsers(dest="command")
    sub.add_parser("status", help="print the budget summary")
    reset = sub.add_parser("reset", help="archive the ledger and start a new one")
    reset.add_argument("--confirm", default="", help="must be the word RESET")
    args = ap.parse_args(argv)
    if args.command is None:
        ap.print_usage(out)
        return 2

    ledger = ledger_mod.Ledger(ledger_path)
    if args.command == "status":
        cfg = config_mod.load() if config is None else config
        try:
            out.write(status_text(cfg, ledger) + "\n")
        except ledger_mod.LedgerError as e:
            out.write("%s\nWhile it is like this the server sends nothing. To archive it and start a new ledger: budget.py reset --confirm RESET\n" % e.message)
            return 1
        return 0

    if args.confirm != "RESET":
        out.write("Nothing was reset. To archive the ledger and start a new budget, run: budget.py reset --confirm RESET\n")
        return 2
    try:
        archived = ledger.reset()
    except ledger_mod.LedgerError as e:
        out.write(e.message + "\n")
        return 1
    out.write("archived  %s\n" % (archived or "(there was no ledger)"))
    out.write("started   %s (0 requests, USD 0)\n" % ledger.path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
