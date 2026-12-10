"""The local audit trace: which requests were made and which tools a model really called. No secrets.

File: <repo root>/.ai-usage/trace.jsonl (a dot-directory: ignored by git and never served). One JSON object per line:

    {"kind":"request","n","at","step","turn","round","toolsDeclared","messageCount","bodyBytes","promptVersion"}
    {"kind":"reply","n","at","step","turn","round","stop","model","usage","costUsd","toolCalls":[{"name","argumentKeys","accepted","rejectedCode"}],"textChars"}
    {"kind":"results","at","step","turn","round","results":[{"name","ok","bytes"}]}
    {"kind":"error","n","at","step","turn","round","code","status"}

`n` is the request number of the ledger. `turn` is the first 12 hex digits of sha256(sessionId + "/" + turnId): turns
can be grouped without storing the ids. A results line carries the round whose tool calls it answers.

By default a line holds numbers, codes and tool names only: no user text, no context, no argument values, no tool
result content. Only with AI_TRACE_CONTENT=true does a line also carry the raw material under "content", for local
review. Never written, with or without that flag: the key, any header, the system prompt text.

A trace that cannot be written never breaks a turn; the failure is kept as a warning for /api/ai/health.
"""
import datetime
import hashlib
import json
import os
import re
import threading

from ai_backend import ledger as ledger_mod

DEFAULT_PATH = os.path.join(ledger_mod.DEFAULT_DIR, "trace.jsonl")
WRITE_WARNING = "The audit trace could not be written; the turn itself was not affected."
_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")


def turn_hash(session_id, turn_id):
    return hashlib.sha256(("%s/%s" % (session_id, turn_id)).encode("utf-8")).hexdigest()[:12]


def safe_name(value):
    """A tool name or an argument key as it may be written without the content flag: a plain identifier, else a marker."""
    return value if isinstance(value, str) and _NAME.match(value) else "(invalid)"


def reply_content(blocks):
    """The content blocks of a reply for the raw record: thinking blocks are kept as a marker, without their text."""
    out = []
    for b in blocks if isinstance(blocks, list) else []:
        if isinstance(b, dict) and b.get("type") in ("thinking", "redacted_thinking"):
            out.append({"type": b["type"], "omitted": True})
        else:
            out.append(b)
    return out


class Trace:
    def __init__(self, path=None, content=False, secret=""):
        self.path = DEFAULT_PATH if path is None else path
        self.content = content is True
        self._secret = secret.strip() if isinstance(secret, str) else ""
        self._lock = threading.Lock()
        self.warning = None

    def write(self, line, content=None):
        """Append one line. Returns True when it was written. Never raises."""
        try:
            record = dict(line)
            record.pop("content", None)                 # only the argument below can put content on a line
            record.setdefault("at", datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
            if self.content and content is not None:
                record["content"] = content
            text = json.dumps(record, ensure_ascii=False, separators=(",", ":"))
            if self._secret and self._secret in text:   # defence in depth: a key typed or echoed somewhere is removed
                text = text.replace(self._secret, "[removed]")
            with self._lock:
                os.makedirs(os.path.dirname(self.path), mode=0o700, exist_ok=True)
                fd = os.open(self.path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
                with os.fdopen(fd, "a", encoding="utf-8") as fh:
                    fh.write(text + "\n")
            self.warning = None
            return True
        except Exception:  # noqa: BLE001  (the trace is an aid; a turn must not fail because of it)
            self.warning = WRITE_WARNING
            return False
