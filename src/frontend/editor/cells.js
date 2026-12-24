// The notebook's file format: a normal source file whose cells start with "# %%" or "# %% [markdown]"
// ("// %%" in JavaScript and TypeScript). Text in a markdown cell is commented out.
const COMMENT = { python: '#', javascript: '//', typescript: '//' }
const MARKER = { python: /^#\s*%%(?:\s|$)/, javascript: /^\/\/\s*%%(?:\s|$)/, typescript: /^\/\/\s*%%(?:\s|$)/ }
const MARKDOWN = /\[(?:markdown|md)\]/i

/**
 * Splits a file into cells: { marker, source, gap }. Joining them gives back exactly the same text.
 *
 * The marker includes its line break and is empty for code before the first one. The gap is '\n' if
 * the cell ends with an empty line, which only separates it from the next cell.
 */
export function parseCells(text, language) {
    const chunks = [[]]
    for (const line of text.split('\n')) {
        if (MARKER[language].test(line) && chunks.at(-1).length) chunks.push([])
        chunks.at(-1).push(line)
    }
    return chunks.map((lines) => {
        let marker = ''
        if (MARKER[language].test(lines[0])) marker = lines.shift() + (lines.length ? '\n' : '')
        const body = lines.join('\n')
        const gap = body.endsWith('\n') ? '\n' : ''
        return { marker, source: gap ? body.slice(0, -1) : body, gap }
    })
}

export const joinCells = (cells) => cells.map(({ marker, source, gap }) => marker + source + gap).join('\n')

/** Code under a markdown marker still runs, so such a cell counts as code and is shown as it is. */
export const isMarkdown = ({ marker, source }, language) => MARKDOWN.test(marker)
    && source.split('\n').every((line) => !line.trim() || line.startsWith(COMMENT[language]))

/** What a marker says besides the kind of the cell. */
export const titleOf = ({ marker }) => marker.slice(marker.indexOf('%%') + 2).replace(MARKDOWN, '').trim()

/** The text of a markdown cell without the comment signs. */
export const readMarkdown = ({ source }, language) => source.split('\n')
    .map((line) => (line.startsWith(COMMENT[language]) ? line.slice(COMMENT[language].length).replace(/^ /, '') : line))
    .join('\n')

/** The opposite of readMarkdown. A line that would look like a marker is escaped, as Markdown allows. */
export const writeMarkdown = (text, language) => text && text.split('\n')
    .map((line) => (line ? `${COMMENT[language]} ${line.replace(/^(\s*)%%(?=\s|$)/, '$1\\%%')}` : COMMENT[language]))
    .join('\n')

export function withSource(cell, source) {
    const marker = cell.marker && !cell.marker.endsWith('\n') ? `${cell.marker}\n` : cell.marker
    // Without a gap, an empty last line would become one, and disappear while the user types
    return { marker, source, gap: source.endsWith('\n') ? '\n' : cell.gap }
}

export const newCell = (language, markdown) => (
    { marker: `${COMMENT[language]} %%${markdown ? ' [markdown]' : ''}\n`, source: '', gap: '' }
)

/** After adding, moving or deleting: all cells but the first need a marker, all but the last a gap. */
export const tidyCells = (cells, language) => cells.map((cell, index) => ({
    ...cell,
    marker: index ? cell.marker || newCell(language).marker : cell.marker,
    gap: index < cells.length - 1 ? '\n' : cell.gap,
}))

const lineBreaks = (text) => text.split('\n').length - 1

/** For each cell, the line of the file where its source starts. Lines count from 1. */
export function startLines(cells) {
    let line = 1
    return cells.map((cell) => {
        const start = line + lineBreaks(cell.marker)
        line = start + lineBreaks(cell.source + cell.gap) + 1
        return start
    })
}

/** The markers inside a cell that starts at line `start`, placed relative to it. */
export function markersIn(markers, source, start) {
    const lines = source.split('\n')
    return markers
        .filter(({ startLineNumber: line }) => line >= start && line < start + lines.length)
        .map((marker) => {
            const beyond = marker.endLineNumber >= start + lines.length
            return {
                ...marker,
                startLineNumber: marker.startLineNumber - start + 1,
                endLineNumber: beyond ? lines.length : marker.endLineNumber - start + 1,
                endColumn: beyond ? lines.at(-1).length + 1 : marker.endColumn,
            }
        })
}

/** The smallest edit that turns `old` into `text`: replace `start` to `end` of the old text by `insert`. */
export function difference(old, text) {
    const shorter = Math.min(old.length, text.length)
    let head = 0
    while (head < shorter && old[head] === text[head]) head++
    if (/[\uD800-\uDBFF]/.test(old[head - 1])) head-- // never between the two halves of an emoji
    let tail = 0
    while (tail < shorter - head && old.at(-1 - tail) === text.at(-1 - tail)) tail++
    if (tail && /[\uDC00-\uDFFF]/.test(old.at(-tail))) tail--
    return { start: head, end: old.length - tail, insert: text.slice(head, text.length - tail) }
}

let lastId = 0

/** Gives new cells the ids of the old ones they replace, so that their editors stay open. */
export function keepIds(old, cells) {
    const same = (a, b) => a && b && a.marker === b.marker && a.source === b.source
    let head = 0
    while (head < cells.length && same(old[head], cells[head])) head++
    let tail = 0
    while (tail < Math.min(old.length, cells.length) - head && same(old.at(-1 - tail), cells.at(-1 - tail))) tail++
    const changed = old.slice(head, old.length - tail)
    return cells.map((cell, index) => {
        const match = index < head ? old[index]
            : index >= cells.length - tail ? old[index - cells.length + old.length]
                : changed[index - head]
        return { ...cell, id: match?.id ?? ++lastId }
    })
}
