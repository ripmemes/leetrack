// Monaco with only the languages the app offers. It is large, so load this module on demand.
import * as monaco from 'monaco-editor/editor.js'
import 'monaco-editor/features/register.all.js'
import 'monaco-editor/languages/definitions/javascript/register.js'
import 'monaco-editor/languages/definitions/python/register.js'
import 'monaco-editor/languages/definitions/typescript/register.js'
import { ScriptTarget, javascriptDefaults, typescriptDefaults } from 'monaco-editor/languages/features/typescript/register.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import TypeScriptWorker from 'monaco-editor/language/typescript/ts.worker.js?worker'

self.MonacoEnvironment = {
    getWorker: (_, label) => (['javascript', 'typescript'].includes(label) ? new TypeScriptWorker() : new EditorWorker()),
}

// Without the browser's own types, because solutions may use names such as "close" or "print"
const compilerOptions = {
    target: ScriptTarget.ESNext, lib: ['esnext'], strict: true, noEmit: true, allowNonTsExtensions: true,
}
const CONSOLE = 'declare const console: Record<"debug" | "error" | "info" | "log" | "table" | "warn", (...data: unknown[]) => void>'

typescriptDefaults.setCompilerOptions(compilerOptions)
// JavaScript is checked with its JSDoc types; helper functions do not need any
javascriptDefaults.setCompilerOptions({ ...compilerOptions, allowJs: true, checkJs: true, noImplicitAny: false })
// 80004 suggests turning JSDoc types into TypeScript
javascriptDefaults.setDiagnosticsOptions({ diagnosticCodesToIgnore: [80004] })
for (const defaults of [typescriptDefaults, javascriptDefaults]) defaults.addExtraLib(CONSOLE, 'file:///console.d.ts')

/** Builds Monaco's theme from the tokens in index.css. */
function applyTheme() {
    const root = document.documentElement
    const style = getComputedStyle(root)
    const color = (token) => '#' + style.getPropertyValue(`--${token}`).trim().split(/\s+/)
        .map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')
    monaco.editor.defineTheme('leetrack', {
        base: root.dataset.theme === 'dark' ? 'vs-dark' : 'vs',
        inherit: true,
        rules: [{ token: 'comment', foreground: color('muted').slice(1) }],
        colors: {
            'editor.background': color('surface'),
            'editor.foreground': color('ink'),
            'editor.lineHighlightBackground': color('canvas'),
            'editor.lineHighlightBorder': color('canvas'),
            'editor.selectionBackground': `${color('control')}55`,
            'editorCursor.foreground': color('ink'),
            'editorLineNumber.foreground': color('muted'),
            'editorLineNumber.activeForeground': color('ink'),
            'editorError.foreground': color('danger'),
            'editorWarning.foreground': color('warning'),
            'editorInfo.foreground': color('muted'),
            'editorOverviewRuler.errorForeground': color('danger'),
            'editorOverviewRuler.warningForeground': color('warning'),
            'editorWidget.background': color('surface'),
            'editorWidget.border': color('line'),
            'editorHoverWidget.background': color('surface'),
            'editorHoverWidget.border': color('line'),
            'editorSuggestWidget.selectedBackground': color('hover'),
            'editorSuggestWidget.selectedForeground': color('ink'),
            'editorSuggestWidget.highlightForeground': color('accent'),
            'editorSuggestWidget.focusHighlightForeground': color('accent'),
            'textLink.foreground': color('accent'),
            focusBorder: color('accent'),
        },
    })
    monaco.editor.setTheme('leetrack')
}
applyTheme()
new MutationObserver(applyTheme).observe(document.documentElement, { attributeFilter: ['data-theme'] })

export default monaco
