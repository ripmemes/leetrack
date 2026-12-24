// Runs Python solutions with Pyodide. runner.js loads this file as text, so it cannot import anything.
// The first message brings Pyodide's files, the second one the solution.
(() => {
    let run

    async function start({ loader, module, wasm, library, lock, harness }) {
        // The sandbox has no network, so Pyodide gets its files from here
        const files = { 'pyodide.asm.wasm': [wasm, 'application/wasm'], 'python_stdlib.zip': [library, 'application/zip'] }
        self.fetch = async (url) => {
            const [body, type] = files[String(url).split('/').pop()]
            return new Response(body, { headers: { 'Content-Type': type } })
        }
        for (const script of [loader, module]) {
            self.importScripts(URL.createObjectURL(new Blob([script], { type: 'text/javascript' })))
        }
        const python = await self.loadPyodide({
            indexURL: 'https://pyodide.invalid/',
            lockFileContents: new TextDecoder().decode(lock),
        })
        python.runPython(harness)
        run = python.globals.get('run')
    }

    self.onmessage = async ({ data }) => {
        try {
            if (run) {
                run(data.code, data.name, JSON.stringify(data.tests), (message) => self.postMessage(JSON.parse(message)))
            } else {
                await start(data)
                self.postMessage({ type: 'ready' })
            }
        } catch (error) { // Python itself broke, for example because it ran out of memory
            self.postMessage({ type: 'failed', error: `Python stopped working. ${error}`.slice(0, 2000) })
        }
    }
    self.postMessage({ type: 'files' })
})()
