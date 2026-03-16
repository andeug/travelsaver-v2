# TravelSaver V2 Customer Website

A modern, full-featured React + TypeScript + Tailwind CSS web application for TravelSaver - the intelligent travel fintech platform that helps users save smart and travel far.

## Project Overview

TravelSaver V2 is a public-facing customer website where users can:

- Browse and discover 150+ travel destinations
- Create and manage savings goals for their dream trips
- Use an AI-powered trip planner for personalized recommendations
- Book flights, hotels, and activities through integrated booking
- Manage their digital wallet and savings
- Connect with local travel guides
- Track savings progress with analytics and charts
- Access travel guides and resources

## Tech Stack

- **Frontend Framework**: React 18
- **Language**: TypeScript
- **Styling**: Tailwind CSS 3.3.6
- **Build Tool**: Vite 5.0.8
- **Routing**: React Router v6
- **State Management**: React Context + TanStack React Query
- **Animations**: Framer Motion
- **Charts**: Recharts
- **Icons**: Lucide React
- **Date Handling**: date-fns
- **HTTP Client**: Axios
- **Deployment**: Docker + Nginx SPA routing

## Project Structure

```
travelsaver-v2/website/
├── public/                          # Static assets
├── src/
│   ├── components/
│   │   └── layout/
│   │       ├── Header.tsx           # Sticky header with nav, auth buttons
│   │       └── Footer.tsx           # Footer with links, newsletter signup
│   ├── contexts/
│   │   └── AuthContext.tsx          # Authentication state management
│   ├── pages/
│   │   ├── HomePage.tsx             # Landing page with hero, features, testimonials
│   │   ├── DestinationsPage.tsx     # Destination discovery with filters & sort
│   │   ├── DestinationDetailPage.tsx # Single destination with full details
│   │   ├── BookingPage.tsx          # Multi-step booking flow (6 steps)
│   │   ├── WalletPage.tsx           # Wallet management and transaction history
│   │   ├── SavingsPage.tsx          # Savings goals with analytics
│   │   ├── GuidesPage.tsx           # Travel guides directory
│   │   ├── AIPlannerPage.tsx        # AI trip planning chatbot
│   │   ├── LoginPage.tsx            # Split layout login form
│   │   ├── SignUpPage.tsx           # 3-step registration flow
│   │   ├── ProfilePage.tsx          # User profile and settings
│   │   ├── HowItWorksPage.tsx       # Feature explanation with FAQs
│   │   ├── AboutPage.tsx            # Company info and team
│   │   ├── ContactPage.tsx          # Contact form and info
│   │   └── NotFound.tsx             # 404 page
│   ├── services/
│   │   └── api.ts                   # Axios client with interceptors
│   ├── App.tsx                      # Router configuration
│   ├── main.tsx                     # Entry point
│   └── index.css                    # Global styles + animations
├── index.html                       # HTML entry with meta tags
├── vite.config.ts                   # Vite configuration
├── tailwind.config.ts               # Tailwind theme customization
├── tsconfig.json                    # TypeScript configuration
├── package.json                     # Dependencies
├── Dockerfile                       # Multi-stage Docker build
├── nginx.conf                       # Nginx configuration for SPA routing
└── README.md                        # This file
```

## Features

### 1. Modern UI/UX
- Clean, professional design with travel-inspired aesthetics
- Gradient backgrounds (teal-600 to emerald-500)
- Smooth animations with Framer Motion
- Responsive design for mobile, tablet, and desktop
- Interactive hover effects and transitions

### 2. Authentication System
- User registration with 3-step flow (personal info → preferences → verification)
- Login with email/password
- Social login buttons (Google, Apple)
- User avatar and profile management
- Mock authentication system with localStorage

### 3. Destination Discovery
- Browse 150+ destinations with detailed information
- Advanced filtering (continent, budget range, climate, activities)
- Search functionality
- Multiple sort options (popular, price, rating, trending)
- Destination detail pages with:
  - Image gallery
  - Key information (climate, safety, visa)
  - Top attractions
  - Available activities with pricing
  - Visa information
  - Traveler reviews
  - Related destinations

### 4. Booking System
- Multi-step booking flow (6 steps)
- Step 1: Date and traveler selection
- Step 2: Hotel selection (3 options with amenities)
- Step 3: Flight selection (with departure/arrival times)
- Step 4: Car rental add-on
- Step 5: Travel insurance add-on
- Step 6: Review and payment with wallet integration
- Real-time price calculation
- Progress indicator

### 5. Wallet Management
- Balance display with gradient card
- Quick actions: Top Up, Transfer, Withdraw
- Transaction history with filters
- Monthly spending analysis
- Balance history chart
- Transaction details (date, amount, status)

### 6. Savings Goals
- Create and track multiple savings goals
- Progress bars with visual indicators
- Savings growth chart
- Distribution pie chart by goal
- Monthly contribution tracking
- Goal details with monthly targets
- Automatic status tracking

### 7. AI Trip Planner
- Interactive chat-style interface
- Suggested prompts for new users
- Quick setup forms (destination, budget, travelers)
- AI-powered recommendations
- Trip summary and booking options

### 8. Travel Guides
- Browse professional travel guides
- Filter by location and specialization
- Languages supported by each guide
- Ratings and reviews
- Hourly rates and booking
- Guide profiles with bio

### 9. User Profile & Settings
- Personal information management
- Travel preferences
- Notification settings
- Security features (password change, 2FA)
- Tier status with progress tracking
- Logout functionality

### 10. Additional Pages
- How It Works: 4-step process explanation
- About: Company story, values, team
- Contact: Contact form, methods, FAQs
- 404: Custom not found page
- Home: Hero, features, testimonials, calculator

## Brand Colors

- **Primary**: #0F766E (Teal)
- **Gradient**: from-teal-600 to-emerald-500
- **Accent**: #F59E0B (Amber)
- **Background**: #F8FAFC (Slate-50)
- **Text**: #1E293B (Slate-800)

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Navigate to the website directory
cd /sessions/eager-jolly-allen/mnt/DomVentures/travelsaver-v2/website

# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

### Development Server

The app runs on `http://localhost:3000` by default with Vite.

### API Integration

The app includes a configured Axios client in `src/services/api.ts` with:
- Base URL configuration for backend API
- Request/response interceptors
- Authentication token handling
- Error handling with automatic 401 redirect

Update the API endpoints to match your backend server.

## Mock Data

All pages include complete mock data for demonstration:
- 9 sample destinations with full details
- 6 travel guides with profiles
- 3 active savings goals
- Transaction history
- Chart data for analytics
- Testimonials and reviews

## Docker Deployment

### Build Image

```bash
docker build -t travelsaver-website:latest .
```

### Run Container

```bash
docker run -p 80:80 travelsaver-website:latest
```

The app will be available at `http://localhost`

## Key Implementation Details

### Authentication Flow
- Custom AuthContext with login/signup/logout
- Mock API calls with delays
- User state persisted during session
- Protected routes can be added using useAuth hook

### Responsive Design
- Mobile-first approach
- Tailwind breakpoints: sm, md, lg, xl
- Hidden mobile menu on desktop
- Touch-friendly buttons and inputs

### Animations
- Page transitions with Framer Motion
- Hover effects on cards and buttons
- Loading states with animation
- Scroll-triggered animations with whileInView

### Performance Optimizations
- Vite code splitting by route
- Lazy loading with React Router
- Image optimization with external URLs
- Recharts for efficient charting

### Accessibility
- Semantic HTML elements
- ARIA labels where needed
- Keyboard navigation support
- Proper form labels and inputs
- Color contrast compliance

## Future Enhancements

- Real API integration
- Payment gateway integration (Stripe, PayPal)
- User authentication with JWT
- Database persistence
- Advanced AI recommendations
- Push notifications
- Mobile app sync
- Internationalization (i18n)
- Dark mode toggle
- Analytics tracking

## Browser Support

- Chrome/Edge (latest)
- Firefox (latest)
- Safari (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## License

Proprietary - TravelSaver V2

## Support

For issues or questions, contact support@travelsaver.com or visit the contact page.
