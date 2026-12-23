// Local copies of unsaved text. Storage can be full or blocked; saving to the server still works then.
export const draftKey = (userId, ...parts) => ['leetrack', 'draft', userId, ...parts].join(':')

export function readDraft(key) {
    try {
        return JSON.parse(localStorage.getItem(key))
    } catch {
        return null
    }
}

export function writeDraft(key, draft) {
    try {
        localStorage.setItem(key, JSON.stringify(draft))
    } catch (error) {
        console.error('Could not keep a local copy:', error)
    }
}

export function removeDraft(key) {
    try {
        localStorage.removeItem(key)
    } catch (error) {
        console.error('Could not remove the local copy:', error)
    }
}
