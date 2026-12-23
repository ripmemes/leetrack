import React, { useEffect, useImperativeHandle, useRef } from 'react'
import startChecks from '../editor/checks.js'
import { SEVERITY } from '../editor/markers.js'
import monaco from '../editor/monaco.js'

const FILES = { python: 'solution.py', javascript: 'solution.js', typescript: 'solution.ts' }
const DELAY = 300 // ms after the last change

/**
 * The code editor with its checks. Load it on demand, and remount it for another language.
 *
 * `onChecks` gets { state, problems }: the state is loading, ready or failed, and the problems are
 * Monaco markers. The ref offers `goTo(problem)`.
 */
export default function CodeEditor({ ref, language, functionName, value, readOnly, onChange, onChecks }) {
    const container = useRef(null)
    const editor = useRef(null)
    const latest = useRef({})
    latest.current = { onChange, onChecks }

    useEffect(() => {
        const model = monaco.editor.createModel(value, language, monaco.Uri.file(FILES[language]))
        model.setEOL(monaco.editor.EndOfLineSequence.LF)
        model.updateOptions({
            tabSize: language === 'python' ? 4 : 2,
            insertSpaces: true,
            bracketColorizationOptions: { enabled: false, independentColorPoolPerBracketType: false },
        })
        editor.current = monaco.editor.create(container.current, {
            model,
            ariaLabel: 'Code. Press Control M to switch what the Tab key does.',
            automaticLayout: true,
            detectIndentation: false,
            fixedOverflowWidgets: true,
            fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-mono'),
            fontSize: 13,
            lineHeight: 24,
            minimap: { enabled: false },
            padding: { top: 12, bottom: 12 },
            scrollBeyondLastLine: false,
            stickyScroll: { enabled: false },
        })

        let state = 'loading'
        const show = () => latest.current.onChecks({
            state,
            problems: monaco.editor.getModelMarkers({ resource: model.uri })
                .filter((marker) => marker.severity >= SEVERITY.warning)
                .sort((a, b) => a.startLineNumber - b.startLineNumber || a.startColumn - b.startColumn),
        })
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
                latest.current.onChange(model.getValue())
            }),
            monaco.editor.onDidChangeMarkers((uris) => {
                if (uris.some((uri) => uri.toString() === model.uri.toString())) show()
            }),
        ]
        show()
        check()

        return () => {
            clearTimeout(timer)
            listeners.forEach((listener) => listener.dispose())
            checks.stop()
            editor.current.dispose()
            model.dispose()
        }
    }, [language, functionName]) // eslint-disable-line react-hooks/exhaustive-deps

    // Text that did not come from typing: the loaded solution, or the other side of a conflict
    useEffect(() => {
        const model = editor.current.getModel()
        if (model.getValue() !== value) model.setValue(value)
    }, [value])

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
