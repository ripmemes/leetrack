import React from 'react'

const COLORS = { Easy: 'text-success', Medium: 'text-warning', Hard: 'text-danger' }

export default function Difficulty({ level }) {
    return <span className={`font-medium ${COLORS[level]}`}>{level}</span>
}
