import { SEVERITY, fromBiome, fromPyright, fromRuff } from './markers.js'

test('Ruff findings keep their place, without syntax errors', () => {
    const place = { start_location: { row: 1, column: 8 }, end_location: { row: 1, column: 10 } }
    const markers = fromRuff([
        { code: 'F401', message: 'unused', ...place },
        { code: 'invalid-syntax', message: 'Expected a name', ...place },
        { code: null, message: 'Expected a name', ...place },
    ])
    expect(markers).toEqual([{
        source: 'Ruff', code: 'F401', message: 'unused', severity: SEVERITY.warning,
        startLineNumber: 1, startColumn: 8, endLineNumber: 1, endColumn: 10,
    }])
})

test('Pyright counts from 0, Monaco from 1', () => {
    const [marker] = fromPyright([{
        severity: 4, code: 'reportUnusedImport', message: 'unused', tags: [1],
        range: { start: { line: 0, character: 7 }, end: { line: 0, character: 9 } },
    }])
    expect(marker).toMatchObject({
        severity: SEVERITY.hint, tags: [1], startLineNumber: 1, startColumn: 8, endLineNumber: 1, endColumn: 10,
    })
})

const find = (code, text, category) => {
    const start = new TextEncoder().encode(code.slice(0, code.indexOf(text))).length
    return { category, severity: 'warning', description: 'found', location: { span: [start, start + new TextEncoder().encode(text).length] } }
}

test('Biome positions are right after characters of several bytes', () => {
    const code = 'let a = "é😀"\nlet ü = 1, b == 2'
    const [marker] = fromBiome([find(code, '==', 'lint/suspicious/noDoubleEquals')], code, 'f')
    // Monaco counts UTF-16 units: ü is one of them
    expect(marker).toMatchObject({ code: 'noDoubleEquals', startLineNumber: 2, startColumn: 14, endLineNumber: 2, endColumn: 16 })
    const [emoji] = fromBiome([find(code, '😀', 'lint/x/y')], code, 'f')
    expect(emoji).toMatchObject({ startLineNumber: 1, startColumn: 11, endColumn: 13 })
})

test('Biome does not call the solution itself unused', () => {
    const code = 'function solve() { let x }'
    const unused = 'lint/correctness/noUnusedVariables'
    const markers = fromBiome([find(code, 'solve', unused), find(code, 'x', unused), find(code, 'x', 'parse')], code, 'solve')
    expect(markers.map((marker) => marker.startColumn)).toEqual([code.indexOf('x') + 1])
})
