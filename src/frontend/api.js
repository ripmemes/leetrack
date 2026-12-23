// In development the API runs on its own port; in production one server serves both.
export const API_URL = `${import.meta.env.DEV ? 'http://localhost:5000' : ''}/api`

const EXPIRED = 'Your session has expired. Log out and log in again.'

/** Calls the API and returns the JSON answer. Errors carry the HTTP status. */
export async function request(path, { method = 'GET', body } = {}) {
    let response
    try {
        response = await fetch(`${API_URL}${path}`, {
            method,
            credentials: 'include',
            ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
        })
    } catch {
        throw new Error('The server cannot be reached.')
    }
    const data = await response.json().catch(() => ({}))
    if (response.ok) return data
    const error = new Error(response.status === 401 ? EXPIRED : data.error || 'The server returned an error.')
    error.status = response.status
    throw error
}
