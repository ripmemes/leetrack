import { act, fireEvent, render, screen } from '@testing-library/react'
import { draftKey, readDraft, writeDraft } from '../drafts.js'
import { mockApi } from '../testApi.js'
import Notes from './Notes'

const KEY = draftKey(1, 'note', 1)
const open = () => render(<Notes userId={1} problemId={1} />)
const box = () => screen.getByLabelText('Notes')
const type = (value) => fireEvent.change(box(), { target: { value } })
const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const status = () => screen.getByRole('status').textContent

const saving = (answer = { updated_at: 't2' }) => {
    const sent = []
    mockApi({
        'GET /problems/1/note': { content: 'old', updated_at: 't1' },
        'PUT /problems/1/note': (body) => { sent.push(body.content); return answer },
    })
    return sent
}

beforeEach(() => { vi.useFakeTimers(); localStorage.clear() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('changes are saved after a pause, and the local copy is then removed', async () => {
    const sent = saving()
    open()
    await tick()
    expect(box().value).toBe('old')
    type('new')
    expect(readDraft(KEY)).toEqual({ value: 'new', base: 't1' })
    expect(sent).toEqual([])
    await tick(1000)
    expect(sent).toEqual(['new'])
    expect(readDraft(KEY)).toBeNull()
    expect(status()).toBe('Saved')
})

test('leaving saves at once', async () => {
    const sent = saving()
    const view = open()
    await tick()
    type('new')
    view.unmount()
    await tick()
    expect(sent).toEqual(['new'])
})

test('an expired login keeps the text, which is saved after the next login', async () => {
    saving({ status: 401 })
    const view = open()
    await tick()
    type('kept')
    await tick(1000)
    expect(status()).toContain('session has expired')
    view.unmount()
    await tick()

    const sent = saving()
    open()
    await tick()
    expect(box().value).toBe('kept')
    expect(sent).toEqual(['kept'])
    expect(readDraft(KEY)).toBeNull()
})

test('a note changed elsewhere is not overwritten without asking', async () => {
    const sent = saving()
    writeDraft(KEY, { value: 'mine', base: 't0' })
    open()
    await tick(2000)
    expect(box().value).toBe('mine')
    expect(sent).toEqual([])
    fireEvent.click(screen.getByText('Use the saved one'))
    expect(box().value).toBe('old')
    expect(readDraft(KEY)).toBeNull()
})

test('the preview renders Markdown but not raw HTML', async () => {
    saving()
    const view = open()
    await tick()
    type('**bold** <img src=x onerror="alert(1)">')
    fireEvent.click(screen.getByText('Preview'))
    expect(view.container.querySelector('strong').textContent).toBe('bold')
    expect(view.container.querySelector('img')).toBeNull()
})
