import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import Notebook from './Notebook.jsx'

// Monaco needs a real browser, so a text field stands in for it
const { goTo } = vi.hoisted(() => ({ goTo: vi.fn() }))
vi.mock('./CellEditor.jsx', async () => {
    const { useImperativeHandle, useRef } = await import('react')
    return {
        default: ({ ref, label, value, start, onChange }) => {
            const field = useRef(null)
            useImperativeHandle(ref, () => ({ focus: () => field.current.focus(), goTo: (problem) => goTo(label, problem) }))
            return <textarea ref={field} aria-label={label} data-start={start} value={value} onChange={(e) => onChange(e.target.value)} />
        },
    }
})

const FILE = 'a = 1\n\n# %% [markdown]\n# Some *text*\n\n# %% Last\nprint(a)\n'
let file, setFile, notebook, onRunTo

function File({ initial, ...props }) {
    [file, setFile] = useState(initial)
    notebook = { current: null }
    return <Notebook ref={notebook} language="python" value={file} markers={[]} onRunTo={onRunTo} onChange={setFile} {...props} />
}
const open = (initial = FILE, props) => render(<File initial={initial} {...props} />)
const code = (number) => screen.getByLabelText(`Code of cell ${number}`)

beforeEach(() => { onRunTo = vi.fn() })
afterEach(() => vi.restoreAllMocks())

test('shows code and rendered text, and opening it changes nothing', () => {
    open()
    expect(code(1).value).toBe('a = 1')
    expect(screen.getByText('text').tagName).toBe('EM')
    expect(code(3).value).toBe('print(a)')
    expect(code(3).dataset.start).toBe('7') // the line in the file
    expect(screen.getByText('3 · Code · Last')).toBeTruthy()
    expect(file).toBe(FILE)
})

test('editing code and text changes only their part of the file', () => {
    open()
    fireEvent.change(code(1), { target: { value: 'a = 2\n' } })
    fireEvent.click(screen.getByLabelText('Edit cell 2'))
    fireEvent.change(screen.getByLabelText('Text of cell 2'), { target: { value: 'New\n\n%% text' } })
    expect(file).toBe('a = 2\n\n\n# %% [markdown]\n# New\n#\n# \\%% text\n\n# %% Last\nprint(a)\n')
})

test('cells can be added, moved and deleted', async () => {
    open('a = 1\n')
    expect(screen.getByLabelText('Delete cell 1').disabled).toBe(true)
    fireEvent.click(screen.getByText('Add text'))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Text of cell 2')))
    fireEvent.change(document.activeElement, { target: { value: 'Idea' } })
    expect(file).toBe('a = 1\n\n# %% [markdown]\n# Idea')
    fireEvent.click(screen.getByLabelText('Move up cell 2'))
    expect(file).toBe('# %% [markdown]\n# Idea\n\n# %%\na = 1\n')

    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(screen.getByLabelText('Delete cell 1'))
    expect(file).toContain('Idea')
    fireEvent.click(screen.getByLabelText('Delete cell 1'))
    expect(file).toBe('# %%\na = 1\n')
    expect(confirm).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(document.activeElement).toBe(code(1)))
})

test('typing a marker splits the cell', async () => {
    open('a = 1')
    const first = code(1)
    fireEvent.change(first, { target: { value: 'a = 1\n# %%\nb = 2' } })
    expect(code(1)).toBe(first) // the same editor
    expect(first.value).toBe('a = 1')
    expect(code(2).value).toBe('b = 2')
    await waitFor(() => expect(document.activeElement).toBe(code(2)))
})

test('a marker on the last line splits the cell once it is complete', async () => {
    open('a = 1\n')
    fireEvent.change(code(1), { target: { value: 'a = 1\n# %% [markdown]' } })
    expect(screen.queryByLabelText('Cell 2')).toBeNull()
    fireEvent.change(code(1), { target: { value: 'a = 1\n# %% [markdown]\n' } })
    expect(code(1).value).toBe('a = 1')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Text of cell 2')))
})

test('"Run to here" passes the file up to the cell, and shows its output there', () => {
    const { rerender } = open()
    fireEvent.click(screen.getByLabelText('Run to cell 3'))
    const [cell, text] = onRunTo.mock.calls[0]
    expect(text).toBe(FILE)
    fireEvent.click(screen.getByLabelText('Run to cell 1'))
    expect(onRunTo.mock.calls[1][1]).toBe('a = 1\n')
    rerender(<File run={{ cell, message: 'Result', report: { output: '1\n', error: null } }} onRunTo={null} />)
    expect(screen.getByLabelText('Cell 3').textContent).toContain('Output1')
    expect(screen.getByLabelText('Cell 1').textContent).not.toContain('Output')
    expect(screen.getByLabelText('Run to cell 1').disabled).toBe(true) // something runs
})

test('a problem leads to its cell', () => {
    open()
    notebook.current.goTo({ startLineNumber: 7 })
    expect(goTo).toHaveBeenLastCalledWith('Code of cell 3', { startLineNumber: 7 })
    notebook.current.goTo({ startLineNumber: 4 })
    expect(document.activeElement).toBe(screen.getByLabelText('Cell 2'))
})
