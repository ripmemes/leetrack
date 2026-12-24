import React from 'react'

const PATHS = {
    problems: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    theme: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
    logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
    back: 'M15 5l-7 7 7 7',
    up: 'M12 19V5M6 11l6-6 6 6',
    down: 'M12 5v14M6 13l6 6 6-6',
    left: 'M3 5h18v14H3zM9 5v14',
    bottom: 'M3 5h18v14H3zM3 14h18',
    right: 'M3 5h18v14H3zM15 5v14',
    chat: 'M4 5h16v11H10l-5 4v-4H4z',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
}

// Decorative: the button or link around it carries the label
export default function Icon({ name }) {
    return (
        <svg
            aria-hidden="true" className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
        >
            <path d={PATHS[name]} />
        </svg>
    )
}
