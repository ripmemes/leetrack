import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Workbench from './Workbench'

const open = (id) => render(
    <MemoryRouter initialEntries={[`/problems/${id}`]}>
        <Routes><Route path="/problems/:id" element={<Workbench />} /></Routes>
    </MemoryRouter>
)

test('arrow keys resize a panel within its limits', () => {
    open(1)
    const splitter = screen.getByLabelText('Resize notes and tutor panel')
    const size = () => Number(splitter.getAttribute('aria-valuenow'))
    const before = size()
    fireEvent.keyDown(splitter, { key: 'ArrowLeft' }) // the panel is on the right, so it grows
    expect(size()).toBeGreaterThan(before)
    for (let i = 0; i < 50; i++) fireEvent.keyDown(splitter, { key: 'ArrowRight' })
    expect(size()).toBe(Number(splitter.getAttribute('aria-valuemin')))
})

test('a panel can be hidden and shown again', () => {
    open(1)
    // jsdom loads no CSS, so this checks the class that hides the panel
    const hidden = () => screen.getByRole('region', { name: 'Results' }).className.includes('lg:hidden')
    expect(hidden()).toBe(false)
    fireEvent.click(screen.getByLabelText('Results panel'))
    expect(hidden()).toBe(true)
    fireEvent.click(screen.getByLabelText('Results panel'))
    expect(hidden()).toBe(false)
})

test('an unknown problem shows a way back', () => {
    open(99)
    expect(screen.getByRole('heading', { name: 'Problem not found' })).toBeTruthy()
})
