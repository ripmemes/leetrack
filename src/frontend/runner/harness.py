"""Runs a Python solution against its tests, inside Pyodide.

It sends the messages described in runner.js, as JSON.
"""
import io
import json
import linecache
import sys
import traceback
import types

FILE = "solution.py"
MAX_OUTPUT = 5000  # characters per test
MAX_VALUE = 2000


def cut(text):
    return text if len(text) <= MAX_VALUE else text[:MAX_VALUE] + "..."


def show(value):
    try:
        return cut(repr(value))
    except BaseException:  # nested too deeply, or an own __repr__ that fails
        return f"[A {type(value).__name__} that cannot be shown]"


def equal(actual, expected):
    """Exact comparison with a value that came from JSON. Unlike ==, it tells True from 1."""
    if expected is None or isinstance(expected, bool) or isinstance(actual, bool):
        return actual is expected
    if isinstance(expected, list):
        return isinstance(actual, list) and len(actual) == len(expected) and all(map(equal, actual, expected))
    if isinstance(expected, dict):
        return (
            isinstance(actual, dict)
            and len(actual) == len(expected)
            and all(key in actual and equal(actual[key], value) for key, value in expected.items())
        )
    return isinstance(actual, str if isinstance(expected, str) else (int, float)) and actual == expected


def describe(error):
    """The traceback, without the lines of this file."""
    frames = error.__traceback__
    while frames and frames.tb_frame.f_code.co_filename != FILE:
        frames = frames.tb_next
    text = "".join(traceback.format_exception(type(error), error, frames)).rstrip()
    half = MAX_VALUE // 2
    return text if len(text) <= MAX_VALUE else f"{text[:half]}\n...\n{text[-half:]}"


class Output(io.TextIOBase):
    def __init__(self, emit):
        self.emit = emit
        self.left = MAX_OUTPUT

    def writable(self):
        return True

    def write(self, text):
        if text and self.left >= 0:
            fits = len(text) <= self.left
            self.emit(text if fits else text[: self.left] + "\n[The rest is not shown]")
            self.left = self.left - len(text) if fits else -1
        return len(text)


def run(code, name, tests, post):
    def send(type_, **values):
        post(json.dumps({"type": type_, **values}))

    texts = [
        {"args": [show(arg) for arg in test["args"]], "expected": show(test["expected"])}
        for test in json.loads(tests)
    ]
    send("start", tests=texts)
    output = sys.stdout = sys.stderr = Output(lambda text: send("output", text=text))
    sys.stdin = io.StringIO()
    # Lets tracebacks quote the code
    linecache.cache[FILE] = (len(code), None, code.splitlines(keepends=True), FILE)
    module = sys.modules["solution"] = types.ModuleType("solution")
    try:
        exec(compile(code, FILE, "exec"), module.__dict__)
    except BaseException as error:  # also exit()
        return send("done", error=describe(error))
    if not name:  # only the code itself was asked for; Pyodide does not turn null into None
        return send("done")
    solve = getattr(module, name, None)
    if not callable(solve):
        return send("done", error=f"The code has no function named {name}.")
    send("loaded")
    for test in json.loads(tests):
        output.left = MAX_OUTPUT
        try:
            actual = solve(*test["args"])
            send("result", passed=equal(actual, test["expected"]), actual=show(actual))
        except BaseException as error:
            send("result", passed=False, error=describe(error))
    send("done")
