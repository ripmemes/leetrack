import init, { Workspace, main } from '@biomejs/wasm-web'
import wasm from '@biomejs/wasm-web/biome_wasm_bg.wasm?url'
import { fromBiome } from './markers.js'

const ready = init({ module_or_path: wasm }).then(() => {
    main()
    const workspace = new Workspace()
    const { projectKey } = workspace.openProject({ path: '', openUninitialized: true })
    // The starter code does not use its parameters yet, and the editor fades unused ones anyway
    const rules = { correctness: { noUnusedFunctionParameters: 'off' } }
    workspace.updateSettings({ projectKey, workspaceDirectory: './', configuration: { linter: { enabled: true, rules } } })
    return { workspace, projectKey }
})

self.onmessage = async ({ data: { version, code, path, functionName } }) => {
    try {
        const { workspace, projectKey } = await ready
        const file = { projectKey, path }
        workspace.openFile({ ...file, content: { type: 'fromClient', content: code, version: 0 } })
        const { diagnostics } = workspace.pullDiagnostics({ ...file, categories: ['lint'], pullCodeActions: false })
        workspace.closeFile(file)
        self.postMessage({ version, markers: fromBiome(diagnostics, code, functionName) })
    } catch (error) {
        self.postMessage({ error: String(error) })
    }
}
