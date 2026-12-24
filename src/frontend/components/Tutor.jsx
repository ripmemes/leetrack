import React, { useCallback, useEffect, useRef, useState } from 'react'
import { request } from '../api.js'
import Icon from './Icon.jsx'
import Markdown from './Markdown.jsx'

const HINTS = { nudge: 'Nudge', approach: 'Approach', pseudocode: 'Pseudocode', review: 'Review my solution' }
const MAX_MESSAGE = 10_000 // the server's limit

/**
 * The tutor chats about one problem. Remount it for another problem.
 * `getContext()` gives the user's work, which is sent with each question. Hints need `ready`, so
 * that they are not asked about code that has not arrived yet.
 */
export default function Tutor({ problemId, ready, getContext }) {
    const [chats, setChats] = useState([]) // conversation IDs, oldest first
    const [chat, setChat] = useState(null) // the open one, null for a new chat
    const [messages, setMessages] = useState([])
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(null) // null, 'loading' or 'sending'
    const [error, setError] = useState(null)
    const latest = useRef(0) // increases when the open chat changes, so late responses can be ignored
    const list = useRef(null)

    const open = useCallback(async (id) => {
        const current = ++latest.current
        setChat(id)
        setMessages([])
        setError(null)
        setBusy(id === null ? null : 'loading')
        if (id === null) return
        try {
            const loaded = await request(`/messages?conversation_id=${id}`)
            if (current === latest.current) setMessages(loaded)
        } catch (failure) {
            if (current === latest.current) setError(failure.message)
        }
        if (current === latest.current) setBusy(null)
    }, [])

    useEffect(() => {
        let ignore = false
        request(`/conversations?problem_id=${problemId}`)
            .then((found) => {
                if (ignore) return
                const ids = found.map((conversation) => conversation.id)
                setChats((prev) => [...new Set([...ids, ...prev])])
                // The last chat opens, unless the user has started on something else meanwhile
                if (ids.length && latest.current === 0) open(ids.at(-1))
            })
            .catch((failure) => !ignore && setError(failure.message))
        return () => { ignore = true }
    }, [problemId, open])

    useEffect(() => { list.current.scrollTop = list.current.scrollHeight }, [messages, busy])

    /** Sends a question or a hint; `shown` is how it appears in the chat. */
    async function send(question, shown) {
        latest.current += 1
        setBusy('sending')
        setError(null)
        setMessages((prev) => [...prev, { role: 'user', content: shown }])
        try {
            const answer = await request(`/ai${chat === null ? '' : `?convoId=${chat}`}`, {
                method: 'POST',
                body: { problem_id: problemId, ...getContext(), ...question },
            })
            setChat(answer.conversation_id)
            setChats((prev) => (prev.includes(answer.conversation_id) ? prev : [...prev, answer.conversation_id]))
            setMessages((prev) => [...prev, { role: 'assistant', content: answer.reply }])
        } catch (failure) {
            setMessages((prev) => prev.slice(0, -1))
            if (question.message) setDraft(question.message) // nothing typed is lost
            setError(failure.message)
        }
        setBusy(null)
    }

    function submit(event) {
        event.preventDefault()
        if (busy || !draft.trim()) return
        setDraft('')
        send({ message: draft }, draft)
    }

    async function remove() {
        if (!window.confirm('Delete this chat?')) return
        try {
            await request(`/deleteconvo?conversation_id=${chat}`, { method: 'DELETE' })
            setChats((prev) => prev.filter((id) => id !== chat))
            open(null)
        } catch (failure) {
            setError(failure.message)
        }
    }

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center gap-2 px-3 pt-3">
                <select
                    aria-label="Chat" className="field h-9 min-w-0 flex-1 py-0"
                    value={chat ?? ''} disabled={busy === 'sending'}
                    onChange={(e) => open(e.target.value ? Number(e.target.value) : null)}
                >
                    <option value="">New chat</option>
                    {chats.map((id, index) => <option key={id} value={id}>Chat {index + 1}</option>)}
                </select>
                <button
                    type="button" className="btn-icon hover:text-danger" aria-label="Delete chat" title="Delete chat"
                    disabled={chat === null || busy !== null} onClick={remove}
                >
                    <Icon name="trash" />
                </button>
            </div>

            <div ref={list} className="min-h-0 flex-1 overflow-y-auto p-3">
                {messages.length === 0 && !busy && (
                    <p className="text-muted">Ask for a hint, or ask a question. The tutor sees the problem and your code.</p>
                )}
                <ul aria-label="Messages" className="space-y-3">
                    {messages.map((message, index) => (
                        <li key={index} className={message.role === 'user' ? 'rounded bg-canvas px-3 py-2' : ''}>
                            <span className="sr-only">{message.role === 'user' ? 'You: ' : 'Tutor: '}</span>
                            {message.role === 'user'
                                ? <p className="whitespace-pre-wrap break-words">{message.content}</p>
                                : <Markdown text={message.content} images={false} />}
                        </li>
                    ))}
                </ul>
                <p role="status" className="mt-2 text-muted">
                    {busy === 'loading' && 'Loading...'}
                    {busy === 'sending' && 'The tutor is thinking...'}
                </p>
                {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
            </div>

            <div className="flex shrink-0 flex-col gap-2 border-t border-line p-3">
                <div className="flex flex-wrap gap-2">
                    {Object.entries(HINTS).map(([hint, name]) => (
                        <button
                            key={hint} type="button" className="btn" disabled={!ready || busy !== null}
                            onClick={() => send({ hint }, name)}
                        >
                            {name}
                        </button>
                    ))}
                </div>
                <form className="flex gap-2" onSubmit={submit}>
                    <input
                        aria-label="Message to the tutor" className="field min-w-0 flex-1" placeholder="Ask a question"
                        maxLength={MAX_MESSAGE} value={draft} onChange={(e) => setDraft(e.target.value)}
                    />
                    <button type="submit" className="btn" disabled={busy !== null || !draft.trim()}>Send</button>
                </form>
                <p className="text-xs text-muted">Your code, test results, found problems and messages are sent to Groq.</p>
            </div>
        </div>
    )
}
