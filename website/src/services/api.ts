import axios from 'axios'

const API_BASE_URL = '/api/v1'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Token refresh queue to prevent race conditions when multiple
// requests receive 401 simultaneously. Only one refresh request
// is made; all others wait for the same promise to resolve.
let isRefreshing = false
let refreshSubscribers: Array<(token: string) => void> = []

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb)
}

function onTokenRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token))
  refreshSubscribers = []
}

function onRefreshFailed() {
  refreshSubscribers = []
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      // If a refresh is already in progress, queue this request
      if (isRefreshing) {
        return new Promise((resolve) => {
          subscribeTokenRefresh((newToken: string) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            resolve(api(originalRequest))
          })
        })
      }

      const refreshToken = localStorage.getItem('refresh_token')
      if (!refreshToken) {
        return Promise.reject(error)
      }

      isRefreshing = true

      try {
        const response = await axios.post(`${API_BASE_URL}/auth/refresh`, { refresh_token: refreshToken })
        const { access_token, refresh_token: newRefresh } = response.data
        localStorage.setItem('authToken', access_token)
        localStorage.setItem('refresh_token', newRefresh)

        // Notify all queued requests with the new token
        onTokenRefreshed(access_token)
        isRefreshing = false

        originalRequest.headers.Authorization = `Bearer ${access_token}`
        return api(originalRequest)
      } catch {
        onRefreshFailed()
        isRefreshing = false
        localStorage.removeItem('authToken')
        localStorage.removeItem('refresh_token')
        localStorage.removeItem('auth_user')
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

// Auth
export const authApi = {
  login: (email: string, password: string) => api.post('/auth/login', { email, password, client_type: 'website' }),
  register: (data: { email: string; password: string; first_name: string; last_name: string }) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  dashboard: () => api.get('/users/me/dashboard'),
  updateProfile: (data: { first_name?: string; last_name?: string; email?: string; phone?: string }) => api.put('/users/me', data),
  changePassword: (data: { old_password: string; new_password: string }) => api.post('/auth/change-password', data),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  socialLogin: (provider: string, idToken: string, name?: string, email?: string) =>
    api.post('/auth/social', { provider, id_token: idToken, name, email }),
  setup2FA: () => api.post('/auth/2fa/setup'),
  verify2FA: (code: string) => api.post('/auth/2fa/verify', { code }),
  disable2FA: (code: string) => api.post('/auth/2fa/disable', { code }),
  regenerateBackupCodes: (code: string) => api.post('/auth/2fa/backup-codes', { code }),
  recoverWith2FABackup: (temp_token: string, backup_code: string) => api.post('/auth/2fa/recover', { temp_token, backup_code }),
  validate2FA: (temp_token: string, code: string) => api.post('/auth/2fa/validate', { temp_token, code }),
  resetPassword: (token: string, new_password: string) => api.post('/auth/reset-password', { token, new_password }),
  verifyEmail: (token: string) => api.post('/auth/verify-email', { token }),
  resendVerification: (email: string) => api.post('/auth/resend-verification', { email }),
  logout: () => api.post('/auth/logout'),
  deleteAccount: () => api.delete('/users/me'),
}

// Destinations
export const destinationsApi = {
  list: (params?: Record<string, any>) => api.get('/destinations', { params }),
  featured: () => api.get('/destinations', { params: { is_featured: true, limit: 8 } }),
  get: (id: string) => api.get(`/destinations/${id}`),
  search: (q: string) => api.get('/search', { params: { q, type: 'destination' } }),
  reviews: (id: string, params?: any) => api.get(`/destinations/${id}/reviews`, { params }),
  addReview: (id: string, data: any) => api.post(`/destinations/${id}/reviews`, null, { params: data }),
}

// Bookings
export const bookingsApi = {
  create: (data: any) => api.post('/bookings', data),
  list: (params?: any) => api.get('/bookings', { params }),
  my: () => api.get('/bookings', { params: { limit: 50 } }),
  get: (id: string) => api.get(`/bookings/${id}`),
  confirm: (id: string) => api.put(`/bookings/${id}/confirm`),
  cancel: (id: string) => api.put(`/bookings/${id}/cancel`),
  payment: (id: string, amount: number, method?: string) =>
    api.put(`/bookings/${id}/payment`, null, { params: { amount, payment_method: method || 'card' } }),
}

// Wallet
export const walletApi = {
  get: () => api.get('/wallet'),
  balance: () => api.get('/wallet/balance'),
  topUp: (data: any) => api.post('/wallet/top-up', data),
  pay: (data: any) => api.post('/wallet/pay', data),
  transfer: (data: any) => api.post('/wallet/transfer', data),
  transactions: (params?: any) => api.get('/wallet/history', { params }),
  stats: () => api.get('/wallet/balance'),
}

// Payments
export const paymentsApi = {
  mpesaStkPush: (data: { phone_number: string; amount: number }) => api.post('/payments/mpesa/stk-push', data),
  mpesaStatus: (id: string) => api.get(`/payments/mpesa/status/${id}`),
  cardCharge: (data: any) => api.post('/payments/card/charge', data),
  savedCards: () => api.get('/payments/card/saved'),
  paypalCreateOrder: (data: { amount: number }) => api.post('/payments/paypal/create-order', data),
  paypalCapture: (orderId: string) => api.post('/payments/paypal/capture', { order_id: orderId }),
  pesalinkInitiate: (data: { amount: number; account_number: string; bank_code?: string }) => api.post('/payments/pesalink/initiate', data),
  pesalinkStatus: (ref: string) => api.get(`/payments/pesalink/status/${ref}`),
  bankInitiate: (data: { amount: number }) => api.post('/payments/bank/initiate', data),
  methods: () => api.get('/payments/methods'),
  saveMethod: (data: any) => api.post('/payments/methods', data),
  deleteMethod: (id: string) => api.delete(`/payments/methods/${id}`),
  setDefault: (id: string) => api.patch(`/payments/methods/${id}/default`),
}

// Savings
export const savingsApi = {
  list: () => api.get('/savings'),
  create: (data: any) => api.post('/savings', data),
  get: (id: string) => api.get(`/savings/${id}`),
  update: (id: string, data: any) => api.put(`/savings/${id}`, data),
  delete: (id: string) => api.delete(`/savings/${id}`),
  deposit: (id: string, data: { amount: number }) => api.post(`/savings/${id}/deposit`, null, { params: { amount: data.amount } }),
  withdraw: (id: string, data: { amount: number }) => api.post(`/savings/${id}/withdrawal`, null, { params: { amount: data.amount } }),
  transactions: (id: string) => api.get(`/savings/${id}/transactions`),
  enableAutoSave: (id: string, data: { amount: number; frequency: string }) => api.post(`/savings/${id}/auto-save/enable`, data),
  disableAutoSave: (id: string) => api.post(`/savings/${id}/auto-save/disable`),
  dashboard: () => api.get('/savings'),
}

// Guides
export const guidesApi = {
  list: (params?: Record<string, any>) => api.get('/guides', { params }),
  get: (id: string) => api.get(`/guides/${id}`),
  book: (id: string, data: any) => api.post(`/guides/${id}/book`, data),
  reviews: (id: string, params?: any) => api.get(`/guides/${id}/reviews`, { params }),
  addReview: (id: string, data: any) => api.post(`/guides/${id}/reviews`, data),
  hotels: (destination?: string) => api.get('/guides/hotels', { params: { destination } }),
}

// Support
export const supportApi = {
  tickets: (params?: any) => api.get('/support/tickets', { params }),
  createTicket: (data: any) => api.post('/support/tickets', data),
  getTicket: (id: string) => api.get(`/support/tickets/${id}`),
  getMessages: (id: string) => api.get(`/support/tickets/${id}/messages`),
  addMessage: (id: string, data: any) => api.post(`/support/tickets/${id}/messages`, data),
  uploadFile: (file: File) => {
    const formData = new FormData(); formData.append('file', file);
    return api.post('/support/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  faqs: (params?: any) => api.get('/support/faqs', { params }),
}

// Community
export const communityApi = {
  posts: (params?: any) => api.get('/community/posts', { params }),
  getPost: (id: string) => api.get(`/community/posts/${id}`),
  createPost: (data: any) => api.post('/community/posts', data),
  likePost: (id: string) => api.post(`/community/posts/${id}/like`),
  addComment: (id: string, data: any) => api.post(`/community/posts/${id}/comments`, data),
}

// AI
export const aiApi = {
  planTrip: (data: any) => api.post('/ai/trip-plan', data),
  recommend: (data: any) => api.post('/ai/recommendations', data),
  budgetOptimize: (data: any) => api.post('/ai/budget-optimizer', data),
  safetyCheck: (destinationId: string) => api.get(`/ai/safety-advisor/${destinationId}`),
}

// Rewards
export const rewardsApi = {
  tiers: () => api.get('/rewards/tiers'),
  list: () => api.get('/rewards'),
  myRewards: () => api.get('/rewards/my-rewards'),
  redeem: (id: string) => api.post(`/rewards/redeem/${id}`),
  balance: () => api.get('/rewards/balance'),
}

// Preferences
export const preferencesApi = {
  get: () => api.get('/users/preferences'),
  update: (data: any) => api.put('/users/preferences', data),
}

// Notifications
export const notificationsApi = {
  list: (params?: any) => api.get('/notifications', { params }),
  unreadCount: () => api.get('/notifications/stats'),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
}

// Wishlist
export const wishlistApi = {
  list: () => api.get('/wishlist'),
  add: (destinationId: string) => api.post(`/wishlist/${destinationId}`),
  remove: (destinationId: string) => api.delete(`/wishlist/${destinationId}`),
  count: (destinationId: string) => api.get(`/wishlist/count/${destinationId}`),
}

// Currency
export const currencyApi = {
  rates: (base?: string) => api.get('/currency/rates', { params: { base } }),
  convert: (amount: number, from: string, to: string) => api.get('/currency/convert', { params: { amount, from_currency: from, to_currency: to } }),
}

// Group Savings
export const groupSavingsApi = {
  list: () => api.get('/group-savings'),
  get: (id: string) => api.get(`/group-savings/${id}`),
  create: (data: any) => api.post('/group-savings', data),
  join: (inviteCode: string) => api.post('/group-savings/join', null, { params: { invite_code: inviteCode } }),
  deposit: (id: string, data: { amount: number }) => api.post(`/group-savings/${id}/deposit`, data),
}

// Buddies
export const buddiesApi = {
  list: (params?: any) => api.get('/buddies', { params }),
  create: (data: any) => api.post('/buddies', data),
  myRequests: () => api.get('/buddies/my-requests'),
  matches: () => api.get('/buddies/matches'),
  acceptMatch: (id: string) => api.post(`/buddies/matches/${id}/accept`),
  declineMatch: (id: string) => api.post(`/buddies/matches/${id}/decline`),
}

// Gamification
export const gamificationApi = {
  badges: () => api.get('/gamification/badges'),
  myStats: () => api.get('/gamification/my-stats'),
  leaderboard: () => api.get('/gamification/leaderboard'),
}

// Referrals
export const referralsApi = {
  getCode: () => api.get('/referrals/code'),
  apply: (code: string) => api.post('/referrals/apply', null, { params: { code } }),
  stats: () => api.get('/referrals/stats'),
  leaderboard: (limit?: number) => api.get('/referrals/leaderboard', { params: { limit } }),
}

// Search
export const searchApi = {
  search: (q: string, type?: string) => api.get('/search', { params: { q, type } }),
}

// Carbon
export const carbonApi = {
  estimate: (data: any) => api.post('/carbon/estimate', data),
  myFootprint: () => api.get('/carbon/my-footprint'),
}

// Insurance
export const insuranceApi = {
  quote: (data: any) => api.post('/insurance/quote', data),
  purchase: (data: any) => api.post('/insurance/purchase', data),
  policies: () => api.get('/insurance/policies'),
}

// Weather
export const weatherApi = {
  forecast: (destinationId: string) => api.get(`/weather/destinations/${destinationId}`),
  advisories: (destinationId: string) => api.get(`/weather/destinations/${destinationId}/advisories`),
}

// Price Alerts
export const priceAlertsApi = {
  list: () => api.get('/price-alerts'),
  create: (data: any) => api.post('/price-alerts', data),
  delete: (id: string) => api.delete(`/price-alerts/${id}`),
  history: (destinationId: string) => api.get(`/price-alerts/price-history/${destinationId}`),
}

// Newsletter & Contact (public, no auth)
export const publicApi = {
  newsletterSubscribe: (email: string, source?: string) => api.post('/newsletter/subscribe', { email, source: source || 'website' }),
  newsletterUnsubscribe: (email: string) => api.post('/newsletter/unsubscribe', { email }),
  contactSubmit: (data: { name: string; email: string; subject: string; message: string }) => api.post('/contact', data),
}

export default api
