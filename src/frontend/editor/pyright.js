import workerUrl from 'browser-basedpyright/dist/pyright.worker.js?url'
import { fromPyright } from './markers.js'

const ROOT = 'file:///src/'
const uri = `${ROOT}solution.py`
const CONFIG = { typeshedPath: '/typeshed', typeCheckingMode: 'standard', pythonVersion: '3.13' }

/**
 * Starts Pyright, a language server that runs in a web worker and talks JSON-RPC.
 * It asks for a second worker, which does the checking. Call `check` right after starting.
 */
export default function startPyright(report, fail) {
    const workers = []
    let opened = false
    let latest

    const boot = (options, transfer = []) => {
        const worker = new Worker(workerUrl)
        worker.onerror = (event) => fail(event.message)
        worker.postMessage({ type: 'browser/boot', ...options }, transfer)
        workers.push(worker)
        return worker
    }
    const server = boot({ mode: 'foreground' })
    const send = (message) => server.postMessage({ jsonrpc: '2.0', ...message })
    const open = () => {
        opened = true
        send({ method: 'textDocument/didOpen', params: { textDocument: { uri, languageId: 'python', ...latest } } })
    }

    server.onmessage = ({ data }) => {
        if (data.type === 'browser/newWorker') {
            boot({ mode: 'background', initialData: data.initialData, port: data.port }, [data.port])
        } else if (data.method === 'textDocument/publishDiagnostics') {
            if (data.params.uri === uri) report(data.params.version, fromPyright(data.params.diagnostics))
        } else if (data.method && data.id !== undefined) {
            // The server's own questions, such as for settings; the config file has them all
            const result = data.method === 'workspace/configuration' ? data.params.items.map(() => ({})) : null
            send({ id: data.id, result })
        } else if (data.id === 1) {
            if (data.error) return fail(data.error.message)
            send({ method: 'initialized', params: {} })
            open()
        }
    }
    send({
        id: 1,
        method: 'initialize',
        params: {
            processId: null,
            rootUri: ROOT,
            workspaceFolders: [{ uri: ROOT, name: 'src' }],
            initializationOptions: { files: { '/src/pyrightconfig.json': JSON.stringify(CONFIG) } },
            capabilities: {
                textDocument: { publishDiagnostics: { versionSupport: true, tagSupport: { valueSet: [1] } } },
                workspace: { configuration: true },
            },
        },
    })

    return {
        check(version, text) {
            latest = { version, text }
            if (!opened) return // the server gets the latest text once it is ready
            send({
                method: 'textDocument/didChange',
                params: { textDocument: { uri, version }, contentChanges: [{ text }] },
            })
        },
        stop: () => workers.forEach((worker) => worker.terminate()),
    }
}
