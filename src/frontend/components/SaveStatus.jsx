import React from 'react'

const MESSAGES = {
    loading: () => 'Loading...',
    saved: () => 'Saved',
    unsaved: () => 'Not saved yet',
    saving: () => 'Saving...',
    failed: () => 'Could not save. A copy is kept in this browser.',
    expired: () => 'Your session has expired. A copy is kept in this browser; log out and log in again to save it.',
    unavailable: (name) => `Could not load the ${name}. Unsaved changes stay in this browser.`,
    conflict: (name) => `This ${name} was also changed elsewhere. Which version should be kept?`,
}
const PROBLEMS = ['failed', 'expired', 'unavailable', 'conflict']

/** Says how far `useAutosave` got, and lets the user end a conflict. `name` is what is being saved. */
export default function SaveStatus({ name, status, resolve }) {
    return (
        <>
            <p role="status" className={`text-xs ${PROBLEMS.includes(status) ? 'text-danger' : 'text-muted'}`}>
                {MESSAGES[status](name)}
            </p>
            {status === 'conflict' && (
                <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn" onClick={() => resolve(true)}>Keep this text</button>
                    <button type="button" className="btn" onClick={() => resolve(false)}>Use the saved one</button>
                </div>
            )}
        </>
    )
}
