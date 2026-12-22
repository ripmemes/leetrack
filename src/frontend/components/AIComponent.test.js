import { act, fireEvent, render, screen } from '@testing-library/react'
import AIComponent from './AIComponent'

const reply = (data) => ({ ok: true, status: 200, json: async () => data })
let pending // responses to /api/messages, resolved by each test

beforeEach(async () => {
    pending = {}
    global.fetch = jest.fn((url) => {
        const id = url.match(/conversation_id=(\d+)/)?.[1]
        if (!id) return Promise.resolve(reply([{ id: 1 }, { id: 2 }]))
        return new Promise((resolve) => {
            pending[id] = () => act(async () => resolve(reply([{ role: 'user', content: `message of chat ${id}` }])))
        })
    })
    render(<AIComponent userId={1} />)
    fireEvent.click(screen.getByText('Chat with AI Assistant'))
    await screen.findByText('Chat #2')
})

test('a late response does not replace the messages of the open chat', async () => {
    fireEvent.click(screen.getByText('Chat #1'))
    fireEvent.click(screen.getByText('Chat #2'))
    await pending[2]()
    await pending[1]()
    expect(screen.getByText('message of chat 2')).toBeTruthy()
    expect(screen.queryByText('message of chat 1')).toBeNull()
})

test('a late response does not appear in a new chat', async () => {
    fireEvent.click(screen.getByText('Chat #1'))
    fireEvent.click(screen.getByText('New chat'))
    await pending[1]()
    expect(screen.queryByText('message of chat 1')).toBeNull()
    expect(screen.getByText('Start a new conversation')).toBeTruthy()
})

test('sending waits until the messages are loaded', async () => {
    fireEvent.change(screen.getByPlaceholderText('Ask the AI...'), { target: { value: 'hi' } })
    fireEvent.click(screen.getByText('Chat #1'))
    expect(screen.getByText('Send').disabled).toBe(true)
    await pending[1]()
    expect(screen.getByText('Send').disabled).toBe(false)
})
