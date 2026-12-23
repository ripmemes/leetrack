import React, { useState } from 'react'
import { request } from '../api.js'
import { draftKey } from '../drafts.js'
import useAutosave from '../hooks/useAutosave.js'
import Markdown from './Markdown.jsx'
import Switcher from './Switcher.jsx'

const MAX_NOTE = 50_000 // the server's limit

const MESSAGES = {
    loading: 'Loading...',
    saved: 'Saved',
    unsaved: 'Not saved yet',
    saving: 'Saving...',
    failed: 'Could not save. A copy is kept in this browser.',
    expired: 'Your session has expired. A copy is kept in this browser; log out and log in again to save it.',
    unavailable: 'Could not load the note. Unsaved changes stay in this browser.',
    conflict: 'This note was also changed elsewhere. Which version should be kept?',
}
const PROBLEMS = ['failed', 'expired', 'unavailable', 'conflict']

/** The user's Markdown note for one problem. Remount it for another problem. */
export default function Notes({ userId, problemId }) {
    const path = `/problems/${problemId}/note`
    const { value, status, edit, resolve } = useAutosave(
        draftKey(userId, 'note', problemId),
        () => request(path).then((note) => ({ value: note.content, updated_at: note.updated_at })),
        (content) => request(path, { method: 'PUT', body: { content } }).then((note) => note.updated_at),
    )
    const [mode, setMode] = useState('edit')
    const readOnly = status === 'loading' || status === 'unavailable'

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <Switcher label="Note view" options={{ edit: 'Edit', preview: 'Preview' }} value={mode} onChange={setMode} />
            <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
                {mode === 'edit' ? (
                    <textarea
                        aria-label="Notes"
                        className="field min-h-0 flex-1 resize-none leading-relaxed"
                        placeholder="Your notes. Markdown works."
                        maxLength={MAX_NOTE}
                        readOnly={readOnly}
                        value={value}
                        onChange={(e) => edit(e.target.value)}
                    />
                ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        {value.trim() ? <Markdown text={value} /> : <p className="text-muted">Nothing to preview.</p>}
                    </div>
                )}
                <p role="status" className={`text-xs ${PROBLEMS.includes(status) ? 'text-danger' : 'text-muted'}`}>
                    {MESSAGES[status]}
                </p>
                {status === 'conflict' && (
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn" onClick={() => resolve(true)}>Keep this text</button>
                        <button type="button" className="btn" onClick={() => resolve(false)}>Use the saved one</button>
                    </div>
                )}
            </div>
        </div>
    )
}
