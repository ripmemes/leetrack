"""Function signatures of problems: checking them and writing starter code.

A signature looks like
{"name": "binary_search", "params": [{"name": "items", "type": "list[int]"}], "returns": "int"}.
Types use Python notation: int, float, str, bool, list[T], dict[str, T] and T | None.
Names are snake_case and become camelCase in JavaScript and TypeScript.
"""
import keyword
import math
import re
from typing import Any

MAX_NAME = 50
MAX_TYPE = 100
MAX_PARAMS = 10
MAX_SAFE_INT = 2**53 - 1  # larger whole numbers lose precision in JavaScript

NAME = re.compile(r"[a-z][a-z0-9]*(_[a-z0-9]+)*")
JS_RESERVED = set(
    "arguments await break case catch class const continue debugger default delete do else enum "
    "eval export extends false finally for function if implements import in instanceof interface "
    "let new null package private protected public return static super switch this throw true try "
    "typeof var void while with yield".split()
)
# type: (TypeScript type, Python default, JavaScript default)
BASE_TYPES = {
    "int": ("number", "0", "0"),
    "float": ("number", "0.0", "0"),
    "str": ("string", '""', "''"),
    "bool": ("boolean", "False", "false"),
}


def _parse(text: str) -> tuple[str, Any]:
    """Turns a type into (kind, inner type); base types have no inner type."""
    text = text.strip()
    if text in BASE_TYPES:
        return text, None
    if text.endswith("None") and text[:-4].rstrip().endswith("|"):
        inner = _parse(text[:-4].rstrip()[:-1])
        if inner[0] != "optional":
            return "optional", inner
    elif text.startswith("list[") and text.endswith("]"):
        return "list", _parse(text[5:-1])
    elif text.startswith("dict[") and text.endswith("]"):
        key, _, value = text[5:-1].partition(",")
        if key.strip() == "str":
            return "dict", _parse(value)
    raise ValueError(
        "Types must be built from int, float, str, bool, list[T], dict[str, T] and T | None"
    )


def _python(parsed: tuple[str, Any]) -> str:
    kind, inner = parsed
    if kind == "list":
        return f"list[{_python(inner)}]"
    if kind == "dict":
        return f"dict[str, {_python(inner)}]"
    if kind == "optional":
        return f"{_python(inner)} | None"
    return kind


def _typescript(parsed: tuple[str, Any]) -> str:
    kind, inner = parsed
    if kind == "list":
        item = _typescript(inner)
        return f"({item})[]" if inner[0] == "optional" else f"{item}[]"
    if kind == "dict":
        return f"Record<string, {_typescript(inner)}>"
    if kind == "optional":
        return f"{_typescript(inner)} | null"
    return BASE_TYPES[kind][0]


def _matches(value: Any, parsed: tuple[str, Any]) -> bool:
    kind, inner = parsed
    if kind == "optional":
        return value is None or _matches(value, inner)
    if kind == "list":
        return isinstance(value, list) and all(_matches(item, inner) for item in value)
    if kind == "dict":
        return isinstance(value, dict) and all(_matches(item, inner) for item in value.values())
    if kind == "str":
        return isinstance(value, str)
    if kind == "bool":
        return isinstance(value, bool)
    if isinstance(value, int) and not isinstance(value, bool):
        return abs(value) <= MAX_SAFE_INT
    return kind == "float" and isinstance(value, float) and math.isfinite(value)


def camel_case(name: str) -> str:
    first, *rest = name.split("_")
    return first + "".join(part.capitalize() for part in rest)


def _check_name(name: Any) -> str:
    if (
        not isinstance(name, str)
        or len(name) > MAX_NAME
        or not NAME.fullmatch(name)
        or keyword.iskeyword(name)
        or camel_case(name) in JS_RESERVED
    ):
        raise ValueError(
            "Function and parameter names must be snake_case, not reserved words, "
            f"and at most {MAX_NAME} characters long"
        )
    return name


def _check_type(text: Any) -> str:
    if not isinstance(text, str) or len(text) > MAX_TYPE:
        raise ValueError(f"Types must be text of at most {MAX_TYPE} characters")
    return _python(_parse(text))


def check_signature(data: Any) -> dict[str, Any]:
    """Returns the signature in its normal form, or raises ValueError."""
    if not isinstance(data, dict) or not isinstance(data.get("params"), list):
        raise ValueError("signature must have a name, params and returns")
    params = data["params"]
    if len(params) > MAX_PARAMS or not all(isinstance(param, dict) for param in params):
        raise ValueError(f"params must be a list of at most {MAX_PARAMS} names with types")
    result = {
        "name": _check_name(data.get("name")),
        "params": [
            {"name": _check_name(param.get("name")), "type": _check_type(param.get("type"))}
            for param in params
        ],
        "returns": _check_type(data.get("returns")),
    }
    if len({camel_case(param["name"]) for param in params}) < len(params):
        raise ValueError("Parameter names must differ")
    return result


def check_tests(data: Any, signature: dict[str, Any], max_tests: int) -> list[dict[str, Any]]:
    """Returns the tests if their values fit the checked signature, or raises ValueError."""
    if not isinstance(data, list) or not 1 <= len(data) <= max_tests:
        raise ValueError(f"tests must be a list of 1 to {max_tests} tests")
    types = [_parse(param["type"]) for param in signature["params"]]
    returns = _parse(signature["returns"])
    result = []
    for number, test in enumerate(data, 1):
        if not isinstance(test, dict) or not isinstance(test.get("args"), list) or "expected" not in test:
            raise ValueError(f"Test {number} must have args (a list) and expected")
        args = test["args"]
        if len(args) != len(types):
            raise ValueError(f"Test {number} must have {len(types)} arguments")
        if not all(map(_matches, args, types)):
            raise ValueError(f"Test {number} has an argument that does not fit its type")
        if not _matches(test["expected"], returns):
            raise ValueError(f"Test {number} expects a result that does not fit the return type")
        result.append({"args": args, "expected": test["expected"]})
    return result


def starter_code(signature: dict[str, Any]) -> dict[str, str]:
    """Writes an empty, typed function in each language."""
    params = [(param["name"], _parse(param["type"])) for param in signature["params"]]
    returns = _parse(signature["returns"])
    kind = returns[0]
    empty = {"list": ("[]", "[]"), "dict": ("{}", "{}"), "optional": ("None", "null")}
    python_default, js_default = empty.get(kind) or BASE_TYPES[kind][1:]

    js_name = camel_case(signature["name"])
    js_body = f"  // Your solution\n  return {js_default}\n}}\n"
    python_params = ", ".join(f"{name}: {_python(type_)}" for name, type_ in params)
    ts_params = ", ".join(f"{camel_case(name)}: {_typescript(type_)}" for name, type_ in params)
    js_params = ", ".join(camel_case(name) for name, _ in params)
    jsdoc = "".join(f" * @param {{{_typescript(type_)}}} {camel_case(name)}\n" for name, type_ in params)
    return {
        "python": (
            f"def {signature['name']}({python_params}) -> {_python(returns)}:\n"
            f"    # Your solution\n    return {python_default}\n"
        ),
        "javascript": (
            f"/**\n{jsdoc} * @returns {{{_typescript(returns)}}}\n */\n"
            f"function {js_name}({js_params}) {{\n{js_body}"
        ),
        "typescript": f"function {js_name}({ts_params}): {_typescript(returns)} {{\n{js_body}",
    }
