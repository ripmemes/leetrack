import {
    difference, isMarkdown, joinCells, keepIds, markersIn, newCell, parseCells, readMarkdown, startLines, tidyCells, titleOf,
    withSource, writeMarkdown,
} from './cells.js'

const FILE = `import math

# %% [markdown]
# # Idea
#
# Use *two* pointers.

# %% Solution
def solve(n: int) -> int:
    return n


# %%
print(solve(1))
`

test('a file is split at its markers', () => {
    const cells = parseCells(FILE, 'python')
    expect(cells.map((cell) => isMarkdown(cell, 'python'))).toEqual([false, true, false, false])
    expect(cells.map(titleOf)).toEqual(['', '', 'Solution', ''])
    expect(cells.map((cell) => cell.source)).toEqual([
        'import math', '# # Idea\n#\n# Use *two* pointers.', 'def solve(n: int) -> int:\n    return n\n', 'print(solve(1))',
    ])
    expect(readMarkdown(cells[1], 'python')).toBe('# Idea\n\nUse *two* pointers.')
    expect(startLines(cells)).toEqual([1, 4, 9, 14])
})

test('parsing and joining gives back the same text, whatever it is', () => {
    const lines = [
        '', '', ' ', '# %%', '# %% [markdown]', '#%% x', '# %%time', '    # %%', '# text', '#', '#text', 'x = 1', '"""', '# %%\r',
        '// %%', '// %% [md]', '// text', '//',
    ]
    let seed = 1
    const random = (max) => { seed = (seed * 16807) % 2147483647; return seed % max }
    for (let i = 0; i < 5000; i++) {
        const text = Array.from({ length: random(9) }, () => lines[random(lines.length)]).join('\n')
        for (const language of ['python', 'javascript', 'typescript']) {
            const cells = parseCells(text, language)
            expect(joinCells(cells)).toBe(text)
            const starts = startLines(cells)
            cells.forEach(({ source }, index) => {
                if (source) expect(text.split('\n').slice(starts[index] - 1).join('\n').startsWith(source)).toBe(true)
            })
            // An edited cell is read back as it was typed
            const index = random(cells.length)
            for (const source of ['', 'a', 'a\n', '\n', '\n\n']) {
                const edited = cells.with(index, withSource(cells[index], source))
                expect(parseCells(joinCells(edited), language)).toEqual(edited)
            }
        }
    }
})

test('only comments that are markers start a cell', () => {
    expect(parseCells('# %%time\n    # %%\n// %%\n#%%', 'python')).toHaveLength(2)
    expect(parseCells('# %%\n//%%\n// %% [markdown]', 'typescript')).toHaveLength(3)
})

test('code under a markdown marker is shown as code', () => {
    const [cell] = parseCells('# %% [markdown]\n# text\nx = 1', 'python')
    expect(isMarkdown(cell, 'python')).toBe(false)
})

test.each(['python', 'typescript'])('%s: markdown is read back as it was written', (language) => {
    for (const text of ['', 'a', '# Title\n\n- one\n  - two\n', '\n', ' ']) {
        const cell = withSource(newCell(language, true), writeMarkdown(text, language))
        const [parsed, ...others] = parseCells(joinCells([cell]), language)
        expect(others).toEqual([])
        expect(isMarkdown(parsed, language)).toBe(true)
        expect(readMarkdown(parsed, language)).toBe(text)
    }
    expect(writeMarkdown('%% a', language)).toMatch(/ \\%% a$/) // would start a new cell otherwise
})

test('moved cells get the marker and the empty line they need', () => {
    const [first, second] = parseCells('a = 1\n\n# %%\nb = 2', 'python')
    expect(joinCells(tidyCells([second, first], 'python'))).toBe('# %%\nb = 2\n\n# %%\na = 1\n')
    expect(joinCells(tidyCells([first, newCell('python', true), second], 'python')))
        .toBe('a = 1\n\n# %% [markdown]\n\n\n# %%\nb = 2')
})

test('a finding is placed in its own cell only', () => {
    const cells = parseCells('a\n\n# %%\nb\nccc\n\n# %%\nd', 'python')
    const starts = startLines(cells)
    const place = (startLineNumber, endLineNumber) => cells.map(({ source }, index) => markersIn(
        [{ message: 'm', startLineNumber, endLineNumber, startColumn: 1, endColumn: 2 }], source, starts[index],
    ).map((found) => [found.startLineNumber, found.endLineNumber, found.endColumn]))
    expect(place(5, 5)).toEqual([[], [[2, 2, 2]], []])
    expect(place(4, 8)).toEqual([[], [[1, 2, 4]], []]) // cut at the end of the cell
    expect(place(3, 3)).toEqual([[], [], []]) // on a marker
})

test.each([
    ['abc', 'abXc', { start: 2, end: 2, insert: 'X' }],
    ['aa', 'aaa', { start: 2, end: 2, insert: 'a' }],
    ['aba', 'a', { start: 1, end: 3, insert: '' }],
    ['x😀y', 'x😁y', { start: 1, end: 3, insert: '😁' }], // the same first half
    ['😀', '🐀', { start: 0, end: 2, insert: '🐀' }], // the same second half
])('the edit from %s to %s', (old, text, edit) => {
    expect(difference(old, text)).toEqual(edit)
})

test('cells keep their ids when others change', () => {
    const parse = (text) => parseCells(text, 'python')
    const old = keepIds([], parse('a\n# %%\nb\n# %%\nc'))
    const [a, b, c] = old.map((cell) => cell.id)
    const ids = (text) => keepIds(old, parse(text)).map((cell) => cell.id)
    expect(new Set([a, b, c]).size).toBe(3)
    expect(ids('a\n# %%\nbb\n# %%\nc')).toEqual([a, b, c])
    expect(ids('a\n# %%\nc')).toEqual([a, c])
    expect(ids('a\n# %%\nb1\n# %%\nb2\n# %%\nc')).toEqual([a, b, expect.any(Number), c])
})
