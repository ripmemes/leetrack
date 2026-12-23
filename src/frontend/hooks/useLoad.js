import { useEffect, useState } from 'react'
import { request } from '../api.js'

/** Fetches `path` once. Returns `data` or `error`, and neither while loading. */
export default function useLoad(path) {
    const [result, setResult] = useState({})

    useEffect(() => {
        let ignore = false
        setResult({})
        request(path)
            .then((data) => !ignore && setResult({ data }))
            .catch((error) => !ignore && setResult({ error }))
        return () => { ignore = true }
    }, [path])

    return result
}
