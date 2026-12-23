import React from 'react'
import Icon from './Icon.jsx'

const toggleTheme = () => {
    const root = document.documentElement
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    try {
        localStorage.setItem('theme', root.dataset.theme)
    } catch {
        // Storage is blocked: the choice lasts until the page is reloaded
    }
}

export default function ThemeToggle() {
    return (
        <button type="button" className="btn-icon" aria-label="Switch theme" title="Switch theme" onClick={toggleTheme}>
            <Icon name="theme" />
        </button>
    )
}
