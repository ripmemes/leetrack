import React, { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { request } from '../api.js'
import { draftKey, readDraft, removeDraft, writeDraft } from '../drafts.js'
import Icon from '../components/Icon.jsx'
import useLoad from '../hooks/useLoad.js'

const TYPES = ['int', 'float', 'str', 'bool', 'list[int]', 'list[str]', 'list[list[int]]', 'dict[str, int]', 'int | None']

const BLANK = {
    title: '', link: '', summary: '', name: '', returns: '',
    params: [{ name: '', type: '' }],
    tests: [{ args: '', expected: '' }],
}

const fromProblem = (problem) => ({
    title: problem.title,
    link: problem.link ?? '',
    summary: problem.summary,
    name: problem.signature.name,
    returns: problem.signature.returns,
    params: problem.signature.params,
    tests: problem.tests.map((test) => ({ args: JSON.stringify(test.args), expected: JSON.stringify(test.expected) })),
})

function parseJson(text, what) {
    try {
        return JSON.parse(text)
    } catch {
        throw new Error(`${what} is not valid JSON.`)
    }
}

/** The request body. The server checks everything else and says what is wrong. */
const toBody = (form) => ({
    title: form.title,
    link: form.link.trim() || null,
    summary: form.summary,
    signature: { name: form.name.trim(), params: form.params, returns: form.returns },
    tests: form.tests.map((test, index) => ({
        args: parseJson(test.args, `Test ${index + 1}: the arguments field`),
        expected: parseJson(test.expected, `Test ${index + 1}: the expected result`),
    })),
})

function Field({ label, hint, children }) {
    return (
        <label className="block">
            <span className="mb-1 block font-medium">{label}</span>
            {children}
            {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
        </label>
    )
}

function Editor({ userId, id, initial }) {
    const navigate = useNavigate()
    const key = draftKey(userId, 'problem', id ?? 'new')
    const [form, setForm] = useState(() => readDraft(key) ?? initial)
    const [restored, setRestored] = useState(() => readDraft(key) !== null)
    const [error, setError] = useState(null)
    const [busy, setBusy] = useState(false)

    const change = (next) => {
        setForm(next)
        writeDraft(key, next)
    }
    const set = (name) => (e) => change({ ...form, [name]: e.target.value })
    const setRow = (list, index, name) => (e) =>
        change({ ...form, [list]: form[list].map((row, i) => (i === index ? { ...row, [name]: e.target.value } : row)) })
    const addRow = (list, row) => () => change({ ...form, [list]: [...form[list], row] })
    const removeRow = (list, index) => () => change({ ...form, [list]: form[list].filter((_, i) => i !== index) })

    const discard = () => {
        removeDraft(key)
        setForm(initial)
        setRestored(false)
        setError(null)
    }

    const run = async (action) => {
        setBusy(true)
        setError(null)
        try {
            await action()
        } catch (err) {
            setError(err.message)
            setBusy(false)
        }
    }

    const submit = (e) => {
        e.preventDefault()
        run(async () => {
            const body = toBody(form)
            const problem = await request(id ? `/problems/${id}` : '/problems', { method: id ? 'PUT' : 'POST', body })
            removeDraft(key)
            navigate(`/problems/${problem.id}`)
        })
    }

    const remove = () => {
        if (!window.confirm('Delete this problem with your solutions, note and chats?')) return
        run(async () => {
            await request(`/problems/${id}`, { method: 'DELETE' })
            removeDraft(key)
            navigate('/problems')
        })
    }

    return (
        <form onSubmit={submit} className="mt-6 space-y-6">
            {restored && (
                <p className="flex flex-wrap items-center gap-3 rounded border border-line bg-surface px-3 py-2">
                    <span className="text-muted">Unsaved changes from this browser were restored.</span>
                    <button type="button" className="link" onClick={discard}>Discard them</button>
                </p>
            )}

            <div className="space-y-4">
                <Field label="Title">
                    <input className="field" required maxLength={200} value={form.title} onChange={set('title')} />
                </Field>
                <Field label="Link (optional)">
                    <input type="url" className="field" maxLength={500} placeholder="https://" value={form.link} onChange={set('link')} />
                </Field>
                <Field label="Summary" hint="Describe the task in your own words. Do not paste text from another site. Markdown works.">
                    <textarea className="field min-h-40 leading-relaxed" required maxLength={10_000} value={form.summary} onChange={set('summary')} />
                </Field>
            </div>

            <fieldset className="space-y-3">
                <legend className="font-semibold">Function</legend>
                <p className="text-xs text-muted">
                    Names are written in snake_case. Types are int, float, str, bool, list[T], dict[str, T] and T | None.
                </p>
                <datalist id="types">{TYPES.map((type) => <option key={type} value={type} />)}</datalist>
                <Field label="Function name">
                    <input className="field font-mono" required placeholder="binary_search" value={form.name} onChange={set('name')} />
                </Field>
                {form.params.map((param, index) => (
                    <div key={index} className="flex gap-2">
                        <input
                            aria-label={`Parameter ${index + 1} name`} placeholder="name" required
                            className="field min-w-0 flex-1 font-mono" value={param.name} onChange={setRow('params', index, 'name')}
                        />
                        <input
                            aria-label={`Parameter ${index + 1} type`} placeholder="type" required list="types"
                            className="field min-w-0 flex-1 font-mono" value={param.type} onChange={setRow('params', index, 'type')}
                        />
                        <button
                            type="button" className="btn-icon" aria-label={`Remove parameter ${index + 1}`} title="Remove"
                            onClick={removeRow('params', index)}
                        >
                            <Icon name="trash" />
                        </button>
                    </div>
                ))}
                {form.params.length < 10 && (
                    <button type="button" className="btn" onClick={addRow('params', { name: '', type: '' })}>Add parameter</button>
                )}
                <Field label="Return type">
                    <input className="field font-mono" required list="types" placeholder="int" value={form.returns} onChange={set('returns')} />
                </Field>
            </fieldset>

            <fieldset className="space-y-3">
                <legend className="font-semibold">Tests</legend>
                <p className="text-xs text-muted">
                    Both fields are JSON. The arguments are a list with one value per parameter, such as [[2, 5, 8], 8].
                    Results are compared exactly.
                </p>
                {form.tests.map((test, index) => (
                    <div key={index} className="flex flex-wrap gap-2 sm:flex-nowrap">
                        <input
                            aria-label={`Test ${index + 1} arguments`} placeholder="Arguments" required
                            className="field min-w-0 basis-full font-mono sm:flex-[2] sm:basis-0" value={test.args} onChange={setRow('tests', index, 'args')}
                        />
                        <input
                            aria-label={`Test ${index + 1} expected result`} placeholder="Expected result" required
                            className="field min-w-0 flex-1 font-mono" value={test.expected} onChange={setRow('tests', index, 'expected')}
                        />
                        <button
                            type="button" className="btn-icon" aria-label={`Remove test ${index + 1}`} title="Remove"
                            disabled={form.tests.length === 1} onClick={removeRow('tests', index)}
                        >
                            <Icon name="trash" />
                        </button>
                    </div>
                ))}
                {form.tests.length < 50 && (
                    <button type="button" className="btn" onClick={addRow('tests', { args: '', expected: '' })}>Add test</button>
                )}
            </fieldset>

            {error && <p role="alert" className="rounded border border-danger px-3 py-2 text-danger">{error}</p>}
            <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={busy}>Save problem</button>
                <Link to={id ? `/problems/${id}` : '/problems'} className="btn">Cancel</Link>
                {id && (
                    <button type="button" className="btn ml-auto text-danger" disabled={busy} onClick={remove}>Delete problem</button>
                )}
            </div>
        </form>
    )
}

function Page({ title, children }) {
    return (
        <div className="mx-auto max-w-2xl px-4 py-8">
            <h1 className="text-xl font-semibold">{title}</h1>
            {children}
        </div>
    )
}

function EditProblem({ userId, id }) {
    const { data, error } = useLoad(`/problems/${id}`)

    let content = <p className="mt-4 text-muted">Loading...</p>
    if (error) content = <p role="alert" className="mt-4 text-danger">{error.message}</p>
    else if (data && !data.private) content = <p className="mt-4 text-muted">Catalog problems cannot be changed.</p>
    else if (data) content = <Editor userId={userId} id={data.id} initial={fromProblem(data)} />

    return <Page title="Edit problem">{content}</Page>
}

/** Adds a private problem, or edits one when the address has an ID. */
export default function ProblemForm({ userId }) {
    const { id } = useParams()
    if (id) return <EditProblem key={id} userId={userId} id={id} />
    return <Page title="Add problem"><Editor userId={userId} initial={BLANK} /></Page>
}
