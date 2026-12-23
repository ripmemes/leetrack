import React from 'react'
import ReactMarkdown from 'react-markdown'

// Raw HTML stays text: react-markdown only renders it with an extra plugin, which is not used.
const NewTab = ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />

export default function Markdown({ text }) {
    return (
        <div className="markdown">
            <ReactMarkdown components={{ a: NewTab }}>{text}</ReactMarkdown>
        </div>
    )
}
