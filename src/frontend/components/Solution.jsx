import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { request } from '../api.js'
import { draftKey } from '../drafts.js'
import useAutosave from '../hooks/useAutosave.js'
import { nameIn } from '../names.js'
import SaveStatus from './SaveStatus.jsx'

const MAX_CODE = 50_000 // the server's limit

/**
 * The user's code for one problem in one language. Remount it for another problem or language.
 * `onReady` is called once the code is there. The ref offers `goTo(problem)`, `getCode()` and `markSolved()`.
 * The notebook's props are described in Notebook.jsx.
 */
export default function Solution({ ref, userId, problem, language, notebook, cellRun, onRunTo, onChecks, onReady }) {
    const path = `/problems/${problem.id}/solutions`
    const solved = useRef(false)
    const codeEditor = useRef(null)
    const { value, status, edit, resave, resolve } = useAutosave(
        draftKey(userId, 'solution', problem.id, language),
        () => request(path).then(({ [language]: saved }) => ({
            value: saved?.code ?? problem.starter[language],
            updated_at: saved?.updated_at ?? null,
        })),
        (code) => request(`${path}/${language}`, {
            method: 'PUT',
            body: { code, ...(solved.current && { solved: true }) }, // the server keeps an earlier mark
        }).then((saved) => saved.updated_at),
    )
    const [editor, setEditor] = useState({})

    useEffect(() => {
        let ignore = false
        import('./CodeEditor.jsx')
            .then((module) => !ignore && setEditor({ Component: module.default }))
            .catch((error) => {
                console.error('Could not load the editor:', error)
                if (!ignore) setEditor({ failed: true })
            })
        return () => { ignore = true }
    }, [])

    // The first text is known before the editor opens, so that undo cannot remove it
    const ready = editor.Component && status !== 'loading'
    useEffect(() => { if (ready) onReady() }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

    useImperativeHandle(ref, () => ({
        goTo: (found) => codeEditor.current?.goTo(found),
        getCode: () => value,
        markSolved() {
            solved.current = true
            resave()
        },
    }), [value, resave])

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1">
                {ready && (
                    <editor.Component
                        ref={codeEditor} language={language} functionName={nameIn(language, problem.signature.name)}
                        value={value} readOnly={status === 'unavailable'} onChange={edit} onChecks={onChecks}
                        notebook={notebook} cellRun={cellRun} onRunTo={onRunTo}
                    />
                )}
                {editor.failed && (
                    <p role="alert" className="p-4 text-danger">The editor could not be loaded. Reload the page to try again.</p>
                )}
            </div>
            <div className="flex shrink-0 flex-col gap-2 border-t border-line px-3 py-1.5">
                {value.length > MAX_CODE && (
                    <p role="alert" className="text-xs text-danger">
                        The code is longer than {MAX_CODE.toLocaleString('en')} characters, so it cannot be saved.
                    </p>
                )}
                <SaveStatus name="solution" status={status} resolve={resolve} />
            </div>
        </div>
    )
}
