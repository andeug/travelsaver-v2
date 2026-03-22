import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios'

const baseURL = '/api/v1'

const api: AxiosInstance = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Token refresh queue to handle concurrent 401s
let isRefreshing = false
let failedQueue: { resolve: (token: string) => void; reject: (error: unknown) => void }[] = []

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (token) {
      prom.resolve(token)
    } else {
      prom.reject(error)
    }
  })
  failedQueue = []
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // Queue this request until the refresh completes
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`
          return api(originalRequest)
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const refreshToken = localStorage.getItem('refresh_token')
        if (refreshToken) {
          const response = await axios.post(`${baseURL}/auth/refresh`, { refresh_token: refreshToken })
          const { access_token, refresh_token: newRefresh } = response.data
          localStorage.setItem('auth_token', access_token)
          localStorage.setItem('refresh_token', newRefresh)
          originalRequest.headers.Authorization = `Bearer ${access_token}`
          processQueue(null, access_token)
          return api(originalRequest)
        }
        processQueue(error, null)
      } catch (refreshError) {
        processQueue(refreshError, null)
        localStorage.removeItem('auth_token')
        localStorage.removeItem('refresh_token')
        localStorage.removeItem('auth_user')
        window.location.href = '/login'
      } finally {
        isRefreshing = false
      }
    }
    return Promise.reject(error)
  }
)

// Auth
export const authApi = {
  login: (email: string, password: string) => api.post('/auth/login', { email, password, client_type: 'admin' }),
  getMe: () => api.get('/auth/me'),
  userDashboard: (userId: string) => api.get(`/users/${userId}`),
  refresh: (token: string) => api.post('/auth/refresh', { refresh_token: token }),
  verify2FA: (temp_token: string, code: string) => api.post('/auth/2fa/validate', { temp_token, code }),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
}

// Users
export const usersApi = {
  list: (params?: Record<string, any>) => api.get('/users', { params }),
  get: (id: string) => api.get(`/users/${id}`),
  getMe: () => api.get('/users/me'),
  update: (id: string, data: any) => api.put(`/users/${id}`, data),
  changeRole: (id: string, role: string) => api.put(`/admin/users/${id}/role`, null, { params: { new_role: role } }),
  changeStatus: (id: string, is_active: boolean) => api.put(`/users/${id}/${is_active ? 'activate' : 'deactivate'}`),
  getActivity: (id: string, params?: any) => api.get(`/users/${id}/activity`, { params }),
  delete: (id: string) => api.delete(`/users/${id}`),
}

// Destinations
export const destinationsApi = {
  list: (params?: Record<string, any>) => api.get('/destinations', { params }),
  get: (id: string) => api.get(`/destinations/${id}`),
  create: (data: any) => api.post('/destinations', data),
  update: (id: string, data: any) => api.put(`/destinations/${id}`, data),
  delete: (id: string) => api.delete(`/destinations/${id}`),
  reviews: (id: string, params?: any) => api.get(`/destinations/${id}/reviews`, { params }),
}

// Bookings
export const bookingsApi = {
  list: (params?: Record<string, any>) => api.get('/bookings', { params }),
  get: (id: string) => api.get(`/bookings/${id}`),
  confirm: (id: string) => api.put(`/bookings/${id}/confirm`),
  cancel: (id: string) => api.put(`/bookings/${id}/cancel`),
  update: (id: string, data: any) => api.put(`/bookings/${id}`, data),
  addNote: (id: string, note: string) => api.post(`/bookings/${id}/notes`, { note }),
  hotel: (id: string) => api.get(`/bookings/${id}/hotel`),
  flight: (id: string) => api.get(`/bookings/${id}/flight`),
  adminUserBookings: (userId: string, params?: any) => api.get(`/bookings/admin/users/${userId}`, { params }),
  create: (data: any) => api.post('/bookings', data),
}

// Wallet
export const walletApi = {
  get: () => api.get('/wallet'),
  balance: () => api.get('/wallet/balance'),
  topUp: (data: any) => api.post('/wallet/top-up', data),
  transactions: (params?: any) => api.get('/wallet/history', { params }),
  freeze: (walletId: string) => api.post(`/wallet/admin/${walletId}/freeze`),
  unfreeze: (walletId: string) => api.post(`/wallet/admin/${walletId}/unfreeze`),
  adjust: (data: { wallet_id: string; amount: number; reason: string }) => api.post('/wallet/admin/adjust', data),
  adminGetUserWallet: (userId: string) => api.get(`/wallet/admin/users/${userId}`),
  adminUserHistory: (userId: string, params?: any) => api.get(`/wallet/admin/users/${userId}/history`, { params }),
}

// Savings
export const savingsApi = {
  list: (params?: any) => api.get('/savings', { params }),
  get: (id: string) => api.get(`/savings/${id}`),
  create: (data: any) => api.post('/savings', data),
  adminUserSavings: (userId: string, params?: any) => api.get(`/savings/admin/users/${userId}`, { params }),
}

// Guides
export const guidesApi = {
  list: (params?: Record<string, any>) => api.get('/guides', { params }),
  get: (id: string) => api.get(`/guides/${id}`),
  create: (data: any) => api.post('/guides', data),
  update: (id: string, data: any) => api.put(`/guides/${id}`, data),
  reviews: (id: string, params?: any) => api.get(`/guides/${id}/reviews`, { params }),
}

// Support
export const supportApi = {
  tickets: (params?: Record<string, any>) => api.get('/support/tickets', { params }),
  getTicket: (id: string) => api.get(`/support/tickets/${id}`),
  updateTicket: (id: string, data: any) => api.put(`/support/tickets/${id}`, data),
  createTicket: (data: any) => api.post('/support/tickets', data),
  assignTicket: (id: string, agentId: string) => api.put(`/support/tickets/${id}`, { assigned_to: agentId, status: 'in_progress' }),
  addMessage: (id: string, data: any) => api.post(`/support/tickets/${id}/messages`, data),
  uploadFile: (file: File) => {
    const formData = new FormData(); formData.append('file', file);
    return api.post('/support/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  getMessages: (id: string) => api.get(`/support/tickets/${id}/messages`),
  faqs: (params?: any) => api.get('/support/faqs', { params }),
  createFaq: (data: any) => api.post('/support/faqs', data),
  updateFaq: (id: string, data: any) => api.put(`/support/faqs/${id}`, data),
  deleteFaq: (id: string) => api.delete(`/support/faqs/${id}`),
  chatSessions: (params?: any) => api.get('/support/chat/sessions', { params }),
  getChatSession: (id: string) => api.get(`/support/chat/sessions/${id}`),
  getChatMessages: (id: string) => api.get(`/support/chat/sessions/${id}/messages`),
  sendChatMessage: (id: string, data: any) => api.post(`/support/chat/sessions/${id}/messages`, data),
  acceptChatSession: (id: string) => api.put(`/support/chat/sessions/${id}/accept`),
  releaseChatSession: (id: string) => api.put(`/support/chat/sessions/${id}/release`),
  closeChatSession: (id: string) => api.put(`/support/chat/sessions/${id}/close`),
}

// CMS
export const cmsApi = {
  pages: (params?: any) => api.get('/cms/pages', { params }),
  getPage: (id: string) => api.get(`/cms/pages/${id}`),
  createPage: (data: any) => api.post('/cms/pages', data),
  updatePage: (id: string, data: any) => api.put(`/cms/pages/${id}`, data),
  themes: () => api.get('/cms/themes'),
  activateTheme: (id: string) => api.post(`/cms/themes/${id}/activate`),
  media: (params?: any) => api.get('/cms/media', { params }),
  deletePage: (id: string) => api.delete(`/cms/pages/${id}`),
  // Sections
  createSection: (pageId: string, data: any) => api.post(`/cms/pages/${pageId}/sections`, data),
  updateSection: (sectionId: string, data: any) => api.put(`/cms/sections/${sectionId}`, data),
  deleteSection: (sectionId: string) => api.delete(`/cms/sections/${sectionId}`),
  // Themes
  createTheme: (data: any) => api.post('/cms/themes', data),
  updateTheme: (id: string, data: any) => api.put(`/cms/themes/${id}`, data),
  getTheme: (id: string) => api.get(`/cms/themes/${id}`),
  // Media
  uploadMedia: (formData: FormData) => api.post('/cms/media', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  deleteMedia: (id: string) => api.delete(`/cms/media/${id}`),
}

// Analytics
export const analyticsApi = {
  dashboard: () => api.get('/analytics/dashboard/stats'),
  trends: (params?: any) => api.get('/analytics/dashboard/trends', { params }),
  insights: () => api.get('/analytics/insights'),
  events: (params?: any) => api.get('/analytics/events', { params }),
  reports: (params?: any) => api.get('/analytics/reports', { params }),
  createReport: (data: any) => api.post('/analytics/reports', data),
  deleteReport: (id: string) => api.delete(`/analytics/reports/${id}`),
  exportDashboard: (data: any) => api.post('/analytics/dashboard/export', data),
}

// Admin
export const adminApi = {
  dashboard: () => api.get('/admin/dashboard'),
  users: (params?: any) => api.get('/admin/users', { params }),
  staff: () => api.get('/admin/staff'),
  settings: () => api.get('/admin/settings'),
  updateSettings: (data: any) => api.put('/admin/settings', data),
  status: () => api.get('/admin/status'),
  health: () => axios.get('/health'),
  recentActivity: () => api.get('/analytics/events', { params: { limit: 10 } }),
  partners: (params?: any) => api.get('/admin/partners', { params }),
  createPartner: (data: any) => api.post('/admin/partners', data),
  updatePartnerStatus: (id: string, data: any) => api.put(`/admin/partners/${id}/status`, data),
  updatePartnerCommission: (id: string, commission_rate: number) => api.put(`/admin/partners/${id}/commission`, { commission_rate }),
}

// Rewards
export const rewardsApi = {
  tiers: () => api.get('/rewards/tiers'),
  list: (params?: any) => api.get('/rewards', { params }),
  get: (id: string) => api.get(`/rewards/${id}`),
  create: (data: any) => api.post('/rewards', data),
  update: (id: string, data: any) => api.put(`/rewards/${id}`, data),
}

// Community
export const communityApi = {
  posts: (params?: any) => api.get('/community/posts', { params }),
  getPost: (id: string) => api.get(`/community/posts/${id}`),
  approvePost: (id: string) => api.put(`/community/posts/${id}/approve`),
  rejectPost: (id: string) => api.put(`/community/posts/${id}/reject`),
  deletePost: (id: string) => api.delete(`/community/posts/${id}`),
  featurePost: (id: string) => api.put(`/community/posts/${id}/feature`),
}

// Notifications
export const notificationsApi = {
  list: (params?: any) => api.get('/notifications', { params }),
  get: (id: string) => api.get(`/notifications/${id}`),
  stats: () => api.get('/notifications/stats'),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  delete: (id: string) => api.delete(`/notifications/${id}`),
  deleteAll: () => api.delete('/notifications'),
  sendToUser: (userId: string, data: any) => api.post(`/notifications/send-to-user/${userId}`, data),
  broadcast: (data: any) => api.post('/notifications/broadcast', data),
}

// Profile / Account
export const profileApi = {
  get: () => api.get('/auth/me'),
  update: (data: any) => api.put('/users/me', data),
  updateAvatar: (formData: FormData) => api.post('/users/me/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  changePassword: (data: { old_password: string; new_password: string }) => api.post('/auth/change-password', data),
  enable2FA: () => api.post('/auth/2fa/setup'),
  disable2FA: (code: string) => api.post('/auth/2fa/disable', { code }),
  getNotificationPrefs: () => api.get('/communications/preferences'),
  updateNotificationPrefs: (data: any) => api.put('/communications/preferences', data),
}

// AI
export const aiApi = {
  insights: () => api.get('/analytics/insights'),
  tripPlan: (data: any) => api.post('/ai/trip-plan', data),
  recommendations: (data: any) => api.post('/ai/recommendations', data),
}

// Insurance
export const insuranceApi = {
  policies: (params?: any) => api.get('/insurance/policies', { params }),
  quote: (data: any) => api.post('/insurance/quote', data),
}

// Customer Interactions (newsletter, contact)
export const interactionsApi = {
  subscribers: (params?: any) => api.get('/admin/newsletter/subscribers', { params }),
  contactSubmissions: (params?: any) => api.get('/admin/contact-submissions', { params }),
  updateContactStatus: (id: string, status: string) => api.put(`/admin/contact-submissions/${id}?status=${status}`),
}

// Payments
export const paymentsApi = {
  adminTransactions: (params?: any) => api.get('/payments/admin/transactions', { params }),
  adminRefund: (data: any) => api.post('/payments/admin/refund', data),
  adminInitiate: (data: any) => api.post('/payments/admin/initiate', data),
  adminAdjust: (data: any) => api.post('/payments/admin/adjust', data),
  reconciliation: () => api.get('/payments/admin/reconciliation'),
}

// Communications
export const communicationsApi = {
  adminLogs: (params?: any) => api.get('/communications/admin/logs', { params }),
  adminStats: () => api.get('/communications/admin/stats'),
  adminSend: (data: any) => api.post('/communications/admin/send', data),
  adminBroadcast: (data: any) => api.post('/communications/admin/broadcast', data),
}

// Search
export const searchApi = {
  search: (q: string, type?: string) => api.get('/search', { params: { q, type } }),
}

export default api
