import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Navigate, Routes, Route } from 'react-router-dom';
import { AppLayout, PublicLayout } from './frontend/components/Layouts.jsx';
import { LoginForm, RegisterForm } from './frontend/components/Form';
import Landing from './frontend/pages/Landing.jsx';
import Problems from './frontend/pages/Problems.jsx';
import ProblemForm from './frontend/pages/ProblemForm.jsx';
import Workbench from './frontend/pages/Workbench.jsx';
import { API_URL } from './frontend/api.js';


function App() {
    const [logged, setLogged] = useState(false)
    const [userId, setUserId] = useState(null)
    const [checking, setChecking] = useState(true) // until the server says whether there is a login
    useEffect(() => {
        // Restore the login from the HttpOnly cookie, which JavaScript cannot read
        fetch(`${API_URL}/userId`, { credentials: 'include' })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data) return
                setUserId(data.userId)
                setLogged(true)
            })
            .catch((err) => console.error('Could not restore login:', err))
            .finally(() => setChecking(false))
    }, [])

    const handleLogout = async () => {
        try {
            const response = await fetch(`${API_URL}/logout`, {
                method: 'POST',
                credentials: 'include'
            })
            if (!response.ok) throw new Error('Logout failed')
            setLogged(false)
            setUserId(null)
        } catch (err) {
            // Only the server can clear the cookie, so the user is still logged in
            console.error('Logout error:', err)
        }
    }

    let privateElement = <Navigate to='/login' replace />
    if (logged) privateElement = <AppLayout onLogout={handleLogout} />
    else if (checking) privateElement = <p className='p-4 text-muted'>Loading...</p>

    return (
        <Router>
            <Routes>
                <Route element={logged ? <Navigate to='/problems' replace /> : <PublicLayout />}>
                    <Route path='/' element={<Landing />} />
                    <Route path='/login' element={<LoginForm setLogged={setLogged} setUserId={setUserId} />} />
                    <Route path='/register' element={<RegisterForm />} />
                </Route>
                <Route element={privateElement}>
                    <Route path='/problems' element={<Problems userId={userId} />} />
                    <Route path='/problems/new' element={<ProblemForm userId={userId} />} />
                    <Route path='/problems/:id' element={<Workbench userId={userId} />} />
                    <Route path='/problems/:id/edit' element={<ProblemForm userId={userId} />} />
                </Route>
                <Route path='*' element={<Navigate to='/' replace />} />
            </Routes>
        </Router>
    );
}

export default App;
