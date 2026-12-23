import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { PROBLEM, mockApi } from '../testApi.js'
import Workbench from './Workbench'

const open = async (id) => {
    render(
        <MemoryRouter initialEntries={[`/problems/${id}`]}>
            <Routes><Route path="/problems/:id" element={<Workbench userId={1} />} /></Routes>
        </MemoryRouter>
    )
    await screen.findByRole('heading', { level: 1 })
}

beforeEach(() => { mockApi() })
afterEach(() => vi.unstubAllGlobals())

test('a problem shows its summary, examples, starter code and credit', async () => {
    await open(1)
    expect(screen.getByRole('heading', { name: 'Binary search' })).toBeTruthy()
    expect(screen.getByText('items = [2,5,8], target = 8')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Code' }).textContent).toContain('def binary_search')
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
