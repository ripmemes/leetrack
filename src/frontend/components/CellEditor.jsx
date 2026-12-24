import React, { useEffect, useImperativeHandle, useRef } from 'react'
import { markersIn } from '../editor/cells.js'
import monaco, { cellLanguage, editorOptions } from '../editor/monaco.js'
import useModelText from '../hooks/useModelText.js'

const LINE = 24 // px, as in editorOptions

/**
 * The code of one notebook cell, as high as its text. `start` is the line of the file where the cell
 * starts, and `markers` are the findings for the whole file. The ref offers `focus()` and `goTo(problem)`.
 */
export default function CellEditor({ ref, label, language, value, start, markers, readOnly, onChange }) {
    const container = useRef(null)
    const editor = useRef(null)
    const connect = useModelText(value, onChange)

    /** Monaco only scrolls inside itself, but here the notebook around it has to. */
    function showCursor() {
        const { lineNumber } = editor.current.getPosition()
        const notebook = container.current.closest('[data-notebook]')
        const visible = notebook.getBoundingClientRect()
        const top = container.current.getBoundingClientRect().top + editor.current.getTopForLineNumber(lineNumber)
        const above = visible.top - top
        const below = top + 2 * LINE - visible.bottom
        if (above > 0) notebook.scrollTop -= above + LINE
        else if (below > 0) notebook.scrollTop += below
    }

    useEffect(() => {
        const model = monaco.editor.createModel(value, cellLanguage(language))
        model.setEOL(monaco.editor.EndOfLineSequence.LF)
        const current = editor.current = monaco.editor.create(container.current, {
            ...editorOptions(language),
            model,
            overviewRulerLanes: 0,
            renderLineHighlight: 'none', // every cell would highlight a line
            // The page scrolls, not the cell
            scrollbar: { vertical: 'hidden', alwaysConsumeMouseWheel: false },
        })
        const fit = () => {
            container.current.style.height = `${current.getContentHeight()}px`
            if (current.hasTextFocus()) showCursor()
        }
        const listeners = [
            current.onDidChangeCursorPosition(() => { if (current.hasTextFocus()) showCursor() }),
            current.onDidContentSizeChange(fit),
        ]
        fit()
        const disconnect = connect(model)
        return () => {
            disconnect()
            listeners.forEach((listener) => listener.dispose())
            current.dispose()
            model.dispose()
        }
    }, [language]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => editor.current.updateOptions({ readOnly }), [readOnly])
    useEffect(() => editor.current.updateOptions({ ariaLabel: `${label}. Press Control M to switch what the Tab key does.` }), [label])
    // The numbers of the file, which errors and the list of problems refer to
    useEffect(() => editor.current.updateOptions({ lineNumbers: (line) => String(line + start - 1) }), [start])

    // Only when the checks report: findings from before a change belong to the lines of that time
    useEffect(() => {
        monaco.editor.setModelMarkers(editor.current.getModel(), 'cell', markersIn(markers, value, start))
    }, [markers]) // eslint-disable-line react-hooks/exhaustive-deps

    useImperativeHandle(ref, () => ({
        focus: () => editor.current.focus(),
        goTo({ startLineNumber, startColumn: column }) {
            editor.current.setPosition({ lineNumber: startLineNumber - start + 1, column })
            editor.current.focus()
            showCursor()
        },
    }), [start])

    return <div ref={container} />
}
