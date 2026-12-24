import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import {
    isMarkdown, joinCells, keepIds, newCell, parseCells, readMarkdown, startLines, tidyCells, titleOf, withSource,
    writeMarkdown,
} from '../editor/cells.js'
import CellEditor from './CellEditor.jsx'
import Icon from './Icon.jsx'
import Markdown from './Markdown.jsx'
import { Row, Rows } from './TestResults.jsx'

/**
 * The solution file as cells (see editor/cells.js). The file stays the only copy: every change goes
 * to `onChange` as the whole text, and the cells follow `value`.
 *
 * `run` is the last run up to a cell, { cell, failed, message, report }, and `onRunTo(cell, code)` asks
 * for one; it is null while something runs. The ref offers `goTo(problem)`.
 */
export default function Notebook({ ref, language, value, markers, readOnly, run, onRunTo, onChange }) {
    const [cells, setCells] = useState(() => keepIds([], parseCells(value, language)))
    const handles = useRef({}) // what each cell offers, by id
    const focusNext = useRef(null)
    const starts = startLines(cells)

    // Text from outside, such as the other side of a conflict
    if (joinCells(cells) !== value) setCells(keepIds(cells, parseCells(value, language)))

    useEffect(() => {
        const id = focusNext.current
        focusNext.current = null
        // Later, or the key that split a cell would also type into the new one. React's strict mode
        // mounts a new cell twice as well, and the focus is for the second editor
        if (id) setTimeout(() => handles.current[id]?.focus())
    }, [cells])

    function change(next, focus) {
        focusNext.current = focus
        setCells(next)
        onChange(joinCells(next))
    }
    /** Typing a marker splits a cell. A marker on the last line may still get "[markdown]", so it waits for a new line. */
    function edit(index, source) {
        const edited = cells.with(index, { ...cells[index], ...withSource(cells[index], source) })
        if (parseCells(source.split('\n').at(-1), language)[0].marker) return change(edited)
        const parsed = keepIds(edited, parseCells(joinCells(edited), language))
        const next = parsed[index + 1]
        change(parsed, next && !edited.some(({ id }) => id === next.id) ? next.id : undefined)
    }
    function add(index, markdown) {
        const [cell] = keepIds([], [newCell(language, markdown)])
        change(tidyCells(cells.toSpliced(index, 0, cell), language), cell.id)
    }
    const move = (index, by) => change(tidyCells(cells.toSpliced(index, 1).toSpliced(index + by, 0, cells[index]), language))
    function remove(index) {
        if (cells[index].source.trim() && !window.confirm(`Delete cell ${index + 1} with its content?`)) return
        const next = cells.toSpliced(index, 1)
        change(tidyCells(next, language), (next[index] ?? next.at(-1)).id)
    }

    useImperativeHandle(ref, () => ({
        goTo(problem) {
            const index = starts.findLastIndex((start) => start <= problem.startLineNumber)
            handles.current[cells[Math.max(index, 0)].id].goTo(problem)
        },
    }))

    return (
        <div data-notebook className="h-full overflow-y-auto p-3">
            {cells.map((cell, index) => (
                <React.Fragment key={cell.id}>
                    <Cell
                        ref={(handle) => {
                            handles.current[cell.id] = handle
                            return () => { delete handles.current[cell.id] }
                        }}
                        cell={cell} number={index + 1} last={index === cells.length - 1} alone={cells.length === 1}
                        language={language} start={starts[index]} markers={markers} readOnly={readOnly}
                        run={run?.cell === cell.id ? run : null}
                        onRun={onRunTo && (() => onRunTo(cell.id, joinCells(cells.slice(0, index + 1))))}
                        onEdit={(source) => edit(index, source)}
                        onMove={(by) => move(index, by)} onDelete={() => remove(index)}
                    />
                    <div role="group" aria-label={`Add after cell ${index + 1}`} className="flex justify-center gap-2 py-1">
                        <button type="button" className="btn-quiet" disabled={readOnly} onClick={() => add(index + 1, false)}>Add code</button>
                        <button type="button" className="btn-quiet" disabled={readOnly} onClick={() => add(index + 1, true)}>Add text</button>
                    </div>
                </React.Fragment>
            ))}
        </div>
    )
}

function Cell({
    ref, cell, number, last, alone, language, start, markers, readOnly, run, onRun, onEdit, onMove, onDelete,
}) {
    const markdown = isMarkdown(cell, language)
    const [preview, setPreview] = useState(Boolean(cell.source.trim()))
    const section = useRef(null)
    const field = useRef(null)
    const title = titleOf(cell)

    useImperativeHandle(ref, () => ({
        focus: () => (field.current ?? section.current).focus(),
        goTo: (problem) => (field.current?.goTo ? field.current.goTo(problem) : section.current.focus()),
    }))

    const button = (icon, label, onClick, disabled) => (
        <button
            type="button" className="btn-icon h-7 w-7 disabled:opacity-40" aria-label={`${label} cell ${number}`} title={label}
            disabled={disabled || readOnly} onClick={onClick}
        >
            <Icon name={icon} />
        </button>
    )

    return (
        <section ref={section} tabIndex={-1} aria-label={`Cell ${number}`} className="rounded border border-line">
            <div className="flex min-h-9 flex-wrap items-center gap-1 border-b border-line px-3 py-0.5">
                <p className="mr-auto min-w-0 break-words text-xs text-muted">
                    {number} · {markdown ? 'Text' : 'Code'}{title && ` · ${title}`}
                </p>
                {markdown ? (
                    <button type="button" className="btn-quiet" aria-label={`${preview ? 'Edit' : 'Preview'} cell ${number}`} onClick={() => setPreview(!preview)}>
                        {preview ? 'Edit' : 'Preview'}
                    </button>
                ) : (
                    <button type="button" className="btn-quiet" aria-label={`Run to cell ${number}`} disabled={!onRun} onClick={onRun}>
                        Run to here
                    </button>
                )}
                {button('up', 'Move up', () => onMove(-1), number === 1)}
                {button('down', 'Move down', () => onMove(1), last)}
                {button('trash', 'Delete', onDelete, alone)}
            </div>
            {!markdown && (
                <CellEditor
                    ref={field} label={`Code of cell ${number}`} language={language} value={cell.source} start={start}
                    markers={markers} readOnly={readOnly} onChange={onEdit}
                />
            )}
            {markdown && preview && (
                <div className="px-3 py-2">
                    {cell.source.trim() ? <Markdown text={readMarkdown(cell, language)} /> : <p className="text-muted">Nothing to preview.</p>}
                </div>
            )}
            {markdown && !preview && (
                <textarea
                    ref={field} aria-label={`Text of cell ${number}`} placeholder="Markdown works."
                    className="block w-full resize-none bg-surface px-3 py-2 leading-relaxed text-ink placeholder:text-muted"
                    rows={cell.source.split('\n').length + 1} readOnly={readOnly} value={readMarkdown(cell, language)}
                    onChange={(e) => onEdit(writeMarkdown(e.target.value, language))}
                />
            )}
            {!markdown && run && (
                <div className="border-t border-line p-3">
                    <p role="status" className={`text-xs ${run.failed ? 'text-danger' : 'text-muted'}`}>{run.message}</p>
                    {run.report && (run.report.error || run.report.output) && (
                        <div className="mt-2 max-h-80 overflow-y-auto">
                            <Rows>
                                {run.report.output && <Row label="Output">{run.report.output}</Row>}
                                {run.report.error && <Row label="Error" className="text-danger">{run.report.error}</Row>}
                            </Rows>
                        </div>
                    )}
                </div>
            )}
        </section>
    )
}
