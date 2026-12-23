// In development the API runs on its own port; in production one server serves both.
export const API_URL = `${import.meta.env.DEV ? 'http://localhost:5000' : ''}/api`
