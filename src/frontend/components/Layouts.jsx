import React from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import Icon from './Icon.jsx'
import ThemeToggle from './ThemeToggle.jsx'

/** Landing, login and register: a top bar above the page. */
export function PublicLayout() {
    return (
        <div className="flex min-h-dvh flex-col">
            <header className="border-b border-line bg-surface">
                <nav aria-label="Main" className="mx-auto flex h-12 max-w-5xl items-center gap-2 px-4">
                    <Link to="/" className="mr-auto text-base font-semibold">Leetrack</Link>
                    <ThemeToggle />
                    <Link to="/login" className="btn">Log in</Link>
                </nav>
            </header>
            <main className="flex-1"><Outlet /></main>
        </div>
    )
}

/** Pages behind the login: an icon rail on the left, or on top on narrow screens. */
export function AppLayout({ onLogout }) {
    return (
        <div className="flex h-dvh flex-col md:flex-row">
            <nav
                aria-label="Main"
                className="flex shrink-0 items-center gap-1 border-b border-line bg-surface px-2 py-1 md:w-12 md:flex-col md:border-b-0 md:border-r md:px-0 md:py-2"
            >
                <NavLink
                    to="/problems"
                    aria-label="Problems"
                    title="Problems"
                    className={({ isActive }) => `btn-icon ${isActive ? 'bg-hover text-accent hover:text-accent' : ''}`}
                >
                    <Icon name="problems" />
                </NavLink>
                <div className="ml-auto flex gap-1 md:ml-0 md:mt-auto md:flex-col">
                    <ThemeToggle />
                    <button type="button" className="btn-icon" aria-label="Log out" title="Log out" onClick={onLogout}>
                        <Icon name="logout" />
                    </button>
                </div>
            </nav>
            <main className="min-h-0 min-w-0 flex-1 overflow-y-auto"><Outlet /></main>
        </div>
    )
}
