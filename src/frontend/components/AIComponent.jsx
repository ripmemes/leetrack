import React, { useCallback, useEffect, useRef, useState } from 'react'
import { API_URL } from '../api.js'
import Icon from './Icon.jsx'

const requestError = (response, fallback) =>
    new Error(response.status === 401 ? 'Your session has expired. Please log out and log in again.' : fallback)

function AIComponent({ userId }) {
    const [conversations, setConversations] = useState([])
    const [convoMsgs, setConvoMsgs] = useState(null)
    const [message, setMessage] = useState('')
    const [isOpen, setIsOpen] = useState(false) // Hide or show AI Dialog box
    const [isMinimized, setIsMinimized] = useState(false)
    const [menuOpen, setMenuOpen] = useState(true) // Hide or show conversations menu
    const [submitting, setSubmitting] = useState(false)
    const [loadingMsgs, setLoadingMsgs] = useState(false)
    const [error, setError] = useState(null) // changed to null

    const convoId = useRef(null) // the open conversation, null until the server creates one
    const loadId = useRef(0) // increases when the open chat changes, so late responses can be ignored

    const fetchConversations = useCallback(async () => {
        try {
            const response = await fetch(`${API_URL}/conversations`, {
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                method: 'GET'
            })

            if (!response.ok) {
                throw new Error('Could not fetch conversations')
            }

            const result = await response.json()
            setConversations(result || [])
        } catch (err) {
            console.error('Error fetching conversations', err)
            setConversations([])
        }
    }, [])

    useEffect(() => {
        if (isOpen && userId) {
            fetchConversations()
        }
    }, [isOpen, userId, fetchConversations])

    const closeConversation = () => {
        loadId.current += 1
        convoId.current = null
        setConvoMsgs(null)
        setLoadingMsgs(false)
    }

    const openConversation = async (conversationId) => {
        const currentLoad = ++loadId.current
        convoId.current = conversationId
        setConvoMsgs(null)
        setError(null)
        setLoadingMsgs(true)

        try {
            const response = await fetch(
                `${API_URL}/messages?conversation_id=${conversationId}`,
                {
                    method: 'GET',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            )

            if (!response.ok) {
                throw requestError(response, 'Network response was not ok')
            }

            const res = await response.json()
            if (currentLoad !== loadId.current) return
            setConvoMsgs(res)
        } catch (err) {
            if (currentLoad !== loadId.current) return
            console.error('Error fetching messages for this conversation', err)
            setError(err)
        } finally {
            if (currentLoad === loadId.current) setLoadingMsgs(false)
        }
    }

    const deleteConversation = async (conversationId) => {
        try {
            const response = await fetch(
                `${API_URL}/deleteconvo?conversation_id=${conversationId}`,
                {
                    method: 'DELETE',
                    credentials: 'include'
                }
            )

            if (!response.ok) {
                const errorMsg = await response.json()['error']
                throw new Error(errorMsg || 'Could not delete conversation')
            }

            if (conversationId === convoId.current) {
                closeConversation()
            }

            setConversations((prev) => prev.filter((msg) => msg.id !== conversationId))
        } catch (err) {
            console.error('Error deleting conversation: ', err)
        }
    }

    const handleChange = (e) => {
        setMessage(e.target.value)
    }

    const sendMessage = async (e) => {
        e.preventDefault()
        setSubmitting(true)
        setError(null)

        try {
            const query = convoId.current === null ? '' : `?convoId=${convoId.current}`
            const response = await fetch(`${API_URL}/ai${query}`, {
                method: 'POST',
                credentials: 'include',
                body: JSON.stringify({ message, problem_id: 1 }),
                headers: {
                    'Content-Type': 'application/json'
                }
            })

            if (!response.ok) {
                throw requestError(response, 'Network response was not ok')
            }

            const result = await response.json()
            convoId.current = result.conversation_id
            const qna = [
                { role: 'user', content: message },
                { role: 'assistant', content: result.reply }
            ]

            setConvoMsgs((prev) => (prev === null ? qna : [...prev, ...qna]))
            setConversations((prev) => {
                if (prev.some((item) => item.id === result.conversation_id)) {
                    return prev
                }

                return [
                    ...prev,
                    {
                        id: result.conversation_id,
                        created_at: new Date(),
                        user_id: userId,
                        problem_id: 1
                    }
                ]
            })
        } catch (err) {
            console.error(err)
            setError(err)
        } finally {
            setSubmitting(false)
            setMessage('')
        }
    }

    const renderConvoMenu = () => (
        <div className="w-32 shrink-0 overflow-y-auto border-r border-line p-2">
            <p className="mb-2 font-semibold">Chats</p>
            <ul>
                {conversations.map((convo) => (
                    <li key={convo.id}>
                        <div className="flex items-center justify-between gap-2">
                            <button
                                className="flex-1 text-left hover:text-accent"
                                disabled={submitting}
                                onClick={() => openConversation(convo.id)}
                            >
                                Chat #{convo.id}
                            </button>
                            <button
                                className="btn-icon hover:text-danger"
                                onClick={() => deleteConversation(convo.id)}
                                disabled={submitting}
                                aria-label="Delete conversation"
                            >
                                <Icon name="trash" />
                            </button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    )

    const renderChatBox = () => {
        if (!convoMsgs || convoMsgs.length === 0) {
            return (
                <div className="flex h-full items-center justify-center text-muted">
                    {loadingMsgs ? 'Loading...' : 'Start a new conversation'}
                </div>
            )
        }

        return (
            <div className="h-full overflow-y-auto p-3">
                <ul className="space-y-2">
                    {convoMsgs.map((msg, index) => (
                        <li key={`${msg.role}-${index}`} className={`flex ${msg.role === 'assistant' ? 'justify-start' : 'justify-end'}`}>
                            <div
                                className={`max-w-[80%] rounded px-3 py-2 ${
                                    msg.role === 'assistant'
                                        ? 'bg-hover text-ink'
                                        : 'bg-accent text-on-accent'
                                }`}
                            >
                                {msg.content}
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        )
    }

    return (
        <div className="relative">
            {!isOpen ? (
                <button
                    onClick={() => {
                        setIsOpen(true)
                        setIsMinimized(false)
                        setMenuOpen(true)
                        fetchConversations()
                    }}
                    className="btn px-4 py-2 shadow-lg"
                >
                    <Icon name="chat" />
                    Chat with AI Assistant
                </button>
            ) : (
                <div className="w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded border border-line bg-surface shadow-lg">
                    <div className="flex items-center justify-between border-b border-line px-3 py-2">
                        <p className="font-semibold">AI Assistant</p>
                        <div className="flex items-center gap-2">
                            <button
                                className="btn"
                                onClick={() => setIsMinimized((prev) => !prev)}
                            >
                                {isMinimized ? 'Open' : 'Minimize'}
                            </button>
                            <button
                                className="btn"
                                onClick={() => setIsOpen(false)}
                            >
                                Hide
                            </button>
                        </div>
                    </div>

                    {!isMinimized && (
                        <>
                            <div className="flex h-[420px]">
                                {menuOpen && renderConvoMenu()}
                                <div className="min-w-0 flex-1">{renderChatBox()}</div>
                            </div>

                            <div className="border-t border-line p-3">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <button
                                        className="font-medium text-muted hover:text-ink"
                                        onClick={() => setMenuOpen((prev) => !prev)}
                                    >
                                        {menuOpen ? 'Hide chats' : 'Show chats'}
                                    </button>
                                    <button
                                        className="font-medium text-muted hover:text-ink"
                                        disabled={submitting}
                                        onClick={closeConversation}
                                    >
                                        New chat
                                    </button>
                                </div>

                                <form className="flex gap-2" onSubmit={sendMessage}>
                                    <input
                                        type="text"
                                        value={message}
                                        onChange={handleChange}
                                        disabled={submitting}
                                        className="field min-w-0 flex-1"
                                        placeholder="Ask the AI..."
                                    />
                                    <button
                                        type="submit"
                                        disabled={submitting || loadingMsgs || message.trim() === ''}
                                        className="btn btn-primary"
                                    >
                                        {submitting ? '...' : 'Send'}
                                    </button>
                                </form>
                            </div>
                        </>
                    )}

                    {error && (
                        <div className="border-t border-danger px-3 py-2 text-danger">
                            Error: {error.message}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default AIComponent