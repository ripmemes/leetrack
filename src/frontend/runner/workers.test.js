// @vitest-environment node
// Runs the code that runs solutions: the JavaScript worker, and the Python harness in the real Pyodide.
// The sandbox around them needs a browser, so it is not tested here.
import vm from 'node:vm'
import { loadPyodide } from 'pyodide'
import harness from './harness.py?raw'
import worker from './javascript.worker.js?raw'

let python
beforeAll(async () => {
    python = await loadPyodide()
    python.runPython(harness)
}, 60_000)

const RUN = {
    javascript(job) {
        const messages = []
        const context = vm.createContext({ console: {}, postMessage: (message) => messages.push(message) })
        context.self = context
        vm.runInContext(worker, context)
        expect(messages.shift().type).toBe('ready')
        context.onmessage({ data: job })
        return JSON.parse(JSON.stringify(messages))
    },
    python({ code, name, tests }) {
        const messages = []
        python.globals.get('run')(code, name, JSON.stringify(tests), (message) => messages.push(JSON.parse(message)))
        return messages
    },
}
const run = (language, code, tests = [{ args: [1], expected: 1 }]) => RUN[language]({ code, name: 'solve', tests })
const results = (messages) => messages.filter((message) => message.type === 'result')
const output = (messages) => messages.filter((message) => message.type === 'output').map((message) => message.text).join('')

const RETURNS = {
    javascript: (value) => `const solve = () => (${value})`,
    python: (value) => `def solve(_):\n    return ${value}\n`,
}

test.each([
    ['javascript', '[1, { a: null }]', [1, { a: null }], true],
    ['javascript', '({ b: 2, a: 1 })', { a: 1, b: 2 }, true],
    ['javascript', '[1, 2]', [2, 1], false],
    ['javascript', '[1]', [1, 2], false],
    ['javascript', '"1"', 1, false],
    ['javascript', 'undefined', null, false],
    ['javascript', '({ a: 1, b: undefined })', { a: 1 }, false],
    ['javascript', '[]', {}, false],
    ['javascript', 'new Map()', {}, false],
    ['python', '[1, {"a": None}]', [1, { a: null }], true],
    ['python', '{"b": 2, "a": 1}', { a: 1, b: 2 }, true],
    ['python', '[1, 2]', [2, 1], false],
    ['python', '[1]', [1, 2], false],
    ['python', '"1"', 1, false],
    ['python', 'True', 1, false],
    ['python', '1', true, false],
    ['python', '0', null, false],
    ['python', '(1, 2)', [1, 2], false],
    ['python', '2.0', 2, true], // JSON does not tell them apart
])('%s: %s compared with %j', (language, value, expected, passed) => {
    expect(results(run(language, RETURNS[language](value), [{ args: [1], expected }]))[0].passed).toBe(passed)
})

test.each([
    ['javascript', 'function solve(items) { items.push(1); return items.length }', '[]', '1'],
    ['python', 'def solve(items):\n    items.append(1)\n    return len(items)\n', '[]', '1'],
])('%s: every test gets its own arguments, and the messages come in order', (language, code, arg, actual) => {
    const shared = []
    expect(run(language, code, [{ args: [shared], expected: 1 }, { args: [[]], expected: 2 }])).toMatchObject([
        { type: 'start', tests: [{ args: [arg], expected: '1' }, { args: [arg], expected: '2' }] },
        { type: 'loaded' },
        { type: 'result', passed: true, actual },
        { type: 'result', passed: false, actual },
        { type: 'done' },
    ])
})

test.each([
    ['javascript', 'function solve(n) {\n  if (n === 1) throw new TypeError("no")\n  return n\n}', /^TypeError: no\nLine 2$/],
    ['python', 'def solve(n):\n    if n == 1:\n        raise TypeError("no")\n    return n\n', /^Traceback.*\n {2}File "solution.py", line 3, in solve\n {4}raise TypeError\("no"\)\nTypeError: no$/],
    ['python', 'def solve(n):\n    if n == 1:\n        exit()\n    return n\n', /SystemExit/],
])('%s: an exception ends only its own test', (language, code, error) => {
    const [first, second] = results(run(language, code, [{ args: [1], expected: 1 }, { args: [2], expected: 2 }]))
    expect(first).toMatchObject({ passed: false, error: expect.stringMatching(error) })
    expect(second.passed).toBe(true)
})

test.each([
    ['javascript', 'function solve( {', /^SyntaxError/],
    ['python', 'x = 1\ndef solve(:\n', /line 2[^]*SyntaxError/],
    ['javascript', 'throw new Error("early")', /^Error: early\nLine 1$/],
    ['python', '1 / 0', /ZeroDivisionError/],
    ['javascript', 'const other = 1', /no function named solve/],
    ['python', 'solve = 1', /no function named solve/],
])('%s: code that cannot be loaded runs no tests: %s', (language, code, error) => {
    const messages = run(language, code)
    expect(messages.map((message) => message.type)).toEqual(['start', 'done'])
    expect(messages[1].error).toMatch(error)
})

test.each([
    ['javascript', 'const a = 1\nconsole.log(a) // end', 'throw new Error("early")'],
    ['python', 'a = 1\nprint(a)', '1 / 0'],
])('%s: without a name, only the code itself runs', (language, code, broken) => {
    const messages = RUN[language]({ code, name: null, tests: [] })
    expect(messages.map((message) => message.type)).toEqual(expect.arrayContaining(['start', 'output', 'done']))
    expect(output(messages)).toBe('1\n')
    expect(messages.at(-1).error).toBeUndefined()
    expect(RUN[language]({ code: broken, name: null, tests: [] }).at(-1).error).toMatch(/early|ZeroDivision/)
})

test.each([
    ['javascript', 'function solve() { for (let i = 0; i < 9999; i++) console.log("line", i); return "x".repeat(1e6) }'],
    ['python', 'def solve(_):\n    for i in range(9999):\n        print("line", i)\n    return "x" * 1000000\n'],
])('%s: large output and results are cut', (language, code) => {
    const messages = run(language, code, [{ args: [1], expected: 1 }, { args: [1], expected: 1 }])
    const text = output(messages)
    expect(text).toMatch(/^line 0\nline 1\n/)
    expect(text.length).toBeLessThan(2 * 5100)
    expect(text.match(/\[The rest is not shown\]/g)).toHaveLength(2) // the limit is per test
    expect(results(messages)[0].actual.length).toBeLessThan(2100)
})

test.each([
    ['javascript', 'function solve() { const a = []; a.push(a); return a }', '[[Circular]]'],
    ['javascript', 'function solve() { let a = []; for (let i = 0; i < 1e5; i++) a = [a]; return a }', '[A value that cannot be shown]'],
    ['python', 'def solve(_):\n    a = []\n    a.append(a)\n    return a\n', '[[...]]'],
    ['python', 'class A:\n    def __repr__(self):\n        raise ValueError\ndef solve(_):\n    return A()\n', '[A A that cannot be shown]'],
])('%s: odd results do not break the run', (language, code, actual) => {
    expect(results(run(language, code))[0]).toMatchObject({ passed: false, actual })
})
