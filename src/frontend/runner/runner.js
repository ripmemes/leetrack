import wasmUrl from 'pyodide/pyodide.asm.wasm?url'
import lockUrl from 'pyodide/pyodide-lock.json?url'
import libraryUrl from 'pyodide/python_stdlib.zip?url'
import harness from './harness.py?raw'
import javascriptWorker from './javascript.worker.js?raw'
import pythonWorker from './python.worker.js?raw'

export const TIME_LIMIT = 5000 // ms for all tests together, without starting Python

async function download(url) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url} answered ${response.status}`)
    return response.arrayBuffer()
}

/** Everything Python needs: the scripts as text, which Vite would otherwise change in development. */
async function loadPython() {
    const [loader, module, wasm, library, lock] = await Promise.all([
        import('pyodide/pyodide.js?raw').then((file) => file.default),
        import('pyodide/pyodide.asm.js?raw').then((file) => file.default),
        ...[wasmUrl, libraryUrl, lockUrl].map(download),
    ])
    return { harness, loader, module, wasm, library, lock }
}

/**
 * Starts a worker in a sandboxed iframe, which has no access to the page, the login cookie, the API
 * or any other address (see public/runner.html). `ready` settles once it can run a solution.
 */
function openSandbox(language) {
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts') // never add allow-same-origin
    frame.title = 'Code runner'
    frame.hidden = true
    frame.src = '/runner.html'

    const python = language === 'python'
    const files = python ? loadPython() : null
    const sandbox = {
        onMessage: null,
        // The frame's origin is "null", which cannot be named as a target
        send: (data, transfer) => frame.contentWindow?.postMessage(data, '*', transfer),
    }
    let receive
    sandbox.ready = new Promise((resolve, reject) => {
        sandbox.close = () => {
            window.removeEventListener('message', receive)
            frame.remove() // also ends the worker
            reject(new Error('closed'))
        }
        files?.catch(reject)
        receive = ({ source, data }) => {
            if (source !== frame.contentWindow) return
            if (data.type === 'files') files.then((loaded) => sandbox.send(loaded, [loaded.wasm, loaded.library, loaded.lock]), () => {})
            else if (data.type === 'ready') resolve()
            else if (sandbox.onMessage) sandbox.onMessage(data)
            else if (data.type === 'failed') reject(new Error(data.error))
        }
    })
    sandbox.ready.catch(() => {}) // whoever waits for it handles the error
    frame.onload = () => sandbox.send({ source: python ? pythonWorker : javascriptWorker })
    window.addEventListener('message', receive)
    document.body.append(frame)
    return sandbox
}

/**
 * Runs one solution in a ready sandbox and collects the worker's messages into a report:
 * { output, error, tests }, each test with { args, expected, status, actual, error, output }.
 * A test's status is passed, failed, error, stopped (too slow) or skipped.
 *
 * Messages: start (the tests as text), output, loaded (the code itself ran), one result per test,
 * and done or failed. An error in done or failed belongs to whatever was running.
 */
export function collect(sandbox, job, onStart) {
    return new Promise((resolve) => {
        const report = { output: '', error: null, tests: [] }
        let current = report // the code itself, then one test after the other
        let count = 0
        let timer

        const finish = (error, status = 'error') => {
            clearTimeout(timer)
            sandbox.onMessage = () => {}
            if (error && current) Object.assign(current, { error, status })
            resolve(report)
        }
        sandbox.onMessage = (message) => {
            if (message.type === 'start') {
                report.tests = message.tests.map((test) => ({ ...test, status: 'skipped', output: '' }))
                timer = setTimeout(finish, TIME_LIMIT, `Stopped after ${TIME_LIMIT / 1000} seconds.`, 'stopped')
                onStart()
            } else if (message.type === 'output') {
                if (current) current.output += message.text
            } else if (message.type === 'loaded') {
                current = report.tests[count++]
            } else if (message.type === 'result') {
                const { passed, actual, error } = message
                Object.assign(current, { status: error ? 'error' : passed ? 'passed' : 'failed', actual, error })
                current = report.tests[count++]
            } else {
                finish(message.error)
            }
        }
        sandbox.send(job)
    })
}

/**
 * Runs solutions in one language. Every run gets a new sandbox, so nothing is left over from the
 * one before. Python takes a moment to start, so the next sandbox is started right after a run.
 */
export default function createRunner(language) {
    let next = null
    let active = null
    let closed = false

    const prepare = () => {
        const sandbox = next = openSandbox(language)
        sandbox.ready.catch(() => {
            if (next === sandbox) next = null
            sandbox.close()
        })
    }

    return {
        /**
         * Resolves to a report, or to null if `stop` or `close` ended the run.
         * Without a `name` and tests, only the code itself runs.
         */
        async run(code, name, tests, onStart) {
            if (language === 'typescript') {
                const { transform } = await import('sucrase') // removes the types and keeps the line numbers
                try {
                    code = transform(code, { transforms: ['typescript'], disableESTransforms: true }).code
                } catch (error) {
                    return { output: '', error: `SyntaxError: ${error.message}`, tests: [] }
                }
                if (closed) return null
            }
            if (!next) prepare()
            const sandbox = active = next
            next = null
            const end = new Promise((resolve) => { sandbox.stop = () => resolve(null) })
            try {
                return await Promise.race([end, sandbox.ready.then(() => collect(sandbox, { code, name, tests }, onStart))])
            } finally {
                sandbox.close()
                if (active === sandbox) active = null
                if (language === 'python' && !closed && !next) prepare()
            }
        },
        stop: () => active?.stop(),
        close() {
            closed = true
            active?.stop()
            next?.close()
        },
    }
}
