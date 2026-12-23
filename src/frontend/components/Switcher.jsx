import React from 'react'

/** A row of buttons of which one is selected. `options` maps values to labels. */
export default function Switcher({ label, options, value, onChange, className = '' }) {
    return (
        <div role="group" aria-label={label} className={`flex h-9 shrink-0 gap-4 border-b border-line px-3 ${className}`}>
            {Object.entries(options).map(([key, text]) => (
                <button
                    key={key}
                    type="button"
                    aria-pressed={value === key}
                    onClick={() => onChange(key)}
                    className={`-mb-px border-b-2 font-medium transition-colors ${
                        value === key ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'
                    }`}
                >
                    {text}
                </button>
            ))}
        </div>
    )
}
