import React from 'react'
import ReactMarkdown from 'react-markdown'

// Raw HTML stays text: react-markdown only renders it with an extra plugin, which is not used.
const NewTab = ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />

/** `images={false}` is for text from the tutor: loading an image could send data to another server. */
export default function Markdown({ text, images = true }) {
    return (
        <div className="markdown">
            <ReactMarkdown components={{ a: NewTab }} disallowedElements={images ? [] : ['img']}>{text}</ReactMarkdown>
        </div>
    )
}
