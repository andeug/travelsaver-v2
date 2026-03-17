"""Enterprise seed data for TravelSaver V2 — Kenya & Africa focus."""
import uuid
import json
import random
import string
from datetime import datetime, timezone, timedelta

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.security import hash_password
from app.models.user import User, UserProfile, StaffProfile, UserRole, ActivityLog
from app.models.booking import Booking, BookingStatus, BookingType, HotelBooking, FlightBooking, CarBooking, TravelInsurance
from app.models.destination import Destination, DestinationImage, Review
from app.models.reward import Tier, Reward, UserReward
from app.models.savings import Wallet, WalletTransaction, SavingsGoal, Transaction, WalletTransactionType, TransactionType
from app.models.support import FAQ, Ticket, TicketMessage, TicketStatus, TicketPriority, TicketCategory, LiveChatSession, ChatMessage
from app.models.guide import TourismGuide, GuideStatus, GuideBooking, GuideReview
from app.models.content import Page, Section, ThemeConfig, MediaAsset
from app.models.notification import Notification
from app.models.analytics import AnalyticsEvent, EventType, AIInsight, InsightType, DataReport
from app.models.community import Post, Comment
from app.models.payment import PaymentTransaction, PaymentMethod
from app.models.communication import CommunicationLog, NotificationPreference
from app.models.user import TwoFactorAuth
from app.models.enterprise import (
    TravelBuddyRequest, BuddyMatch, DestinationWeather, TravelAdvisory,
    UserBadge, SavingsStreak, GroupSavingsGoal, GroupMember,
    PriceAlert, PriceHistory, ExchangeRate, Wishlist,
)

now = datetime.now(timezone.utc)

# Deterministic customer tiers matching documentation
CUSTOMER_TIERS = {
    "john@example.com": "silver",
    "jane@example.com": "gold",
    "peter@example.com": "bronze",
    "mary@example.com": "platinum",
    "david@example.com": "bronze",
    "sarah.customer@example.com": "silver",
    "james@example.com": "bronze",
    "lucy@example.com": "gold",
    "tom@example.com": "bronze",
    "grace@example.com": "silver",
    "daniel@example.com": "bronze",
    "faith@example.com": "bronze",
}


def ref_booking():
    return f"TS-{''.join(random.choices(string.ascii_uppercase + string.digits, k=8))}"


def ref_mpesa():
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=10))


def ref_payment(gw="MPE"):
    return f"TS-{gw}-{uuid.uuid4().hex[:8].upper()}"


def _slugify(name: str) -> str:
    return name.lower().replace(" ", "-").replace("'", "").replace("&", "and").replace("—", "-").replace(",", "")


async def seed_database(session: AsyncSession):
    """Seed all demo data."""
    # Check if already seeded
    result = await session.execute(select(User).limit(1))
    if result.scalars().first():
        return

    # ========== USERS ==========
    users_data = [
        ("admin@travelsaver.com", "Admin123!", "Andrew", "Simiyu", UserRole.SUPER_ADMIN),
        ("sarah@travelsaver.com", "Admin123!", "Sarah", "Omondi", UserRole.ADMIN),
        ("mike@travelsaver.com", "Admin123!", "Mike", "Ndung'u", UserRole.ADMIN),
        ("support@travelsaver.com", "Support123!", "Grace", "Wanjiku", UserRole.SUPPORT_AGENT),
        ("support2@travelsaver.com", "Support123!", "Brian", "Otieno", UserRole.SUPPORT_AGENT),
        ("analyst@travelsaver.com", "Analyst123!", "Faith", "Muthoni", UserRole.DATA_ANALYST),
        ("guide.mgr@travelsaver.com", "Guide123!", "Daniel", "Kipchoge", UserRole.GUIDE_MANAGER),
        ("finance@travelsaver.com", "Finance123!", "Mercy", "Chebet", UserRole.FINANCE_MANAGER),
        ("john@example.com", "Password123!", "John", "Ochieng", UserRole.USER),
        ("jane@example.com", "Password123!", "Jane", "Achieng", UserRole.USER),
        ("peter@example.com", "Password123!", "Peter", "Mwangi", UserRole.USER),
        ("mary@example.com", "Password123!", "Mary", "Wambui", UserRole.USER),
        ("david@example.com", "Password123!", "David", "Njoroge", UserRole.USER),
        ("sarah.customer@example.com", "Password123!", "Sarah", "Wambui", UserRole.USER),
        ("james@example.com", "Password123!", "James", "Kamau", UserRole.USER),
        ("lucy@example.com", "Password123!", "Lucy", "Njeri", UserRole.USER),
        ("tom@example.com", "Password123!", "Tom", "Odhiambo", UserRole.USER),
        ("grace@example.com", "Password123!", "Grace", "Wangari", UserRole.USER),
        ("daniel@example.com", "Password123!", "Daniel", "Mutua", UserRole.USER),
        ("faith@example.com", "Password123!", "Faith", "Akinyi", UserRole.USER),
    ]

    users = {}
    for email, pw, first, last, role in users_data:
        u = User(
            email=email, hashed_password=hash_password(pw),
            first_name=first, last_name=last, role=role,
            is_active=True, is_verified=True,
            last_login=now - timedelta(hours=random.randint(1, 72)),
            login_count=random.randint(5, 200),
        )
        session.add(u)
        await session.flush()

        phones = {"Kenya": f"+2547{random.randint(10000000, 99999999)}"}
        profile = UserProfile(
            user_id=u.id,
            phone=phones["Kenya"],
            country="Kenya",
            city=random.choice(["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret"]),
            tier=CUSTOMER_TIERS.get(email, "gold"),
            points_balance=random.randint(100, 15000) if role == UserRole.USER else 0,
            nationality="Kenyan",
        )
        session.add(profile)

        # Notification preferences
        np = NotificationPreference(user_id=u.id)
        session.add(np)

        users[email] = u

    # Staff profiles
    staff_data = [
        ("admin@travelsaver.com", "Executive", "CEO & Founder", "EMP001"),
        ("sarah@travelsaver.com", "Executive", "Operations Director", "EMP002"),
        ("mike@travelsaver.com", "Engineering", "Tech Lead", "EMP003"),
        ("support@travelsaver.com", "Customer Support", "Senior Support Agent", "EMP004"),
        ("support2@travelsaver.com", "Customer Support", "Support Agent", "EMP005"),
        ("analyst@travelsaver.com", "Analytics", "Data Analyst", "EMP006"),
        ("guide.mgr@travelsaver.com", "Operations", "Guide Relations Manager", "EMP007"),
        ("finance@travelsaver.com", "Finance", "Finance Manager", "EMP008"),
    ]
    for email, dept, pos, emp_id in staff_data:
        sp = StaffProfile(
            user_id=users[email].id, department=dept, position=pos, employee_id=emp_id,
            hire_date=now - timedelta(days=random.randint(180, 730)),
            is_available=True, shift_start="08:00", shift_end="17:00",
        )
        session.add(sp)

    # 2FA is available but not pre-enabled for seed users
    # Staff can enable 2FA from settings via POST /auth/2fa/setup → scan QR → POST /auth/2fa/verify

    await session.flush()

    # ========== DESTINATIONS (30 Africa-focused) ==========
    # Tuple: (name, country, continent, description, lat, lng, climate, best_season, safety_score, price_from, activities, is_featured)
    destinations_data = [
        # Kenya (8)
        ("Maasai Mara National Reserve", "Kenya", "Africa", "Witness the Great Migration across endless golden plains.", -1.4833, 35.1333, "tropical_savanna", "Jul-Oct", 8.5, 15000, "safari,wildlife photography,hot air balloon,cultural visits", True),
        ("Diani Beach", "Kenya", "Africa", "Pristine white sand paradise on the Indian Ocean coast.", -4.3167, 39.5833, "tropical", "Dec-Mar", 8.0, 8000, "beach,snorkeling,kitesurfing,dhow sailing", True),
        ("Mount Kenya", "Kenya", "Africa", "Africa's second-highest peak with stunning alpine landscapes.", -0.1521, 37.3084, "alpine", "Jan-Feb,Jul-Oct", 7.5, 12000, "trekking,climbing,camping", False),
        ("Lamu Island", "Kenya", "Africa", "Step back in time in this UNESCO World Heritage Site.", -2.2717, 40.9020, "tropical", "Jun-Oct", 7.0, 10000, "cultural tours,dhow cruises,beach", True),
        ("Amboseli National Park", "Kenya", "Africa", "Elephants with Kilimanjaro backdrop — Africa's most iconic view.", -2.6527, 37.2606, "tropical_savanna", "Jun-Oct", 8.5, 12000, "safari,photography,Maasai culture", True),
        ("Lake Nakuru", "Kenya", "Africa", "Flamingo paradise and rhino sanctuary.", -0.3667, 36.0833, "subtropical", "Jun-Mar", 8.0, 8000, "bird watching,rhino sanctuary,safari", False),
        ("Tsavo National Park", "Kenya", "Africa", "Land of the red elephants — Kenya's largest park.", -2.9833, 38.4667, "semi_arid", "Jun-Oct", 8.0, 10000, "safari,Mzima Springs,lava flows", False),
        ("Hell's Gate National Park", "Kenya", "Africa", "Walk and cycle among wildlife and geothermal wonders.", -0.9167, 36.3167, "temperate", "Year-round", 8.5, 3000, "cycling,rock climbing,hot springs", False),
        # Tanzania (4)
        ("Serengeti National Park", "Tanzania", "Africa", "Endless plains of wildlife and the Great Migration.", -2.3333, 34.8333, "tropical_savanna", "Jun-Oct", 8.5, 20000, "great migration,big five,balloon safari", True),
        ("Zanzibar", "Tanzania", "Africa", "Spice Island paradise with turquoise waters.", -6.1659, 39.2026, "tropical", "Jun-Oct", 8.0, 12000, "beach,Stone Town,spice tours,dolphin tours", True),
        ("Mount Kilimanjaro", "Tanzania", "Africa", "Roof of Africa — the world's highest free-standing mountain.", -3.0674, 37.3556, "alpine", "Jan-Mar,Jun-Oct", 7.5, 25000, "trekking,summit experience", False),
        ("Ngorongoro Crater", "Tanzania", "Africa", "World's largest volcanic caldera teeming with wildlife.", -3.1800, 35.5800, "tropical_savanna", "Jun-Oct", 8.5, 18000, "safari,Maasai villages", True),
        # Uganda (3)
        ("Bwindi Impenetrable Forest", "Uganda", "Africa", "Home of the endangered mountain gorillas.", -1.0500, 29.6167, "tropical_rainforest", "Jun-Sep", 8.0, 70000, "gorilla trekking,bird watching", True),
        ("Murchison Falls", "Uganda", "Africa", "The world's most powerful waterfall.", 2.2833, 31.6833, "tropical", "Dec-Feb,Jun-Sep", 7.5, 15000, "river cruise,safari,hiking", False),
        ("Queen Elizabeth National Park", "Uganda", "Africa", "Home of the famous tree-climbing lions.", -0.2000, 30.0000, "tropical", "Jun-Sep", 7.5, 12000, "safari,boat cruise", False),
        # Rwanda (2)
        ("Volcanoes National Park", "Rwanda", "Africa", "Trek with silverback gorillas in misty mountains.", -1.4583, 29.5167, "tropical_highland", "Jun-Sep", 9.0, 80000, "gorilla trekking,golden monkey trekking", True),
        ("Kigali City", "Rwanda", "Africa", "Africa's cleanest city — a hub of culture and resilience.", -1.9403, 29.8739, "tropical_highland", "Year-round", 9.5, 8000, "genocide memorial,cultural tours,food tours", False),
        # South Africa (3)
        ("Cape Town", "South Africa", "Africa", "The Mother City — where mountains meet the ocean.", -33.9249, 18.4241, "mediterranean", "Nov-Mar", 7.0, 15000, "Table Mountain,Robben Island,wine country,penguins", True),
        ("Kruger National Park", "South Africa", "Africa", "Big Five guaranteed in Africa's premier game reserve.", -23.9884, 31.5547, "subtropical", "May-Sep", 8.0, 18000, "safari,bush walks,stargazing", True),
        ("Garden Route", "South Africa", "Africa", "Coastal paradise stretching along the southern coast.", -33.9587, 22.4617, "temperate", "Sep-Apr", 7.5, 12000, "road trip,bungee jumping,whale watching", False),
        # Ethiopia (2)
        ("Lalibela", "Ethiopia", "Africa", "New Jerusalem — home to 12th-century rock-hewn churches.", 12.0319, 39.0474, "subtropical_highland", "Oct-Mar", 7.0, 8000, "rock-hewn churches,religious history", False),
        ("Simien Mountains", "Ethiopia", "Africa", "Dramatic escarpments and endemic wildlife.", 13.2500, 38.4167, "alpine", "Oct-Mar", 7.0, 10000, "trekking,gelada baboons,escarpments", False),
        # Morocco (2)
        ("Marrakech", "Morocco", "Africa", "The Red City — a sensory feast of souks, palaces, and gardens.", 31.6295, -7.9811, "semi_arid", "Mar-May,Sep-Nov", 8.0, 10000, "medina,souks,Jemaa el-Fnaa,desert excursions", True),
        ("Sahara Desert Merzouga", "Morocco", "Africa", "Sea of sand — luxury desert camps under star-filled skies.", 31.0801, -4.0133, "desert", "Oct-Apr", 7.5, 15000, "camel treks,luxury desert camps,stargazing", False),
        # Islands & Others
        ("Mauritius", "Mauritius", "Africa", "Paradise island with crystal-clear lagoons and lush mountains.", -20.3484, 57.5522, "tropical", "May-Dec", 9.0, 20000, "beach resorts,water sports,botanical gardens,rum distilleries", True),
        ("Sossusvlei", "Namibia", "Africa", "Tallest sand dunes on Earth rising from white clay pans.", -24.7275, 15.3393, "desert", "Apr-Oct", 8.5, 15000, "dune climbing,Deadvlei,stargazing", False),
        ("Okavango Delta", "Botswana", "Africa", "Africa's last Eden — a pristine inland delta.", -19.2833, 22.8833, "subtropical", "May-Oct", 8.5, 25000, "mokoro canoe,safari,island camping", False),
        ("Avenue of the Baobabs", "Madagascar", "Africa", "Iconic tree-lined road in a biodiversity hotspot.", -20.2508, 44.4186, "tropical", "Apr-Nov", 6.5, 12000, "lemurs,rainforests,beaches", False),
        ("Seychelles", "Seychelles", "Africa", "Granite island paradise with pristine beaches.", -4.6796, 55.4920, "tropical", "Apr-May,Oct-Nov", 9.5, 25000, "beach,snorkeling,Vallee de Mai,giant tortoises", True),
        ("Cairo and Pyramids", "Egypt", "Africa", "Cradle of civilization — 5000 years of history.", 29.9792, 31.1342, "desert", "Oct-Apr", 7.0, 10000, "Pyramids of Giza,Egyptian Museum,Nile cruise", True),
    ]

    dests = []
    for name, country, continent, desc, lat, lng, climate, season, safety, price_from, activities, featured in destinations_data:
        slug = _slugify(name)
        d = Destination(
            name=name, slug=slug, country=country, continent=continent,
            description=desc, short_description=desc[:200],
            latitude=lat, longitude=lng, climate=climate, best_season=season,
            safety_score=safety, price_from=float(price_from),
            activities=activities, is_featured=featured, is_active=True,
            popularity_score=random.randint(50, 100),
            rating=round(random.uniform(4.0, 4.9), 1),
            review_count=random.randint(10, 150),
        )
        session.add(d)
        await session.flush()
        dests.append(d)

        # Add images
        for i in range(3):
            img = DestinationImage(
                destination_id=d.id,
                url=f"https://images.unsplash.com/photo-{random.randint(1500000000000, 1700000000000)}?w=800",
                alt_text=f"{name} - View {i+1}",
                is_primary=i == 0,
                sort_order=i,
            )
            session.add(img)

    await session.flush()

    # ========== WALLETS ==========
    wallet_balances = {
        "admin@travelsaver.com": 0,
        "sarah@travelsaver.com": 0,
        "mike@travelsaver.com": 0,
        "support@travelsaver.com": 0,
        "support2@travelsaver.com": 0,
        "analyst@travelsaver.com": 0,
        "guide.mgr@travelsaver.com": 0,
        "finance@travelsaver.com": 0,
        "john@example.com": 8500,
        "jane@example.com": 85000,
        "peter@example.com": 45000,
        "mary@example.com": 56000,
        "david@example.com": 200000,
        "sarah.customer@example.com": 175000,
        "james@example.com": 125000,
        "lucy@example.com": 15000,
        "tom@example.com": 67000,
        "grace@example.com": 98000,
        "daniel@example.com": 22000,
        "faith@example.com": 73000,
    }

    wallets = {}
    for email, balance in wallet_balances.items():
        u = users[email]
        w = Wallet(user_id=u.id, balance=float(balance), currency="KES", total_deposited=float(balance * 1.3), total_spent=float(balance * 0.3))
        session.add(w)
        await session.flush()
        wallets[email] = w

        # Wallet transactions
        txn_count = random.randint(3, 15) if balance > 0 else 0
        running_balance = 0.0
        for i in range(txn_count):
            txn_type_choice = random.choice(["top_up", "top_up", "top_up", "payment", "cashback"])
            if txn_type_choice == "top_up":
                wt_type = WalletTransactionType.TOP_UP
                amount = float(random.choice([1000, 2000, 5000, 10000, 25000, 50000]))
                desc_text = "M-Pesa top-up"
            elif txn_type_choice == "payment":
                wt_type = WalletTransactionType.PAYMENT
                amount = float(-random.choice([1000, 3000, 5000, 8000, 15000]))
                desc_text = "Booking payment"
            else:
                wt_type = WalletTransactionType.CASHBACK
                amount = float(random.randint(100, 2000))
                desc_text = "Cashback reward"
            running_balance += amount
            wt = WalletTransaction(
                wallet_id=w.id, type=wt_type,
                amount=amount, balance_after=max(0, running_balance),
                description=desc_text,
                reference=ref_mpesa() if txn_type_choice == "top_up" else ref_payment(),
                created_at=now - timedelta(days=random.randint(1, 90)),
            )
            session.add(wt)

    await session.flush()

    # ========== SAVINGS GOALS (25) ==========
    goals_data = [
        ("james@example.com", "Maasai Mara Safari Dream", 60000, 42500, 0),
        ("jane@example.com", "Zanzibar Honeymoon", 150000, 87000, 1),
        ("peter@example.com", "Kilimanjaro Summit 2026", 200000, 123000, 2),
        ("sarah.customer@example.com", "Cape Town Family Trip", 300000, 175000, 3),
        ("mary@example.com", "Gorilla Trekking Rwanda", 180000, 45000, 4),
        ("lucy@example.com", "Diani Beach Weekend", 25000, 25000, 5),  # completed
        ("tom@example.com", "Serengeti Migration", 120000, 78000, 6),
        ("grace@example.com", "Marrakech Adventure", 80000, 52000, 7),
        ("daniel@example.com", "Mount Kenya Climb", 50000, 18000, 8),
        ("faith@example.com", "Seychelles Getaway", 200000, 156000, 9),
        ("john@example.com", "Lamu Cultural Tour", 35000, 12000, 10),
        ("mary@example.com", "Mauritius Beach Holiday", 150000, 89000, 11),
        ("david@example.com", "Okavango Delta Safari", 250000, 198000, 12),
        ("faith@example.com", "Amboseli Photography Trip", 70000, 43000, 13),
        ("james@example.com", "Ngorongoro Crater Visit", 80000, 35000, 14),
        ("jane@example.com", "Garden Route Road Trip", 100000, 67000, 15),
        ("peter@example.com", "Sossusvlei Dunes", 90000, 45000, 16),
        ("sarah.customer@example.com", "Lalibela Pilgrimage", 60000, 38000, 17),
        ("mary@example.com", "Cairo Pyramids Tour", 75000, 28000, 18),
        ("tom@example.com", "Bwindi Gorilla Trek", 160000, 92000, 19),
        ("grace@example.com", "Lake Nakuru Safari", 30000, 22000, 20),
        ("faith@example.com", "Volcanoes NP Trek", 180000, 110000, 21),
        ("david@example.com", "Sahara Desert Camp", 100000, 75000, 22),
        ("faith@example.com", "Hell's Gate Day Trip", 10000, 7500, 23),
        ("james@example.com", "Tsavo Safari", 45000, 30000, 24),
    ]

    for email, name, target, saved, dest_idx in goals_data:
        is_completed = saved >= target
        g = SavingsGoal(
            user_id=users[email].id, name=name,
            target_amount=float(target), current_amount=float(saved),
            currency="KES",
            destination_id=dests[dest_idx % len(dests)].id,
            target_date=now + timedelta(days=random.randint(30, 240)),
            is_completed=is_completed,
            completed_at=now - timedelta(days=5) if is_completed else None,
        )
        session.add(g)
        await session.flush()

        # Deposit transactions
        for j in range(random.randint(2, 8)):
            dep_amount = random.choice([2000, 5000, 10000, 15000, 20000])
            t = Transaction(
                savings_goal_id=g.id, type=TransactionType.DEPOSIT,
                amount=dep_amount, description=f"Deposit to {name}",
                reference=ref_payment("SAV"),
                created_at=now - timedelta(days=random.randint(1, 120)),
            )
            session.add(t)

    await session.flush()

    # ========== TOURISM GUIDES (15) ==========
    # Tuple: (first_name, last_name, email, phone, spec_json, languages, country, city, exp_years, hourly_rate, daily_rate, rating, dest_idx)
    guides_data = [
        ("Joseph", "Lekishon", "joseph.lekishon@guides.co.ke", "+254711000001", '["safari","wildlife","cultural"]', "Maa,Swahili,English", "Kenya", "Narok", 12, 1200, 8000, 4.9, 0),
        ("Amina", "Hassan", "amina.hassan@guides.co.ke", "+254711000002", '["cultural","beach","history"]', "Swahili,Arabic,English", "Kenya", "Lamu", 8, 900, 6000, 4.8, 3),
        ("Patrick", "Muturi", "patrick.muturi@guides.co.ke", "+254711000003", '["trekking","climbing","camping"]', "Swahili,English", "Kenya", "Nyeri", 15, 1500, 10000, 4.9, 2),
        ("Fatma", "Bakari", "fatma.bakari@guides.co.ke", "+254711000004", '["diving","snorkeling","marine"]', "Swahili,English", "Kenya", "Mombasa", 6, 800, 5000, 4.7, 1),
        ("Emmanuel", "Nkuranga", "emmanuel.nkuranga@guides.rw", "+250788000001", '["gorilla trekking","wildlife"]', "Kinyarwanda,French,English", "Rwanda", "Musanze", 10, 1800, 12000, 4.9, 15),
        ("Blessing", "Moyo", "blessing.moyo@guides.zw", "+263771000001", '["adventure","cultural"]', "Shona,English", "Zimbabwe", "Victoria Falls", 8, 1000, 7000, 4.6, 17),
        ("Thabo", "Molefe", "thabo.molefe@guides.za", "+27821000001", '["city tours","wine","adventure"]', "Afrikaans,English,Zulu", "South Africa", "Cape Town", 9, 1200, 8000, 4.8, 17),
        ("Wanjiru", "Kariuki", "wanjiru.kariuki@guides.co.ke", "+254711000005", '["city tours","food","cultural"]', "Swahili,English", "Kenya", "Nairobi", 5, 600, 4000, 4.5, 0),
        ("Omar", "Farah", "omar.farah@guides.co.tz", "+255711000001", '["cultural","spice tours","history"]', "Swahili,Arabic,English", "Tanzania", "Zanzibar", 11, 1000, 7000, 4.8, 9),
        ("Isack", "Mollel", "isack.mollel@guides.co.tz", "+255711000002", '["mountaineering","trekking"]', "Swahili,English", "Tanzania", "Moshi", 14, 2200, 15000, 4.9, 10),
        ("Grace", "Namuli", "grace.namuli@guides.ug", "+256771000001", '["gorilla trekking","bird watching"]', "Rukiga,English", "Uganda", "Bwindi", 7, 1500, 10000, 4.7, 12),
        ("Youssef", "El Amrani", "youssef.elamrani@guides.ma", "+212611000001", '["cultural","desert","adventure"]', "Arabic,French,English", "Morocco", "Marrakech", 10, 900, 6000, 4.6, 22),
        ("Sipho", "Dlamini", "sipho.dlamini@guides.za", "+27821000002", '["safari","bush walks","tracking"]', "Zulu,English,Afrikaans", "South Africa", "Hoedspruit", 12, 1300, 9000, 4.8, 18),
        ("Abebe", "Tadesse", "abebe.tadesse@guides.et", "+251911000001", '["cultural","history","trekking"]', "Amharic,English", "Ethiopia", "Lalibela", 8, 700, 5000, 4.7, 20),
        ("Nalini", "Pillay", "nalini.pillay@guides.mu", "+230571000001", '["island tours","water sports","cultural"]', "French,English,Creole", "Mauritius", "Port Louis", 6, 1000, 7000, 4.6, 24),
    ]

    guide_objs = []
    for first, last, email, phone, spec_json, langs, country, city, exp, h_rate, d_rate, rating, dest_idx in guides_data:
        g = TourismGuide(
            first_name=first, last_name=last, email=email, phone=phone,
            specializations=spec_json,
            languages=langs,
            country=country, city=city,
            experience_years=exp,
            hourly_rate=float(h_rate), daily_rate=float(d_rate),
            rating=rating,
            bio=f"{first} {last} is an experienced guide specializing in African adventures. With {exp} years of experience, they offer unforgettable experiences.",
            status=GuideStatus.AVAILABLE,
            is_featured=rating >= 4.8,
            is_verified=True,
            total_tours=random.randint(50, 500),
            review_count=random.randint(20, 150),
        )
        session.add(g)
        guide_objs.append(g)

    await session.flush()

    # ========== BOOKINGS (40) ==========
    hotel_names = ["Sarova Mara Game Camp", "Serena Beach Resort", "Fairmont Mount Kenya Safari Club", "Hemingways Nairobi", "Diani Reef Beach Resort", "Saruni Mara Lodge", "Giraffe Manor", "Angama Mara", "The Sands at Nomad", "Serena Mountain Lodge"]
    airlines = ["Kenya Airways", "Ethiopian Airlines", "RwandAir", "South African Airways", "Air Tanzania"]
    statuses = [BookingStatus.CONFIRMED, BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.COMPLETED, BookingStatus.PENDING, BookingStatus.CANCELLED, BookingStatus.IN_PROGRESS]

    user_emails = [e for e, _, _, _, r in users_data if r == UserRole.USER]
    booking_objs = []
    for i in range(40):
        # Ensure demo user gets the first 5 bookings
        if i < 5:
            email = "james@example.com"
        else:
            email = random.choice(user_emails)
        u = users[email]
        dest = random.choice(dests)
        status = random.choice(statuses)
        start = now + timedelta(days=random.randint(-30, 90))
        end = start + timedelta(days=random.randint(2, 14))
        total = float(random.randint(15000, 500000))
        nights = (end - start).days

        b = Booking(
            user_id=u.id, destination_id=dest.id,
            booking_reference=ref_booking(),
            booking_type=random.choice([BookingType.TRIP, BookingType.HOTEL, BookingType.PACKAGE]),
            status=status,
            start_date=start, end_date=end,
            travelers_count=random.randint(1, 4),
            total_amount=total, currency="KES",
            paid_amount=total if status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else 0.0,
            payment_method=random.choice(["mpesa", "visa", "mastercard", "paypal", "wallet"]),
            special_requests=random.choice([None, "Vegetarian meals", "Window seat", "Early check-in", "Airport transfer"]),
            created_at=now - timedelta(days=random.randint(1, 90)),
        )
        session.add(b)
        await session.flush()
        booking_objs.append(b)

        # Hotel booking
        ppn = float(random.randint(5000, 50000))
        hb = HotelBooking(
            booking_id=b.id,
            hotel_name=random.choice(hotel_names),
            room_type=random.choice(["Standard", "Deluxe", "Suite", "Family Room", "Safari Tent"]),
            check_in_date=start, check_out_date=end,
            nights=max(1, nights),
            price_per_night=ppn,
        )
        session.add(hb)

        # Flight booking for 60% of bookings
        if random.random() > 0.4:
            fb = FlightBooking(
                booking_id=b.id,
                airline=random.choice(airlines),
                flight_number=f"{random.choice(['KQ', 'ET', 'WB', 'SA'])}{random.randint(100, 999)}",
                departure_airport=random.choice(["NBO", "MBA", "KIS"]),
                arrival_airport=random.choice(["DAR", "ZNZ", "JRO", "CPT", "KGL", "EBB"]),
                departure_time=start,
                arrival_time=start + timedelta(hours=random.randint(2, 8)),
                cabin_class=random.choice(["economy", "business"]),
                price=float(random.randint(8000, 80000)),
            )
            session.add(fb)

        # Travel insurance for 60%
        if random.random() > 0.4:
            coverage_type = random.choice(["basic", "standard", "premium"])
            premium_amt = float(random.randint(2000, 15000))
            ti = TravelInsurance(
                booking_id=b.id,
                plan_name=f"TravelSaver {coverage_type.title()} Cover",
                coverage_type=coverage_type,
                coverage_amount=float(random.randint(100000, 1000000)),
                premium_amount=premium_amt,
                policy_number=f"TSI-{uuid.uuid4().hex[:8].upper()}",
            )
            session.add(ti)

    await session.flush()

    # ========== SUPPORT TICKETS (20) ==========
    ticket_subjects = [
        ("M-Pesa top-up not reflected", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("Can I change my Mara safari dates?", TicketPriority.MEDIUM, TicketCategory.BOOKING, TicketStatus.OPEN),
        ("Refund for cancelled Zanzibar trip", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("How to book a guide for Kilimanjaro?", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("Savings goal withdrawal not working", TicketPriority.HIGH, TicketCategory.TECHNICAL, TicketStatus.IN_PROGRESS),
        ("Request for group booking discount", TicketPriority.MEDIUM, TicketCategory.BOOKING, TicketStatus.OPEN),
        ("Unable to login to my account", TicketPriority.HIGH, TicketCategory.TECHNICAL, TicketStatus.RESOLVED),
        ("Card payment declined but money deducted", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("Want to add travel insurance to existing booking", TicketPriority.LOW, TicketCategory.BOOKING, TicketStatus.OPEN),
        ("Guide cancelled last minute", TicketPriority.HIGH, TicketCategory.GENERAL, TicketStatus.IN_PROGRESS),
        ("How do reward points work?", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("PayPal payment stuck in processing", TicketPriority.MEDIUM, TicketCategory.PAYMENT, TicketStatus.OPEN),
        ("Need invoice for business trip", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("Destination info incorrect for Lamu", TicketPriority.MEDIUM, TicketCategory.GENERAL, TicketStatus.OPEN),
        ("App crashing on savings page", TicketPriority.HIGH, TicketCategory.TECHNICAL, TicketStatus.IN_PROGRESS),
        ("Request visa assistance for Rwanda", TicketPriority.MEDIUM, TicketCategory.GENERAL, TicketStatus.OPEN),
        ("Overcharged for Diani Beach booking", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("Community post incorrectly flagged", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("Can I split payment for a booking?", TicketPriority.MEDIUM, TicketCategory.PAYMENT, TicketStatus.OPEN),
        ("Transfer money to wrong wallet", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
    ]

    for idx, (subject, priority, category, status) in enumerate(ticket_subjects):
        # Ensure demo user gets first 3 tickets
        if idx < 3:
            email = "james@example.com"
        else:
            email = random.choice(user_emails)
        ticket_num = f"TK-2026-{random.randint(1000, 9999)}"
        t = Ticket(
            user_id=users[email].id,
            ticket_number=ticket_num,
            subject=subject,
            description=f"Detailed description of: {subject}. Please help resolve this issue.",
            priority=priority,
            category=category,
            status=status,
            assigned_to=users["support@travelsaver.com"].id if status == TicketStatus.IN_PROGRESS else None,
            created_at=now - timedelta(days=random.randint(1, 30)),
        )
        session.add(t)
        await session.flush()

        # Messages
        msg1 = TicketMessage(
            ticket_id=t.id, sender_id=users[email].id,
            content=f"Hi, I need help with: {subject}",
            created_at=t.created_at,
        )
        session.add(msg1)
        if status != TicketStatus.OPEN:
            msg2 = TicketMessage(
                ticket_id=t.id, sender_id=users["support@travelsaver.com"].id,
                content="Thank you for reaching out. We're looking into this and will get back to you shortly.",
                created_at=t.created_at + timedelta(hours=random.randint(1, 24)),
            )
            session.add(msg2)

    await session.flush()

    # ========== LIVE CHAT SESSIONS (5) ==========
    support_agent_id = users["support@travelsaver.com"].id

    chat_conversations = [
        # Session 1 — active, booking date change inquiry
        {
            "user_email": user_emails[0],
            "status": "active",
            "started_offset_hours": 1,
            "ended_at": None,
            "satisfaction_rating": None,
            "messages": [
                (True, "Hi, I booked a Maasai Mara safari for next Friday but I need to push it by a week. Is that possible?"),
                (False, "Hello! Thanks for reaching out. Let me pull up your booking. Could you share the booking reference number?"),
                (True, "Sure, it's TS-MK8R42XP."),
                (False, "Got it. I can see your Mara Explorer package for March 20th. Moving it to March 27th — let me check availability with the lodge."),
                (True, "Great, thank you! Will there be any extra charges?"),
                (False, "Good news — same dates are available at the same rate. No extra charge. Shall I go ahead and update it?"),
                (True, "Yes please, go ahead!"),
                (False, "Done! Your safari is now confirmed for March 27-29. You'll receive an updated confirmation email shortly. Is there anything else I can help with?"),
                (True, "That's perfect. One more thing — can I add a hot air balloon ride to the package?"),
                (False, "Absolutely! The balloon safari is KES 25,000 per person and departs at dawn from the Mara. I can add it to your booking now if you'd like."),
            ],
        },
        # Session 2 — active, wallet top-up issue
        {
            "user_email": user_emails[1],
            "status": "active",
            "started_offset_hours": 3,
            "ended_at": None,
            "satisfaction_rating": None,
            "messages": [
                (True, "I tried topping up my wallet via M-Pesa about 30 minutes ago but the balance hasn't updated."),
                (False, "I'm sorry to hear that. Let me check the transaction status for you. What amount did you send and from which phone number?"),
                (True, "KES 15,000 from 0712-XXX-456. I got the M-Pesa confirmation SMS."),
                (False, "Thank you. I can see the M-Pesa transaction was received on our end but there was a slight delay in the reconciliation queue. I'm pushing it through now."),
                (True, "Okay, how long will it take?"),
                (False, "It should reflect within the next 2-3 minutes. Please refresh your wallet page. If it still doesn't show, let me know right away."),
                (True, "Just refreshed — it's there now! KES 15,000 showing. Thank you so much."),
                (False, "Glad to hear it! Sorry for the delay. We're upgrading our payment processing to prevent this in future. Anything else you need help with?"),
            ],
        },
        # Session 3 — waiting, destination questions about Zanzibar
        {
            "user_email": user_emails[2],
            "status": "waiting",
            "started_offset_hours": 6,
            "ended_at": None,
            "satisfaction_rating": None,
            "messages": [
                (True, "Hello! I'm planning a honeymoon trip to Zanzibar in April. What would you recommend?"),
                (False, "Congratulations! Zanzibar is a wonderful honeymoon destination. April is actually a shoulder season — fewer tourists and lower prices, though there can be some rain. For honeymooners, I'd recommend the Nungwi or Kendwa beaches on the north coast."),
                (True, "That sounds lovely. What about accommodation? We want something romantic but not too expensive."),
                (False, "I'd suggest the Zawadi Hotel for a boutique feel, or Essque Zalu for a mid-range luxury option. Prices in April range from KES 18,000 to KES 35,000 per night. Want me to check specific availability?"),
                (True, "Yes, Essque Zalu sounds great. We'd want April 10-17."),
                (False, "Let me check that for you. I'll also look into any honeymoon packages they might have — some include spa treatments and sunset dhow cruises. Give me just a moment."),
                (True, "Thank you, I'll wait!"),
            ],
        },
        # Session 4 — closed, refund inquiry resolved
        {
            "user_email": user_emails[3 % len(user_emails)],
            "status": "closed",
            "started_offset_hours": 48,
            "ended_at": now - timedelta(hours=47),
            "satisfaction_rating": 5,
            "messages": [
                (True, "Hi, I cancelled my Diani Beach booking last week and haven't received my refund yet. Can you check?"),
                (False, "Of course. Let me look into your cancellation. Could you share the booking reference?"),
                (True, "It's TS-DB9W31KQ. I cancelled on March 8th."),
                (False, "I found it. The refund of KES 42,500 was processed on March 9th back to your M-Pesa. M-Pesa refunds usually take up to 48 hours. Let me check the disbursement status."),
                (True, "It's been more than 48 hours already though."),
                (False, "You're right, I apologize for the delay. I can see the refund got stuck in our disbursement queue. I've escalated it with our finance team and manually triggered the transfer. You should receive the KES 42,500 on your M-Pesa within the next hour."),
                (True, "Just received it! Thank you for sorting this out quickly."),
                (False, "You're welcome! Sorry again for the inconvenience. As a goodwill gesture, I've added 500 reward points to your account. Is there anything else I can help with?"),
                (True, "No, that's all. Really appreciate the help and the bonus points!"),
                (False, "Happy to help! Have a great day, and we hope to see you booking your next adventure soon. Take care!"),
            ],
        },
        # Session 5 — closed, savings goal and group chama questions
        {
            "user_email": user_emails[4 % len(user_emails)],
            "status": "closed",
            "started_offset_hours": 72,
            "ended_at": now - timedelta(hours=70),
            "satisfaction_rating": 4,
            "messages": [
                (True, "Hey, I want to set up a group savings goal for a family trip. How does the Chama feature work?"),
                (False, "Hi there! The Chama (Group Savings) feature lets you create a shared savings pot. You set a target amount and invite family members with a unique code. Everyone deposits into the pool, and the admin books the trip once the goal is hit."),
                (True, "Nice! Can I set it so each member has to contribute a minimum amount each month?"),
                (False, "Currently we don't enforce a per-member minimum, but you can set a recommended contribution amount that members see on their dashboard. We're working on adding mandatory minimums in our next update."),
                (True, "Okay, that works for now. How many people can be in one group?"),
                (False, "Up to 20 members per group. For your family trip, that should be plenty! You can also set milestones — for example, a notification when you hit 50% of the target."),
                (True, "Perfect. And when we hit the target, can I book for everyone from the group wallet directly?"),
                (False, "Yes! The group admin can use the pooled funds to book directly. You'll get a special group booking flow where you can add all traveler details at once. Any leftover funds stay in the group wallet for the next trip."),
                (True, "This is exactly what I needed. One last question — is there a fee for the group feature?"),
                (False, "No fees at all for creating or managing a group. Standard transaction fees apply only when you top up via M-Pesa or card. Group-to-booking transfers are completely free. Let me know if you'd like help setting up your Chama!"),
            ],
        },
    ]

    for conv in chat_conversations:
        user_id = users[conv["user_email"]].id
        session_start = now - timedelta(hours=conv["started_offset_hours"])

        chat_session = LiveChatSession(
            user_id=user_id,
            agent_id=support_agent_id,
            status=conv["status"],
            started_at=session_start,
            ended_at=conv["ended_at"],
            satisfaction_rating=conv["satisfaction_rating"],
        )
        session.add(chat_session)
        await session.flush()

        for idx, (is_user, content) in enumerate(conv["messages"]):
            msg = ChatMessage(
                session_id=chat_session.id,
                sender_id=user_id if is_user else support_agent_id,
                content=content,
                message_type="text",
                created_at=session_start + timedelta(minutes=idx * 2),
            )
            session.add(msg)

    await session.flush()

    # ========== FAQs (15) ==========
    faqs = [
        ("How do I top up my wallet via M-Pesa?", "Go to Wallet > Top Up > M-Pesa tab. Enter your Safaricom phone number and amount. You'll receive an STK push on your phone. Enter your M-Pesa PIN to confirm.", "payment"),
        ("What is the cancellation policy?", "You can cancel bookings up to 48 hours before the start date for a 90% refund. Cancellations within 48 hours receive a 50% refund. No refunds for no-shows.", "booking"),
        ("How does the savings goal feature work?", "Create a savings goal, set your target amount and deadline, then deposit from your wallet. Track your progress and get milestone notifications at 25%, 50%, 75%, and 100%.", "savings"),
        ("Do I need a visa for Tanzania/Rwanda/Uganda?", "East African Community citizens can travel freely. Other nationalities: Tanzania offers visa on arrival ($50), Rwanda has visa-free for all Africans, Uganda requires an e-visa. Check specific requirements before travel.", "travel"),
        ("What's included in a safari package?", "Safari packages typically include accommodation, game drives, park fees, meals, and transport from Nairobi. Optional extras: hot air balloon, cultural visits, photography guides.", "booking"),
        ("How do I book a tourism guide?", "Browse guides on the Guides page, filter by destination and language. Click 'Book Guide' on their profile. The guide fee is deducted from your wallet.", "guide"),
        ("Is my money safe in TravelSaver wallet?", "Yes! All funds are held in regulated accounts. Your wallet is protected with PIN/biometric authentication. We're licensed by the Central Bank of Kenya.", "payment"),
        ("What payment methods are accepted?", "We accept M-Pesa (Safaricom), Visa, Mastercard, PayPal, and bank transfers. M-Pesa is the fastest — funds reflect instantly.", "payment"),
        ("How do reward points work?", "Earn 1 point per KES 100 spent on bookings. Points unlock tier benefits: Bronze (0-999), Silver (1000-4999), Gold (5000-14999), Platinum (15000-49999), Diamond (50000+).", "rewards"),
        ("Can I transfer my wallet balance to another user?", "Yes! Go to Wallet > Transfer. Enter the recipient's email and amount. Transfers between TravelSaver wallets are instant and free.", "payment"),
        ("How does the AI trip planner work?", "Enter your budget, preferred dates, interests, and number of travelers. Our AI analyzes hundreds of options and recommends the best destinations, accommodations, and itineraries for you.", "general"),
        ("What is Group Savings (Chama)?", "Group Savings lets you pool money with friends or family for a shared trip. Create a group, invite members with a code, and everyone deposits toward the target. The group admin books the trip when the goal is reached.", "savings"),
        ("How do I get a refund?", "For booking cancellations, refunds are processed to your original payment method. M-Pesa refunds are instant, card refunds take 5-10 days, PayPal refunds take 3-5 days.", "payment"),
        ("Can I book for someone else?", "Yes! During booking, you can enter the traveler's details. The booking will be linked to your account but the traveler information will reflect the actual guest.", "booking"),
        ("What should I do if my payment fails?", "Check your payment method balance, ensure correct details, and try again. If funds were deducted but booking not confirmed, create a support ticket and we'll resolve it within 24 hours.", "payment"),
    ]

    for q, a, cat in faqs:
        f = FAQ(
            question=q, answer=a, category=cat,
            is_published=True,
            view_count=random.randint(10, 500),
            helpful_count=random.randint(5, 200),
        )
        session.add(f)

    await session.flush()

    # ========== COMMUNITY POSTS (15) ==========
    posts_data = [
        ("james@example.com", "Just completed the Great Migration safari — absolutely magical!", "The wildebeest crossing the Mara River is something you have to see in person. Joseph Lekishon was our guide and he knew exactly where to position us. 10/10 would recommend!", 45),
        ("jane@example.com", "Budget tips for backpacking through East Africa", "After 3 months traveling through Kenya, Tanzania, and Uganda, here are my top budget tips:\n1. Use M-Pesa everywhere\n2. Take matatus instead of taxis\n3. Eat at local joints\n4. Book guides through TravelSaver for best rates\n5. Travel during shoulder season", 38),
        ("mary@example.com", "Gorilla trekking in Bwindi — worth every shilling!", "Yes, the permit is expensive, but spending an hour with a silverback gorilla family in the mist of Bwindi is a life-changing experience. Emmanuel was an incredible guide.", 52),
        ("lucy@example.com", "Top 5 beaches in Kenya ranked", "1. Diani Beach - pristine white sand\n2. Watamu - great for snorkeling\n3. Malindi - Italian vibes\n4. Lamu - old town charm\n5. Nyali - family friendly\n\nWhat's your favorite?", 29),
        ("peter@example.com", "Mount Kenya vs Kilimanjaro — which should you climb first?", "Having climbed both, here's my take: Start with Mount Kenya (Point Lenana) to acclimatize and build confidence, then tackle Kilimanjaro. Kenya is technically harder but Kili is higher.", 41),
        ("sarah.customer@example.com", "How I saved KES 300,000 in 8 months for Cape Town", "The TravelSaver savings goal feature was a game changer. I set up auto-save of KES 10,000 weekly via M-Pesa. The milestone notifications kept me motivated!", 36),
        ("tom@example.com", "Serengeti vs Maasai Mara — the definitive comparison", "Both are incredible but different. Serengeti is vaster, Mara is more concentrated. Mara is easier from Nairobi. Serengeti has better year-round game. Why not do both?", 33),
        ("grace@example.com", "Solo female traveler in Morocco — my experience", "Marrakech can be overwhelming but it's magical. Tips: dress modestly, use registered guides, stay in riads in the medina, and don't miss the sunset from a rooftop cafe.", 44),
        ("daniel@example.com", "First time safari — what to pack", "Essential safari packing list: binoculars, camera with zoom lens, neutral-colored clothes, sunscreen (SPF 50), insect repellent, hat, comfortable walking shoes, and a good book for downtime.", 27),
        ("faith@example.com", "Zanzibar food guide — you need to try these dishes", "1. Zanzibar pizza (street food, not what you think!)\n2. Octopus curry\n3. Urojo soup\n4. Fresh seafood at Forodhani Gardens\n5. Spice tea\n\nYour taste buds will thank you!", 31),
        ("john@example.com", "Lamu Island — Kenya's hidden gem", "No cars on the island, just donkeys and dhows. Lamu Old Town is a UNESCO site and feels like stepping back 200 years. The Swahili architecture is stunning.", 25),
        ("mary@example.com", "Why you should use TravelSaver's group savings feature", "Our friend group of 6 used the Chama feature to save for a Diani Beach trip. We each deposited KES 5,000/week and hit our KES 150,000 target in 5 weeks. So easy!", 40),
        ("david@example.com", "Planning the ultimate Kilimanjaro climb", "Choosing the Machame route (7 days). Budget: KES 200,000 including everything. Training started 3 months ago. Using Isack Mollel as guide — he has 14 years of Kili experience.", 35),
        ("faith@example.com", "Lake Nakuru — more than just flamingos", "Went for the flamingos, stayed for the rhinos! Lake Nakuru National Park has both black and white rhinos. Also saw a leopard in a tree. Only 2 hours from Nairobi.", 22),
        ("james@example.com", "My TravelSaver savings journey — 1 year update", "One year ago I started saving for travel. Results: 3 trips completed, 2 savings goals reached, Gold tier achieved, and KES 125,000 still in my wallet. This platform changed how I travel!", 48),
    ]

    for email, title, content, likes in posts_data:
        p = Post(
            user_id=users[email].id,
            title=title, content=content,
            likes_count=likes,
            is_approved=True, is_featured=likes > 40,
            created_at=now - timedelta(days=random.randint(1, 60)),
        )
        session.add(p)
        await session.flush()

        # Add comments
        commenters = random.sample(user_emails, min(5, len(user_emails)))
        for j, commenter_email in enumerate(commenters[:random.randint(2, 5)]):
            comment_texts = [
                "Great tips! Thanks for sharing.", "This is so helpful!", "Added to my bucket list!",
                "Can't wait to try this!", "Amazing experience!", "How much did it cost in total?",
                "I had a similar experience — absolutely loved it!", "Thanks for the detailed breakdown!",
            ]
            c = Comment(
                post_id=p.id, user_id=users[commenter_email].id,
                content=random.choice(comment_texts),
                likes_count=random.randint(0, 15),
                is_approved=True,
                created_at=p.created_at + timedelta(hours=random.randint(1, 72)),
            )
            session.add(c)

    await session.flush()

    # ========== REWARDS TIERS & CATALOG ==========
    tiers_data = [
        ("Bronze", 1, 0, 2.0, 1.0, "Basic member benefits", "#CD7F32"),
        ("Silver", 2, 50000, 3.0, 1.5, "Priority support, 3% cashback", "#C0C0C0"),
        ("Gold", 3, 150000, 5.0, 2.0, "Free insurance, airport lounge access, 5% cashback", "#FFD700"),
        ("Platinum", 4, 500000, 7.0, 3.0, "Free guide, concierge service, 7% cashback", "#E5E4E2"),
        ("Diamond", 5, 1000000, 10.0, 5.0, "All benefits, exclusive destinations, 10% cashback", "#B9F2FF"),
    ]
    for name, level, min_savings, cashback, points_mult, benefits, color in tiers_data:
        t = Tier(
            name=name, level=level, min_savings=min_savings,
            cashback_rate=cashback, points_multiplier=points_mult,
            benefits=benefits, color=color,
            is_active=True,
        )
        session.add(t)

    rewards_data = [
        ("Free Diani Beach Day Trip", 2000, "A full day at Diani Beach including transport from Mombasa", "experience", 5000.0),
        ("Safari Photography Workshop", 3500, "Half-day photography workshop in Nairobi National Park", "experience", 8000.0),
        ("Airport Transfer Nairobi", 1500, "Round-trip airport transfer in Nairobi", "service", 3000.0),
        ("Hot Air Balloon Mara", 8000, "Hot air balloon ride over the Maasai Mara", "experience", 25000.0),
        ("Spa Day at Sarova", 4000, "Full day spa package at Sarova Stanley", "experience", 12000.0),
        ("Free Guide for a Day", 5000, "One day with a certified tourism guide", "service", 8000.0),
        ("Zanzibar Weekend Upgrade", 10000, "Room upgrade for Zanzibar bookings", "upgrade", 15000.0),
        ("Business Class Upgrade (domestic)", 7500, "Upgrade to business class on Kenya Airways domestic", "upgrade", 20000.0),
        ("Cultural Cooking Class", 2500, "Traditional Kenyan cooking class in Nairobi", "experience", 5000.0),
        ("Exclusive Treehouse Stay", 15000, "One night at an exclusive treehouse lodge", "experience", 35000.0),
    ]
    for name, points, desc, rtype, value in rewards_data:
        r = Reward(
            name=name, points_cost=points, description=desc,
            reward_type=rtype, value=value,
            is_active=True, quantity_available=random.randint(10, 50),
        )
        session.add(r)

    await session.flush()

    # ========== CMS PAGES & THEMES ==========
    pages_data = [
        ("home", "Home", True),
        ("about", "About Us", True),
        ("how-it-works", "How It Works", True),
        ("contact", "Contact Us", True),
        ("terms", "Terms & Conditions", True),
    ]
    for slug, title, published in pages_data:
        page = Page(
            title=title, slug=slug, is_published=published,
            meta_title=f"{title} | TravelSaver",
            meta_description=f"TravelSaver - {title}",
        )
        session.add(page)
        await session.flush()

        section = Section(
            page_id=page.id, title=f"{title} Content",
            section_type="text", content=f"Content for {title} page.",
            sort_order=0,
        )
        session.add(section)

    themes_data = [
        ("default", "TravelSaver Default", "#0F766E", "#334155", "#F59E0B", "#FFFFFF", "#1E293B", True),
        ("safari-sunset", "Safari Sunset", "#EA580C", "#44403C", "#FBBF24", "#FFFBEB", "#292524", False),
        ("ocean-blue", "Ocean Blue", "#2563EB", "#1E3A5F", "#06B6D4", "#F0F9FF", "#1E293B", False),
        ("forest-green", "Forest Green", "#059669", "#1B4332", "#A3E635", "#F0FDF4", "#1E293B", False),
        ("dark-mode", "Dark Mode", "#0F766E", "#F8FAFC", "#F59E0B", "#0F172A", "#F8FAFC", False),
    ]
    for name, display_name, primary, secondary, accent, bg, text_color, active in themes_data:
        tc = ThemeConfig(
            name=name, display_name=display_name,
            primary_color=primary, secondary_color=secondary,
            accent_color=accent, background_color=bg,
            text_color=text_color,
            is_active=active,
        )
        session.add(tc)

    await session.flush()

    # ========== ANALYTICS & AI INSIGHTS ==========
    event_types = [EventType.PAGE_VIEW, EventType.SEARCH, EventType.BOOKING_START, EventType.BOOKING_COMPLETE, EventType.DEPOSIT, EventType.LOGIN]
    devices = ["mobile", "desktop", "tablet"]
    browsers = ["Chrome", "Safari", "Firefox", "Edge"]
    pages_list = ["/", "/destinations", "/wallet", "/savings", "/bookings"]
    for _ in range(200):
        email = random.choice(user_emails)
        evt = AnalyticsEvent(
            user_id=str(users[email].id),
            event_type=random.choice(event_types),
            page_url=random.choice(pages_list),
            device_type=random.choice(devices),
            browser=random.choice(browsers),
            country="Kenya",
            metadata_json=json.dumps({"source": "web"}),
            created_at=now - timedelta(days=random.randint(0, 90)),
        )
        session.add(evt)

    insights_data = [
        ("Diani Beach bookings up 45% this month", InsightType.TREND, 0.92, "booking"),
        ("Users who save 3+ months are 2.3x more likely to book", InsightType.FORECAST, 0.87, "savings"),
        ("M-Pesa is preferred payment (78% of top-ups)", InsightType.TREND, 0.95, "payment"),
        ("Average savings goal completion: 4.2 months", InsightType.TREND, 0.88, "savings"),
        ("Add more budget Nairobi day trips", InsightType.RECOMMENDATION, 0.75, "destination"),
        ("Adventure Seekers segment (35%) prefer mountains", InsightType.SEGMENT, 0.82, "user"),
        ("Cancellation rate dropped to 8% from 15%", InsightType.TREND, 0.93, "booking"),
        ("Zanzibar trending for honeymoon travelers", InsightType.TREND, 0.85, "destination"),
        ("Saturday is peak booking day (23% of weekly)", InsightType.TREND, 0.90, "booking"),
        ("Referral program could boost signups by 40%", InsightType.RECOMMENDATION, 0.78, "growth"),
    ]
    for title, itype, conf, category in insights_data:
        ins = AIInsight(
            title=title, insight_type=itype, confidence=conf,
            category=category,
            description=f"Detailed analysis: {title}",
            is_actionable=True,
            created_at=now - timedelta(days=random.randint(1, 30)),
        )
        session.add(ins)

    await session.flush()

    # ========== NOTIFICATIONS ==========
    notif_data = [
        ("Your Mara safari booking is confirmed! Ref: TS-BOOK-A1B2C3", "booking"),
        ("KES 25,000 deposited to your wallet via M-Pesa", "payment"),
        ("You're 75% toward your Zanzibar savings goal!", "savings"),
        ("New destination added: Volcanoes National Park, Rwanda", "general"),
        ("Your support ticket has been resolved", "support"),
        ("Welcome to Gold tier! Enjoy 5% cashback", "reward"),
        ("Diani Beach prices dropped 20% — book now!", "promotion"),
        ("Your guide booking with Joseph is confirmed for tomorrow", "booking"),
    ]
    for email in user_emails:
        for title, ntype in random.sample(notif_data, min(5, len(notif_data))):
            n = Notification(
                user_id=users[email].id,
                title=title,
                message=f"Details: {title}",
                notification_type=ntype,
                is_read=random.choice([True, False]),
                created_at=now - timedelta(days=random.randint(0, 14)),
            )
            session.add(n)

    await session.flush()

    # ========== REVIEWS ==========
    review_texts = [
        "Absolutely incredible experience! The views were breathtaking.",
        "Worth every shilling. Our guide was knowledgeable and friendly.",
        "A must-visit destination. We'll definitely come back.",
        "Good experience overall but accommodation could be better.",
        "Life-changing trip! Africa never disappoints.",
    ]
    for dest in dests[:15]:
        for _ in range(random.randint(3, 6)):
            email = random.choice(user_emails)
            r = Review(
                destination_id=dest.id,
                user_id=users[email].id,
                rating=random.choice([4, 4, 4, 5, 5, 5, 5, 3]),
                content=random.choice(review_texts),
                is_approved=True,
                created_at=now - timedelta(days=random.randint(1, 90)),
            )
            session.add(r)

    await session.flush()

    # ========== EXCHANGE RATES ==========
    rates = [
        ("KES", "USD", 0.00654), ("KES", "EUR", 0.00603), ("KES", "GBP", 0.00517),
        ("KES", "ZAR", 0.119), ("KES", "TZS", 16.4), ("KES", "UGX", 24.1),
        ("KES", "RWF", 8.45), ("KES", "ETB", 0.372),
        ("USD", "KES", 153.0), ("EUR", "KES", 165.8), ("GBP", "KES", 193.4),
    ]
    for from_c, to_c, rate in rates:
        er = ExchangeRate(from_currency=from_c, to_currency=to_c, rate=rate)
        session.add(er)

    await session.flush()

    # ========== WEATHER DATA ==========
    conditions = ["sunny", "partly_cloudy", "cloudy", "rainy", "thunderstorm", "clear"]
    for dest in dests[:10]:
        for day_offset in range(30):
            base_temp = random.uniform(18, 32)
            w = DestinationWeather(
                destination_id=dest.id,
                date=now + timedelta(days=day_offset),
                temp_high=round(base_temp + random.uniform(2, 6), 1),
                temp_low=round(base_temp - random.uniform(2, 6), 1),
                condition=random.choice(conditions),
                humidity=round(random.uniform(40, 85), 1),
                wind_speed=round(random.uniform(5, 25), 1),
                rain_chance=round(random.uniform(0, 60), 0),
            )
            session.add(w)

    await session.flush()

    # ========== TRAVEL ADVISORIES ==========
    for dest in dests[:15]:
        adv = TravelAdvisory(
            destination_id=dest.id,
            advisory_type="visa",
            title=f"Visa information for {dest.country}",
            description=f"Check visa requirements before traveling to {dest.country}.",
            severity="low",
        )
        session.add(adv)

    await session.flush()

    # ========== GAMIFICATION ==========
    badge_types = ["first_deposit", "week_warrior", "month_master", "first_booking", "review_writer", "community_contributor"]
    for email in user_emails[:8]:
        for badge in random.sample(badge_types, random.randint(1, 4)):
            ub = UserBadge(user_id=users[email].id, badge_type=badge)
            session.add(ub)

        ss = SavingsStreak(
            user_id=users[email].id,
            current_streak_weeks=random.randint(0, 20),
            longest_streak=random.randint(5, 30),
            xp_total=random.randint(100, 5000),
            level=random.choice(["Beginner Traveler", "Explorer", "Adventurer", "Globetrotter"]),
        )
        session.add(ss)

    await session.flush()

    # ========== GROUP SAVINGS ==========
    group1 = GroupSavingsGoal(
        name="Diani Beach Squad Trip", target=150000, current_amount=87000,
        created_by=users["james@example.com"].id,
        destination_id=dests[1].id,
        invite_code="DIANI2026",
    )
    session.add(group1)
    await session.flush()
    for email in ["james@example.com", "jane@example.com", "peter@example.com"]:
        gm = GroupMember(group_id=group1.id, user_id=users[email].id, role="admin" if email == "james@example.com" else "member", contributed_amount=random.randint(15000, 35000))
        session.add(gm)

    group2 = GroupSavingsGoal(
        name="Kilimanjaro Climbing Crew", target=400000, current_amount=210000,
        created_by=users["peter@example.com"].id,
        destination_id=dests[10].id,
        invite_code="KILI2026",
    )
    session.add(group2)
    await session.flush()
    for email in ["peter@example.com", "mary@example.com", "tom@example.com", "daniel@example.com"]:
        gm = GroupMember(group_id=group2.id, user_id=users[email].id, role="admin" if email == "peter@example.com" else "member", contributed_amount=random.randint(30000, 70000))
        session.add(gm)

    group3 = GroupSavingsGoal(
        name="Girls Trip to Zanzibar", target=200000, current_amount=145000,
        created_by=users["jane@example.com"].id,
        destination_id=dests[9].id,
        invite_code="ZANZ2026",
    )
    session.add(group3)
    await session.flush()
    for email in ["jane@example.com", "lucy@example.com", "grace@example.com", "faith@example.com", "sarah.customer@example.com"]:
        gm = GroupMember(group_id=group3.id, user_id=users[email].id, role="admin" if email == "jane@example.com" else "member", contributed_amount=random.randint(15000, 40000))
        session.add(gm)

    await session.flush()

    # ========== BUDDY REQUESTS ==========
    buddy_data = [
        ("james@example.com", 0, 30000, 60000, "safari,photography"),
        ("jane@example.com", 9, 40000, 80000, "beach,snorkeling,culture"),
        ("mary@example.com", 12, 50000, 100000, "gorilla trekking,wildlife"),
        ("tom@example.com", 8, 20000, 50000, "safari,camping"),
        ("grace@example.com", 22, 25000, 60000, "culture,food,shopping"),
        ("faith@example.com", 28, 60000, 120000, "beach,luxury,spa"),
        ("david@example.com", 26, 70000, 150000, "safari,photography,adventure"),
        ("daniel@example.com", 2, 15000, 35000, "trekking,camping,adventure"),
        ("sarah.customer@example.com", 4, 30000, 70000, "safari,photography"),
        ("john@example.com", 3, 20000, 45000, "cultural,history"),
    ]
    buddy_reqs = []
    for email, dest_idx, bmin, bmax, interests in buddy_data:
        br = TravelBuddyRequest(
            user_id=users[email].id,
            destination_id=dests[dest_idx].id,
            budget_min=float(bmin), budget_max=float(bmax),
            interests=interests,
            description=f"Looking for travel buddies for {dests[dest_idx].name}!",
            date_start=now + timedelta(days=random.randint(30, 120)),
            date_end=now + timedelta(days=random.randint(130, 180)),
        )
        session.add(br)
        buddy_reqs.append(br)

    await session.flush()

    # Buddy matches
    for i in range(5):
        bm = BuddyMatch(
            request_id=buddy_reqs[i].id,
            matched_user_id=users[random.choice(user_emails)].id,
            match_score=round(random.uniform(0.7, 0.98), 2),
            status=random.choice(["pending", "accepted"]),
        )
        session.add(bm)

    await session.flush()

    # ========== PRICE HISTORY ==========
    for dest in dests[:10]:
        base_price = dest.price_from
        for day_offset in range(90):
            season_mod = 1.0 + 0.2 * random.uniform(-1, 1)
            demand_mod = 1.0 + 0.15 * random.uniform(-1, 1)
            ph = PriceHistory(
                destination_id=dest.id,
                date=now - timedelta(days=90 - day_offset),
                price=round(base_price * season_mod * demand_mod),
                season_modifier=round(season_mod, 3),
                demand_modifier=round(demand_mod, 3),
            )
            session.add(ph)

    await session.flush()

    # ========== WISHLISTS ==========
    for email in user_emails[:10]:
        for dest in random.sample(dests, random.randint(2, 5)):
            wl = Wishlist(user_id=users[email].id, destination_id=dest.id)
            session.add(wl)

    await session.flush()

    # ========== COMMUNICATION LOGS ==========
    templates = ["booking_confirmed", "payment_received", "savings_milestone", "welcome", "wallet_top_up"]
    for _ in range(50):
        email = random.choice(user_emails)
        cl = CommunicationLog(
            user_id=users[email].id,
            template=random.choice(templates),
            channels=json.dumps(random.sample(["email", "sms", "push", "in_app"], random.randint(1, 3))),
            priority="high",
            status="sent",
            created_at=now - timedelta(days=random.randint(0, 30)),
        )
        session.add(cl)

    await session.flush()

    # ========== PAYMENT TRANSACTIONS ==========
    gateways = ["mpesa", "mpesa", "mpesa", "visa", "mastercard", "paypal", "bank_transfer"]
    for _ in range(30):
        email = random.choice(user_emails)
        gw = random.choice(gateways)
        amount = float(random.choice([1000, 2500, 5000, 10000, 25000, 50000]))
        fee = round(amount * 0.029 + 30, 2) if gw in ("visa", "mastercard") else round(amount * 0.0349 + 49, 2) if gw == "paypal" else 0
        pt = PaymentTransaction(
            user_id=users[email].id,
            reference=ref_payment(gw[:3].upper()),
            gateway=gw,
            gateway_reference=ref_mpesa() if gw == "mpesa" else f"ch_{uuid.uuid4().hex[:16]}",
            transaction_type="top_up",
            amount=amount,
            fee=fee,
            net_amount=amount - fee,
            currency="KES",
            status="completed",
            description=f"Top-up via {gw}",
            completed_at=now - timedelta(days=random.randint(0, 60)),
        )
        session.add(pt)

    await session.flush()

    # ========== PAYMENT METHODS ==========
    for email in user_emails[:8]:
        pm1 = PaymentMethod(
            user_id=users[email].id,
            method_type="mpesa",
            label=f"M-Pesa 07{random.randint(10, 99)}***{random.randint(100, 999)}",
            details_json=json.dumps({"phone": f"+2547{random.randint(10000000, 99999999)}"}),
            is_default=True,
        )
        session.add(pm1)
        if random.random() > 0.5:
            last4 = str(random.randint(1000, 9999))
            pm2 = PaymentMethod(
                user_id=users[email].id,
                method_type="visa",
                label=f"Visa ending {last4}",
                details_json=json.dumps({"last4": last4, "brand": "visa", "exp": "12/28"}),
            )
            session.add(pm2)

    await session.flush()

    # ========== GUIDE REVIEWS ==========
    review_comments = [
        "Best guide ever! Incredibly knowledgeable.",
        "Made our safari unforgettable.",
        "Very professional and friendly throughout.",
        "Excellent communication and local knowledge.",
        "Would highly recommend to anyone visiting.",
    ]
    for guide in guide_objs:
        for _ in range(random.randint(2, 5)):
            email = random.choice(user_emails)
            gr = GuideReview(
                guide_id=guide.id,
                user_id=users[email].id,
                rating=random.choice([4, 4, 5, 5, 5]),
                content=random.choice(review_comments),
                is_approved=True,
                created_at=now - timedelta(days=random.randint(1, 90)),
            )
            session.add(gr)

    await session.flush()

    # ========== ACTIVITY LOGS ==========
    actions = ["login", "view_destination", "create_booking", "wallet_topup", "savings_deposit"]
    for email in user_emails:
        for _ in range(random.randint(3, 10)):
            al = ActivityLog(
                user_id=users[email].id,
                action=random.choice(actions),
                resource_type="user",
                resource_id=str(users[email].id),
                created_at=now - timedelta(days=random.randint(0, 30)),
            )
            session.add(al)

    await session.flush()
    await session.commit()
