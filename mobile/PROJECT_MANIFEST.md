# TravelSaver V2 Mobile App - Project Manifest

## Project Overview

Complete React Native Expo mobile application for iOS and Android with Expo Router file-based routing. Customer-facing travel booking and savings management app with comprehensive UI, authentication, and feature screens.

## File Structure

### Configuration Files
- **package.json** - Dependencies (Expo SDK 51, React Native, @react-navigation, expo-secure-store, react-native-chart-kit, etc.)
- **app.json** - Expo app configuration (name: "TravelSaver", scheme: "travelsaver", iOS/Android bundles)
- **tsconfig.json** - TypeScript configuration with path aliases
- **babel.config.js** - Babel configuration with plugins for reanimated and module resolver
- **eas.json** - EAS Build configuration (development, preview, production profiles)
- **.gitignore** - Git exclusions for dependencies, build artifacts, and environment files

### App Directory (Expo Router)

#### Root Layout
- **app/_layout.tsx** - Root navigation with AuthProvider, theme setup, and font loading

#### Authentication
- **app/auth/_layout.tsx** - Auth stack navigation
- **app/auth/login.tsx** - Login screen (email/password, Remember Me, social login, link to register)
- **app/auth/register.tsx** - 2-step registration (account info → travel preferences with tags and budget slider)

#### Tab Navigation
- **app/(tabs)/_layout.tsx** - Bottom tab navigator (5 tabs: Home, Destinations, Savings, Wallet, Profile)
- **app/(tabs)/index.tsx** - Home screen (greeting, balance card, quick actions, upcoming trips, recommendations, recent transactions)
- **app/(tabs)/destinations.tsx** - Destinations screen (search, category filter, featured carousel, grid view)
- **app/(tabs)/savings.tsx** - Savings screen (total savings with chart, active goals with progress bars, create goal FAB, transactions)
- **app/(tabs)/wallet.tsx** - Wallet screen (balance card, quick actions, monthly spending chart, grouped transaction history)
- **app/(tabs)/profile.tsx** - Profile screen (avatar, name, tier badge, stats, menu items, tier progression, logout)

#### Feature Screens
- **app/destination/_layout.tsx** - Destination detail navigation
- **app/destination/[id].tsx** - Destination detail page (hero image, rating, safety/price stats, description, activities tags, reviews, Book Now button)
- **app/wallet/_layout.tsx** - Wallet feature navigation
- **app/wallet/topup.tsx** - Top-up wallet screen (amount input, preset amounts, payment method selection, summary, confirm button)
- **app/ai-planner.tsx** - AI trip planner (chat interface, message bubbles, input area)
- **app/support.tsx** - Support & FAQ (quick action cards, live chat, support ticket form, expandable FAQ list)

### Components Directory

Reusable React Native components with complete styling:

- **components/LoadingSpinner.tsx** - Activity indicator with optional full-screen mode
- **components/ProgressBar.tsx** - Progress bar with optional label and percentage display
- **components/DestinationCard.tsx** - Destination card (image, rating badge, name, country, price, compact variant)
- **components/TransactionItem.tsx** - Transaction list item (icon, description, category, amount, date)
- **components/BookingCard.tsx** - Booking summary card (image, status badge, location, dates, price)

### Constants Directory

- **constants/colors.ts** - Complete color palette (primary teal, secondary purple, accent gold, status colors, neutral grays) + shadow definitions
- **constants/config.ts** - API config (base URL, timeout, retry settings, auth config, feature flags, limits, external URLs)

### Services Directory

- **services/storage.ts** - SecureStore wrapper (getSecure, setSecure, removeSecure, clearAll)
- **services/api.ts** - Fetch-based API client with auto token refresh, retry logic, error handling (get, post, put, patch, delete methods)
- **services/auth.ts** - Authentication service (login, register, logout, refresh token, get current user, update profile, change password)

### Contexts Directory

- **contexts/AuthContext.tsx** - Auth context provider with hooks (user state, login, register, logout, refresh token, update user)

### Assets Directory

- **assets/fonts/.gitkeep** - Font directory placeholder

### Documentation

- **README.md** - Comprehensive guide with features, tech stack, project structure, setup instructions, API details, and building guidelines
- **PROJECT_MANIFEST.md** - This file

## Complete Feature List

### Authentication
- Email/password login and registration
- 2-step registration flow (account → preferences)
- Travel preference selection with tags
- Budget range slider
- Social login buttons (UI ready)
- Remember Me toggle
- Secure token storage
- Auto token refresh
- Logout functionality

### Home Screen
- Welcome greeting with user name
- Wallet balance display
- Total savings display
- Quick action buttons (Book Trip, Save, Top Up, AI Plan)
- Upcoming trips horizontal carousel
- AI recommendations section
- Recent transactions list

### Destinations
- Search bar with clear button
- Category filters (All, Beach, Mountain, City, Adventure, Cultural)
- Featured destinations carousel
- All destinations grid with 2-column layout
- Destination cards with rating, reviews, and price
- Destination detail page with:
  - Hero image with favorite button
  - Location and rating
  - Safety, price, and weather stats
  - Description
  - Activities tags
  - User reviews with ratings
  - Book Now button

### Savings
- Total savings amount with chart visualization
- Active savings goals list with:
  - Icon
  - Name
  - Target and current amount
  - Deadline
  - Progress bar with percentage
- Create goal floating action button
- Create goal modal with name and amount input
- Recent activity transactions
- Transaction icons and categorization

### Wallet
- Large balance display with gradient background
- Quick action buttons (Top Up, Send, Pay)
- Monthly spending bar chart
- Income and expense stats cards
- Transaction history grouped by date
- Top-up screen with:
  - Amount input
  - Preset amounts ($50, $100, $500, $1000)
  - Payment method selection (Card, Bank, Wallet, Apple Pay)
  - Fee calculation
  - Total summary

### Profile
- User avatar with tier badge
- Name and email display
- Tier badge with progress to next tier
- Statistics (Trips, Saved, Points)
- Tier progression bar
- Menu items:
  - Edit Profile
  - My Bookings
  - Rewards
  - Support
  - Settings
- Logout button with confirmation
- App version footer

### AI Planner
- Chat interface with message bubbles
- User messages (right, teal background)
- AI messages (left, white with border)
- Text input with send button
- Placeholder for AI responses

### Support
- Quick action cards (Call, Email)
- Live chat button
- Support ticket creation form with subject and message
- Expandable FAQ list with 5 common questions
- Clean, organized layout

## Design System

### Color Palette
- **Primary**: Teal (#0F766E)
- **Primary Light**: #14B8A6
- **Primary Dark**: #115E59
- **Secondary**: Purple (#8B5CF6)
- **Accent**: Gold (#F59E0B)
- **Status**: Green (success), Red (error), Blue (info)
- **Neutral**: White, grays (50-900)

### Styling
- Consistent shadow definitions (small, medium, large)
- Border radius: 12px for cards, 8px for small elements
- Typography: 700 weight for headers, 600 for labels, 500 for body
- Spacing: 16px horizontal padding, 12px vertical gaps

### Components
- All screens use StyleSheet for styling
- Gradient backgrounds using react-native-linear-gradient
- Icons from @expo/vector-icons (MaterialCommunityIcons)
- Charts from react-native-chart-kit (LineChart, BarChart)

## Mock Data

All screens include comprehensive mock data:
- Destinations (6 with images, ratings, reviews)
- Transactions (7 with categories, icons, dates)
- Savings goals (3 active goals)
- User profile data
- FAQ questions and answers
- Chat messages

## Navigation Structure

```
Root (_layout)
├── Auth Stack
│   ├── Login
│   └── Register (2 steps)
└── Tabs Stack
    ├── Home
    ├── Destinations
    │   └── [id] (Detail)
    ├── Savings
    ├── Wallet
    │   └── topup
    ├── Profile
    └── Feature Screens
        ├── ai-planner
        └── support
```

## Key Implementation Details

### Authentication Flow
1. User logs in or registers
2. Credentials sent to API
3. Tokens stored in secure storage
4. User navigated to home screen
5. Auth state synced across app via Context
6. Tokens auto-refresh on expiration
7. Logout clears all data

### Data Management
- Auth context for user state
- Mock data for demo
- API client ready for backend integration
- Error handling and loading states on all screens

### UI/UX Features
- SafeAreaView for all screens
- KeyboardAvoidingView for forms
- ScrollView with proper content sizing
- Consistent spacing and typography
- Loading indicators
- Success/error alerts
- Disabled states during loading

## Setup and Installation

```bash
# Install dependencies
npm install

# Start development server
npm start

# Run on iOS simulator
npm run ios

# Run on Android emulator
npm run android

# Build for production
npm run build:ios
npm run build:android
```

## Production Checklist

- [ ] Replace mock data with API calls
- [ ] Update API_BASE_URL in constants/config.ts
- [ ] Add real images/assets
- [ ] Implement payment processing
- [ ] Add push notifications
- [ ] Configure app icon and splash screen
- [ ] Set up Firebase or analytics
- [ ] Create privacy policy and terms
- [ ] Test on real devices
- [ ] Configure app store listings
- [ ] Set up CI/CD pipeline

## File Count Summary

- **Total Files Created**: 31
- **Screens**: 10 (auth, tabs, features)
- **Components**: 5 reusable
- **Services**: 3 (api, auth, storage)
- **Config/Constants**: 3
- **Layout/Navigation**: 6
- **Configuration Files**: 5
- **Documentation**: 2

## Notes

- All TypeScript files are fully typed
- Components are fully functional with mock data
- Ready for backend API integration
- Responsive design for all screen sizes
- Accessibility considerations (color contrast, touch targets)
- Performance optimized (FlatList, proper memoization)
- Error handling and user feedback included
