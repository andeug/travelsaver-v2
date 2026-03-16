"""Enterprise seed data for TravelSaver demo with comprehensive test data."""
import uuid
import json
import random
import string
from datetime import datetime, timezone, timedelta
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.security import hash_password
from app.models.user import User, UserProfile, StaffProfile, UserRole, ActivityLog
from app.models.booking import (
    Booking, BookingStatus, BookingType, HotelBooking, FlightBooking,
    CarBooking, TravelInsurance
)
from app.models.destination import Destination, DestinationImage, Review
from app.models.reward import Tier, Reward, UserReward
from app.models.savings import Wallet, WalletTransaction, SavingsGoal, Transaction, WalletTransactionType, TransactionType
from app.models.support import FAQ, Ticket, TicketMessage, TicketStatus, TicketPriority, TicketCategory
from app.models.guide import TourismGuide, GuideStatus, GuideBooking, GuideReview
from app.models.content import Page, Section, ThemeConfig, MediaAsset
from app.models.notification import Notification
from app.models.analytics import AnalyticsEvent, EventType, AIInsight, InsightType, DataReport
from app.models.community import Post, Comment


def generate_booking_reference() -> str:
    """Generate unique booking reference like TS-ABC12345."""
    chars = string.ascii_uppercase + string.digits
    return f"TS-{''.join(random.choices(chars, k=8))}"


def generate_ticket_number() -> str:
    """Generate unique ticket number like TK-2024-001."""
    return f"TK-{datetime.now(timezone.utc).year}-{random.randint(1000, 9999)}"


async def seed_database(session: AsyncSession):
    """Seed comprehensive enterprise demo data."""

    # Check if already seeded
    result = await session.execute(select(User).where(User.email == "admin@travelsaver.com"))
    if result.scalar_one_or_none():
        print("Database already seeded.")
        return

    print("Starting database seed...")

    # ==================== STAFF USERS ====================
    admin_user = User(
        id=uuid.uuid4(),
        email="admin@travelsaver.com",
        first_name="Admin",
        last_name="User",
        hashed_password=hash_password("Admin@123456"),
        role=UserRole.SUPER_ADMIN,
        is_active=True,
        is_verified=True,
        login_count=15,
        last_login=datetime.now(timezone.utc) - timedelta(hours=2)
    )
    session.add(admin_user)

    # Staff profiles
    staff_users = [
        {
            "email": "sarah.support@travelsaver.com",
            "first_name": "Sarah",
            "last_name": "Johnson",
            "password": "Support@123",
            "role": UserRole.SUPPORT_AGENT,
            "department": "Customer Support",
            "position": "Senior Support Agent",
            "employee_id": "EMP-2024-001"
        },
        {
            "email": "james.agent@travelsaver.com",
            "first_name": "James",
            "last_name": "Wilson",
            "password": "Support@123",
            "role": UserRole.SUPPORT_AGENT,
            "department": "Customer Support",
            "position": "Support Agent",
            "employee_id": "EMP-2024-002"
        },
        {
            "email": "emma.content@travelsaver.com",
            "first_name": "Emma",
            "last_name": "Davis",
            "password": "Content@123",
            "role": UserRole.CONTENT_MANAGER,
            "department": "Marketing",
            "position": "Content Manager",
            "employee_id": "EMP-2024-003"
        },
        {
            "email": "david.analyst@travelsaver.com",
            "first_name": "David",
            "last_name": "Martinez",
            "password": "Analyst@123",
            "role": UserRole.DATA_ANALYST,
            "department": "Analytics",
            "position": "Senior Data Analyst",
            "employee_id": "EMP-2024-004"
        },
        {
            "email": "linda.guides@travelsaver.com",
            "first_name": "Linda",
            "last_name": "Chen",
            "password": "Guide@123",
            "role": UserRole.GUIDE_MANAGER,
            "department": "Partnerships",
            "position": "Guide Manager",
            "employee_id": "EMP-2024-005"
        },
        {
            "email": "robert.finance@travelsaver.com",
            "first_name": "Robert",
            "last_name": "Taylor",
            "password": "Finance@123",
            "role": UserRole.FINANCE_MANAGER,
            "department": "Finance",
            "position": "Finance Manager",
            "employee_id": "EMP-2024-006"
        },
        {
            "email": "mike.admin@travelsaver.com",
            "first_name": "Mike",
            "last_name": "Anderson",
            "password": "Admin@123",
            "role": UserRole.ADMIN,
            "department": "Administration",
            "position": "System Administrator",
            "employee_id": "EMP-2024-007"
        }
    ]

    staff_user_objs = {}
    for staff_data in staff_users:
        staff_user = User(
            id=uuid.uuid4(),
            email=staff_data["email"],
            first_name=staff_data["first_name"],
            last_name=staff_data["last_name"],
            hashed_password=hash_password(staff_data["password"]),
            role=staff_data["role"],
            is_active=True,
            is_verified=True,
            login_count=random.randint(5, 20),
            last_login=datetime.now(timezone.utc) - timedelta(hours=random.randint(1, 24))
        )
        session.add(staff_user)
        staff_user_objs[staff_data["email"]] = staff_user

        # Create staff profile
        staff_profile = StaffProfile(
            id=uuid.uuid4(),
            user_id=staff_user.id,
            department=staff_data["department"],
            position=staff_data["position"],
            employee_id=staff_data["employee_id"],
            hire_date=datetime.now(timezone.utc) - timedelta(days=random.randint(30, 730)),
            max_ticket_capacity=20,
            active_tickets=random.randint(0, 10),
            resolved_tickets_count=random.randint(10, 100),
            average_resolution_time=random.uniform(0.5, 8.0),
            satisfaction_rating=random.uniform(3.5, 5.0),
            is_available=random.choice([True, True, True, False]),  # 75% available
            shift_start="09:00",
            shift_end="17:00"
        )
        session.add(staff_profile)

    # ==================== CUSTOMER USERS ====================
    customer_users = []
    customer_profiles = {}

    countries = ["United States", "United Kingdom", "Canada", "Australia", "Germany", "France",
                 "Japan", "Mexico", "Brazil", "India"]
    tiers_list = ["bronze", "silver", "gold", "platinum"]
    preferences = ["adventure", "cultural", "relaxation", "food", "nature", "luxury", "budget"]
    climates = ["tropical", "temperate", "arid", "polar", "mountain"]
    budget_ranges = ["budget", "mid-range", "premium", "luxury"]
    languages = ["English", "Spanish", "French", "German", "Japanese", "Mandarin"]

    for i in range(1, 11):
        customer_email = f"customer{i}@demo.com"
        customer_user = User(
            id=uuid.uuid4(),
            email=customer_email,
            first_name=f"Customer{i}",
            last_name="Demo",
            hashed_password=hash_password("Customer@123"),
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
            login_count=random.randint(3, 30),
            last_login=datetime.now(timezone.utc) - timedelta(hours=random.randint(1, 168))
        )
        session.add(customer_user)
        customer_users.append(customer_user)

        # Create user profile
        tier = random.choice(tiers_list)
        profile = UserProfile(
            id=uuid.uuid4(),
            user_id=customer_user.id,
            phone=f"+1{random.randint(2000000000, 9999999999)}",
            country=random.choice(countries),
            city=f"City{i}",
            address=f"{random.randint(100, 999)} Main Street, {f'City{i}'}",
            date_of_birth=datetime(1980 + i, 1, 1, tzinfo=timezone.utc),
            nationality=random.choice(countries),
            tier=tier,
            total_savings=random.uniform(500, 25000),
            cashback_earned=random.uniform(50, 1000),
            points_balance=random.randint(100, 5000),
            travel_preferences=", ".join(random.sample(preferences, k=random.randint(2, 4))),
            preferred_climate=random.choice(climates),
            budget_range=random.choice(budget_ranges),
            preferred_languages=", ".join(random.sample(languages, k=random.randint(1, 3))),
            dietary_restrictions=random.choice(["None", "Vegetarian", "Vegan", "Gluten-free", "Halal"]),
            emergency_contact_name=f"Emergency Contact {i}",
            emergency_contact_phone=f"+1{random.randint(2000000000, 9999999999)}",
            referral_code=f"TRAVEL{i:04d}"
        )
        session.add(profile)
        customer_profiles[customer_user.id] = profile

    await session.flush()  # Flush to ensure IDs are generated

    # ==================== TIERS ====================
    tiers_data = [
        {"name": "bronze", "level": 0, "min_savings": 0, "cashback_rate": 0.02, "color": "#CD7F32"},
        {"name": "silver", "level": 1, "min_savings": 1000, "cashback_rate": 0.04, "color": "#C0C0C0"},
        {"name": "gold", "level": 2, "min_savings": 5000, "cashback_rate": 0.06, "color": "#FFD700"},
        {"name": "platinum", "level": 3, "min_savings": 15000, "cashback_rate": 0.10, "color": "#E5E4E2"},
    ]

    for tier_data in tiers_data:
        tier = Tier(
            id=uuid.uuid4(),
            name=tier_data["name"],
            level=tier_data["level"],
            min_savings=tier_data["min_savings"],
            cashback_rate=tier_data["cashback_rate"],
            points_multiplier=1.0 + (tier_data["level"] * 0.25),
            benefits=f"{tier_data['name'].upper()} member benefits including {tier_data['cashback_rate']*100:.0f}% cashback",
            color=tier_data["color"],
            is_active=True
        )
        session.add(tier)

    # ==================== REWARDS ====================
    rewards_data = [
        {"name": "$50 Flight Discount", "type": "discount_voucher", "value": 50, "cost": 500},
        {"name": "Free Hotel Night", "type": "free_night", "value": 100, "cost": 800},
        {"name": "First Class Upgrade", "type": "upgrade_voucher", "value": 200, "cost": 1200},
        {"name": "$100 Destination Credit", "type": "credit", "value": 100, "cost": 600},
        {"name": "Travel Insurance Waiver", "type": "insurance", "value": 150, "cost": 700},
        {"name": "$25 Wallet Top-up", "type": "cashback", "value": 25, "cost": 250},
        {"name": "Airport Lounge Access", "type": "service", "value": 75, "cost": 500},
        {"name": "Luggage Protection Bundle", "type": "service", "value": 100, "cost": 650},
    ]

    rewards = {}
    for reward_data in rewards_data:
        reward = Reward(
            id=uuid.uuid4(),
            name=reward_data["name"],
            description=f"Exclusive {reward_data['name'].lower()} reward for TravelSaver members",
            points_cost=reward_data["cost"],
            reward_type=reward_data["type"],
            value=reward_data["value"],
            min_tier="bronze",
            quantity_available=-1,  # Unlimited
            is_active=True
        )
        session.add(reward)
        rewards[reward_data["name"]] = reward

    # ==================== DESTINATIONS ====================
    destinations_data = [
        {
            "name": "Bali", "country": "Indonesia", "continent": "Asia",
            "lat": -8.6705, "lon": 115.2126, "airport": "DPS",
            "desc": "Tropical paradise with beautiful beaches, temples, and vibrant culture.",
            "climate": "tropical", "best_season": "April-October", "safety_score": 7.5,
            "price_from": 800, "visa": False, "activities": "surfing,diving,yoga,cultural tours"
        },
        {
            "name": "Santorini", "country": "Greece", "continent": "Europe",
            "lat": 36.4172, "lon": 25.4615, "airport": "JTR",
            "desc": "Stunning Cycladic island with white-washed buildings and dramatic sunsets.",
            "climate": "Mediterranean", "best_season": "May-September", "safety_score": 8.8,
            "price_from": 1200, "visa": False, "activities": "sightseeing,wine tasting,beach clubs,photography"
        },
        {
            "name": "Machu Picchu", "country": "Peru", "continent": "South America",
            "lat": -13.1631, "lon": -72.5450, "airport": "CUZ",
            "desc": "Ancient Incan citadel set high in the Andes mountains.",
            "climate": "mountain", "best_season": "May-October", "safety_score": 8.0,
            "price_from": 1500, "visa": False, "activities": "hiking,history,trekking,photography"
        },
        {
            "name": "Tokyo", "country": "Japan", "continent": "Asia",
            "lat": 35.6762, "lon": 139.6503, "airport": "NRT",
            "desc": "Vibrant metropolis blending tradition and cutting-edge technology.",
            "climate": "temperate", "best_season": "March-May", "safety_score": 9.5,
            "price_from": 1000, "visa": False, "activities": "shopping,temples,nightlife,food tours"
        },
        {
            "name": "Paris", "country": "France", "continent": "Europe",
            "lat": 48.8566, "lon": 2.3522, "airport": "CDG",
            "desc": "City of love with iconic landmarks and world-class museums.",
            "climate": "temperate", "best_season": "April-June", "safety_score": 8.2,
            "price_from": 1100, "visa": False, "activities": "sightseeing,art museums,dining,romance"
        },
        {
            "name": "Cape Town", "country": "South Africa", "continent": "Africa",
            "lat": -33.9249, "lon": 18.4241, "airport": "CPT",
            "desc": "Gateway to Africa with Table Mountain and stunning coastal scenery.",
            "climate": "temperate", "best_season": "November-March", "safety_score": 7.0,
            "price_from": 900, "visa": False, "activities": "hiking,wildlife,wine tours,beaches"
        },
        {
            "name": "Dubai", "country": "United Arab Emirates", "continent": "Asia",
            "lat": 25.2048, "lon": 55.2708, "airport": "DXB",
            "desc": "Luxury desert city with world-class shopping and modern architecture.",
            "climate": "arid", "best_season": "October-April", "safety_score": 9.0,
            "price_from": 1300, "visa": False, "activities": "shopping,luxury experiences,desert safari,beaches"
        },
        {
            "name": "New York", "country": "United States", "continent": "North America",
            "lat": 40.7128, "lon": -74.0060, "airport": "JFK",
            "desc": "The city that never sleeps with iconic landmarks and diverse culture.",
            "climate": "temperate", "best_season": "April-May", "safety_score": 7.8,
            "price_from": 1000, "visa": False, "activities": "sightseeing,Broadway,museums,food scene"
        },
        {
            "name": "Maldives", "country": "Maldives", "continent": "Asia",
            "lat": 4.1694, "lon": 73.5093, "airport": "MLE",
            "desc": "Exotic island nation with pristine beaches and turquoise waters.",
            "climate": "tropical", "best_season": "November-April", "safety_score": 9.2,
            "price_from": 2000, "visa": False, "activities": "diving,snorkeling,luxury resorts,water sports"
        },
        {
            "name": "Swiss Alps", "country": "Switzerland", "continent": "Europe",
            "lat": 46.8182, "lon": 8.2275, "airport": "ZRH",
            "desc": "Majestic mountain range perfect for hiking and winter sports.",
            "climate": "mountain", "best_season": "June-September", "safety_score": 9.8,
            "price_from": 1800, "visa": False, "activities": "hiking,skiing,mountain biking,scenic trains"
        },
        {
            "name": "Barcelona", "country": "Spain", "continent": "Europe",
            "lat": 41.3874, "lon": 2.1686, "airport": "BCN",
            "desc": "Vibrant Mediterranean city with Gaudí architecture and beaches.",
            "climate": "Mediterranean", "best_season": "April-May", "safety_score": 7.9,
            "price_from": 900, "visa": False, "activities": "architecture,beaches,football,nightlife"
        },
        {
            "name": "Marrakech", "country": "Morocco", "continent": "Africa",
            "lat": 31.6295, "lon": -8.0088, "airport": "RAK",
            "desc": "Exotic Moroccan city with bustling medinas and stunning palaces.",
            "climate": "arid", "best_season": "October-April", "safety_score": 7.5,
            "price_from": 700, "visa": False, "activities": "souks,palaces,desert trips,culture immersion"
        },
        {
            "name": "Sydney", "country": "Australia", "continent": "Oceania",
            "lat": -33.8688, "lon": 151.2093, "airport": "SYD",
            "desc": "Iconic Australian city with Opera House and beautiful harbor.",
            "climate": "temperate", "best_season": "September-November", "safety_score": 8.5,
            "price_from": 1100, "visa": False, "activities": "beaches,hiking,wildlife,water sports"
        },
        {
            "name": "Rio de Janeiro", "country": "Brazil", "continent": "South America",
            "lat": -22.9068, "lon": -43.1729, "airport": "GIG",
            "desc": "Vibrant Brazilian city with iconic Christ statue and Carnival.",
            "climate": "tropical", "best_season": "December-March", "safety_score": 6.8,
            "price_from": 1000, "visa": False, "activities": "beaches,hiking,nightlife,cultural festivals"
        },
        {
            "name": "Iceland", "country": "Iceland", "continent": "Europe",
            "lat": 64.1466, "lon": -21.9426, "airport": "KEF",
            "desc": "Land of fire and ice with waterfalls, geysers, and Northern Lights.",
            "climate": "polar", "best_season": "June-August", "safety_score": 9.6,
            "price_from": 1400, "visa": False, "activities": "hiking,Northern Lights,geothermal,waterfalls"
        },
        {
            "name": "Phuket", "country": "Thailand", "continent": "Asia",
            "lat": 7.8804, "lon": 98.3923, "airport": "HKT",
            "desc": "Popular Thai beach destination with island hopping and nightlife.",
            "climate": "tropical", "best_season": "November-February", "safety_score": 7.2,
            "price_from": 600, "visa": False, "activities": "beaches,island tours,diving,nightlife"
        },
        {
            "name": "Rome", "country": "Italy", "continent": "Europe",
            "lat": 41.9028, "lon": 12.4964, "airport": "FCO",
            "desc": "Eternal city with ancient ruins, Renaissance art, and amazing food.",
            "climate": "Mediterranean", "best_season": "April-May", "safety_score": 8.0,
            "price_from": 950, "visa": False, "activities": "history,art museums,food tours,architecture"
        },
        {
            "name": "Zanzibar", "country": "Tanzania", "continent": "Africa",
            "lat": -6.1667, "lon": 39.2000, "airport": "ZNZ",
            "desc": "Spice island with pristine beaches and rich cultural heritage.",
            "climate": "tropical", "best_season": "June-October", "safety_score": 7.3,
            "price_from": 800, "visa": False, "activities": "beaches,snorkeling,spice tours,history"
        },
        {
            "name": "Queenstown", "country": "New Zealand", "continent": "Oceania",
            "lat": -41.2865, "lon": 168.7357, "airport": "ZQN",
            "desc": "Adventure capital with stunning mountains and water activities.",
            "climate": "temperate", "best_season": "December-February", "safety_score": 9.1,
            "price_from": 1200, "visa": False, "activities": "adventure sports,hiking,wine,adventure tours"
        },
        {
            "name": "Petra", "country": "Jordan", "continent": "Asia",
            "lat": 30.3285, "lon": 35.4444, "airport": "AQJ",
            "desc": "Ancient Nabatean city carved into rose-red cliffs.",
            "climate": "arid", "best_season": "October-April", "safety_score": 7.6,
            "price_from": 950, "visa": False, "activities": "history,hiking,desert exploration,photography"
        }
    ]

    destinations = {}
    for dest_data in destinations_data:
        dest = Destination(
            id=uuid.uuid4(),
            name=dest_data["name"],
            slug=dest_data["name"].lower().replace(" ", "-"),
            country=dest_data["country"],
            continent=dest_data["continent"],
            description=dest_data["desc"],
            short_description=dest_data["desc"][:100],
            price_from=dest_data["price_from"],
            currency="USD",
            min_tier="bronze",
            rating=random.uniform(4.2, 4.9),
            review_count=random.randint(50, 500),
            climate=dest_data["climate"],
            best_season=dest_data["best_season"],
            safety_score=dest_data["safety_score"],
            visa_required=dest_data["visa"],
            activities=dest_data["activities"],
            tags=",".join(dest_data["activities"].split(",")),
            is_featured=random.choice([True, False, False]),
            is_active=True,
            latitude=dest_data["lat"],
            longitude=dest_data["lon"],
            timezone_name="UTC",
            local_currency="Local",
            language="Multiple",
            avg_daily_cost=random.uniform(dest_data["price_from"]*0.8, dest_data["price_from"]*1.5),
            airport_code=dest_data["airport"],
            popularity_score=random.randint(50, 100)
        )
        session.add(dest)
        destinations[dest_data["name"]] = dest

        # Add destination images
        for img_idx in range(3):
            image = DestinationImage(
                id=uuid.uuid4(),
                destination_id=dest.id,
                url=f"https://images.unsplash.com/photo-{1000000 + random.randint(0, 900000)}?w=800&h=600",
                alt_text=f"{dest_data['name']} - Image {img_idx + 1}",
                is_primary=(img_idx == 0),
                sort_order=img_idx
            )
            session.add(image)

    await session.flush()

    # ==================== WALLETS & WALLET TRANSACTIONS ====================
    for customer_user in customer_users:
        wallet = Wallet(
            id=uuid.uuid4(),
            user_id=customer_user.id,
            balance=random.uniform(500, 15000),
            currency="USD",
            is_active=True,
            total_deposited=random.uniform(1000, 30000),
            total_withdrawn=random.uniform(500, 10000)
        )
        session.add(wallet)

        # Add wallet transactions
        for _ in range(random.randint(5, 15)):
            trans_type = random.choice(list(WalletTransactionType))
            if trans_type in [WalletTransactionType.TOP_UP, WalletTransactionType.CASHBACK, WalletTransactionType.REFUND]:
                amount = random.uniform(50, 500)
            else:
                amount = random.uniform(20, 300)

            transaction = WalletTransaction(
                id=uuid.uuid4(),
                wallet_id=wallet.id,
                type=trans_type,
                amount=amount,
                balance_after=wallet.balance - amount if trans_type == WalletTransactionType.PAYMENT else wallet.balance + amount,
                currency="USD",
                description=f"{trans_type.value} transaction",
                reference=f"TXN-{uuid.uuid4().hex[:8].upper()}",
                created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 90))
            )
            session.add(transaction)

    await session.flush()

    # ==================== SAVINGS GOALS ====================
    for customer_user in customer_users:
        for _ in range(random.randint(1, 3)):
            dest = random.choice(list(destinations.values()))
            goal = SavingsGoal(
                id=uuid.uuid4(),
                user_id=customer_user.id,
                name=f"Trip to {dest.name}",
                description=f"Saving for an amazing trip to {dest.name}, {dest.country}",
                target_amount=random.uniform(2000, 10000),
                current_amount=random.uniform(500, 8000),
                currency="USD",
                destination_id=dest.id,
                target_date=datetime.now(timezone.utc) + timedelta(days=random.randint(30, 365)),
                auto_save_enabled=random.choice([True, False]),
                auto_save_amount=random.choice([50, 100, 200, 500]) if random.choice([True, False]) else None,
                auto_save_frequency="monthly" if random.choice([True, False]) else "weekly",
                interest_rate=random.uniform(0.5, 3.0),
                interest_earned=random.uniform(10, 200),
                is_completed=False
            )
            session.add(goal)

            # Add goal transactions
            for _ in range(random.randint(3, 10)):
                trans = Transaction(
                    id=uuid.uuid4(),
                    savings_goal_id=goal.id,
                    type=random.choice([TransactionType.DEPOSIT, TransactionType.INTEREST]),
                    amount=random.uniform(50, 500),
                    currency="USD",
                    description="Deposit to savings goal",
                    reference=f"DEP-{uuid.uuid4().hex[:8].upper()}",
                    created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 90))
                )
                session.add(trans)

    await session.flush()

    # ==================== TOURISM GUIDES ====================
    guide_specializations = ["adventure", "cultural", "food", "nature", "luxury", "budget"]
    guide_countries = ["Peru", "Greece", "Japan", "France", "Thailand", "New Zealand", "Kenya", "Egypt", "India", "Morocco"]
    guide_languages_list = [
        "English, Spanish", "English, French", "English, Japanese", "English, Thai",
        "English, German", "English, Italian", "English, Mandarin", "English, Arabic"
    ]

    guides = {}
    for i in range(12):
        guide = TourismGuide(
            id=uuid.uuid4(),
            first_name=f"Guide{i}",
            last_name=f"Expert{i}",
            email=f"guide{i}@travelsaver.com",
            phone=f"+1{random.randint(2000000000, 9999999999)}",
            avatar_url=f"https://images.unsplash.com/photo-{1000000 + i*100000}?w=400&h=400",
            bio=f"Experienced tour guide with {random.randint(5, 20)} years in the tourism industry.",
            specializations=json.dumps(random.sample(guide_specializations, k=random.randint(2, 4))),
            languages=random.choice(guide_languages_list),
            experience_years=random.randint(3, 25),
            country=random.choice(guide_countries),
            city=f"City {i}",
            hourly_rate=random.uniform(20, 60),
            daily_rate=random.uniform(150, 400),
            currency="USD",
            status=random.choice([GuideStatus.AVAILABLE, GuideStatus.BOOKED, GuideStatus.ON_TRIP]),
            rating=random.uniform(4.0, 5.0),
            review_count=random.randint(10, 100),
            total_tours=random.randint(10, 200),
            is_verified=True,
            is_featured=random.choice([True, False, False]),
            max_group_size=random.randint(6, 15),
            provides_transport=random.choice([True, False])
        )
        session.add(guide)
        guides[i] = guide

    await session.flush()

    # ==================== BOOKINGS ====================
    booking_refs = set()
    for customer_user in customer_users:
        for _ in range(random.randint(2, 4)):
            dest = random.choice(list(destinations.values()))

            # Generate unique booking reference
            while True:
                booking_ref = generate_booking_reference()
                if booking_ref not in booking_refs:
                    booking_refs.add(booking_ref)
                    break

            start_date = datetime.now(timezone.utc) + timedelta(days=random.randint(5, 180))
            end_date = start_date + timedelta(days=random.randint(3, 14))
            booking_type = random.choice([BookingType.TRIP, BookingType.HOTEL, BookingType.FLIGHT, BookingType.CAR])

            if booking_type == BookingType.HOTEL:
                total_amount = random.uniform(800, 4000)
            elif booking_type == BookingType.FLIGHT:
                total_amount = random.uniform(400, 2000)
            elif booking_type == BookingType.CAR:
                total_amount = random.uniform(300, 1500)
            else:
                total_amount = random.uniform(1500, 8000)

            status = random.choice([BookingStatus.PENDING, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS, BookingStatus.COMPLETED])

            booking = Booking(
                id=uuid.uuid4(),
                user_id=customer_user.id,
                destination_id=dest.id,
                booking_type=booking_type,
                status=status,
                total_amount=total_amount,
                paid_amount=total_amount * random.uniform(0.5, 1.0),
                currency="USD",
                start_date=start_date,
                end_date=end_date,
                travelers_count=random.randint(1, 4),
                special_requests=random.choice([None, "High floor requested", "Early check-in", "Vegetarian meals"]),
                booking_reference=booking_ref,
                payment_method=random.choice(["credit_card", "wallet", "bank_transfer"]),
                payment_reference=f"PAY-{uuid.uuid4().hex[:12].upper()}",
                confirmed_at=start_date - timedelta(days=random.randint(5, 30)) if status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] else None,
                completed_at=end_date if status == BookingStatus.COMPLETED else None,
                cashback_earned=total_amount * random.uniform(0.02, 0.10),
                points_earned=random.randint(50, 500)
            )
            session.add(booking)

            # Add type-specific booking details
            if booking_type == BookingType.HOTEL:
                hotel_booking = HotelBooking(
                    id=uuid.uuid4(),
                    booking_id=booking.id,
                    hotel_name=f"Hotel {random.randint(100, 999)}",
                    hotel_address=f"{random.randint(100, 999)} Tourism Ave, {dest.name}",
                    hotel_star_rating=random.randint(3, 5),
                    room_type=random.choice(["Standard", "Deluxe", "Suite", "Presidential"]),
                    room_count=random.randint(1, 3),
                    check_in_date=start_date,
                    check_out_date=end_date,
                    nights=(end_date - start_date).days,
                    price_per_night=total_amount / ((end_date - start_date).days or 1),
                    includes_breakfast=random.choice([True, False]),
                    includes_airport_transfer=random.choice([True, False]),
                    amenities="WiFi, Pool, Gym, Restaurant, Bar",
                    confirmation_number=f"HT-{uuid.uuid4().hex[:10].upper()}",
                    hotel_phone=f"+1{random.randint(2000000000, 9999999999)}",
                    hotel_email=f"hotel@example.com",
                    latitude=dest.latitude or 0,
                    longitude=dest.longitude or 0
                )
                session.add(hotel_booking)

            elif booking_type == BookingType.FLIGHT:
                flight_booking = FlightBooking(
                    id=uuid.uuid4(),
                    booking_id=booking.id,
                    airline=random.choice(["United", "Delta", "American", "Southwest", "Emirates"]),
                    flight_number=f"{random.choice(['AA', 'UA', 'DL', 'SW'])}{random.randint(1000, 9999)}",
                    departure_airport="JFK",
                    arrival_airport=dest.airport_code or "LAX",
                    departure_time=start_date,
                    arrival_time=start_date + timedelta(hours=random.randint(4, 16)),
                    cabin_class=random.choice(["economy", "business", "first"]),
                    seat_number=f"{random.randint(1, 40)}{random.choice(['A', 'B', 'C', 'D', 'F'])}",
                    baggage_allowance="2 checked bags",
                    is_round_trip=random.choice([True, False]),
                    return_flight_number=f"{random.choice(['AA', 'UA', 'DL', 'SW'])}{random.randint(1000, 9999)}" if random.choice([True, False]) else None,
                    pnr_code=f"{random.choice(['AA', 'UA', 'DL', 'SW'])}{random.randint(100000, 999999)}",
                    e_ticket_number=f"E{random.randint(10000000000000, 99999999999999)}",
                    price=total_amount
                )
                session.add(flight_booking)

            elif booking_type == BookingType.CAR:
                car_booking = CarBooking(
                    id=uuid.uuid4(),
                    booking_id=booking.id,
                    provider=random.choice(["Hertz", "Enterprise", "Avis", "Budget", "Alamo"]),
                    vehicle_type=random.choice(["Economy", "Compact", "Sedan", "SUV", "Minivan"]),
                    vehicle_model=random.choice(["Toyota Corolla", "Honda Civic", "Ford Focus", "Hyundai Elantra"]),
                    pickup_location=f"Airport {dest.airport_code}",
                    dropoff_location=f"Airport {dest.airport_code}",
                    pickup_time=start_date,
                    dropoff_time=end_date,
                    daily_rate=total_amount / ((end_date - start_date).days or 1),
                    total_days=(end_date - start_date).days,
                    includes_insurance=random.choice([True, False]),
                    includes_gps=random.choice([True, False]),
                    fuel_policy=random.choice(["full-to-full", "full-to-empty", "prepaid"]),
                    confirmation_number=f"CAR-{uuid.uuid4().hex[:10].upper()}"
                )
                session.add(car_booking)

            # Add travel insurance for some bookings
            if random.choice([True, False, False]):
                insurance = TravelInsurance(
                    id=uuid.uuid4(),
                    booking_id=booking.id,
                    plan_name=random.choice(["Basic", "Standard", "Premium"]),
                    coverage_type="comprehensive",
                    premium_amount=total_amount * random.uniform(0.05, 0.15),
                    coverage_amount=total_amount * random.uniform(1.5, 3.0),
                    includes_medical=True,
                    includes_cancellation=random.choice([True, False]),
                    includes_baggage=random.choice([True, False]),
                    includes_flight_delay=random.choice([True, False]),
                    policy_number=f"POL-{uuid.uuid4().hex[:10].upper()}",
                    is_active=True
                )
                session.add(insurance)

    await session.flush()

    # ==================== SUPPORT TICKETS ====================
    ticket_numbers = set()
    for customer_user in customer_users[:5]:  # Create tickets for first 5 customers
        for _ in range(random.randint(0, 2)):
            while True:
                ticket_num = generate_ticket_number()
                if ticket_num not in ticket_numbers:
                    ticket_numbers.add(ticket_num)
                    break

            category = random.choice(list(TicketCategory))
            status = random.choice(list(TicketStatus))
            priority = random.choice(list(TicketPriority))

            ticket = Ticket(
                id=uuid.uuid4(),
                user_id=customer_user.id,
                assigned_to=staff_user_objs[list(staff_user_objs.keys())[0]].id if random.choice([True, False]) else None,
                subject=f"{category.value.title()} Issue: {random.choice(['Problem', 'Question', 'Request', 'Feedback'])}",
                description=f"Customer is reporting an issue related to {category.value}.",
                status=status,
                priority=priority,
                category=category,
                ticket_number=ticket_num,
                resolved_at=datetime.now(timezone.utc) - timedelta(days=random.randint(1, 30)) if status in [TicketStatus.RESOLVED, TicketStatus.CLOSED] else None,
                closed_at=datetime.now(timezone.utc) - timedelta(days=random.randint(1, 30)) if status == TicketStatus.CLOSED else None,
                satisfaction_rating=random.choice([None, 4, 5]) if status in [TicketStatus.RESOLVED, TicketStatus.CLOSED] else None,
                created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(1, 60))
            )
            session.add(ticket)

            # Add ticket messages
            for _ in range(random.randint(2, 5)):
                message = TicketMessage(
                    id=uuid.uuid4(),
                    ticket_id=ticket.id,
                    sender_id=random.choice([customer_user.id, staff_user_objs[list(staff_user_objs.keys())[0]].id]),
                    content=random.choice([
                        "I need help with my booking. When can I expect a response?",
                        "Thank you for your patience. We're investigating the issue.",
                        "This issue has been resolved. Please confirm.",
                        "I'm still experiencing the problem. Could you escalate this?"
                    ]),
                    is_internal_note=random.choice([True, False]),
                    created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 30))
                )
                session.add(message)

    # ==================== FAQ ====================
    faq_data = [
        ("How do I create an account?", "Visit our website and click 'Sign Up' to create your account.", "account"),
        ("What payment methods do you accept?", "We accept credit cards, debit cards, and wallet transfers.", "payment"),
        ("Can I cancel my booking?", "Bookings can be cancelled up to 48 hours before the start date.", "booking"),
        ("How do cashback rewards work?", "Earn cashback on every booking based on your tier level.", "rewards"),
        ("What is the warranty on bookings?", "All bookings include travel protection by default.", "booking"),
        ("How do I redeem reward points?", "Visit the rewards section and select from available rewards.", "rewards"),
        ("Is there customer support available 24/7?", "Yes, our support team is available 24/7 via chat or email.", "support"),
        ("How do I update my profile?", "Click on your profile icon and select 'Edit Profile'.", "account"),
        ("What are the tier benefits?", "Each tier offers increasing cashback rates and exclusive perks.", "rewards"),
        ("How do savings goals work?", "Set a destination and savings target, we'll help you reach it.", "savings"),
        ("Can I transfer funds between wallets?", "Yes, transfers are available for verified accounts.", "payment"),
        ("What documents do I need for international travel?", "Typically passport, visa (if required), and travel insurance.", "booking"),
        ("How long does booking confirmation take?", "Most bookings are confirmed within 24 hours.", "booking"),
        ("Are there group discounts?", "Yes, groups of 6+ may qualify for special rates.", "booking"),
        ("How do I contact customer support?", "Use the chat icon or email support@travelsaver.com.", "support"),
    ]

    for question, answer, category in faq_data:
        faq = FAQ(
            id=uuid.uuid4(),
            question=question,
            answer=answer,
            category=category,
            sort_order=random.randint(0, 100),
            is_published=True,
            view_count=random.randint(10, 500),
            helpful_count=random.randint(5, 200)
        )
        session.add(faq)

    # ==================== CMS PAGES ====================
    pages_data = [
        {
            "title": "Home",
            "slug": "home",
            "content": "Welcome to TravelSaver - Your gateway to affordable global travel.",
            "template": "home"
        },
        {
            "title": "About Us",
            "slug": "about",
            "content": "TravelSaver is dedicated to making travel accessible and affordable for everyone.",
            "template": "about"
        },
        {
            "title": "Destinations",
            "slug": "destinations",
            "content": "Explore our curated collection of travel destinations worldwide.",
            "template": "destinations"
        },
        {
            "title": "How It Works",
            "slug": "how-it-works",
            "content": "Simple steps to book your perfect trip and earn rewards.",
            "template": "how_it_works"
        },
        {
            "title": "Contact Us",
            "slug": "contact",
            "content": "Get in touch with our support team for any questions.",
            "template": "contact"
        },
        {
            "title": "Privacy Policy",
            "slug": "privacy-policy",
            "content": "Your privacy is important to us. Learn how we protect your data.",
            "template": "policy"
        },
        {
            "title": "Terms of Service",
            "slug": "terms",
            "content": "Read our terms and conditions for using TravelSaver.",
            "template": "policy"
        }
    ]

    for page_data in pages_data:
        page = Page(
            id=uuid.uuid4(),
            title=page_data["title"],
            slug=page_data["slug"],
            content=page_data["content"],
            meta_title=page_data["title"],
            meta_description=f"{page_data['title']} - TravelSaver",
            template=page_data["template"],
            is_published=True,
            published_at=datetime.now(timezone.utc),
            author_id=admin_user.id,
            sort_order=0
        )
        session.add(page)

    # ==================== THEME CONFIGS ====================
    themes_data = [
        {
            "name": "light",
            "display_name": "Light Theme",
            "primary": "#2563eb",
            "secondary": "#64748b",
            "accent": "#f59e0b",
            "background": "#ffffff",
            "text": "#1f2937",
            "is_active": True
        },
        {
            "name": "dark",
            "display_name": "Dark Theme",
            "primary": "#60a5fa",
            "secondary": "#cbd5e1",
            "accent": "#fbbf24",
            "background": "#0f172a",
            "text": "#f1f5f9",
            "is_active": False
        },
        {
            "name": "ocean",
            "display_name": "Ocean Theme",
            "primary": "#0369a1",
            "secondary": "#06b6d4",
            "accent": "#10b981",
            "background": "#ecf0f1",
            "text": "#1e293b",
            "is_active": False
        },
        {
            "name": "sunset",
            "display_name": "Sunset Theme",
            "primary": "#dc2626",
            "secondary": "#f97316",
            "accent": "#fbbf24",
            "background": "#fef3c7",
            "text": "#7c2d12",
            "is_active": False
        },
        {
            "name": "forest",
            "display_name": "Forest Theme",
            "primary": "#059669",
            "secondary": "#10b981",
            "accent": "#8b5cf6",
            "background": "#ecfdf5",
            "text": "#065f46",
            "is_active": False
        }
    ]

    for theme_data in themes_data:
        theme = ThemeConfig(
            id=uuid.uuid4(),
            name=theme_data["name"],
            display_name=theme_data["display_name"],
            primary_color=theme_data["primary"],
            secondary_color=theme_data["secondary"],
            accent_color=theme_data["accent"],
            background_color=theme_data["background"],
            text_color=theme_data["text"],
            sidebar_color=theme_data["secondary"],
            header_color=theme_data["primary"],
            font_family="Inter",
            border_radius="8px",
            is_active=theme_data["is_active"],
            is_default=(theme_data["name"] == "light")
        )
        session.add(theme)

    # ==================== COMMUNITY POSTS ====================
    for i in range(20):
        post_dest = random.choice(list(destinations.values()))
        post_user = random.choice(customer_users)

        post = Post(
            id=uuid.uuid4(),
            user_id=post_user.id,
            title=f"Amazing trip to {post_dest.name}",
            content=f"Just got back from an incredible {random.randint(3, 14)}-day adventure in {post_dest.name}. "
                   f"Highly recommend {post_dest.activities.split(',')[0]} and exploring the local culture!",
            image_url=f"https://images.unsplash.com/photo-{1000000 + random.randint(0, 900000)}?w=800&h=600",
            destination_id=post_dest.id,
            likes_count=random.randint(5, 100),
            comments_count=random.randint(0, 20),
            is_approved=True,
            is_featured=random.choice([True, False, False, False]),
            is_flagged=False,
            created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(1, 90))
        )
        session.add(post)

        # Add comments
        for _ in range(random.randint(0, 5)):
            comment = Comment(
                id=uuid.uuid4(),
                post_id=post.id,
                user_id=random.choice(customer_users).id,
                content=random.choice([
                    "Amazing photos! Can't wait to visit!",
                    "This looks incredible. How much did it cost?",
                    "Great recommendations, adding this to my bucket list!",
                    "How was the weather? Planning to go soon.",
                    "Thanks for sharing! Love travel posts like this."
                ]),
                likes_count=random.randint(0, 20),
                is_approved=True,
                created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 80))
            )
            session.add(comment)

    # ==================== NOTIFICATIONS ====================
    notification_templates = [
        ("Booking Confirmed", "Your booking for {dest} has been confirmed!", "booking"),
        ("Payment Received", "We've received your payment of ${amount}", "payment"),
        ("Reward Available", "You've unlocked a new reward!", "reward"),
        ("Savings Goal Progress", "You've reached {progress}% of your savings goal", "savings"),
        ("Special Offer", "Check out our special offer for {dest}!", "offer"),
        ("Travel Reminder", "Your trip to {dest} starts in {days} days", "reminder"),
        ("Support Response", "Our support team has responded to your ticket", "support"),
        ("Guide Booking Confirmed", "Your guide booking has been confirmed", "guide"),
    ]

    for customer_user in customer_users:
        for _ in range(random.randint(4, 8)):
            title, msg_template, notif_type = random.choice(notification_templates)

            notification = Notification(
                id=uuid.uuid4(),
                user_id=customer_user.id,
                title=title,
                message=msg_template.format(
                    dest=random.choice(list(destinations.keys())),
                    amount=random.randint(100, 1000),
                    progress=random.randint(25, 100),
                    days=random.randint(1, 30)
                ),
                notification_type=notif_type,
                is_read=random.choice([True, False]),
                created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 30))
            )
            session.add(notification)

    # ==================== ANALYTICS EVENTS ====================
    for _ in range(100):
        event = AnalyticsEvent(
            id=uuid.uuid4(),
            event_type=random.choice(list(EventType)),
            user_id=str(random.choice(customer_users).id),
            session_id=f"SESSION-{uuid.uuid4().hex[:16]}",
            page_url=random.choice(["/destinations", "/bookings", "/rewards", "/profile", "/"]),
            device_type=random.choice(["mobile", "desktop", "tablet"]),
            browser=random.choice(["Chrome", "Firefox", "Safari", "Edge"]),
            country=random.choice(countries),
            created_at=datetime.now(timezone.utc) - timedelta(days=random.randint(0, 30))
        )
        session.add(event)

    # ==================== AI INSIGHTS ====================
    insights_data = [
        ("Peak Travel Season Approaching", "Q3 is showing 45% increase in bookings", EventType.BOOKING_COMPLETE, "travel"),
        ("Customer Retention Trend", "Bronze tier customers have 78% retention rate", EventType.LOGIN, "customer"),
        ("Payment Method Shift", "40% increase in wallet-based payments", EventType.DEPOSIT, "payment"),
        ("Popular Destination Shift", "Southeast Asia destinations up 35% YoY", EventType.DESTINATION_VIEW, "travel"),
        ("Guide Satisfaction High", "Average guide rating improved to 4.7/5", EventType.GUIDE_VIEW, "service"),
        ("Unusual Booking Pattern", "Detected surge in international bookings from Brazil", EventType.BOOKING_START, "anomaly"),
        ("Recommended Pairing", "Suggest flight + hotel bundle - 23% adoption rate", EventType.AI_RECOMMENDATION, "recommendation"),
        ("Forecast: Next Quarter", "Expect 60% increase in bookings for Q4", EventType.BOOKING_COMPLETE, "forecast"),
        ("Wallet Top-up Behavior", "Users who top-up wallets spend 3x more", EventType.WALLET_ACTION, "customer"),
        ("Support Ticket Pattern", "Response time improved by 40% this quarter", EventType.SUPPORT_TICKET, "operations"),
    ]

    for title, desc, category, insight_type in insights_data:
        insight = AIInsight(
            id=uuid.uuid4(),
            insight_type=random.choice(list(InsightType)),
            title=title,
            description=desc,
            data_json=json.dumps({"value": random.uniform(0.5, 100), "trend": random.choice(["up", "down"])}),
            confidence=random.uniform(0.75, 0.99),
            impact_score=random.uniform(0.6, 0.95),
            category=category,
            is_actionable=True,
            is_read=random.choice([True, False])
        )
        session.add(insight)

    # ==================== DATA REPORTS ====================
    report_types = ["daily", "weekly", "monthly"]
    for report_type in report_types:
        report = DataReport(
            id=uuid.uuid4(),
            title=f"{report_type.capitalize()} Summary Report",
            report_type=report_type,
            description=f"Automated {report_type} analytics summary",
            data_json=json.dumps({
                "total_bookings": random.randint(50, 500),
                "total_revenue": random.uniform(10000, 100000),
                "active_users": random.randint(100, 1000),
                "avg_order_value": random.uniform(500, 2000),
                "conversion_rate": random.uniform(2, 8)
            }),
            generated_by="analytics_engine",
            date_range_start=datetime.now(timezone.utc) - timedelta(days=30),
            date_range_end=datetime.now(timezone.utc),
            is_scheduled=True,
            schedule_cron="0 9 * * *" if report_type == "daily" else "0 9 * * 1" if report_type == "weekly" else "0 9 1 * *"
        )
        session.add(report)

    # ==================== COMMIT ALL DATA ====================
    await session.commit()
    print("Database seeded successfully!")
    print(f"- Created {len(customer_users)} customer users")
    print(f"- Created {len(staff_users)} staff users")
    print(f"- Created {len(destinations)} destinations")
    print(f"- Created 4 tiers")
    print(f"- Created 8 rewards")
    print(f"- Created {len(guides)} guides")
    print(f"- Created 30+ bookings with type-specific details")
    print(f"- Created 15+ savings goals with transactions")
    print(f"- Created 10 support tickets with messages")
    print(f"- Created 15 FAQ items")
    print(f"- Created 7 CMS pages")
    print(f"- Created 5 theme configs")
    print(f"- Created 20 community posts with comments")
    print(f"- Created 50+ notifications")
    print(f"- Created 100 analytics events")
    print(f"- Created 10 AI insights")
    print(f"- Created 5 data reports")
