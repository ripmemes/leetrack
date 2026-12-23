import React from 'react'

/** Read-only code with line numbers. `marked` underlines one line as an error. */
export default function CodeBlock({ code, marked }) {
    return (
        <pre className="overflow-x-auto py-3 font-mono text-[13px] leading-6">
            {code.trimEnd().split('\n').map((line, index) => (
                <div key={index} className="flex w-max pr-4">
                    <span aria-hidden="true" className="w-12 shrink-0 select-none pr-4 text-right text-muted">{index + 1}</span>
                    <code>
                        {line.slice(0, line.length - line.trimStart().length)}
                        <span className={index + 1 === marked ? 'underline decoration-danger decoration-wavy underline-offset-4' : ''}>
                            {line.trimStart() || ' '}
                        </span>
                    </code>
                </div>
            ))}
        </pre>
    )
}
