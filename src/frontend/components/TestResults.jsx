import React from 'react'

const STATUS = {
    passed: ['Passed', 'text-success'],
    failed: ['Failed', 'text-danger'],
    error: ['Error', 'text-danger'],
    stopped: ['Too slow', 'text-danger'],
    skipped: ['Not run', 'text-muted'],
}

export function Row({ label, children, className = '' }) {
    return (
        <>
            <dt className="text-muted">{label}</dt>
            <dd className={`whitespace-pre-wrap break-words font-mono text-[13px] ${className}`}>{children}</dd>
        </>
    )
}

export const Rows = ({ children }) => (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded bg-canvas p-3">{children}</dl>
)

/** The state of a test run: idle, starting, running, failed, or done with a report from runner.js. */
export default function TestResults({ state, report, language, params }) {
    const passed = report?.tests.filter((test) => test.status === 'passed').length
    const all = report?.tests.length
    const message = {
        idle: 'Run the tests to see the results here.',
        starting: `Starting ${language}...`,
        running: 'Running the tests...',
        failed: `${language} could not be started. Check your connection and run the tests again.`,
        done: report?.error ? 'The code stopped before the tests.' : passed === all ? `All ${all} tests passed.` : `${passed} of ${all} tests passed.`,
    }[state]
    const color = state === 'failed' || report?.error ? 'text-danger' : !report ? 'text-muted' : passed === all ? 'text-success' : ''
    const firstProblem = report?.tests.findIndex((test) => test.status !== 'passed')

    return (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
            <p role="status" className={color}>{message}</p>
            {report && (report.error || report.output) && (
                <div className="mt-2">
                    <Rows>
                        {report.error && <Row label="Error" className="text-danger">{report.error}</Row>}
                        {report.output && <Row label="Output">{report.output}</Row>}
                    </Rows>
                </div>
            )}
            {report && !report.error && (
                <ul className="mt-2">
                    {report.tests.map((test, index) => (
                        <li key={index}>
                            <details open={index === firstProblem}>
                                <summary className="cursor-pointer rounded py-1 transition-colors hover:bg-hover">
                                    Test {index + 1} <span className={`ml-2 ${STATUS[test.status][1]}`}>{STATUS[test.status][0]}</span>
                                </summary>
                                <Rows>
                                    <Row label="Input">{test.args.map((arg, i) => `${params[i]} = ${arg}`).join('\n')}</Row>
                                    <Row label="Expected">{test.expected}</Row>
                                    {test.actual !== undefined && <Row label="Actual">{test.actual}</Row>}
                                    {test.error && <Row label="Error" className="text-danger">{test.error}</Row>}
                                    {test.output && <Row label="Output">{test.output}</Row>}
                                </Rows>
                            </details>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
