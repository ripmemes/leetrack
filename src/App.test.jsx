import { fireEvent, render, screen } from '@testing-library/react'
import App from './App'

const visit = (path, loggedIn) => {
    window.history.pushState({}, '', path)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: loggedIn, status: loggedIn ? 200 : 401, json: async () => ({ userId: 1 }) })))
    render(<App />)
}

afterEach(() => vi.unstubAllGlobals())

test('a visitor sees the landing page with login and register links', async () => {
    visit('/', false)
    expect(await screen.findByText('Create account')).toBeTruthy()
    expect(screen.getAllByText('Log in').length).toBeGreaterThan(0)
    expect(fetch).toHaveBeenCalledWith('http://localhost:5000/api/userId', { credentials: 'include' })
})

test('a visitor who opens a private page is sent to the login', async () => {
    visit('/problems/1', false)
    expect(await screen.findByLabelText('Password')).toBeTruthy()
    expect(window.location.pathname).toBe('/login')
})

test('a logged-in user stays on a private page after a reload', async () => {
    visit('/problems/1', true)
    expect(await screen.findByRole('heading', { name: 'Binary search' })).toBeTruthy()
    expect(window.location.pathname).toBe('/problems/1')
})

test('a logged-in user goes from the landing page to the problems', async () => {
    visit('/', true)
    expect(await screen.findByRole('heading', { name: 'Problems' })).toBeTruthy()
})

test('logging out leaves the private pages', async () => {
    visit('/problems', true)
    fireEvent.click(await screen.findByLabelText('Log out'))
    expect(await screen.findByLabelText('Password')).toBeTruthy()
})
