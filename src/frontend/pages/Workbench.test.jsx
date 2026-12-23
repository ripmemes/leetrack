import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PROBLEM, mockApi } from '../testApi.js'
import Workbench from './Workbench'

// Monaco needs a real browser, so a text field stands in for it
const { goTo } = vi.hoisted(() => ({ goTo: vi.fn() }))
vi.mock('../components/CodeEditor.jsx', async () => {
    const { useImperativeHandle } = await import('react')
    return {
        default: ({ ref, value, functionName, onChange, onChecks }) => {
            useImperativeHandle(ref, () => ({ goTo }))
            const report = () => onChecks({
                state: 'ready',
                problems: [{ message: 'Wrong type', source: 'Pyright', code: 'reportReturnType', severity: 8, startLineNumber: 3 }],
            })
            return (
                <>
                    <textarea aria-label={`Code of ${functionName}`} value={value} onChange={(e) => onChange(e.target.value)} />
                    <button onClick={report}>Report</button>
                </>
            )
        },
    }
})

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
