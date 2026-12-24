// Runs JavaScript solutions. runner.js loads this file as text, so it cannot import anything.
// It answers with the messages described in runner.js.
(() => {
    const MAX_OUTPUT = 5000 // characters per test
    const MAX_VALUE = 2000
    const send = (message) => self.postMessage(message)

    const cut = (text) => (text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE)}...` : text)

    function format(value, parents = []) {
        if (typeof value === 'string') return JSON.stringify(value)
        if (typeof value === 'bigint') return `${value}n`
        if (typeof value === 'function') return `[Function ${value.name}]`
        if (value === null || typeof value !== 'object') return String(value)
        if (value instanceof Error) return String(value)
        if (parents.includes(value)) return '[Circular]'
        const item = (inner) => format(inner, [...parents, value])
        if (Array.isArray(value)) return `[${Array.from(value, (inner) => item(inner)).join(', ')}]`
        if (value instanceof Map) return `Map {${[...value].map(([key, inner]) => `${item(key)} => ${item(inner)}`).join(', ')}}`
        if (value instanceof Set) return `Set {${[...value].map(item).join(', ')}}`
        const name = value.constructor?.name
        const entries = Object.entries(value).map(([key, inner]) => `${JSON.stringify(key)}: ${item(inner)}`)
        return `${name && name !== 'Object' ? `${name} ` : ''}{${entries.join(', ')}}`
    }

    function show(value) {
        try {
            return cut(format(value))
        } catch { // nested too deeply, or a getter that throws
            return '[A value that cannot be shown]'
        }
    }

    /** Exact comparison with a value that came from JSON. */
    function equal(actual, expected) {
        if (expected === null || typeof expected !== 'object') return actual === expected
        if (Array.isArray(expected)) {
            return Array.isArray(actual) && actual.length === expected.length
                && expected.every((item, index) => equal(actual[index], item))
        }
        if (Object.prototype.toString.call(actual) !== '[object Object]') return false
        const keys = Object.keys(expected)
        return Object.keys(actual).length === keys.length
            && keys.every((key) => Object.hasOwn(actual, key) && equal(actual[key], expected[key]))
    }

    const compile = (code) => new Function(`"use strict";${code}\n//# sourceURL=solution.js`)
    const lineOf = (error) => Number(/solution\.js:(\d+)/.exec(error.stack)?.[1])
    // Browsers count the lines that `new Function` puts before the code
    let offset = 0
    try { compile('throw new Error()')() } catch (error) { offset = lineOf(error) - 1 }

    function describe(error) {
        if (!(error instanceof Error)) return `Thrown: ${show(error)}`
        const line = lineOf(error) - offset
        return cut(`${error.name}: ${error.message}`) + (line > 0 ? `\nLine ${line}` : '')
    }

    let left // characters of output that still fit
    function print(...values) {
        if (left < 0) return
        const text = `${values.map((value) => (typeof value === 'string' ? value : show(value))).join(' ')}\n`
        const fits = text.length <= left
        send({ type: 'output', text: fits ? text : `${text.slice(0, left)}\n[The rest is not shown]` })
        left = fits ? left - text.length : -1
    }
    for (const name of ['debug', 'error', 'info', 'log', 'table', 'warn']) self.console[name] = print

    self.onmessage = ({ data: { code, name, tests } }) => {
        send({ type: 'start', tests: tests.map(({ args, expected }) => ({ args: args.map(show), expected: show(expected) })) })
        left = MAX_OUTPUT
        let solve
        try {
            solve = compile(name ? `${code}\nreturn typeof ${name} === 'undefined' ? undefined : ${name}` : code)()
        } catch (error) {
            return send({ type: 'done', error: describe(error) })
        }
        if (!name) return send({ type: 'done' }) // only the code itself was asked for
        if (typeof solve !== 'function') return send({ type: 'done', error: `The code has no function named ${name}.` })
        send({ type: 'loaded' })
        for (const { args, expected } of tests) {
            left = MAX_OUTPUT
            try {
                const actual = solve(...args)
                send({ type: 'result', passed: equal(actual, expected), actual: show(actual) })
            } catch (error) {
                send({ type: 'result', passed: false, error: describe(error) })
            }
        }
        send({ type: 'done' })
    }
    send({ type: 'ready' })
})()
