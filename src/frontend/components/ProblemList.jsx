import React from 'react'
import { SEVERITY } from '../editor/markers.js'

/** What the linter and the type checker found. `onSelect` gets the problem the user picked. */
export default function ProblemList({ state, problems, onSelect }) {
    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            {state === 'failed' && (
                <p role="alert" className="px-4 py-2 text-danger">Some checks stopped working. Reload the page to start them again.</p>
            )}
            {state === 'loading' && <p className="px-4 py-2 text-muted">Loading the checks...</p>}
            {state === 'ready' && !problems.length && <p className="px-4 py-2 text-muted">No problems found.</p>}
            <ul>
                {problems.map((problem, index) => (
                    <li key={index}>
                        <button
                            type="button" onClick={() => onSelect(problem)}
                            className="flex w-full gap-3 px-4 py-1.5 text-left transition-colors hover:bg-hover"
                        >
                            <span className="w-14 shrink-0 text-muted">Line {problem.startLineNumber}</span>
                            <span className={`w-14 shrink-0 ${problem.severity === SEVERITY.error ? 'text-danger' : 'text-warning'}`}>
                                {problem.severity === SEVERITY.error ? 'Error' : 'Warning'}
                            </span>
                            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                                {problem.message}{' '}
                                <span className="text-xs text-muted">{problem.source ?? 'TypeScript'} {code(problem)}</span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    )
}

const code = ({ code }) => (typeof code === 'object' ? code?.value : code) // Monaco allows a code with a link
