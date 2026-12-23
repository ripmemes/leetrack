import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import AIComponent from '../components/AIComponent.jsx'
import Difficulty from '../components/Difficulty.jsx'
import useLoad from '../hooks/useLoad.js'

const DIFFICULTIES = ['Easy', 'Medium', 'Hard']
const STATUSES = { new: 'New', started: 'Started', solved: 'Solved' }

function Filter({ label, value, onChange, options }) {
    return (
        <select aria-label={label} className="field w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">{label}: all</option>
            {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
    )
}

const asOptions = (values) => Object.fromEntries(values.map((value) => [value, value]))

function ProblemList({ problems }) {
    const [search, setSearch] = useState('')
    const [difficulty, setDifficulty] = useState('')
    const [topic, setTopic] = useState('')
    const [status, setStatus] = useState('')

    const topics = [...new Set(problems.flatMap((problem) => problem.topics))].sort()
    const text = search.trim().toLowerCase()
    const shown = problems.filter((problem) =>
        problem.title.toLowerCase().includes(text)
        && (!difficulty || problem.difficulty === difficulty)
        && (!topic || problem.topics.includes(topic))
        && (!status || problem.status === status))

    return (
        <>
            <div className="mt-5 flex flex-wrap gap-2">
                <input
                    type="search" aria-label="Search by title" placeholder="Search by title"
                    className="field min-w-0 basis-full sm:flex-1 sm:basis-0"
                    value={search} onChange={(e) => setSearch(e.target.value)}
                />
                <Filter label="Difficulty" value={difficulty} onChange={setDifficulty} options={asOptions(DIFFICULTIES)} />
                <Filter label="Topic" value={topic} onChange={setTopic} options={asOptions(topics)} />
                <Filter label="Status" value={status} onChange={setStatus} options={STATUSES} />
            </div>

            {shown.length === 0 ? (
                <p className="mt-4 text-muted">
                    {problems.length === 0 ? 'There are no problems yet. You can add your own.' : 'No problem matches. Change the search or the filters.'}
                </p>
            ) : (
                <ul className="mt-4 divide-y divide-line rounded border border-line bg-surface">
                    {shown.map((problem) => (
                        <li key={problem.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-hover">
                            {/* The link covers the whole row */}
                            <Link to={`/problems/${problem.id}`} className="w-full break-words font-medium after:absolute after:inset-0 sm:w-auto sm:min-w-0 sm:flex-1">
                                {problem.title}
                            </Link>
                            <span className="text-muted sm:w-48">{problem.private ? 'Private' : problem.topics.join(', ')}</span>
                            <span className="sm:w-16"><Difficulty level={problem.difficulty} /></span>
                            <span className="text-muted sm:w-16">{STATUSES[problem.status]}</span>
                        </li>
                    ))}
                </ul>
            )}
        </>
    )
}

export default function Problems({ userId }) {
    const { data, error } = useLoad('/problems')

    return (
        <div className="mx-auto max-w-5xl px-4 pb-24 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-semibold">Problems</h1>
                <Link to="/problems/new" className="btn btn-primary">Add problem</Link>
            </div>

            {error && <p role="alert" className="mt-4 text-danger">{error.message}</p>}
            {!error && !data && <p className="mt-4 text-muted">Loading...</p>}
            {data && <ProblemList problems={data} />}

            <div className="fixed bottom-4 right-4 z-10">
                <AIComponent userId={userId} />
            </div>
        </div>
    )
}
