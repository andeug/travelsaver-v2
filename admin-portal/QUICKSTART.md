# TravelSaver V2 Admin Portal - Quick Start Guide

## 🚀 Getting Started in 5 Minutes

### 1. Install Dependencies
```bash
cd /path/to/admin-portal
npm install
```

### 2. Start Development Server
```bash
npm run dev
```
The app will be available at `http://localhost:5173`

### 3. Login
- **Email**: admin@travelsaver.com (or any email)
- **Password**: Any password (mock auth)

## 📁 Where to Find Things

### Dashboard & Overview
- `src/pages/DashboardPage.tsx` - Main KPI dashboard

### User Management
- `src/pages/users/UsersListPage.tsx` - User table view
- `src/pages/users/UserDetailPage.tsx` - User profile view

### Bookings
- `src/pages/bookings/BookingsPage.tsx` - Booking list
- `src/pages/bookings/BookingDetailPage.tsx` - Booking details

### Financial
- `src/pages/savings/SavingsOverviewPage.tsx` - Savings goals
- `src/pages/wallet/WalletOverviewPage.tsx` - Wallet & transactions

### Content
- `src/pages/guides/GuidesListPage.tsx` - Travel guides
- `src/pages/destinations/DestinationsListPage.tsx` - Destinations

### Support & Community
- `src/pages/support/TicketsListPage.tsx` - Support tickets
- `src/pages/support/FAQPage.tsx` - FAQ management
- `src/pages/support/LiveChatPage.tsx` - Live chat
- `src/pages/community/ModerationPage.tsx` - Moderation

### Analytics & AI
- `src/pages/analytics/AnalyticsPage.tsx` - Charts & metrics
- `src/pages/ai/AIInsightsPage.tsx` - AI insights
- `src/pages/ai/AIConfigPage.tsx` - AI configuration

### CMS & Settings
- `src/pages/cms/PagesListPage.tsx` - Page management
- `src/pages/cms/MediaLibraryPage.tsx` - Media library
- `src/pages/settings/SettingsPage.tsx` - System settings

## 🎨 Theme Switching

Located in the top-right corner (user menu):
- Light (default)
- Dark
- Ocean (blue theme)
- Sunset (orange theme)
- Forest (green theme)

Themes are stored in `localStorage` and persist across sessions.

## 📊 Making Changes

### Add a New Page
1. Create file in `src/pages/YourPage.tsx`
2. Add route in `src/App.tsx`
3. Add sidebar menu item in `src/components/layout/Sidebar.tsx`

### Modify Colors
Edit `tailwind.config.ts` or CSS variables in `src/index.css`:
```css
--color-primary: #0f766e;
--color-secondary: #1e293b;
--color-accent: #f59e0b;
```

### Update API Endpoint
API configuration is in `src/services/api.ts`:
```typescript
const baseURL = '/api/v1'  // Change this to your API
```

## 🔐 Authentication

The app uses mock authentication for demo purposes. To integrate with real backend:

1. Update `src/contexts/AuthContext.tsx` login method
2. Replace mock API calls with real endpoints
3. Store JWT token in localStorage

## 📦 Build for Production

```bash
npm run build
```

This creates optimized files in `dist/` directory.

## 🐳 Docker Deployment

```bash
docker build -t travelsaver-admin:latest .
docker run -p 80:80 travelsaver-admin:latest
```

Visit `http://localhost:80`

## 🔧 Useful Commands

```bash
npm run dev           # Start dev server
npm run build         # Build for production
npm run preview       # Preview production build
npm run lint          # Check code quality
npm run type-check    # Verify TypeScript
```

## 📋 Project Statistics

- **25+ Pages** fully functional and styled
- **3 Layout Components** (AdminLayout, Sidebar, TopBar)
- **926+ Lines** of TypeScript code
- **5 Theme Options** with CSS custom properties
- **Mock Data** for all pages
- **Responsive Design** mobile to desktop
- **Dark Mode** built-in

## 🐛 Common Issues

### Port Already in Use
```bash
npm run dev -- --port 3000
```

### TypeScript Errors
```bash
npm run type-check
```

### Build Issues
```bash
rm -rf node_modules package-lock.json
npm install
npm run build
```

## 📚 Component Library

### Reusable Patterns

**Button Variants:**
- `.btn-primary` - Primary CTA
- `.btn-secondary` - Secondary action
- `.btn-ghost` - Minimal style

**Cards:**
- `.card` - Standard card styling

**Badges:**
- `.badge-success` - Green
- `.badge-danger` - Red
- `.badge-warning` - Amber
- `.badge-info` - Blue

**Form Inputs:**
- `.input-field` - Standard input styling

## 🚢 Deployment Checklist

- [ ] Remove mock data / connect to real API
- [ ] Update API endpoints in `.env`
- [ ] Test all authentication flows
- [ ] Verify mobile responsiveness
- [ ] Test all major workflows
- [ ] Set up error logging
- [ ] Configure database backups
- [ ] Set up monitoring & alerts

## 📞 Support

For questions about the codebase, refer to:
- `README.md` - Full documentation
- Component files - Well-commented code
- `src/App.tsx` - Route structure

## Next Steps

1. Integrate with backend API
2. Implement real authentication
3. Add form validation
4. Set up error boundaries
5. Configure environment variables
6. Add unit tests
7. Set up CI/CD pipeline
8. Deploy to production

---

**Version**: 2.0.0  
**Last Updated**: March 2024  
**Built with**: React 18 + TypeScript + Tailwind CSS + Vite
