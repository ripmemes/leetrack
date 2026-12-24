import { useCallback, useEffect, useRef, useState } from 'react'
import { readDraft, removeDraft, writeDraft } from '../drafts.js'

const DELAY = 800 // ms after the last change
const RETRY = 10_000

/**
 * Keeps one text in step with the server. Every change is first written to localStorage under `key`
 * and removed from there only once the server has it.
 *
 * `load()` resolves to { value, updated_at } and `save(value)` to the new updated_at.
 * Status: loading, unavailable, saved, unsaved, saving, failed, expired or conflict.
 */
function createAutosave(key, load, save, show) {
    let value = ''
    let saved = '' // what the server has
    let base = null // the server's time of `saved`
    let other = null // the server's version, while it conflicts with the local copy
    let status = 'loading'
    let timer
    let busy = false
    let again = false // save although the text is the same
    let stopped = false

    const update = (next) => {
        status = next
        if (!stopped) show({ value, status })
    }

    async function push() {
        clearTimeout(timer)
        if (busy || other || status === 'loading' || status === 'unavailable' || (value === saved && !again)) return
        // After leaving the page, a newer copy belongs to whoever wrote it.
        if (stopped && readDraft(key) && readDraft(key).value !== value) return
        busy = true
        const sent = value
        const repeated = again
        again = false
        update('saving')
        try {
            base = await save(sent)
            saved = sent
            busy = false
            const draft = readDraft(key)
            if (draft?.value === sent) removeDraft(key)
            else if (draft) writeDraft(key, { ...draft, base })
            if (value === saved && !again) update('saved')
            else push()
        } catch (error) {
            busy = false
            again ||= repeated
            update(error.status === 401 ? 'expired' : 'failed')
            // Without an HTTP status the server was not reached; 5xx and 429 pass too.
            const temporary = !error.status || error.status >= 500 || error.status === 429
            if (temporary && !stopped) timer = setTimeout(push, RETRY)
        }
    }

    async function start() {
        update('loading')
        let server
        try {
            server = await load()
        } catch (error) {
            if (stopped) return
            value = readDraft(key)?.value ?? '' // shown, but not editable
            update('unavailable')
            if (error.status !== 401) timer = setTimeout(start, RETRY)
            return
        }
        if (stopped) return
        const draft = readDraft(key)
        value = saved = server.value
        base = server.updated_at
        if (!draft || draft.value === server.value) {
            removeDraft(key)
            update('saved')
            return
        }
        value = draft.value
        if (draft.base !== server.updated_at) {
            other = server // changed elsewhere since the local copy was made
            update('conflict')
        } else {
            update('unsaved')
            push()
        }
    }

    return {
        start,
        edit(next) {
            value = next
            clearTimeout(timer)
            if (value === saved && !busy && !other && !again) {
                removeDraft(key)
                update('saved')
                return
            }
            writeDraft(key, { value, base })
            update(other ? 'conflict' : busy ? 'saving' : 'unsaved')
            timer = setTimeout(push, DELAY)
        },
        /** Ends a conflict, keeping either the local text or the server's. */
        resolve(keepLocal) {
            saved = other.value
            base = other.updated_at
            other = null
            if (keepLocal) {
                writeDraft(key, { value, base })
                update('unsaved')
                push()
            } else {
                value = saved
                removeDraft(key)
                update('saved')
            }
        },
        /** Saves even an unchanged text, because `save` now sends something else along with it. */
        resave() {
            again = true
            push()
        },
        stop() {
            push() // do not wait for the delay
            stopped = true
            clearTimeout(timer)
        },
    }
}

export default function useAutosave(key, load, save) {
    const [state, setState] = useState({ value: '', status: 'loading' })
    const autosave = useRef(null)
    const functions = useRef({ load, save })
    functions.current = { load, save }

    useEffect(() => {
        const { load, save } = functions.current
        const current = createAutosave(key, load, save, setState)
        autosave.current = current
        current.start()
        return () => current.stop()
    }, [key])

    return {
        ...state,
        edit: useCallback((value) => autosave.current.edit(value), []),
        resave: useCallback(() => autosave.current.resave(), []),
        resolve: useCallback((keepLocal) => autosave.current.resolve(keepLocal), []),
    }
}
