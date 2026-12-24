import React, { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Difficulty from '../components/Difficulty.jsx'
import Icon from '../components/Icon.jsx'
import Markdown from '../components/Markdown.jsx'
import Notes from '../components/Notes.jsx'
import ProblemList from '../components/ProblemList.jsx'
import Solution from '../components/Solution.jsx'
import Splitter from '../components/Splitter.jsx'
import Switcher from '../components/Switcher.jsx'
import TestResults from '../components/TestResults.jsx'
import Tutor from '../components/Tutor.jsx'
import useLoad from '../hooks/useLoad.js'
import { nameIn } from '../names.js'
import createRunner from '../runner/runner.js'

const LANGUAGES = { python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript' }
const EXAMPLES = 3
const NOT_RUN = { state: 'idle', report: null }
const NO_CHECKS = { state: 'loading', problems: [] }
// How much of the work goes to the tutor; the server shortens it further
const SENT = { code: 20_000, failures: 3, diagnostics: 20, text: 1_000 }

/** The tests of a run that did not pass, one text each. `params` are the parameter names. */
function describeFailures(report, params) {
    if (!report) return []
    if (report.error) return [`The code stopped before the tests: ${report.error}`]
    return report.tests
        .filter((test) => test.status !== 'passed' && test.status !== 'skipped')
        .map((test) => [
            `Input: ${test.args.map((arg, i) => `${params[i]} = ${arg}`).join(', ')}`,
            `Expected: ${test.expected}`,
            test.actual !== undefined && `Actual: ${test.actual}`,
            test.error && `Error: ${test.error}`,
            test.status === 'stopped' && 'Stopped because it took too long.',
        ].filter(Boolean).join('\n'))
}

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

function Message({ title, children }) {
    return (
        <div className="mx-auto max-w-5xl px-4 py-8">
            <h1 className="text-xl font-semibold">{title}</h1>
            {children}
            <p className="mt-2"><Link to="/problems" className="link">Go to all problems</Link></p>
        </div>
    )
}

export default function Workbench({ userId }) {
    const { id } = useParams()
    // The key starts every panel anew for another problem
    return <LoadProblem key={id} id={id} userId={userId} />
}

function LoadProblem({ id, userId }) {
    const { data, error } = useLoad(`/problems/${encodeURIComponent(id)}`)
    if (error?.status === 404) return <Message title="Problem not found" />
    if (error) return <Message title="Could not load the problem"><p role="alert" className="mt-2 text-danger">{error.message}</p></Message>
    if (!data) return <p className="p-4 text-muted">Loading...</p>
    return <Panels problem={data} userId={userId} />
}

function Panels({ problem, userId }) {
    const [language, setLanguage] = useState('python')
    const [sizes, setSizes] = useState({ left: 26, right: 24, bottom: 28 }) // percent
    const [open, setOpen] = useState({ left: true, right: true, bottom: true })
    const [view, setView] = useState('code') // the panel shown on narrow screens
    const [output, setOutput] = useState('tests')
    const [side, setSide] = useState('notes')
    const [checks, setChecks] = useState(NO_CHECKS)
    const [ready, setReady] = useState(false) // whether there is code to run
    const [run, setRun] = useState(NOT_RUN)
    const [mode, setMode] = useState('editor')
    const [cellRun, setCellRun] = useState(null) // the last "Run to here" of the notebook
    const editor = useRef(null)
    const runner = useRef(null)

    const params = problem.signature.params.map((param) => nameIn(language, param.name))

    /** What the tutor gets to see besides the problem. */
    function tutorContext() {
        if (!ready) return {}
        const code = editor.current.getCode()
        // Results of an older version of the code would mislead
        const failures = describeFailures(run.code === code ? run.report : null, params)
        return {
            language,
            code: code.slice(0, SENT.code),
            failures: failures.slice(0, SENT.failures).map((text) => text.slice(0, SENT.text)),
            diagnostics: checks.problems.slice(0, SENT.diagnostics).map((found) =>
                `Line ${found.startLineNumber}: ${found.message} (${found.source})`.slice(0, SENT.text)),
        }
    }

    useEffect(() => {
        const current = runner.current = createRunner(language)
        return () => current.close()
    }, [language])

    const changeLanguage = (next) => {
        setLanguage(next)
        setChecks(NO_CHECKS)
        setReady(false)
        setRun(NOT_RUN)
        setCellRun(null)
    }

    async function runTests() {
        const current = runner.current
        const show = (next) => { if (runner.current === current) setRun(next) } // the language may have changed
        setOutput('tests')
        setView('code')
        setOpen((prev) => ({ ...prev, bottom: true }))
        setRun({ state: 'starting', report: null })
        const code = editor.current.getCode()
        try {
            const report = await current.run(
                code, nameIn(language, problem.signature.name), problem.tests,
                () => show({ state: 'running', report: null }),
            )
            show(report ? { state: 'done', report, code } : NOT_RUN)
            if (!report?.tests.length || runner.current !== current) return
            if (report.tests.every((test) => test.status === 'passed')) editor.current.markSolved()
        } catch (error) {
            console.error('Could not run the tests:', error)
            show({ state: 'failed', report: null })
        }
    }

    async function runTo(cell, code) {
        const current = runner.current
        const show = (next) => { if (runner.current === current) setCellRun(next && { cell, ...next }) }
        const name = LANGUAGES[language]
        show({ busy: true, message: `Starting ${name}...` })
        try {
            const report = await current.run(code, null, [], () => show({ busy: true, message: 'Running...' }))
            show(report && {
                report,
                message: report.error || report.output ? 'Result of the code up to here' : 'The code up to here ran without output.',
            })
        } catch (error) {
            console.error('Could not run the code:', error)
            show({ failed: true, message: `${name} could not be started. Check your connection and run the cell again.` })
        }
    }
    const running = run.state === 'starting' || run.state === 'running' || Boolean(cellRun?.busy)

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
                <h1 className="mr-auto min-w-0 break-words font-semibold">{problem.title}</h1>
                {problem.private && <Link to={`/problems/${problem.id}/edit`} className="btn">Edit</Link>}
                <select
                    aria-label="Language"
                    className="field h-8 w-auto py-0"
                    value={language}
                    onChange={(e) => changeLanguage(e.target.value)}
                >
                    {Object.entries(LANGUAGES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
                <button
                    type="button" className="btn btn-primary" disabled={!ready}
                    onClick={running ? () => runner.current.stop() : runTests}
                >
                    {running ? 'Stop' : 'Run tests'}
                </button>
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
                    <p className="text-muted">
                        {problem.private ? 'Private' : <><Difficulty level={problem.difficulty} /> · {problem.topics.join(', ')}</>}
                    </p>
                    <div className="mt-3 max-w-prose">
                        <Markdown text={problem.summary} />
                    </div>
                    {problem.tests.slice(0, EXAMPLES).map((test, index) => (
                        <div key={index} className="mt-5">
                            <h2 className="font-semibold">Example {index + 1}</h2>
                            <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded bg-canvas p-3">
                                <dt className="text-muted">Input</dt>
                                <dd className="break-words font-mono text-[13px]">
                                    {problem.signature.params.map((param, i) => `${param.name} = ${JSON.stringify(test.args[i])}`).join(', ')}
                                </dd>
                                <dt className="text-muted">Result</dt>
                                <dd className="break-words font-mono text-[13px]">{JSON.stringify(test.expected)}</dd>
                            </dl>
                        </div>
                    ))}
                    {problem.link && (
                        <p className="mt-5">
                            <a href={problem.link} target="_blank" rel="noopener noreferrer" className="link">Source</a>
                        </p>
                    )}
                    {problem.credit && <p className="mt-2 text-xs text-muted">{problem.credit}</p>}
                </section>
                {open.left && (
                    <Splitter side="left" label="Resize problem panel" className="hidden lg:block" value={sizes.left} onChange={resize('left')} />
                )}

                <div className={`${visibility('code')} min-w-0 flex-1 flex-col`}>
                    <section aria-label="Code" className="flex min-h-0 flex-1 flex-col bg-surface">
                        <Switcher label="Code view" options={{ editor: 'Editor', notebook: 'Notebook' }} value={mode} onChange={setMode} />
                        <Solution
                            key={language} ref={editor} userId={userId} problem={problem} language={language}
                            onChecks={setChecks} onReady={() => setReady(true)}
                            notebook={mode === 'notebook'} cellRun={cellRun} onRunTo={running ? null : runTo}
                        />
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
                            label="Results" options={{ tests: 'Tests', problems: checks.problems.length ? `Problems (${checks.problems.length})` : 'Problems' }}
                            value={output} onChange={setOutput}
                        />
                        {output === 'tests'
                            ? <TestResults {...run} language={LANGUAGES[language]} params={params} />
                            : <ProblemList {...checks} onSelect={(problem) => editor.current?.goTo(problem)} />}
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
                    {/* Stays mounted, so that switching to the tutor does not reload the note */}
                    <div className={`min-h-0 flex-1 flex-col ${side === 'notes' ? 'flex' : 'hidden'}`}>
                        <Notes userId={userId} problemId={problem.id} />
                    </div>
                    <div className={`min-h-0 flex-1 flex-col ${side === 'tutor' ? 'flex' : 'hidden'}`}>
                        <Tutor problemId={problem.id} ready={ready} getContext={tutorContext} />
                    </div>
                </section>
            </div>
        </div>
    )
}
