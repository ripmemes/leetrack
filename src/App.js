import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './frontend/components/Navbar.js';
import Home from './frontend/components/Home.js';
import { LoginForm, RegisterForm } from './frontend/components/Form';
import './App.css';


function App() {
    const [logged, setLogged] = useState(false)
    const [userId, setUserId] = useState(null)
    useEffect(() => {
        // Restore the login from the HttpOnly cookie, which JavaScript cannot read
        fetch('http://localhost:5000/userId', { credentials: 'include' })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data) return
                setUserId(data.userId)
                setLogged(true)
            })
            .catch((err) => console.error('Could not restore login:', err))
    }, [])

    return (<>
        <Router>
            <Navbar logged={logged} setLogged={setLogged} setUserId={setUserId} />
            <Routes>
                <Route path='/' element={<Home logged={logged} userId={userId} />} />
                <Route path='/login' element={<LoginForm setLogged={setLogged} setUserId={setUserId} />} />
                <Route path='/register' element={<RegisterForm />} />
            </Routes>
        </Router>
    </>
    );
}

export default App;

