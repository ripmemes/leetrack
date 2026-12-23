import React from 'react'

const MIN = 15
const MAX = 40
const STEP = 2

/**
 * Draggable edge of a panel. `value` is the panel's size in percent of the parent element.
 * `side` says where the panel is: 'left', 'right' or 'bottom'.
 */
export default function Splitter({ label, side, value, onChange, className = '' }) {
    const horizontal = side === 'bottom'
    const resize = (size) => onChange(Math.min(MAX, Math.max(MIN, Math.round(size))))

    const handlePointerMove = (e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const box = e.currentTarget.parentElement.getBoundingClientRect()
        const position = horizontal
            ? (e.clientY - box.top) / box.height
            : (e.clientX - box.left) / box.width
        resize(100 * (side === 'left' ? position : 1 - position))
    }

    const handleKeyDown = (e) => {
        const [grow, shrink] = {
            left: ['ArrowRight', 'ArrowLeft'],
            right: ['ArrowLeft', 'ArrowRight'],
            bottom: ['ArrowUp', 'ArrowDown'],
        }[side]
        if (e.key !== grow && e.key !== shrink) return
        e.preventDefault()
        resize(value + (e.key === grow ? STEP : -STEP))
    }

    return (
        <div
            role="separator"
            tabIndex={0}
            aria-label={label}
            aria-orientation={horizontal ? 'horizontal' : 'vertical'}
            aria-valuenow={value}
            aria-valuemin={MIN}
            aria-valuemax={MAX}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={handlePointerMove}
            onKeyDown={handleKeyDown}
            className={`shrink-0 touch-none bg-line transition-colors hover:bg-accent focus-visible:bg-accent ${
                horizontal ? 'h-1 cursor-row-resize' : 'w-1 cursor-col-resize'
            } ${className}`}
        />
    )
}
