import init, { PositionEncoding, Workspace } from '@astral-sh/ruff-wasm-web'
import wasm from '@astral-sh/ruff-wasm-web/ruff_wasm_bg.wasm?url'
import { fromRuff } from './markers.js'

const ready = init({ module_or_path: wasm }).then(() => new Workspace({
    'target-version': 'py313',
    lint: {
        select: ['E4', 'E7', 'E9', 'F', 'B'],
        // Pyright reports the first two; zip() without strict= is fine in an exercise
        ignore: ['F811', 'F821', 'B905'],
    },
}, PositionEncoding.Utf16))

self.onmessage = async ({ data: { version, code } }) => {
    try {
        self.postMessage({ version, markers: fromRuff((await ready).check(code)) })
    } catch (error) {
        self.postMessage({ error: String(error) })
    }
}
