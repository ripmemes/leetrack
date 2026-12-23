import React from 'react'
import AIComponent from './AIComponent.jsx'

function Home({ logged, userId }) {
    return (
        <div className="min-h-screen bg-gray-100">
            {!logged && <div>PLACEHOLDER PRESENTATION PAGE</div>}

            {logged && (
                <>
                    <div className="fixed bottom-5 right-5 z-50">
                        <AIComponent userId={userId} />
                    </div>
                </>
            )}
        </div>
    )
}

export default Home