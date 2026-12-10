"""The server-side tool allowlist.

The browser never sends tool definitions and the model never gets a tool that is not listed here for the step
the user is in. The definitions are read from tool_schemas.json (generated from src/design/assistant.js):

    { "version": "...", "generatedFrom": "src/design/assistant.js",
      "steps": { "site": [names], "conditions": [names], "beds": [names], "mix": [names] },
      "tools": [ { "name", "description", "input_schema", "writes": bool, "step": "*" | "conditions" | "beds" | "mix" } ] }

Step rules (checked when the file is loaded; a file that disagrees with them is refused):
    site        only tools that read (writes: false) and belong to every step (step "*")
    conditions  step "*" tools + conditions tools
    beds        step "*" tools + beds tools
    mix         mix tools ONLY (Phase 03.2). "Intention & Mix" changes nothing spatial, so no tool of the spatial steps is
                declared there, not even the reading ones: its own readMixContext gives the scope summary. A mix tool that
                "writes" hands in a proposal or a preview; the page applies nothing without the user.

Tool input is untrusted, whoever produced it. check_call() looks at the top level of the arguments only; the
browser's own engine still validates every proposal in full before anything can be applied.
"""
import json
import os
import re

SCHEMA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tool_schemas.json")
STEPS = ("site", "conditions", "beds", "mix")
TOOL_STEPS = ("*", "conditions", "beds", "mix")
_NAME = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class ToolSchemaError(Exception):
    """tool_schemas.json is missing, malformed or breaks the step rules. The backend stays closed."""


class ToolRejected(Exception):
    """One tool call is not acceptable. `code` is stable: NO_TOOL, WRONG_STEP, BAD_STEP or BAD_ARGUMENTS."""

    def __init__(self, code, message):
        Exception.__init__(self, message)
        self.code = code
        self.message = message


def _allowed_in(step, tool):
    if step == "site":
        return tool["step"] == "*" and tool["writes"] is False
    if step == "mix":
        return tool["step"] == "mix"
    return tool["step"] == "*" or tool["step"] == step


class ToolRegistry:
    def __init__(self, data):
        if not isinstance(data, dict) or not isinstance(data.get("tools"), list) or not isinstance(data.get("steps"), dict):
            raise ToolSchemaError("The tool schema file must be an object with 'steps' and 'tools'.")
        self.version = str(data.get("version", ""))
        self.tools = {}
        for t in data["tools"]:
            if not isinstance(t, dict):
                raise ToolSchemaError("Every tool must be an object.")
            name = t.get("name")
            if not isinstance(name, str) or not _NAME.match(name):
                raise ToolSchemaError("A tool has no usable name.")
            if name in self.tools:
                raise ToolSchemaError("The tool %s is defined twice." % name)
            if t.get("step") not in TOOL_STEPS:
                raise ToolSchemaError("The tool %s names an unknown step." % name)
            if not isinstance(t.get("writes"), bool):
                raise ToolSchemaError("The tool %s does not say whether it writes." % name)
            schema = t.get("input_schema")
            if not isinstance(schema, dict) or schema.get("type") != "object" or not isinstance(schema.get("properties", {}), dict):
                raise ToolSchemaError("The tool %s has no object input schema." % name)
            if not isinstance(t.get("description"), str) or not t["description"].strip():
                raise ToolSchemaError("The tool %s has no description." % name)
            self.tools[name] = {"name": name, "description": t["description"], "input_schema": schema,
                                "writes": t["writes"], "step": t["step"]}
        # the lists written in the file must be exactly what the rules give
        for step in STEPS:
            expected = [n for n, t in self.tools.items() if _allowed_in(step, t)]
            listed = data["steps"].get(step)
            if not isinstance(listed, list) or sorted(listed) != sorted(expected):
                raise ToolSchemaError("The tools listed for the %s step do not match the step rules." % step)
        extra = [s for s in data["steps"] if s not in STEPS]
        if extra:
            raise ToolSchemaError("The tool schema file lists an unknown step.")

    def names_for(self, step):
        if step not in STEPS:
            raise ToolRejected("BAD_STEP", "The step must be site, conditions, beds or mix.")
        return [n for n, t in self.tools.items() if _allowed_in(step, t)]

    def tools_for(self, step):
        """What would be declared to the model in this step: name, description and input_schema only."""
        return [{"name": n, "description": self.tools[n]["description"], "input_schema": self.tools[n]["input_schema"]}
                for n in self.names_for(step)]

    def writes(self, name):
        return bool(self.tools[name]["writes"])

    def check_call(self, step, name, arguments):
        """Return the tool definition when the call is acceptable in this step, else raise ToolRejected."""
        if step not in STEPS:
            raise ToolRejected("BAD_STEP", "The step must be site, conditions, beds or mix.")
        if not isinstance(name, str) or name not in self.tools:
            raise ToolRejected("NO_TOOL", "There is no tool with that name.")
        tool = self.tools[name]
        if not _allowed_in(step, tool):
            if step == "site" and tool["step"] == "*":
                raise ToolRejected("WRONG_STEP", "%s changes the design and the site step is read-only." % name)
            if step == "mix":
                raise ToolRejected("WRONG_STEP", "%s is a tool of the spatial steps; Intention & Mix changes nothing spatial." % name)
            raise ToolRejected("WRONG_STEP", "%s belongs to the %s step; the user is in %s." % (name, tool["step"], step))
        if not isinstance(arguments, dict):
            raise ToolRejected("BAD_ARGUMENTS", "The arguments of %s must be an object." % name)
        schema = tool["input_schema"]
        props = schema.get("properties", {})
        for key in arguments:
            if key not in props:
                raise ToolRejected("BAD_ARGUMENTS", "%s has no argument with that name." % name)
        for key in schema.get("required", []):
            if arguments.get(key) is None:
                raise ToolRejected("BAD_ARGUMENTS", "%s needs %s." % (name, key))
        for key, value in arguments.items():
            problem = _value_problem(props[key], value)
            if problem:
                raise ToolRejected("BAD_ARGUMENTS", "%s: %s %s." % (name, key, problem))
        return tool


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


_TYPE_CHECKS = {
    "string": lambda v: isinstance(v, str),
    "number": _is_number,
    "integer": lambda v: (isinstance(v, int) and not isinstance(v, bool)) or (isinstance(v, float) and v.is_integer()),
    "boolean": lambda v: isinstance(v, bool),
    "array": lambda v: isinstance(v, list),
    "object": lambda v: isinstance(v, dict),
    "null": lambda v: v is None,
}


def _value_problem(prop, value):
    """Basic JSON-schema checks for one top-level argument: type, enum, minimum, maximum. A phrase or None."""
    if not isinstance(prop, dict):
        return None
    wanted = prop.get("type")
    if wanted is not None:
        kinds = wanted if isinstance(wanted, list) else [wanted]
        if not any(k in _TYPE_CHECKS and _TYPE_CHECKS[k](value) for k in kinds):
            return "must be of type %s" % " or ".join(str(k) for k in kinds)
    if isinstance(prop.get("enum"), list) and value not in prop["enum"]:
        return "must be one of the listed values"
    if _is_number(value):
        if _is_number(prop.get("minimum")) and value < prop["minimum"]:
            return "is below the allowed minimum"
        if _is_number(prop.get("maximum")) and value > prop["maximum"]:
            return "is above the allowed maximum"
    return None


def load(path=None):
    """Read a tool schema file (default: tool_schemas.json next to this module) into a ToolRegistry."""
    path = SCHEMA_FILE if path is None else path
    try:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        raise ToolSchemaError("The tool schema file could not be read.")
    return ToolRegistry(data)


_default = None


def default_registry():
    global _default
    if _default is None:
        _default = load()
    return _default


def tools_for(step, registry=None):
    return (registry or default_registry()).tools_for(step)


def check_call(step, name, arguments, registry=None):
    return (registry or default_registry()).check_call(step, name, arguments)
