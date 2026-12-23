// Turns the findings of each tool into Monaco's marker format. Lines and columns start at 1.
export const SEVERITY = { hint: 1, info: 2, warning: 4, error: 8 }
const UNNECESSARY = 1 // Monaco's tag for faded code

/** Ruff's findings. Syntax errors have no rule code and are left out, because Pyright reports them. */
export const fromRuff = (diagnostics) => diagnostics
    .filter(({ code }) => /^[A-Z]+\d+$/.test(code ?? ''))
    .map((found) => ({
        source: 'Ruff',
        code: found.code,
        message: found.message,
        severity: SEVERITY.warning,
        startLineNumber: found.start_location.row,
        startColumn: found.start_location.column,
        endLineNumber: found.end_location.row,
        endColumn: found.end_location.column,
    }))

const LSP_SEVERITY = [SEVERITY.error, SEVERITY.warning, SEVERITY.info, SEVERITY.hint]

/** Pyright's findings, which follow the Language Server Protocol. */
export const fromPyright = (diagnostics) => diagnostics.map(({ range, ...found }) => ({
    source: 'Pyright',
    code: found.code === undefined ? undefined : String(found.code),
    message: found.message,
    severity: LSP_SEVERITY[(found.severity ?? 1) - 1],
    tags: found.tags?.filter((tag) => tag === UNNECESSARY),
    startLineNumber: range.start.line + 1,
    startColumn: range.start.character + 1,
    endLineNumber: range.end.line + 1,
    endColumn: range.end.character + 1,
}))

/**
 * Biome's findings, whose positions are UTF-8 bytes in `code`. Syntax errors are left out, because
 * TypeScript reports them. So is the solution's function being "unused": only the tests call it.
 */
export function fromBiome(diagnostics, code, functionName) {
    const bytes = new TextEncoder().encode(code)
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
    const textBefore = (end) => decoder.decode(bytes.subarray(0, end))
    const position = (text) => {
        const lines = text.split('\n')
        return [lines.length, lines.at(-1).length + 1]
    }
    return diagnostics
        .filter(({ category, location }) => category?.startsWith('lint/') && location?.span)
        .map((found) => {
            const [before, through] = found.location.span.map(textBefore)
            const [startLineNumber, startColumn] = position(before)
            const [endLineNumber, endColumn] = position(through)
            return {
                text: through.slice(before.length),
                marker: {
                    source: 'Biome',
                    code: found.category.split('/').at(-1),
                    message: found.description,
                    severity: found.severity === 'information' ? SEVERITY.info : SEVERITY.warning,
                    startLineNumber, startColumn, endLineNumber, endColumn,
                },
            }
        })
        .filter(({ text, marker }) => !(marker.code === 'noUnusedVariables' && text === functionName))
        .map(({ marker }) => marker)
}
