# TravelSaver V2 Mobile - Quick Start Guide

## 🚀 Getting Started in 5 Minutes

### Prerequisites
- Node.js v16+ installed
- npm or yarn package manager
- Expo CLI: `npm install -g expo-cli`

### Installation

```bash
# Navigate to project directory
cd mobile

# Install all dependencies
npm install

# Start the development server
npm start
```

### Running the App

**Development (Choose one):**
```bash
# iOS Simulator (Mac only)
npm run ios

# Android Emulator
npm run android

# Web Browser
npm run web
```

**Scanning with Expo Go:**
- Download Expo Go app on your phone
- Scan the QR code shown in terminal
- App loads on your device

## 📱 Demo Flow

### First Time
1. **Welcome Screen**: See login page
2. **Create Account**: Try the 2-step registration:
   - Step 1: Enter name, email, password
   - Step 2: Select travel preferences and budget

### After Login
Explore these features:

1. **Home Tab** - Main dashboard with balance and quick actions
2. **Destinations Tab** - Browse travel destinations with search and filters
3. **Savings Tab** - Create savings goals and track progress
4. **Wallet Tab** - Manage balance and view transactions
5. **Profile Tab** - User profile and tier progression

### Feature Screens
- Tap "Book Now" on any destination to see detail page
- Tap "Top Up" button to try wallet top-up flow
- Tap "AI Plan" to chat with AI planner
- Tap profile menu items for more features

## 🎨 Key Visual Elements

- **Color Scheme**: Teal (#0F766E) primary with gradient accents
- **Cards**: White cards with subtle shadows
- **Icons**: Material Design icons throughout
- **Charts**: LineChart (savings) and BarChart (spending)
- **Gradients**: Teal-to-light-teal gradient on major CTAs

## 🔧 Configuration

### Environment Setup

Create `.env` file in project root (optional for now):
```
API_BASE_URL=https://api.travelsaver.local/v1
```

### Update API Endpoints

Edit `constants/config.ts`:
```typescript
export const API_CONFIG = {
  BASE_URL: 'YOUR_API_URL', // Update this
  // ... other config
};
```

## 📚 Project Structure Quick Reference

```
mobile/
├── app/                    # All screens and navigation
├── components/             # Reusable UI components
├── services/              # API, Auth, Storage
├── contexts/              # React Context (Auth)
├── constants/             # Colors and config
├── assets/                # Images and fonts
├── package.json           # Dependencies
└── README.md              # Full documentation
```

## 🔑 Key Files to Modify

### For Backend Integration

1. **services/api.ts** - Update API client with your endpoints
2. **services/auth.ts** - Update authentication logic
3. **constants/config.ts** - Update API base URL

### For Styling

1. **constants/colors.ts** - Update color palette
2. **Individual screens** - Modify StyleSheet objects

### For Features

1. **App screens** - Modify individual tab/feature screens
2. **components/** - Update reusable components

## 🧪 Testing Features

### Login Screen
- Email: test@example.com
- Password: password123
- Uses mock authentication (no backend required)

### Mock Data
All screens include mock data:
- Destinations with images and reviews
- Transactions with categories
- Savings goals with progress
- User profile information

## 📦 Build for Production

### iOS Build
```bash
eas build --platform ios
```

### Android Build
```bash
eas build --platform android
```

### Build Locally (Advanced)
```bash
# Requires Xcode (iOS) or Android Studio
npm run build:ios
npm run build:android
```

## 🐛 Troubleshooting

### Port Already in Use
```bash
# Kill process on port 8081
lsof -ti:8081 | xargs kill -9
npm start
```

### Clear Cache
```bash
npm start -- --clear
```

### Module Not Found
```bash
rm -rf node_modules
npm install
```

### TypeScript Errors
```bash
# Regenerate types
tsc --noEmit
```

## 📖 Learn More

- **Expo Docs**: https://docs.expo.dev
- **React Native**: https://reactnative.dev
- **Expo Router**: https://expo.github.io/router/
- **Project Manifest**: See PROJECT_MANIFEST.md for complete file listing

## 🎯 Next Steps

1. ✅ Install dependencies
2. ✅ Run development server
3. ✅ Explore all screens
4. ✅ Update API endpoints in constants/config.ts
5. ✅ Connect to your backend
6. ✅ Customize colors in constants/colors.ts
7. ✅ Replace mock data with real API calls
8. ✅ Test on real devices
9. ✅ Build for app stores

## 💡 Tips

- Use **Expo Go** app for fastest development iteration
- Check **browser console** (web mode) for errors
- Use **React DevTools** for component inspection
- Mock data is in individual screen files - easy to replace
- All components are in `components/` for reuse
- Context API used for auth state management

## 🤝 Support

For issues:
1. Check terminal for error messages
2. Review PROJECT_MANIFEST.md for file details
3. Check Expo documentation
4. Review service implementations in `services/`

## ✨ What's Included

✅ Complete authentication system
✅ 5 main tabs with navigation
✅ 10+ feature screens
✅ 5 reusable components
✅ Secure token storage
✅ API client with retry logic
✅ Mock data for all screens
✅ Consistent design system
✅ Charts and data visualization
✅ Form validation and error handling
✅ Loading states and spinners
✅ TypeScript support

Ready to code? Run `npm start` now! 🎉
