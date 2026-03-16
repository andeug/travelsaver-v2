import axios from 'axios'

const API_BASE_URL = process.env.REACT_APP_API_URL || '/api'

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add request interceptor for authentication token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Add response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('authToken')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

// Auth endpoints
export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),
  signup: (email: string, password: string, name: string) =>
    apiClient.post('/auth/signup', { email, password, name }),
  logout: () => apiClient.post('/auth/logout'),
  me: () => apiClient.get('/auth/me'),
}

// Destinations endpoints
export const destinationsApi = {
  getAll: (filters?: Record<string, any>) =>
    apiClient.get('/destinations', { params: filters }),
  getById: (id: string) =>
    apiClient.get(`/destinations/${id}`),
  getPopular: () =>
    apiClient.get('/destinations/popular'),
  search: (query: string) =>
    apiClient.get('/destinations/search', { params: { q: query } }),
}

// Bookings endpoints
export const bookingsApi = {
  create: (data: any) =>
    apiClient.post('/bookings', data),
  getMyBookings: () =>
    apiClient.get('/bookings/my'),
  getById: (id: string) =>
    apiClient.get(`/bookings/${id}`),
  cancel: (id: string) =>
    apiClient.post(`/bookings/${id}/cancel`),
}

// Wallet endpoints
export const walletApi = {
  getBalance: () =>
    apiClient.get('/wallet/balance'),
  getTransactions: () =>
    apiClient.get('/wallet/transactions'),
  topUp: (amount: number) =>
    apiClient.post('/wallet/topup', { amount }),
  transfer: (toUserId: string, amount: number) =>
    apiClient.post('/wallet/transfer', { toUserId, amount }),
}

// Savings endpoints
export const savingsApi = {
  getGoals: () =>
    apiClient.get('/savings/goals'),
  createGoal: (data: any) =>
    apiClient.post('/savings/goals', data),
  updateGoal: (id: string, data: any) =>
    apiClient.put(`/savings/goals/${id}`, data),
  deleteGoal: (id: string) =>
    apiClient.delete(`/savings/goals/${id}`),
  getTransactions: () =>
    apiClient.get('/savings/transactions'),
}

// Guides endpoints
export const guidesApi = {
  getAll: (filters?: Record<string, any>) =>
    apiClient.get('/guides', { params: filters }),
  getById: (id: string) =>
    apiClient.get(`/guides/${id}`),
  book: (id: string, data: any) =>
    apiClient.post(`/guides/${id}/book`, data),
}

export default apiClient
