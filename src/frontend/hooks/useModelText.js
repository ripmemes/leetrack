import { useCallback, useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { replaceText } from '../editor/monaco.js'

/**
 * Keeps a Monaco model and a text in React's state the same. Returns a function that connects the
 * model; that one returns a function to disconnect it.
 *
 * Typing can be faster than rendering. So a change is rendered before the next key can arrive, and
 * a text from before it never gets back into the model.
 */
export default function useModelText(value, onChange) {
    const link = useRef({ model: null, waiting: false })
    Object.assign(link.current, { value, onChange })

    // After every render: the text can differ from the model without having changed itself
    useEffect(() => {
        const { model, waiting, value } = link.current
        if (model && !waiting) replaceText(model, value)
    })

    return useCallback((model) => {
        const current = link.current
        current.model = model
        const listener = model.onDidChangeContent(() => {
            if (current.waiting) return
            current.waiting = true
            queueMicrotask(() => { // once Monaco is done with the change
                current.waiting = false
                const text = current.model === model ? model.getValue() : current.value
                if (text === current.value) return
                current.value = text
                flushSync(() => current.onChange(text))
            })
        })
        return () => {
            listener.dispose()
            current.model = null
        }
    }, [])
}
