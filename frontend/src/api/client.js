import axios from 'axios'

/** Raised when the server no longer accepts the session cookie. useAuth clears the user on it. */
export const SESSION_EXPIRED_EVENT = 'pisces:session-expired'

const client = axios.create({ baseURL: '/api/v1' })

client.interceptors.request.use((config) => {
  config.headers['Accept-Language'] = document.documentElement.lang === 'en' ? 'en' : 'vi'
  return config
})

/** A 401 from these means "wrong password" or "not signed in yet", not an expired session. */
const isSessionProbe = (url = '') => url.startsWith('/auth/')

client.interceptors.response.use(undefined, (err) => {
  if (err.response?.status === 401 && !isSessionProbe(err.config?.url)) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
  return Promise.reject(err)
})

export default client
