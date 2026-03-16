# TravelSaver V2 Mobile App

A React Native Expo application for iOS and Android. Customer mobile app with Expo Router file-based routing.

## Features

- **Authentication**: Login and registration with token management
- **Tab Navigation**: 5 main tabs (Home, Destinations, Savings, Wallet, Profile)
- **Booking System**: Browse and book travel destinations
- **Wallet Management**: Balance tracking, top-up, and transaction history
- **Savings Goals**: Create and track travel savings goals
- **AI Planner**: Chat-based trip planning assistant
- **Support System**: FAQ and support ticket creation
- **Loyalty Tiers**: Earn and track tier progression

## Tech Stack

- **Framework**: React Native with Expo
- **Routing**: Expo Router (file-based)
- **State Management**: React Context (Auth)
- **API Client**: Fetch-based with token refresh
- **Secure Storage**: expo-secure-store
- **UI Components**: Reusable components with StyleSheet
- **Charts**: react-native-chart-kit
- **Animations**: react-native-reanimated
- **Navigation**: React Navigation (Bottom Tabs)

## Project Structure

```
mobile/
├── app/                          # Expo Router app directory
│   ├── _layout.tsx              # Root layout with AuthProvider
│   ├── auth/                    # Authentication screens
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   └── register.tsx
│   ├── (tabs)/                  # Tab navigation
│   │   ├── _layout.tsx
│   │   ├── index.tsx            # Home
│   │   ├── destinations.tsx     # Destinations
│   │   ├── savings.tsx          # Savings
│   │   ├── wallet.tsx           # Wallet
│   │   └── profile.tsx          # Profile
│   ├── destination/             # Destination detail
│   │   ├── _layout.tsx
│   │   └── [id].tsx
│   ├── wallet/                  # Wallet features
│   │   ├── _layout.tsx
│   │   └── topup.tsx
│   ├── ai-planner.tsx          # AI trip planner
│   └── support.tsx             # Support & FAQ
├── components/                  # Reusable components
│   ├── DestinationCard.tsx
│   ├── TransactionItem.tsx
│   ├── ProgressBar.tsx
│   ├── BookingCard.tsx
│   └── LoadingSpinner.tsx
├── constants/                   # App constants
│   ├── colors.ts               # Color palette
│   └── config.ts               # API & app config
├── contexts/                    # Context providers
│   └── AuthContext.tsx         # Auth state management
├── services/                    # Service layer
│   ├── api.ts                  # API client
│   ├── auth.ts                 # Auth service
│   └── storage.ts              # Secure storage wrapper
├── assets/                      # Images, fonts, etc.
├── app.json                     # Expo config
├── package.json
├── tsconfig.json
├── babel.config.js
└── eas.json                     # EAS Build config
```

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Expo CLI: `npm install -g expo-cli`

### Installation

```bash
# Install dependencies
npm install

# Start dev server
npm start

# Run on iOS
npm run ios

# Run on Android
npm run android

# Run on web
npm run web
```

## API Integration

The app uses a fetch-based API client with:
- Automatic token refresh
- Retry logic (3 attempts)
- Request/response intercepting
- Error handling

Base URL: `https://api.travelsaver.local/v1`

### API Endpoints Used

- `POST /auth/login` - User login
- `POST /auth/register` - User registration
- `POST /auth/logout` - User logout
- `POST /auth/refresh` - Token refresh
- `PUT /auth/profile` - Update profile
- `POST /auth/change-password` - Change password

## Authentication

The auth system uses secure token storage:
- Access tokens stored in Secure Storage
- Refresh tokens for auto-renewal
- Automatic logout on token expiration
- Context-based state management

## Styling

All screens use consistent styling with:
- Teal primary color (#0F766E)
- Gradient accents
- White cards with shadows
- System fonts
- Responsive layouts

## Building for Production

### iOS Build

```bash
npm run build:ios
```

### Android Build

```bash
npm run build:android
```

### EAS Build

```bash
eas build
```

## Environment Variables

Create `.env` file:

```
API_BASE_URL=https://api.travelsaver.local/v1
```

## Key Features Implementation

### Authentication Flow
- Login/Register with email and password
- Step-based registration (account → preferences)
- Token management with auto-refresh
- Logout with data cleanup

### Home Screen
- Welcome greeting with user name
- Balance summary card
- Quick action buttons
- Upcoming trips carousel
- AI recommendations
- Recent transactions

### Destinations
- Search functionality
- Category filtering
- Featured destinations carousel
- Grid view of all destinations
- Destination detail page with reviews

### Savings
- Total savings display with chart
- Active savings goals with progress bars
- Goal creation modal
- Recent transaction history
- FAB for quick access

### Wallet
- Balance card with gradient
- Quick actions (Top Up, Send, Pay)
- Monthly spending chart
- Grouped transaction history
- Detailed transaction breakdown

### Profile
- User profile with avatar
- Tier badge and tier progression
- Statistics (trips, savings, points)
- Menu items for various features
- Logout button

## Mock Data

All screens use inline mock data for demo purposes. Replace with API calls when backend is ready.

## Error Handling

The app includes:
- Network error detection and retry
- User-friendly error messages
- Loading states
- Fallback UI components

## Future Enhancements

- Push notifications
- Offline mode with local caching
- Photo upload for bookings
- Payment gateway integration
- Real-time chat
- Maps integration
- Camera for document upload

## Support

For issues or questions, create a support ticket through the in-app support feature.
