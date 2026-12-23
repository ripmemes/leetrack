import BiomeWorker from './biome.worker.js?worker'
import startPyright from './pyright.js'
import RuffWorker from './ruff.worker.js?worker'

/** Starts a linter that answers { version, code } with { version, markers } or { error }. */
const linter = (LintWorker, options) => (report, fail) => {
    const worker = new LintWorker()
    worker.onerror = (event) => fail(event.message)
    worker.onmessage = ({ data }) => (data.error ? fail(data.error) : report(data.version, data.markers))
    return {
        check: (version, code) => worker.postMessage({ version, code, ...options }),
        stop: () => worker.terminate(),
    }
}

/**
 * Starts the checks that Monaco does not include: Ruff and Pyright, or Biome.
 * They take a lot of memory, so only the open language has them, and `stop()` frees it.
 *
 * `onMarkers(tool, version, markers)` gets the findings. `onState` gets 'ready' once every tool has
 * answered, or 'failed'.
 */
export default function startChecks(language, functionName, onMarkers, onState) {
    const tools = language === 'python'
        ? { ruff: linter(RuffWorker), pyright: startPyright }
        : { biome: linter(BiomeWorker, { path: language === 'typescript' ? 'solution.ts' : 'solution.js', functionName }) }
    const waiting = new Set(Object.keys(tools))
    let failed = false

    const running = Object.entries(tools).map(([name, start]) => start(
        (version, markers) => {
            onMarkers(name, version, markers)
            if (waiting.delete(name) && !waiting.size && !failed) onState('ready')
        },
        (error) => {
            console.error(`${name} failed:`, error)
            failed = true
            onState('failed')
        },
    ))
    return {
        check: (version, code) => running.forEach((tool) => tool.check(version, code)),
        stop: () => running.forEach((tool) => tool.stop()),
    }
}
