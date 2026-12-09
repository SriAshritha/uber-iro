export const API = import.meta.env.VITE_BASE_URL || 'http://localhost:3000'

// separate keys so a customer, a plumber and an admin can be logged in side by side in the same browser
const KEYS = { user: 'user-token', plumber: 'plumber-token', admin: 'admin-token' }
export const tokenKey = (role) => KEYS[ role ]
export const getToken = (role) => localStorage.getItem(KEYS[ role ])
export const setToken = (role, token) => localStorage.setItem(KEYS[ role ], token)
export const clearToken = (role) => localStorage.removeItem(KEYS[ role ])
export const authHeaders = (role) => ({ Authorization: `Bearer ${getToken(role)}` })

export const errorMessage = (err, fallback = 'Something went wrong') => {
    const data = err?.response?.data
    if (data?.message) return data.message
    if (data?.errors?.[ 0 ]?.msg) return data.errors[ 0 ].msg
    if (err?.request && !err?.response) return `Cannot reach the server at ${API}. Is the backend running?`
    return fallback
}
