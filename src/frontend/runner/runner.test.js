import page from '../../../public/runner.html?raw'
import createRunner, { TIME_LIMIT, collect } from './runner.js'

afterEach(() => { vi.useRealTimers(); document.body.replaceChildren() })

const TESTS = [{ args: ['1'], expected: '1' }, { args: ['2'], expected: '2' }]

/** Collects a run whose worker sends these messages and is then busy for ever, unless it is done. */
function report(...messages) {
    vi.useFakeTimers()
    const sandbox = { send: () => messages.forEach((message) => sandbox.onMessage(message)) }
    const result = collect(sandbox, {}, () => {})
    vi.advanceTimersByTime(TIME_LIMIT)
    return result
}

test('an infinite loop is stopped and keeps the results before it', async () => {
    expect(await report(
        { type: 'start', tests: TESTS }, { type: 'loaded' },
        { type: 'result', passed: true, actual: '1' }, { type: 'output', text: 'here' },
    )).toMatchObject({
        error: null,
        tests: [{ status: 'passed', output: '' }, { status: 'stopped', output: 'here', error: 'Stopped after 5 seconds.' }],
    })
})

test('an infinite loop outside the function is stopped', async () => {
    expect(await report({ type: 'start', tests: TESTS })).toMatchObject({
        error: 'Stopped after 5 seconds.', tests: [{ status: 'skipped' }, { status: 'skipped' }],
    })
})

test('a worker that breaks fails the test it was running', async () => {
    expect(await report(
        { type: 'start', tests: TESTS }, { type: 'loaded' }, { type: 'failed', error: 'out of memory' },
    )).toMatchObject({ error: null, tests: [{ status: 'error', error: 'out of memory' }, { status: 'skipped' }] })
})

test('solutions get a sandbox without the origin of the app, and without network', async () => {
    const runner = createRunner('javascript')
    const run = runner.run('', 'solve', [], () => {})
    const frame = document.querySelector('iframe')
    // Also allowing "allow-same-origin" would give solutions the login cookie
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
    expect(new URL(frame.src).pathname).toBe('/runner.html')
    const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(page)[1]
    expect(policy).toBe("default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:")
    runner.stop()
    expect(await run).toBeNull()
    expect(document.querySelector('iframe')).toBeNull()
})
