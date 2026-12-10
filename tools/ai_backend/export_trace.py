"""Turn the local audit trace into a summary that can be published: what was called, never what was said.

    python3 -I tools/ai_backend/export_trace.py                 # prints the summary (JSON)
    python3 -I tools/ai_backend/export_trace.py --out FILE      # writes it to FILE

Reads <repo root>/.ai-usage/trace.jsonl (see trace.py). Per turn (named by its hash) the ordered rounds: tools the
model called, accepted or rejected, the results the page sent back (ok, size), stop reason, usage and cost; plus
totals. Every value is copied field by field and checked: a tool name is an identifier, a stop reason is one of the
known ones, a number is a number. The output never has a "content" field, whatever the trace holds, also when the
trace was recorded with AI_TRACE_CONTENT=true.

Nothing here contacts a provider.
"""
import argparse
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS_DIR = os.path.dirname(HERE)
if TOOLS_DIR not in sys.path:          # `python3 -I` does not put the script folder on the path
    sys.path.insert(0, TOOLS_DIR)

from ai_backend import trace as trace_mod  # noqa: E402

FORMAT = "planting-intelligence/ai-trace-summary"
STEPS = ("site", "conditions", "beds", "mix")
STOPS = ("tool_use", "end", "refusal", "max_tokens")
USAGE_KEYS = ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")
_TURN = re.compile(r"^[0-9a-f]{12}$")
_CODE = re.compile(r"^[A-Z_]{1,40}$")
_MODEL = re.compile(r"^[A-Za-z0-9._:@-]{1,100}$")
_VERSION = re.compile(r"^[A-Za-z0-9 ._()+:-]{1,80}$")
_STAMP = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$")


def _int(v):
    return v if isinstance(v, int) and not isinstance(v, bool) and v >= 0 else None


def _num(v):
    return round(float(v), 6) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and 0 <= v < 1e9 else None


def _match(v, pattern):
    return v if isinstance(v, str) and pattern.match(v) else None


def _one_of(v, allowed):
    return v if isinstance(v, str) and v in allowed else None


def _usage(v):
    if not isinstance(v, dict):
        return None
    out = {k: v[k] for k in USAGE_KEYS if _int(v.get(k)) is not None}
    return out or None


def _calls(v):
    out = []
    for c in v if isinstance(v, list) else []:
        if not isinstance(c, dict):
            continue
        keys = c.get("argumentKeys")
        out.append({"name": trace_mod.safe_name(c.get("name")),
                    "argumentKeys": sorted(trace_mod.safe_name(k) for k in keys) if isinstance(keys, list) else [],
                    "accepted": c.get("accepted") is True, "rejectedCode": _match(c.get("rejectedCode"), _CODE)})
    return out


def _results(v):
    out = []
    for r in v if isinstance(v, list) else []:
        if isinstance(r, dict):
            out.append({"name": trace_mod.safe_name(r.get("name")), "ok": r.get("ok") is True, "bytes": _int(r.get("bytes")),
                        "answeredByServer": r.get("answeredByServer") is True})
    return out


def read_lines(path):
    """The trace as a list of objects, in file order. Lines that are not JSON objects are counted, not kept."""
    lines, skipped = [], 0
    if not os.path.exists(path):
        return lines, skipped
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for raw in fh:
            raw = raw.strip()
            if not raw:
                continue
            try:
                obj = json.loads(raw)
            except (ValueError, RecursionError):
                skipped += 1
                continue
            if isinstance(obj, dict):
                lines.append(obj)
            else:
                skipped += 1
    return lines, skipped


def summarize(lines, skipped=0):
    turns, order = {}, []
    totals = {"requests": 0, "failed": 0, "inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0, "cacheWriteTokens": 0,
              "costUsd": 0.0, "unknownUsageRequests": 0, "models": {}, "toolsUsed": {}}
    open_rounds = {}                    # request number -> its round, until the reply or the error arrives

    def turn_of(line):
        ref = _match(line.get("turn"), _TURN)
        if ref is None:
            return None
        if ref not in turns:
            turns[ref] = {"turn": ref, "step": _one_of(line.get("step"), STEPS), "rounds": []}
            order.append(ref)
        return turns[ref]

    for line in lines:
        kind = line.get("kind")
        if kind == "request":
            turn = turn_of(line)
            if turn is None:
                continue
            entry = {"round": _int(line.get("round")), "n": _int(line.get("n")), "at": _match(line.get("at"), _STAMP),
                     "toolsDeclared": _int(line.get("toolsDeclared")), "messageCount": _int(line.get("messageCount")),
                     "bodyBytes": _int(line.get("bodyBytes")), "promptVersion": _match(line.get("promptVersion"), _VERSION),
                     "outcome": "pending", "stop": None, "model": None, "usage": None, "costUsd": None, "toolCalls": [],
                     "textChars": None, "discarded": False, "error": None, "results": None}
            turn["rounds"].append(entry)
            totals["requests"] += 1
            if entry["n"] is not None:
                open_rounds[entry["n"]] = entry
        elif kind in ("reply", "error"):
            entry = open_rounds.pop(_int(line.get("n")), None)
            if entry is None:
                continue
            entry["model"], entry["usage"], entry["costUsd"] = _match(line.get("model"), _MODEL), _usage(line.get("usage")), _num(line.get("costUsd"))
            if kind == "reply":
                entry["outcome"], entry["stop"] = "ok", _one_of(line.get("stop"), STOPS)
                entry["toolCalls"], entry["textChars"] = _calls(line.get("toolCalls")), _int(line.get("textChars"))
                entry["discarded"] = line.get("discarded") is True
                for call in entry["toolCalls"]:
                    used = totals["toolsUsed"].setdefault(call["name"], {"called": 0, "accepted": 0, "rejected": 0})
                    used["called"] += 1
                    used["accepted" if call["accepted"] else "rejected"] += 1
            else:
                entry["outcome"] = "failed"
                entry["error"] = {"code": _match(line.get("code"), _CODE), "status": _int(line.get("status"))}
                totals["failed"] += 1
            usage = entry["usage"]
            if usage is None:
                totals["unknownUsageRequests"] += 1
            else:
                totals["inputTokens"] += usage.get("input_tokens", 0)
                totals["outputTokens"] += usage.get("output_tokens", 0)
                totals["cacheReadTokens"] += usage.get("cache_read_input_tokens", 0)
                totals["cacheWriteTokens"] += usage.get("cache_creation_input_tokens", 0)
            if entry["costUsd"] is not None:
                totals["costUsd"] = round(totals["costUsd"] + entry["costUsd"], 6)
            if entry["model"] is not None:
                totals["models"][entry["model"]] = totals["models"].get(entry["model"], 0) + 1
        elif kind == "results":
            ref = _match(line.get("turn"), _TURN)
            turn = turns.get(ref) if ref is not None else None
            answered = _int(line.get("round"))
            if turn is None:
                continue
            for entry in reversed(turn["rounds"]):       # the round whose tool calls these results answer
                if entry["round"] == answered:
                    entry["results"] = _results(line.get("results"))
                    break
    for ref in order:                                    # requests with no recorded end
        totals["unknownUsageRequests"] += sum(1 for entry in turns[ref]["rounds"] if entry["outcome"] == "pending")
    totals["toolsUsed"] = {name: totals["toolsUsed"][name] for name in sorted(totals["toolsUsed"])}
    summary = {
        "format": FORMAT, "version": 1,
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "note": "Summary of the local audit trace: tool names, codes, counts and costs only. No user text, no context, "
                "no argument values, no tool results, no reply text. Turn ids are hashes.",
        "skippedLines": skipped, "turns": [turns[ref] for ref in order], "totals": totals,
    }
    assert not _has_content(summary), "a content field reached the summary"
    return summary


def _has_content(value):
    if isinstance(value, dict):
        return "content" in value or any(_has_content(v) for v in value.values())
    if isinstance(value, list):
        return any(_has_content(v) for v in value)
    return False


def main(argv=None, trace_path=None, out=None):
    out = sys.stdout if out is None else out
    ap = argparse.ArgumentParser(description="Sanitized summary of the local AI audit trace (no content, no network).")
    ap.add_argument("--out", help="write the summary to this file instead of printing it")
    ap.add_argument("--trace", help="the trace file to read (default: <repo root>/.ai-usage/trace.jsonl)")
    args = ap.parse_args(argv)
    path = args.trace or (trace_mod.DEFAULT_PATH if trace_path is None else trace_path)
    lines, skipped = read_lines(path)
    text = json.dumps(summarize(lines, skipped), indent=1) + "\n"
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        out.write("wrote %s (%d trace lines read)\n" % (args.out, len(lines)))
    else:
        out.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
