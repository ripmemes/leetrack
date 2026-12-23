import React, { useState } from 'react'
import { request } from '../api.js'
import { draftKey } from '../drafts.js'
import useAutosave from '../hooks/useAutosave.js'
import Markdown from './Markdown.jsx'
import SaveStatus from './SaveStatus.jsx'
import Switcher from './Switcher.jsx'

const MAX_NOTE = 50_000 // the server's limit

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
                <SaveStatus name="note" status={status} resolve={resolve} />
            </div>
        </div>
    )
}
