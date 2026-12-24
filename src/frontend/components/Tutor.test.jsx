import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { mockApi } from '../testApi.js'
import Tutor from './Tutor'

const CHATS = [{ id: 4 }, { id: 9 }]
const said = (content) => [{ role: 'user', content }]
const show = (props) => render(<Tutor problemId={1} ready getContext={() => ({ code: 'x = 1' })} {...props} />)
const type = (text) => fireEvent.change(screen.getByLabelText('Message to the tutor'), { target: { value: text } })
const choose = (chat) => fireEvent.change(screen.getByLabelText('Chat'), { target: { value: chat } })

afterEach(() => vi.unstubAllGlobals())

test('the last chat of the problem opens, and a hint is sent with the work', async () => {
    let sent
    mockApi({
        'GET /conversations?problem_id=1': CHATS,
        'GET /messages?conversation_id=9': said('an earlier question'),
        'POST /ai?convoId=9': (body) => { sent = body; return { reply: '1. Sort the list', conversation_id: 9 } },
    })
    show()
    await screen.findByText('an earlier question')
    fireEvent.click(screen.getByText('Pseudocode', { selector: 'button' }))
    await screen.findByText('Sort the list')
    expect(sent).toEqual({ problem_id: 1, code: 'x = 1', hint: 'pseudocode' })
})

test('a first question starts a chat', async () => {
    mockApi({
        'GET /conversations?problem_id=1': [],
        'POST /ai': { reply: 'Think about the middle.', conversation_id: 3 },
    })
    show()
    type('where to start?')
    fireEvent.click(screen.getByText('Send'))
    await screen.findByText('Think about the middle.')
    expect(screen.getByText('where to start?')).toBeTruthy()
    expect(screen.getByLabelText('Chat').value).toBe('3')
    expect(screen.getByLabelText('Message to the tutor').value).toBe('')
})

test('a question that fails stays in the field', async () => {
    mockApi({
        'GET /conversations?problem_id=1': [],
        'POST /ai': { status: 429, body: { error: 'Too many requests.' } },
    })
    show()
    type('help')
    fireEvent.click(screen.getByText('Send'))
    await screen.findByText('Too many requests.')
    expect(screen.getByLabelText('Message to the tutor').value).toBe('help')
    expect(screen.queryByRole('listitem')).toBeNull()
})

test('a late response does not replace the messages of the open chat', async () => {
    let answer
    const fetch = mockApi({ 'GET /conversations?problem_id=1': CHATS, 'GET /messages?conversation_id=4': said('old') })
    const mocked = fetch.getMockImplementation()
    fetch.mockImplementation((url, options) => (url.endsWith('=9')
        ? new Promise((resolve) => { answer = () => resolve({ ok: true, json: async () => said('late') }) })
        : mocked(url, options)))
    show()
    await waitFor(() => expect(answer).toBeTruthy())
    type('hi')
    expect(screen.getByText('Send').disabled).toBe(true) // until the messages are loaded
    choose('4')
    await screen.findByText('old')
    await act(async () => answer())
    expect(screen.queryByText('late')).toBeNull()
})

test('a chat is deleted only after confirming', async () => {
    mockApi({
        'GET /conversations?problem_id=1': [{ id: 4 }],
        'GET /messages?conversation_id=4': said('old'),
        'DELETE /deleteconvo?conversation_id=4': {},
    })
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    show()
    await screen.findByText('old')
    fireEvent.click(screen.getByLabelText('Delete chat'))
    expect(screen.getByText('old')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Delete chat'))
    await waitFor(() => expect(screen.queryByText('old')).toBeNull())
    expect(screen.queryByText('Chat 1')).toBeNull()
})

test('hints wait until the code is there', () => {
    mockApi({ 'GET /conversations?problem_id=1': [] })
    show({ ready: false })
    expect(screen.getByText('Nudge').disabled).toBe(true)
})
