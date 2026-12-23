import React from 'react'
import { Link } from 'react-router-dom'
import AIComponent from '../components/AIComponent.jsx'
import Difficulty from '../components/Difficulty.jsx'
import { SAMPLE_PROBLEMS } from '../sampleProblems.js'

export default function Problems({ userId }) {
    return (
        <div className="mx-auto max-w-5xl px-4 pb-24 pt-8">
            <h1 className="text-xl font-semibold">Problems</h1>
            <p className="mt-1 text-muted">Sample problems. The catalog is not available yet.</p>

            <ul className="mt-6 divide-y divide-line rounded border border-line bg-surface">
                {SAMPLE_PROBLEMS.map((problem) => (
                    <li key={problem.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-hover">
                        {/* The link covers the whole row */}
                        <Link to={`/problems/${problem.id}`} className="w-full font-medium after:absolute after:inset-0 sm:w-auto sm:flex-1">
                            {problem.title}
                        </Link>
                        <span className="text-muted sm:w-48">{problem.topics.join(', ')}</span>
                        <span className="sm:w-16"><Difficulty level={problem.difficulty} /></span>
                        <span className="text-muted sm:w-16">{problem.status}</span>
                    </li>
                ))}
            </ul>

            <div className="fixed bottom-4 right-4 z-10">
                <AIComponent userId={userId} />
            </div>
        </div>
    )
}
