import React from 'react'
import { Link } from 'react-router-dom'
import CodeBlock from '../components/CodeBlock.jsx'

const EXAMPLE = `def binary_search(items: list[int], target: int) -> int:
    low, high = 0, len(items)
    while low < high:
        mid = (low + high) / 2
        if items[mid] == target:
            return mid`

export default function Landing() {
    return (
        <div className="mx-auto max-w-5xl px-4 py-12 md:py-20">
            <h1 className="max-w-2xl text-balance text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
                Practice coding problems and see why your code is wrong
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
                Leetrack is an editor with linting, type checking, tests and notes, for Python, JavaScript
                and TypeScript. Its tutor reads your code and gives you hints, never the solution.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/register" className="btn btn-primary px-4 py-2">Create account</Link>
                <Link to="/login" className="btn px-4 py-2">Log in</Link>
            </div>

            <figure className="mt-14">
                <div className="grid overflow-hidden rounded border border-line bg-surface md:grid-cols-[3fr_2fr]">
                    <div className="min-w-0">
                        <CodeBlock code={EXAMPLE} marked={5} />
                        <p className="border-t border-line px-4 py-3 text-danger">
                            Line 5: a list index must be an int, but <code className="font-mono">mid</code> is a float.
                        </p>
                    </div>
                    <div className="border-t border-line p-5 md:border-l md:border-t-0">
                        <h2 className="font-semibold">Tutor</h2>
                        <p className="mt-2 leading-relaxed">
                            The index is used in line 5, but it gets its type in line 4. What does{' '}
                            <code className="font-mono">/</code> return when both numbers are whole?
                        </p>
                    </div>
                </div>
                <figcaption className="mt-3 text-muted">
                    Example: the type checker finds the symptom, and the tutor asks about the cause.
                </figcaption>
            </figure>
        </div>
    )
}
