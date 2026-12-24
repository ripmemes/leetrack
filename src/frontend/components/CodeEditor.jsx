import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import startChecks from '../editor/checks.js'
import { SEVERITY } from '../editor/markers.js'
import monaco, { editorOptions, replaceText } from '../editor/monaco.js'
import useModelText from '../hooks/useModelText.js'
import Notebook from './Notebook.jsx'

const FILES = { python: 'solution.py', javascript: 'solution.js', typescript: 'solution.ts' }
const DELAY = 300 // ms after the last change

/**
 * The solution file with its checks, shown as one editor or, with `notebook`, as cells. Load it on
 * demand, and remount it for another language.
 *
 * `onChecks` gets { state, problems }: the state is loading, ready or failed, and the problems are
 * Monaco markers. The ref offers `goTo(problem)`. For `cellRun` and `onRunTo`, see Notebook.jsx.
 */
export default function CodeEditor({
    ref, language, functionName, value, readOnly, notebook, cellRun, onRunTo, onChange, onChecks,
}) {
    const [model, setModel] = useState(null)
    const [markers, setMarkers] = useState([])
    const latest = useRef({})
    latest.current = { onChecks }
    const connect = useModelText(value, onChange)

    useEffect(() => {
        const model = monaco.editor.createModel(value, language, monaco.Uri.file(FILES[language]))
        model.setEOL(monaco.editor.EndOfLineSequence.LF)

        let state = 'loading'
        const show = () => {
            const found = monaco.editor.getModelMarkers({ resource: model.uri })
            setMarkers(found)
            latest.current.onChecks({
                state,
                problems: found
                    .filter((marker) => marker.severity >= SEVERITY.warning)
                    .sort((a, b) => a.startLineNumber - b.startLineNumber || a.startColumn - b.startColumn),
            })
        }
        const checks = startChecks(
            language, functionName,
            (tool, version, markers) => {
                // Findings for an older text would be in the wrong place; newer ones follow
                if (version === model.getVersionId()) monaco.editor.setModelMarkers(model, tool, markers)
            },
            (next) => { state = next; show() },
        )
        const check = () => checks.check(model.getVersionId(), model.getValue())
        let timer
        const listeners = [
            model.onDidChangeContent(() => {
                clearTimeout(timer)
                timer = setTimeout(check, DELAY)
            }),
            monaco.editor.onDidChangeMarkers((uris) => {
                if (uris.some((uri) => uri.toString() === model.uri.toString())) show()
            }),
        ]
        const disconnect = connect(model)
        show()
        check()
        setModel(model)

        return () => {
            clearTimeout(timer)
            disconnect()
            listeners.forEach((listener) => listener.dispose())
            checks.stop()
            model.dispose()
        }
    }, [language, functionName]) // eslint-disable-line react-hooks/exhaustive-deps

    if (!model) return null
    if (!notebook) return <FileEditor ref={ref} language={language} model={model} readOnly={readOnly} />
    return (
        <Notebook
            ref={ref} language={language} value={value} markers={markers} readOnly={readOnly}
            run={cellRun} onRunTo={onRunTo} onChange={(text) => { replaceText(model, text); onChange(text) }}
        />
    )
}

/** The whole file in one editor. */
function FileEditor({ ref, language, model, readOnly }) {
    const container = useRef(null)
    const editor = useRef(null)

    useEffect(() => {
        editor.current = monaco.editor.create(container.current, {
            ...editorOptions(language),
            model,
            ariaLabel: 'Code. Press Control M to switch what the Tab key does.',
        })
        return () => editor.current.dispose()
    }, [language, model])

    useEffect(() => editor.current.updateOptions({ readOnly }), [readOnly])

    useImperativeHandle(ref, () => ({
        goTo({ startLineNumber: lineNumber, startColumn: column }) {
            editor.current.setPosition({ lineNumber, column })
            editor.current.revealLineInCenterIfOutsideViewport(lineNumber)
            editor.current.focus()
        },
    }), [])

    return <div ref={container} className="h-full" />
}
