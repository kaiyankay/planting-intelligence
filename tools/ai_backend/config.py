"""Configuration of the local AI backend.

Values come from the process environment and from `<repo root>/.env` when that file exists (the environment
wins). The secret (ANTHROPIC_API_KEY) is held in memory only: it is never logged, never printed, never part of
`repr()` and never returned by `public()`.

Fail-closed rules
  - Only the literal string `true` (any letter case) turns live mode on. Anything else is off.
  - A key that is present never turns live mode on by itself.
  - A number that is not a plain positive integer inside its allowed range disables live mode and is named in
    the health reason; the default value is used for request validation meanwhile. The same holds for a decimal
    (budget, prices) and for a word that is not one of the listed choices.

Request profiles
  The steps site / conditions / beds use the profile "default" (AI_MAX_ROUNDS, AI_MAX_OUTPUT_TOKENS, AI_MAX_BODY_BYTES,
  AI_REQUEST_TIMEOUT_SECONDS). The step mix has its own profile (AI_MIX_*). Changing one never changes the other.
"""
import math
import os
import re
import stat
from dataclasses import dataclass, field

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ENV_FILE = os.path.join(REPO_ROOT, ".env")

# The candidate model id. It is configuration, not a discovery: nothing here asks the provider which models exist.
DEFAULT_MODEL = "claude-sonnet-5-5"

# key -> (attribute, default, lowest allowed, highest allowed). The upper bounds are sanity ceilings of this
# backend, so that a typing mistake in .env cannot remove a cap; they are not spending authorizations.
NUMBERS = {
    "AI_MAX_ROUNDS": ("max_rounds", 3, 1, 8),
    "AI_MAX_OUTPUT_TOKENS": ("max_output_tokens", 1024, 1, 16000),
    "AI_REQUEST_TIMEOUT_SECONDS": ("request_timeout_seconds", 30, 1, 120),
    "AI_MAX_REQUESTS_PER_SESSION": ("max_requests_per_session", 20, 1, 500),
    "AI_MAX_REQUESTS_TOTAL": ("max_requests_total", 100, 1, 5000),
    "AI_MAX_BODY_BYTES": ("max_body_bytes", 65536, 1024, 1048576),
    "AI_MAX_TEXT_CHARS": ("max_text_chars", 2000, 1, 20000),
    # the profile of the step "mix" (stage 03, Intention & Mix)
    "AI_MIX_MAX_ROUNDS": ("mix_max_rounds", 6, 1, 8),
    "AI_MIX_MAX_OUTPUT_TOKENS": ("mix_max_output_tokens", 4096, 1, 16000),
    "AI_MIX_MAX_BODY_BYTES": ("mix_max_body_bytes", 262144, 1024, 1048576),
    "AI_MIX_REQUEST_TIMEOUT_SECONDS": ("mix_request_timeout_seconds", 120, 1, 300),
    # the persistent budget (ledger.py): provider requests since the ledger was started, whatever the restarts
    "AI_BUDGET_MAX_REQUESTS": ("budget_max_requests", 50, 1, 100000),
}
# key -> (attribute, default, allowed words)
CHOICES = {
    "AI_MIX_EFFORT": ("mix_effort", "medium", ("low", "medium", "high")),
    "AI_MIX_THINKING": ("mix_thinking", "adaptive", ("adaptive", "between_tools")),
}
# key -> (attribute, default, lowest allowed, highest allowed). Plain decimals: 5, 5.00, 0.10
DECIMALS = {
    "AI_BUDGET_USD": ("budget_usd", 5.0, 0.01, 10000.0),
    "AI_PRICE_INPUT_PER_MTOK": ("price_input_per_mtok", 2.0, 0.0, 1000.0),
    "AI_PRICE_OUTPUT_PER_MTOK": ("price_output_per_mtok", 10.0, 0.0, 1000.0),
    "AI_PRICE_CACHE_READ_PER_MTOK": ("price_cache_read_per_mtok", 0.1, 0.0, 1000.0),
    "AI_PRICE_CACHE_WRITE_PER_MTOK": ("price_cache_write_per_mtok", 2.5, 0.0, 1000.0),
}
# key -> attribute. Only the word `true` (any letter case) switches one on.
FLAGS = {"AI_TRACE_CONTENT": "trace_content"}
KNOWN_KEYS = (("AI_LIVE_ENABLED", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL") + tuple(NUMBERS) + tuple(CHOICES)
              + tuple(DECIMALS) + tuple(FLAGS))
SECRET_KEYS = ("ANTHROPIC_API_KEY",)

_MODEL_ID = re.compile(r"^[A-Za-z0-9._:@-]{1,100}$")
_DECIMAL = re.compile(r"^[0-9]{1,6}(\.[0-9]{1,6})?$")


def _number_error(key, low, high):
    return "%s must be a whole number from %d to %d." % (key, low, high)


def _choice_error(key, words):
    return "%s must be one of: %s." % (key, ", ".join(words))


def _decimal_error(key, low, high):
    return "%s must be a plain decimal number from %g to %g (for example 5 or 5.00)." % (key, low, high)


@dataclass(frozen=True)
class Profile:
    """The limits and request options of one step group. Built by Config.profile(step); the page cannot change it."""
    name: str                       # 'default' (site, conditions, beds) | 'mix'
    max_rounds: int
    max_output_tokens: int
    max_body_bytes: int
    max_context_bytes: int
    request_timeout_seconds: int
    effort: object = None           # None: no output_config is sent
    thinking: object = None         # None: the `thinking` field is omitted (the model's adaptive default)
    prompt: str = "default"         # 'default' | 'mix': which system prompt the server uses

    def public(self):
        return {"maxRounds": self.max_rounds, "maxOutputTokens": self.max_output_tokens, "maxBodyBytes": self.max_body_bytes,
                "maxContextBytes": self.max_context_bytes, "requestTimeoutSeconds": self.request_timeout_seconds}


@dataclass(frozen=True)
class Config:
    live_enabled: bool = False
    api_key: str = field(default="", repr=False)   # never shown by repr(), never returned by public()
    model: str = DEFAULT_MODEL
    max_rounds: int = 3
    max_output_tokens: int = 1024
    request_timeout_seconds: int = 30
    max_requests_per_session: int = 20
    max_requests_total: int = 100
    max_body_bytes: int = 65536
    max_text_chars: int = 2000
    mix_max_rounds: int = 6
    mix_max_output_tokens: int = 4096
    mix_max_body_bytes: int = 262144
    mix_request_timeout_seconds: int = 120
    mix_effort: str = "medium"
    mix_thinking: str = "adaptive"
    budget_max_requests: int = 50
    budget_usd: float = 5.0
    price_input_per_mtok: float = 2.0
    price_output_per_mtok: float = 10.0
    price_cache_read_per_mtok: float = 0.1
    price_cache_write_per_mtok: float = 2.5
    trace_content: bool = False     # true: the local trace also keeps the raw content (see trace.py)
    errors: tuple = ()      # sentences; any entry keeps the gate closed
    warnings: tuple = ()    # sentences; shown in health, do not close the gate

    def __post_init__(self):
        # A Config built in code (tests) gets the same checks as one loaded from the environment.
        # An invalid value is named in `errors` (the gate stays closed) and replaced by its default, as load() does,
        # so that request validation and the health report keep working with it.
        found = list(self.errors)
        for key, (attr, default, low, high) in NUMBERS.items():
            value = getattr(self, attr)
            if isinstance(value, bool) or not isinstance(value, int) or not (low <= value <= high):
                found.append(_number_error(key, low, high))
                object.__setattr__(self, attr, default)
        for key, (attr, default, words) in CHOICES.items():
            value = getattr(self, attr)
            if not isinstance(value, str) or value not in words:
                found.append(_choice_error(key, words))
                object.__setattr__(self, attr, default)
        for key, (attr, default, low, high) in DECIMALS.items():
            value = getattr(self, attr)
            if (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value)
                    or not (low <= value <= high)):
                found.append(_decimal_error(key, low, high))
                object.__setattr__(self, attr, default)
            else:
                object.__setattr__(self, attr, float(value))
        problem = model_problem(self.model)
        if problem:
            found.append(problem)
        if not isinstance(self.api_key, str):
            found.append("ANTHROPIC_API_KEY must be text.")
        # keep order, drop repeats
        unique = tuple(dict.fromkeys(found))
        object.__setattr__(self, "errors", unique)
        object.__setattr__(self, "live_enabled", self.live_enabled is True)
        object.__setattr__(self, "trace_content", self.trace_content is True)

    # ------------------------------------------------------------------ the gate
    @property
    def key_present(self):
        return isinstance(self.api_key, str) and bool(self.api_key.strip())

    @property
    def max_context_bytes(self):
        # the context summary is one part of the body; it may use at most three quarters of it
        return self.max_body_bytes * 3 // 4

    @property
    def largest_body_bytes(self):
        # what the HTTP layer reads before it knows the step; the step's own cap is enforced right after parsing
        return max(self.max_body_bytes, self.mix_max_body_bytes)

    def profile(self, step):
        """The request profile of a step: 'mix' has its own, every other step shares 'default'."""
        if step == "mix":
            return Profile(name="mix", max_rounds=self.mix_max_rounds, max_output_tokens=self.mix_max_output_tokens,
                           max_body_bytes=self.mix_max_body_bytes, max_context_bytes=self.mix_max_body_bytes * 3 // 4,
                           request_timeout_seconds=self.mix_request_timeout_seconds, effort=self.mix_effort,
                           thinking=None if self.mix_thinking == "adaptive" else self.mix_thinking, prompt="mix")
        return Profile(name="default", max_rounds=self.max_rounds, max_output_tokens=self.max_output_tokens,
                       max_body_bytes=self.max_body_bytes, max_context_bytes=self.max_context_bytes,
                       request_timeout_seconds=self.request_timeout_seconds, effort=None, thinking=None, prompt="default")

    def prices(self):
        """USD per million tokens, as configured. Used by the ledger to turn usage into cost."""
        return {"input": self.price_input_per_mtok, "output": self.price_output_per_mtok,
                "cacheRead": self.price_cache_read_per_mtok, "cacheWrite": self.price_cache_write_per_mtok}

    def live_ready(self):
        """True only when a request to the provider is allowed at all."""
        return self.live_enabled and self.key_present and not self.errors

    def status(self):
        """('offline' | 'ready' | 'misconfigured', a sentence saying why). Configuration only; nothing is contacted."""
        if not self.live_enabled:
            reason = "AI_LIVE_ENABLED is not true, so nothing is sent to any provider."
            if self.errors:
                reason += " The configuration also has problems: " + " ".join(self.errors)
            return "offline", reason
        if self.errors:
            return "misconfigured", "Live mode was requested but the configuration is not valid: " + " ".join(self.errors)
        if not self.key_present:
            return "misconfigured", "Live mode was requested but ANTHROPIC_API_KEY is empty. Nothing can be sent."
        return "ready", "Live mode is on and a key is configured. The model id is a candidate that has not been verified against the account."

    def caps(self):
        return {
            "maxRounds": self.max_rounds,
            "maxOutputTokens": self.max_output_tokens,
            "requestTimeoutSeconds": self.request_timeout_seconds,
            "maxRequestsPerSession": self.max_requests_per_session,
            "maxRequestsTotal": self.max_requests_total,
            "maxBodyBytes": self.max_body_bytes,
            "maxTextChars": self.max_text_chars,
            "maxContextBytes": self.max_context_bytes,
            # per step group; the flat keys above are the "default" profile and stay for older pages
            "steps": {
                "default": self.profile("beds").public(),
                "mix": dict(self.profile("mix").public(), effort=self.mix_effort, thinking=self.mix_thinking),
            },
        }

    def public(self):
        """What may be shown to the browser. The key is reduced to present / not present: no value, prefix or length."""
        status, reason = self.status()
        return {
            "status": status,
            "liveEnabled": self.live_enabled,
            "keyPresent": self.key_present,
            # an invalid value is not echoed: it could be anything that was pasted on the wrong line
            "model": self.model if model_problem(self.model) is None else None,
            "modelVerified": False,
            "caps": self.caps(),
            "reason": reason,
            "warnings": list(self.warnings),
        }


def model_problem(model):
    """A sentence when the model id cannot be used, else None. This backend is for Claude Sonnet only."""
    if not isinstance(model, str) or not _MODEL_ID.match(model):
        return "ANTHROPIC_MODEL must be a model id (letters, digits, dots and dashes)."
    if not model.startswith("claude-sonnet-"):
        return "ANTHROPIC_MODEL must name a Claude Sonnet model (claude-sonnet-...); this backend does not run other models."
    return None


def parse_env_text(text):
    """KEY=VALUE lines of a .env file -> dict of the known keys. Comments, blank lines and unknown keys are skipped."""
    out = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export "):].lstrip()
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if key not in KNOWN_KEYS:
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]            # quoted value: taken as it is
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()   # unquoted value: a trailing comment is dropped
        out[key] = value
    return out


def load(environ=None, env_file=None):
    """Build the Config. `environ` defaults to the process environment, `env_file` to <repo root>/.env.

    Only the known keys are looked at. A value of a secret key never appears in an error or a warning.
    """
    environ = os.environ if environ is None else environ
    env_file = ENV_FILE if env_file is None else env_file
    errors, warnings, values = [], [], {}

    if os.path.isfile(env_file):
        try:
            with open(env_file, "r", encoding="utf-8") as fh:
                values.update(parse_env_text(fh.read()))
            mode = stat.S_IMODE(os.stat(env_file).st_mode)
            if mode & 0o077:
                warnings.append("The .env file can be read by other users of this computer; restrict it with: chmod 600 .env")
        except (OSError, UnicodeDecodeError):
            errors.append("The .env file exists but could not be read.")
    for key in KNOWN_KEYS:                 # the environment wins over the file
        if key in environ:
            values[key] = str(environ[key])

    flag = values.get("AI_LIVE_ENABLED", "false").strip().lower() == "true"
    numbers = {}
    for key, (attr, default, low, high) in NUMBERS.items():
        raw = values.get(key, "").strip()
        if raw == "":
            numbers[attr] = default
        elif re.match(r"^[0-9]{1,9}$", raw) and low <= int(raw) <= high:
            numbers[attr] = int(raw)
        else:
            numbers[attr] = default        # the default keeps request validation working; the error closes the gate
            errors.append(_number_error(key, low, high))
    for key, (attr, default, words) in CHOICES.items():
        raw = values.get(key, "").strip().lower()
        if raw == "":
            numbers[attr] = default
        elif raw in words:
            numbers[attr] = raw
        else:
            numbers[attr] = default
            errors.append(_choice_error(key, words))
    for key, (attr, default, low, high) in DECIMALS.items():
        raw = values.get(key, "").strip()
        if raw == "":
            numbers[attr] = default
        elif _DECIMAL.match(raw) and low <= float(raw) <= high:
            numbers[attr] = float(raw)
        else:
            numbers[attr] = default
            errors.append(_decimal_error(key, low, high))
    for key, attr in FLAGS.items():
        numbers[attr] = values.get(key, "false").strip().lower() == "true"

    model = values.get("ANTHROPIC_MODEL", "").strip() or DEFAULT_MODEL
    return Config(live_enabled=flag, api_key=values.get("ANTHROPIC_API_KEY", "").strip(), model=model,
                  errors=tuple(errors), warnings=tuple(warnings), **numbers)
