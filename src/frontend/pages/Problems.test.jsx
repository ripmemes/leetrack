import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mockApi } from '../testApi.js'
import ProblemForm from './ProblemForm'
import Problems from './Problems'

const item = (id, title, difficulty, topics, status, own = false) => ({ id, title, difficulty, topics, status, private: own })

const open = (path) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>
            <Route path="/problems" element={<Problems userId={1} />} />
            <Route path="/problems/new" element={<ProblemForm userId={1} />} />
            <Route path="/problems/:id" element={<p>Problem page</p>} />
        </Routes>
    </MemoryRouter>
)
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

test('the list can be searched and filtered', async () => {
    mockApi({ 'GET /problems': [
        item(1, 'Binary search', 'Easy', ['Arrays'], 'solved'),
        item(2, 'Knapsack', 'Hard', ['Dynamic programming'], 'new'),
        item(3, 'My problem', null, [], 'started', true),
    ] })
    open('/problems')
    await screen.findByText('Knapsack')
    const titles = () => screen.queryAllByRole('listitem').map((row) => row.querySelector('a').textContent)

    fill('Search by title', 'bin')
    expect(titles()).toEqual(['Binary search'])
    fill('Search by title', '')
    fill('Difficulty', 'Hard')
    expect(titles()).toEqual(['Knapsack'])
    fill('Difficulty', '')
    fill('Topic', 'Arrays')
    expect(titles()).toEqual(['Binary search'])
    fill('Topic', '')
    fill('Status', 'started')
    expect(titles()).toEqual(['My problem'])
    fill('Difficulty', 'Easy')
    expect(screen.getByText(/No problem matches/)).toBeTruthy()
})

const fillForm = () => {
    fill('Title', 'Double')
    fill(/^Summary/, 'Return twice the number.')
    fill('Function name', 'double')
    fill('Parameter 1 name', 'number')
    fill('Parameter 1 type', 'int')
    fill('Return type', 'int')
    fill('Test 1 arguments', '[2]')
    fill('Test 1 expected result', '4')
}

test('a private problem is sent with its tests as JSON values', async () => {
    let sent
    mockApi({ 'POST /problems': (body) => { sent = body; return { status: 201, body: { id: 7 } } } })
    open('/problems/new')
    fillForm()
    fireEvent.click(screen.getByText('Save problem'))
    expect(await screen.findByText('Problem page')).toBeTruthy()
    expect(sent).toEqual({
        title: 'Double', link: null, summary: 'Return twice the number.',
        signature: { name: 'double', params: [{ name: 'number', type: 'int' }], returns: 'int' },
        tests: [{ args: [2], expected: 4 }],
    })
    expect(localStorage.length).toBe(0)
})

test('the form says what is wrong and keeps the input', async () => {
    mockApi()
    const view = open('/problems/new')
    fillForm()
    fill('Test 1 arguments', '[2')
    fireEvent.click(screen.getByText('Save problem'))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('not valid JSON')

    view.unmount()
    open('/problems/new')
    expect(screen.getByLabelText('Test 1 arguments').value).toBe('[2')
    fireEvent.click(screen.getByText('Discard them'))
    expect(screen.getByLabelText('Title').value).toBe('')
})
