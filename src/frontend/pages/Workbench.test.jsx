import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PROBLEM, mockApi } from '../testApi.js'
import Workbench from './Workbench'

// Monaco needs a real browser, so a text field stands in for it
const { goTo } = vi.hoisted(() => ({ goTo: vi.fn() }))
vi.mock('../components/CodeEditor.jsx', async () => {
    const { useImperativeHandle } = await import('react')
    return {
        default: ({ ref, value, functionName, notebook, cellRun, onRunTo, onChange, onChecks }) => {
            useImperativeHandle(ref, () => ({ goTo }))
            const report = () => onChecks({
                state: 'ready',
                problems: [{ message: 'Wrong type', source: 'Pyright', code: 'reportReturnType', severity: 8, startLineNumber: 3 }],
            })
            return (
                <>
                    <textarea aria-label={`Code of ${functionName}`} value={value} onChange={(e) => onChange(e.target.value)} />
                    <button onClick={report}>Report</button>
                    {notebook && <button disabled={!onRunTo} onClick={() => onRunTo(7, 'print(1)')}>Run cell</button>}
                    {cellRun && <p>Cell {cellRun.cell}: {cellRun.message} {cellRun.report?.output}</p>}
                </>
            )
        },
    }
})

// The sandbox needs a real browser too
const { runner } = vi.hoisted(() => ({ runner: { run: vi.fn(), stop: vi.fn(), close: vi.fn() } }))
vi.mock('../runner/runner.js', () => ({ default: () => runner }))

const report = (...statuses) => ({
    output: '', error: null,
    tests: statuses.map((status) => ({ args: ['[2, 5]', '8'], expected: '2', actual: '1', output: 'hello', status })),
})
const runTests = async () => {
    await waitFor(() => expect(screen.getByText('Run tests').disabled).toBe(false)) // until the code is loaded
    fireEvent.click(screen.getByText('Run tests'))
}

const open = async (id) => {
    render(
        <MemoryRouter initialEntries={[`/problems/${id}`]}>
            <Routes><Route path="/problems/:id" element={<Workbench userId={1} />} /></Routes>
        </MemoryRouter>
    )
    await screen.findByRole('heading', { level: 1 })
}

beforeEach(() => { mockApi(); localStorage.clear() })
afterEach(() => vi.unstubAllGlobals())

test('a problem shows its summary, examples, starter code and credit', async () => {
    await open(1)
    expect(screen.getByRole('heading', { name: 'Binary search' })).toBeTruthy()
    expect(screen.getByText('items = [2,5,8], target = 8')).toBeTruthy()
    expect((await screen.findByLabelText('Code of binary_search')).value).toBe(PROBLEM.starter.python)
    expect(screen.getByText(PROBLEM.credit)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
})

test('arrow keys resize a panel within its limits', async () => {
    await open(1)
    const splitter = screen.getByLabelText('Resize notes and tutor panel')
    const size = () => Number(splitter.getAttribute('aria-valuenow'))
    const before = size()
    fireEvent.keyDown(splitter, { key: 'ArrowLeft' }) // the panel is on the right, so it grows
    expect(size()).toBeGreaterThan(before)
    for (let i = 0; i < 50; i++) fireEvent.keyDown(splitter, { key: 'ArrowRight' })
    expect(size()).toBe(Number(splitter.getAttribute('aria-valuemin')))
})

test('a panel can be hidden and shown again', async () => {
    await open(1)
    // jsdom loads no CSS, so this checks the class that hides the panel
    const hidden = () => screen.getByRole('region', { name: 'Results' }).className.includes('lg:hidden')
    expect(hidden()).toBe(false)
    fireEvent.click(screen.getByLabelText('Results panel'))
    expect(hidden()).toBe(true)
    fireEvent.click(screen.getByLabelText('Results panel'))
    expect(hidden()).toBe(false)
})

test('an unknown problem shows a way back', async () => {
    await open(99)
    expect(screen.getByRole('heading', { name: 'Problem not found' })).toBeTruthy()
})

test('each language has its own solution, saved when leaving it', async () => {
    let sent
    mockApi({
        'GET /problems/1/solutions': { python: { code: 'saved = 1', solved: false, updated_at: 't1' } },
        'PUT /problems/1/solutions/typescript': (body) => { sent = body; return { updated_at: 't2' } },
    })
    await open(1)
    expect((await screen.findByLabelText('Code of binary_search')).value).toBe('saved = 1')
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'typescript' } })
    const code = await screen.findByLabelText('Code of binarySearch')
    expect(code.value).toBe(PROBLEM.starter.typescript)
    fireEvent.change(code, { target: { value: 'let x' } })
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'python' } })
    await waitFor(() => expect(sent).toEqual({ code: 'let x' }))
})

test('found problems are listed and lead to their line', async () => {
    await open(1)
    fireEvent.click(await screen.findByText('Report'))
    fireEvent.click(screen.getByText('Problems (1)'))
    fireEvent.click(screen.getByText(/Wrong type/))
    expect(goTo).toHaveBeenCalledWith(expect.objectContaining({ startLineNumber: 3 }))
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'javascript' } })
    expect(screen.getByText('Loading the checks...')).toBeTruthy()
})

test('passing all tests marks the problem as solved', async () => {
    const sent = []
    mockApi({ 'PUT /problems/1/solutions/python': (body) => { sent.push(body); return { updated_at: 't1' } } })
    runner.run.mockResolvedValueOnce(report('passed', 'failed')).mockResolvedValueOnce(report('passed', 'passed'))
    await open(1)
    await runTests()
    await screen.findByText('1 of 2 tests passed.')
    expect(sent).toEqual([])
    await runTests()
    await screen.findByText('All 2 tests passed.')
    // The code did not change since it was loaded, and is saved all the same
    await waitFor(() => expect(sent).toEqual([{ code: PROBLEM.starter.python, solved: true }]))
    expect(runner.run).toHaveBeenLastCalledWith(PROBLEM.starter.python, 'binary_search', PROBLEM.tests, expect.any(Function))
})

test('the first test that did not pass is open and shows its details', async () => {
    runner.run.mockResolvedValueOnce(report('passed', 'failed', 'skipped'))
    await open(1)
    await runTests()
    await screen.findByText('1 of 3 tests passed.')
    const tests = [...document.querySelectorAll('details')]
    expect(tests.map((test) => test.open)).toEqual([false, true, false])
    expect(tests[1].textContent).toContain('items = [2, 5]\ntarget = 8')
    expect(tests[1].textContent).toContain('hello')
})

test('a run can be stopped, and one that fails to start says so', async () => {
    let end
    runner.run.mockReturnValueOnce(new Promise((resolve) => { end = resolve }))
    await open(1)
    await runTests()
    expect(screen.getByText('Starting Python...')).toBeTruthy()
    fireEvent.click(screen.getByText('Stop'))
    expect(runner.stop).toHaveBeenCalled()
    end(null)
    await screen.findByText('Run the tests to see the results here.')
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    runner.run.mockRejectedValueOnce(new Error('offline'))
    await runTests()
    await screen.findByText(/Python could not be started/)
})

test('the notebook runs code without tests, and nothing else can run meanwhile', async () => {
    let end
    runner.run.mockReset().mockReturnValueOnce(new Promise((resolve) => { end = resolve }))
    await open(1)
    fireEvent.click(screen.getByText('Notebook'))
    fireEvent.click(await screen.findByText('Run cell'))
    expect(runner.run).toHaveBeenCalledWith('print(1)', null, [], expect.any(Function))
    expect(screen.getByText('Cell 7: Starting Python...')).toBeTruthy()
    expect(screen.getByText('Run cell').disabled).toBe(true)
    expect(screen.getByText('Stop')).toBeTruthy()
    end({ output: 'hello', error: null, tests: [] })
    await screen.findByText('Cell 7: Result of the code up to here hello')
    expect(screen.getByText('Run tests')).toBeTruthy()
})

test('the tutor gets the code, the found problems and the failing tests of that code', async () => {
    const sent = []
    mockApi({
        'POST /ai': (body) => { sent.push(body); return { reply: 'Look at line 3.', conversation_id: 1 } },
        'POST /ai?convoId=1': (body) => { sent.push(body); return { reply: 'Again.', conversation_id: 1 } },
    })
    runner.run.mockReset().mockResolvedValueOnce(report('passed', 'failed'))
    await open(1)
    await runTests()
    await screen.findByText('1 of 2 tests passed.')
    fireEvent.click(screen.getByText('Report'))
    fireEvent.click(screen.getByText('Tutor'))
    fireEvent.click(screen.getByText('Nudge'))
    await screen.findByText('Look at line 3.')
    expect(sent[0]).toEqual({
        problem_id: 1, hint: 'nudge', language: 'python', code: PROBLEM.starter.python,
        failures: ['Input: items = [2, 5], target = 8\nExpected: 2\nActual: 1'],
        diagnostics: ['Line 3: Wrong type (Pyright)'],
    })
    // After a change, the old results are not sent
    fireEvent.change(screen.getByLabelText('Code of binary_search'), { target: { value: 'pass' } })
    fireEvent.click(screen.getByText('Approach'))
    await screen.findByText('Again.')
    expect(sent[1].failures).toEqual([])
})
