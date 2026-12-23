import { render, screen } from '@testing-library/react'
import App from './App'

test('a visitor without a login sees the login and register links', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401 })))
    render(<App />)
    expect(await screen.findByText('Login')).toBeTruthy()
    expect(screen.getByText('Register')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith('http://localhost:5000/api/userId', { credentials: 'include' })
    vi.unstubAllGlobals()
})
