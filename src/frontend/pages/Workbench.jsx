import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CodeBlock from '../components/CodeBlock.jsx'
import Difficulty from '../components/Difficulty.jsx'
import Icon from '../components/Icon.jsx'
import Splitter from '../components/Splitter.jsx'
import Switcher from '../components/Switcher.jsx'
import { SAMPLE_PROBLEMS } from '../sampleProblems.js'

const LANGUAGES = { python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript' }
const HINTS = ['Nudge', 'Approach', 'Pseudocode', 'Review my solution']

function PanelToggle({ side, label, open, onToggle }) {
    return (
        <button
            type="button"
            className={`btn-icon ${open ? 'text-ink' : ''}`}
            aria-label={label}
            aria-pressed={open}
            title={`${open ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            onClick={onToggle}
        >
            <Icon name={side} />
        </button>
    )
}

export default function Workbench() {
    const { id } = useParams()
    const problem = SAMPLE_PROBLEMS.find((item) => String(item.id) === id)

    const [language, setLanguage] = useState('python')
    const [sizes, setSizes] = useState({ left: 26, right: 24, bottom: 28 }) // percent
    const [open, setOpen] = useState({ left: true, right: true, bottom: true })
    const [view, setView] = useState('code') // the panel shown on narrow screens
    const [output, setOutput] = useState('tests')
    const [side, setSide] = useState('notes')

    if (!problem) {
        return (
            <div className="mx-auto max-w-5xl px-4 py-8">
                <h1 className="text-xl font-semibold">Problem not found</h1>
                <p className="mt-2"><Link to="/problems" className="link">Go to all problems</Link></p>
            </div>
        )
    }

    const toggle = (panel) => setOpen((prev) => ({ ...prev, [panel]: !prev[panel] }))
    const resize = (panel) => (size) => setSizes((prev) => ({ ...prev, [panel]: size }))
    // Hidden panels stay mounted, so they keep their content
    const visibility = (name, panel) =>
        `${view === name ? 'flex' : 'hidden'} ${!panel || open[panel] ? 'lg:flex' : 'lg:hidden'}`

    return (
        <div className="flex h-full flex-col">
            <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-2 py-1.5">
                <Link to="/problems" className="btn-icon" aria-label="Back to problems" title="Back to problems">
                    <Icon name="back" />
                </Link>
                <h1 className="mr-auto font-semibold">{problem.title}</h1>
                <select
                    aria-label="Language"
                    className="field h-8 w-auto py-0"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                >
                    {Object.entries(LANGUAGES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
                <button type="button" className="btn btn-primary" disabled>Run tests</button>
                <div className="hidden lg:flex">
                    <PanelToggle side="left" label="Problem panel" open={open.left} onToggle={() => toggle('left')} />
                    <PanelToggle side="bottom" label="Results panel" open={open.bottom} onToggle={() => toggle('bottom')} />
                    <PanelToggle side="right" label="Notes and tutor panel" open={open.right} onToggle={() => toggle('right')} />
                </div>
            </header>

            <Switcher
                label="Panel" className="bg-surface lg:hidden"
                options={{ problem: 'Problem', code: 'Code', side: 'Notes and tutor' }}
                value={view} onChange={setView}
            />

            <div className="flex min-h-0 flex-1">
                <section
                    aria-label="Problem"
                    style={{ '--size': `${sizes.left}%` }}
                    className={`${visibility('problem', 'left')} w-full shrink-0 flex-col overflow-y-auto bg-surface p-4 lg:w-[var(--size)]`}
                >
                    <p className="text-muted"><Difficulty level={problem.difficulty} /> · {problem.topics.join(', ')}</p>
                    <p className="mt-3 max-w-prose leading-relaxed">{problem.summary}</p>
                    {problem.examples.map((example, index) => (
                        <div key={index} className="mt-5">
                            <h2 className="font-semibold">Example {index + 1}</h2>
                            <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded bg-canvas p-3">
                                <dt className="text-muted">Input</dt>
                                <dd className="break-words font-mono text-[13px]">{example.input}</dd>
                                <dt className="text-muted">Result</dt>
                                <dd className="break-words font-mono text-[13px]">{example.output}</dd>
                            </dl>
                        </div>
                    ))}
                </section>
                {open.left && (
                    <Splitter side="left" label="Resize problem panel" className="hidden lg:block" value={sizes.left} onChange={resize('left')} />
                )}

                <div className={`${visibility('code')} min-w-0 flex-1 flex-col`}>
                    <section aria-label="Code" className="min-h-0 flex-1 overflow-auto bg-surface">
                        <CodeBlock code={problem.starter[language]} />
                        <p className="px-4 text-muted">Read-only preview. The editor is not available yet.</p>
                    </section>
                    <Splitter
                        side="bottom" label="Resize results panel" className={open.bottom ? '' : 'lg:hidden'}
                        value={sizes.bottom} onChange={resize('bottom')}
                    />
                    <section
                        aria-label="Results"
                        style={{ height: `${sizes.bottom}%` }}
                        className={`flex shrink-0 flex-col bg-surface ${open.bottom ? '' : 'lg:hidden'}`}
                    >
                        <Switcher
                            label="Results" options={{ tests: 'Tests', problems: 'Problems' }}
                            value={output} onChange={setOutput}
                        />
                        <p className="overflow-y-auto p-4 text-muted">
                            {output === 'tests'
                                ? 'Running tests is not available yet.'
                                : 'Linting and type checking are not available yet.'}
                        </p>
                    </section>
                </div>

                {open.right && (
                    <Splitter side="right" label="Resize notes and tutor panel" className="hidden lg:block" value={sizes.right} onChange={resize('right')} />
                )}
                <section
                    aria-label="Notes and tutor"
                    style={{ '--size': `${sizes.right}%` }}
                    className={`${visibility('side', 'right')} w-full shrink-0 flex-col bg-surface lg:w-[var(--size)]`}
                >
                    <Switcher
                        label="Notes or tutor" options={{ notes: 'Notes', tutor: 'Tutor' }}
                        value={side} onChange={setSide}
                    />
                    {side === 'notes' ? (
                        <div className="flex min-h-0 flex-1 flex-col p-3">
                            <textarea
                                aria-label="Notes" disabled
                                className="field min-h-0 flex-1 resize-none leading-relaxed"
                                placeholder="Notes are not available yet."
                            />
                        </div>
                    ) : (
                        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
                            <p className="flex-1 overflow-y-auto text-muted">
                                The tutor is not available here yet. You can use the chat on the{' '}
                                <Link to="/problems" className="link">problems page</Link>.
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {HINTS.map((hint) => <button key={hint} type="button" className="btn" disabled>{hint}</button>)}
                            </div>
                            <input aria-label="Message to the tutor" className="field" placeholder="Ask a question" disabled />
                            <p className="text-xs text-muted">Your code and messages are sent to Groq.</p>
                        </div>
                    )}
                </section>
            </div>
        </div>
    )
}
