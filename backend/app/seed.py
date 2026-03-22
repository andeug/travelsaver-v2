"""Enterprise seed data for TravelSaver V2 — Global destinations with Kenya & Africa focus."""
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
    "james@example.com": "gold",
    "lucy@example.com": "gold",
    "tom@example.com": "silver",
    "grace@example.com": "silver",
    "daniel@example.com": "bronze",
    "faith@example.com": "bronze",
    "amina@example.com": "platinum",
    "kevin@example.com": "gold",
    "esther@example.com": "silver",
    "brian@example.com": "bronze",
}


def ref_booking():
    return f"TS-{''.join(random.choices(string.ascii_uppercase + string.digits, k=8))}"


def ref_mpesa():
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=10))


def ref_payment(gw="MPE"):
    return f"TS-{gw}-{uuid.uuid4().hex[:8].upper()}"


def _slugify(name: str) -> str:
    return name.lower().replace(" ", "-").replace("'", "").replace("&", "and").replace("—", "-").replace(",", "").replace("(", "").replace(")", "")


async def seed_database(session: AsyncSession):
    """Seed all demo data."""
    # Check if already seeded
    result = await session.execute(select(User).limit(1))
    if result.scalars().first():
        return

    # ========== USERS (24: 8 staff + 16 customers) ==========
    users_data = [
        # Staff
        ("admin@travelsaver.com", "Admin123!", "Andrew", "Simiyu", UserRole.SUPER_ADMIN),
        ("sarah@travelsaver.com", "Admin123!", "Sarah", "Omondi", UserRole.ADMIN),
        ("mike@travelsaver.com", "Admin123!", "Mike", "Ndung'u", UserRole.ADMIN),
        ("support@travelsaver.com", "Support123!", "Grace", "Wanjiku", UserRole.SUPPORT_AGENT),
        ("support2@travelsaver.com", "Support123!", "Brian", "Otieno", UserRole.SUPPORT_AGENT),
        ("analyst@travelsaver.com", "Analyst123!", "Faith", "Muthoni", UserRole.DATA_ANALYST),
        ("guide.mgr@travelsaver.com", "Guide123!", "Daniel", "Kipchoge", UserRole.GUIDE_MANAGER),
        ("finance@travelsaver.com", "Finance123!", "Mercy", "Chebet", UserRole.FINANCE_MANAGER),
        # Customers (16 — varied tiers and activity levels)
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
        ("amina@example.com", "Password123!", "Amina", "Hassan", UserRole.USER),
        ("kevin@example.com", "Password123!", "Kevin", "Otieno", UserRole.USER),
        ("esther@example.com", "Password123!", "Esther", "Cherop", UserRole.USER),
        ("brian@example.com", "Password123!", "Brian", "Kiptoo", UserRole.USER),
    ]

    users = {}
    cities = ["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret", "Thika", "Nyeri", "Malindi"]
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
        tier = CUSTOMER_TIERS.get(email, "bronze")
        profile = UserProfile(
            user_id=u.id,
            phone=phones["Kenya"],
            country="Kenya",
            city=random.choice(cities),
            tier=tier,
            points_balance=random.randint(100, 15000) if role == UserRole.USER else 0,
            nationality="Kenyan",
            total_savings=float({"bronze": random.randint(5000, 45000), "silver": random.randint(50000, 140000), "gold": random.randint(150000, 480000), "platinum": random.randint(500000, 950000)}.get(tier, 0)) if role == UserRole.USER else 0.0,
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

    await session.flush()

    # ========== DESTINATIONS (50 — across all continents) ==========
    # Tuple: (name, country, continent, description, lat, lng, climate, best_season, safety_score, price_from,
    #         activities, is_featured, visa_required, visa_info, timezone_name, local_currency, language,
    #         avg_daily_cost, airport_code, local_emergency_number, health_advisory, unsplash_ids)
    destinations_data = [
        # ===== AFRICA (20) =====
        ("Maasai Mara National Reserve", "Kenya", "Africa",
         "Witness the Great Migration — over 1.5 million wildebeest crossing the Mara River in one of nature's most spectacular events. The Mara's golden savanna hosts the Big Five and over 450 bird species.",
         -1.4833, 35.1333, "tropical_savanna", "Jul-Oct", 8.5, 15000,
         "safari,wildlife photography,hot air balloon,cultural visits,bush dining",
         True, False, "Visa on arrival for most nationalities ($50). EAC citizens exempt.", "Africa/Nairobi", "KES", "Swahili,English,Maa",
         12000.0, "NBO", "999", "Yellow fever vaccination recommended.", ["1516426220084-8f02eda52d40", "1547471080587-2b026631a7f3", "1534177616587-0911330137e6"]),
        ("Diani Beach", "Kenya", "Africa",
         "Pristine white sand stretching 17km along the Indian Ocean coast. Crystal-clear turquoise waters, coral reefs teeming with marine life, and swaying palm trees create the perfect tropical paradise.",
         -4.3167, 39.5833, "tropical", "Dec-Mar", 8.0, 8000,
         "beach,snorkeling,kitesurfing,dhow sailing,whale shark diving",
         True, False, "Visa on arrival for most nationalities ($50).", "Africa/Nairobi", "KES", "Swahili,English",
         8000.0, "MBA", "999", None, ["1507525428034-b723cf961d3e", "1544735716752-b722c3aee40d", "1516939884455-1445c8652f83"]),
        ("Mount Kenya", "Kenya", "Africa",
         "Africa's second-highest peak (5,199m) with stunning alpine landscapes, glaciers, and diverse ecological zones from tropical forest to barren moorland. A UNESCO World Heritage Site.",
         -0.1521, 37.3084, "alpine", "Jan-Feb,Jul-Oct", 7.5, 12000,
         "trekking,climbing,camping,bird watching,trout fishing",
         False, False, "Visa on arrival ($50).", "Africa/Nairobi", "KES", "Swahili,English,Kikuyu",
         10000.0, "NYE", "999", "Altitude sickness precautions recommended above 3,000m.", ["1609198092458-38a293c7ac4b", "1516426220084-8f02eda52d40", "1547471080587-2b026631a7f3"]),
        ("Lamu Island", "Kenya", "Africa",
         "Step back in time in this UNESCO World Heritage Site. Lamu Old Town is the oldest continuously inhabited Swahili settlement, with narrow streets, ornate wooden doors, and centuries of coastal culture.",
         -2.2717, 40.9020, "tropical", "Jun-Oct", 7.0, 10000,
         "cultural tours,dhow cruises,beach,Swahili cooking,donkey rides",
         True, False, "Visa on arrival ($50).", "Africa/Nairobi", "KES", "Swahili,Arabic,English",
         7500.0, "LAU", "999", None, ["1559128010-0ed2a5e600bc", "1573843981267-be1999161fd0", "1596005554384-d293674c91d3"]),
        ("Amboseli National Park", "Kenya", "Africa",
         "Elephants silhouetted against the snow-capped peak of Kilimanjaro — one of Africa's most iconic views. Amboseli's marshlands support large herds of elephants and over 400 bird species.",
         -2.6527, 37.2606, "tropical_savanna", "Jun-Oct", 8.5, 12000,
         "safari,photography,Maasai culture,bird watching",
         True, False, "Visa on arrival ($50).", "Africa/Nairobi", "KES", "Swahili,English,Maa",
         10000.0, "NBO", "999", "Yellow fever vaccination recommended.", ["1535083783855-76ae62b8c172", "1504598318550-17eba1008a68", "1551009175-8a68da93d5f0"]),
        ("Lake Nakuru", "Kenya", "Africa",
         "A flamingo paradise and rhino sanctuary set in the Great Rift Valley. The alkaline lake attracts millions of flamingos while the surrounding park protects both black and white rhinos.",
         -0.3667, 36.0833, "subtropical", "Jun-Mar", 8.0, 8000,
         "bird watching,rhino sanctuary,safari,photography",
         False, False, "Visa on arrival ($50).", "Africa/Nairobi", "KES", "Swahili,English",
         7000.0, "NBO", "999", None, ["1550837368005-5cfb3455e18e", "1534177616587-0911330137e6", "1516426220084-8f02eda52d40"]),
        ("Tsavo National Park", "Kenya", "Africa",
         "Land of the red elephants — Kenya's largest park at 22,000 sq km. The red volcanic soil dusts the elephants crimson. Features Mzima Springs, lava flows, and diverse wildlife across vast landscapes.",
         -2.9833, 38.4667, "semi_arid", "Jun-Oct", 8.0, 10000,
         "safari,Mzima Springs,lava flows,bird watching",
         False, False, "Visa on arrival ($50).", "Africa/Nairobi", "KES", "Swahili,English",
         8000.0, "MBA", "999", None, ["1547471080587-2b026631a7f3", "1516426220084-8f02eda52d40", "1535083783855-76ae62b8c172"]),
        ("Hell's Gate National Park", "Kenya", "Africa",
         "Walk and cycle among wildlife in this unique park with towering cliffs, geothermal hot springs, and the dramatic Fischer's Tower. One of the few parks where you can explore on foot.",
         -0.9167, 36.3167, "temperate", "Year-round", 8.5, 3000,
         "cycling,rock climbing,hot springs,hiking,gorge walking",
         False, False, "Visa on arrival ($50).", "Africa/Nairobi", "KES", "Swahili,English",
         4000.0, "NBO", "999", None, ["1506905925346-21bda4d32df4", "1473448912268-2022ce9509d8", "1489392191049-fc10c97e64b6"]),
        ("Serengeti National Park", "Tanzania", "Africa",
         "Endless plains stretching to the horizon, hosting the world's largest terrestrial mammal migration. Over 2 million wildebeest, zebra, and gazelle follow ancient routes across this UNESCO World Heritage Site.",
         -2.3333, 34.8333, "tropical_savanna", "Jun-Oct", 8.5, 20000,
         "great migration,big five safari,balloon safari,walking safari,photography",
         True, True, "Visa on arrival ($50). Apply online at immigration.go.tz.", "Africa/Dar_es_Salaam", "TZS", "Swahili,English",
         15000.0, "JRO", "112", "Malaria prophylaxis recommended.", ["1547471080587-2b026631a7f3", "1504598318550-17eba1008a68", "1534177616587-0911330137e6"]),
        ("Zanzibar", "Tanzania", "Africa",
         "The Spice Island — turquoise waters meet centuries of history in Stone Town. Pristine beaches, world-class diving, aromatic spice plantations, and a fusion of Arab, Indian, and African cultures.",
         -6.1659, 39.2026, "tropical", "Jun-Oct", 8.0, 12000,
         "beach,Stone Town heritage,spice tours,dolphin tours,diving",
         True, True, "Visa on arrival ($50).", "Africa/Dar_es_Salaam", "TZS", "Swahili,English,Arabic",
         10000.0, "ZNZ", "112", None, ["1573843981267-be1999161fd0", "1559128010-0ed2a5e600bc", "1507525428034-b723cf961d3e"]),
        ("Mount Kilimanjaro", "Tanzania", "Africa",
         "The Roof of Africa at 5,895m — the world's highest free-standing mountain. Climb through five distinct climate zones from tropical rainforest to arctic glacier. A life-changing summit experience.",
         -3.0674, 37.3556, "alpine", "Jan-Mar,Jun-Oct", 7.5, 25000,
         "trekking,summit experience,glacier viewing,photography",
         False, True, "Visa on arrival ($50).", "Africa/Dar_es_Salaam", "TZS", "Swahili,English",
         18000.0, "JRO", "112", "Altitude sickness is serious. Acclimatize properly and carry Diamox.", ["1609198092458-38a293c7ac4b", "1516426220084-8f02eda52d40", "1534177616587-0911330137e6"]),
        ("Ngorongoro Crater", "Tanzania", "Africa",
         "The world's largest unbroken volcanic caldera, 20km across and teeming with 25,000+ animals including the rare black rhino. Often called the 'Eighth Wonder of the World'.",
         -3.1800, 35.5800, "tropical_savanna", "Jun-Oct", 8.5, 18000,
         "safari,Maasai villages,crater rim hiking,photography",
         True, True, "Visa on arrival ($50).", "Africa/Dar_es_Salaam", "TZS", "Swahili,English,Maa",
         14000.0, "JRO", "112", "Malaria prophylaxis recommended.", ["1534177616587-0911330137e6", "1547471080587-2b026631a7f3", "1504598318550-17eba1008a68"]),
        ("Bwindi Impenetrable Forest", "Uganda", "Africa",
         "Home to half the world's remaining mountain gorillas. Trek through ancient rainforest to spend a magical hour with a silverback gorilla family — one of the most profound wildlife encounters on Earth.",
         -1.0500, 29.6167, "tropical_rainforest", "Jun-Sep,Dec-Feb", 8.0, 70000,
         "gorilla trekking,bird watching,Batwa cultural experience,forest walks",
         True, True, "E-visa required ($50). Apply at visas.immigration.go.ug.", "Africa/Kampala", "UGX", "English,Rukiga,Swahili",
         55000.0, "EBB", "999", "Yellow fever vaccination required.", ["1534177616587-0911330137e6", "1547471080587-2b026631a7f3", "1516426220084-8f02eda52d40"]),
        ("Volcanoes National Park", "Rwanda", "Africa",
         "Trek with silverback gorillas in misty bamboo forests on the slopes of the Virunga volcanoes. Rwanda's premier park also offers golden monkey trekking and the legacy of Dian Fossey's conservation work.",
         -1.4583, 29.5167, "tropical_highland", "Jun-Sep,Dec-Feb", 9.0, 80000,
         "gorilla trekking,golden monkey trekking,Dian Fossey hike,volcano climbing",
         True, True, "Visa on arrival ($30) or e-visa. All African passports visa-free.", "Africa/Kigali", "RWF", "Kinyarwanda,French,English",
         60000.0, "KGL", "112", None, ["1534177616587-0911330137e6", "1516426220084-8f02eda52d40", "1547471080587-2b026631a7f3"]),
        ("Cape Town", "South Africa", "Africa",
         "The Mother City where Table Mountain meets two oceans. World-class wine country, penguin colonies at Boulders Beach, Robben Island history, and a vibrant food scene — all in a stunning natural setting.",
         -33.9249, 18.4241, "mediterranean", "Nov-Mar", 7.0, 15000,
         "Table Mountain,Robben Island,wine country,penguins,Cape Point,surfing",
         True, False, "Visa-free for most nationalities (90 days).", "Africa/Johannesburg", "ZAR", "Afrikaans,English,Xhosa",
         12000.0, "CPT", "10111", None, ["1580060839134-e9b66c00ba59", "1516026672322-bc451c5a4513", "1576485375217-d6a95e34d043"]),
        ("Kruger National Park", "South Africa", "Africa",
         "Africa's premier Big Five game reserve spanning 19,485 sq km. Self-drive safaris, luxury lodges, bush walks with armed rangers, and some of the best wildlife viewing on the continent.",
         -23.9884, 31.5547, "subtropical", "May-Sep", 8.0, 18000,
         "safari,bush walks,stargazing,night drives,photography hides",
         True, False, "Visa-free for most nationalities.", "Africa/Johannesburg", "ZAR", "Afrikaans,English,Zulu,Tsonga",
         14000.0, "MQP", "10111", "Malaria area — take prophylaxis.", ["1547471080587-2b026631a7f3", "1535083783855-76ae62b8c172", "1504598318550-17eba1008a68"]),
        ("Marrakech", "Morocco", "Africa",
         "The Red City — a sensory feast of labyrinthine souks, opulent palaces, and serene gardens. The medieval medina buzzes with storytellers, snake charmers, and the intoxicating scent of spices.",
         31.6295, -7.9811, "semi_arid", "Mar-May,Sep-Nov", 8.0, 10000,
         "medina,souks,Jemaa el-Fnaa,Majorelle Garden,desert excursions,hammam",
         True, False, "Visa-free for many nationalities (90 days).", "Africa/Casablanca", "MAD", "Arabic,French,Berber",
         8000.0, "RAK", "190", None, ["1548018560928-ca4d890f20ed", "1539020140153-e479b72df47e", "1509709200639-fac8e0c04b04"]),
        ("Mauritius", "Mauritius", "Africa",
         "Paradise island with crystal-clear lagoons, volcanic peaks draped in rainforest, and a melting pot of Creole, Indian, and French cultures. The underwater waterfall illusion is a must-see.",
         -20.3484, 57.5522, "tropical", "May-Dec", 9.0, 20000,
         "beach resorts,water sports,botanical gardens,rum distilleries,hiking",
         True, False, "Visa-free for most nationalities (60 days).", "Indian/Mauritius", "MUR", "English,French,Creole",
         16000.0, "MRU", "999", None, ["1544735716752-b722c3aee40d", "1507525428034-b723cf961d3e", "1573843981267-be1999161fd0"]),
        ("Cairo and the Pyramids", "Egypt", "Africa",
         "5,000 years of civilization at your feet — the Great Pyramids of Giza, the Sphinx, the Egyptian Museum's golden treasures, and the vibrant chaos of one of the world's oldest cities.",
         29.9792, 31.1342, "desert", "Oct-Apr", 7.0, 10000,
         "Pyramids of Giza,Egyptian Museum,Nile cruise,Khan el-Khalili bazaar,felucca ride",
         True, True, "Visa on arrival ($25) or e-visa for most nationalities.", "Africa/Cairo", "EGP", "Arabic,English",
         7000.0, "CAI", "122", "Stay hydrated; avoid tap water.", ["1539768942893-daf53e448371", "1553913861428-e6e4f5466081", "1568322445389-f64ac2515020"]),
        ("Seychelles", "Seychelles", "Africa",
         "Granite island paradise — colossal boulders frame powder-white beaches. The Vallee de Mai harbors the suggestive coco de mer palm. Giant Aldabra tortoises roam freely. Pure, unspoiled luxury.",
         -4.6796, 55.4920, "tropical", "Apr-May,Oct-Nov", 9.5, 25000,
         "beach,snorkeling,Vallee de Mai,giant tortoises,island hopping,diving",
         True, False, "No visa required. Travel authorization needed (free online).", "Indian/Mahe", "SCR", "Creole,English,French",
         20000.0, "SEZ", "999", None, ["1544735716752-b722c3aee40d", "1507525428034-b723cf961d3e", "1516939884455-1445c8652f83"]),

        # ===== ASIA (10) =====
        ("Bali", "Indonesia", "Asia",
         "The Island of the Gods — terraced rice paddies, ancient Hindu temples, volcanic peaks, and world-class surfing. From Ubud's spiritual heart to Seminyak's beach clubs, Bali enchants every traveler.",
         -8.3405, 115.0920, "tropical", "Apr-Oct", 8.0, 8000,
         "temples,surfing,rice terrace walks,yoga retreats,diving,volcano sunrise",
         True, False, "Visa on arrival ($35) or visa-free (30 days) for many nationalities.", "Asia/Makassar", "IDR", "Indonesian,Balinese,English",
         6000.0, "DPS", "112", None, ["1537996194471-e657b9a98e75", "1555400038-ef46cf23e1c", "1552733407-5a9a6bba71cd"]),
        ("Tokyo", "Japan", "Asia",
         "Where ancient tradition meets cutting-edge technology. Neon-lit Shibuya, serene Meiji Shrine, Tsukiji fish market, cherry blossoms in Ueno Park, and the world's finest cuisine — from Michelin stars to ramen alleys.",
         35.6762, 139.6503, "temperate", "Mar-May,Sep-Nov", 9.5, 12000,
         "temples,technology,sushi masterclass,cherry blossom viewing,anime culture,onsen",
         True, False, "Visa-free for most nationalities (90 days).", "Asia/Tokyo", "JPY", "Japanese,English",
         15000.0, "NRT", "110", None, ["1540959733332-eab4deabeeaf", "1503899036084-c55cdd92da26", "1536098561742-ca998e48cbcc"]),
        ("Bangkok", "Thailand", "Asia",
         "The City of Angels — ornate temples glitter alongside sky-high rooftop bars. Tuk-tuks weave through Chinatown, floating markets overflow with exotic fruits, and Pad Thai sizzles on every corner.",
         13.7563, 100.5018, "tropical", "Nov-Feb", 8.0, 5000,
         "temple visits,street food tours,floating markets,Muay Thai,river cruise,night markets",
         True, False, "Visa-free for many nationalities (30-60 days).", "Asia/Bangkok", "THB", "Thai,English",
         4000.0, "BKK", "191", "Drink only bottled water.", ["1508009603885-50cf7c579365", "1563492065599-28c93e38d26b", "1520250497591-112f2f40a3f4"]),
        ("Maldives", "Maldives", "Asia",
         "1,190 coral islands scattered like jewels across the Indian Ocean. Overwater villas, private sandbanks, bioluminescent beaches, manta ray encounters, and underwater restaurants — luxury redefined.",
         4.1755, 73.5093, "tropical", "Nov-Apr", 9.0, 30000,
         "overwater villa stays,snorkeling,diving,sunset dolphin cruise,spa,underwater dining",
         True, False, "Visa on arrival (30 days, free).", "Indian/Maldives", "MVR", "Dhivehi,English",
         25000.0, "MLE", "119", "Strong ocean currents — swim in designated areas only.", ["1514282401047-d79a71a590e8", "1573843981267-be1999161fd0", "1544735716752-b722c3aee40d"]),
        ("Siem Reap (Angkor Wat)", "Cambodia", "Asia",
         "The world's largest religious monument emerges from the jungle at sunrise — a breathtaking vision of 12th-century Khmer architecture. Explore Angkor Thom's enigmatic stone faces and Ta Prohm's tree-strangled ruins.",
         13.4125, 103.8670, "tropical", "Nov-Mar", 7.5, 6000,
         "Angkor Wat sunrise,temple exploration,floating villages,Khmer cooking class,night market",
         False, True, "E-visa available ($36) or visa on arrival ($30).", "Asia/Phnom_Penh", "USD", "Khmer,English,French",
         5000.0, "REP", "119", "Stay hydrated; use sunscreen.", ["1551882547-a4fbf41fa08f", "1557750255537-5765ebe43b40", "1558862107-d49ef2b4b", "1555400038-ef46cf23e1c"]),
        ("Dubai", "UAE", "Asia",
         "The city of superlatives — world's tallest building, largest mall, and most extravagant hotels. Desert safaris at sunset, gold souks, and a futuristic skyline rising from the Arabian desert.",
         25.2048, 55.2708, "desert", "Nov-Mar", 9.5, 15000,
         "Burj Khalifa,desert safari,gold souk,Palm Jumeirah,Dubai Mall,dhow cruise",
         True, False, "Visa-free or visa on arrival for most nationalities.", "Asia/Dubai", "AED", "Arabic,English",
         18000.0, "DXB", "999", None, ["1512453913507-d4b9c8012f14", "1546412414-e1885e55e2b9", "1518684079-3c830dcef090"]),
        ("Goa", "India", "Asia",
         "India's beach paradise blending Portuguese colonial heritage with Hindu spirituality. Golden beaches, coconut groves, whitewashed churches, spice plantations, and legendary full-moon parties.",
         15.2993, 74.1240, "tropical", "Nov-Mar", 7.5, 4000,
         "beach,Portuguese heritage tours,spice plantation,yoga,water sports,night markets",
         False, True, "E-visa available for most nationalities.", "Asia/Kolkata", "INR", "Konkani,English,Hindi,Portuguese",
         3500.0, "GOI", "112", "Malaria and dengue precautions in monsoon season.", ["1507525428034-b723cf961d3e", "1544735716752-b722c3aee40d", "1516939884455-1445c8652f83"]),

        # ===== EUROPE (8) =====
        ("Paris", "France", "Europe",
         "The City of Light — where every cobblestone tells a story. The Eiffel Tower, Louvre, Montmartre's artists, Seine river cruises, patisseries, and an unmatched joie de vivre that defines romance.",
         48.8566, 2.3522, "temperate", "Apr-Jun,Sep-Oct", 9.0, 18000,
         "Eiffel Tower,Louvre Museum,Montmartre,Seine cruise,wine tasting,patisserie class",
         True, True, "Schengen visa required for most African nationalities.", "Europe/Paris", "EUR", "French,English",
         20000.0, "CDG", "112", None, ["1502602898536-47ad8a5ca5e3", "1431274172761-fca41d930114", "1499856871958-5b9627545d89"]),
        ("Santorini", "Greece", "Europe",
         "Blue-domed churches perched on volcanic cliffs above the Aegean Sea. Legendary sunsets in Oia, black-sand beaches, ancient Akrotiri ruins, and local wines from volcanic vineyards.",
         36.3932, 25.4615, "mediterranean", "Apr-Oct", 9.0, 20000,
         "sunset viewing,caldera cruise,wine tasting,ancient ruins,beach,photography",
         True, True, "Schengen visa required for most African nationalities.", "Europe/Athens", "EUR", "Greek,English",
         18000.0, "JTR", "112", None, ["1570077188670-e3a8d69ac5ff", "1533105079-fb36cee8e3e", "1555400038-ef46cf23e1c"]),
        ("Barcelona", "Spain", "Europe",
         "Gaudi's fantastical architecture, La Rambla's endless energy, tapas bars in El Born, and golden beaches minutes from the Gothic Quarter. Art, football, cuisine, and Mediterranean soul.",
         41.3874, 2.1686, "mediterranean", "May-Jun,Sep-Oct", 8.5, 15000,
         "Sagrada Familia,Park Guell,La Rambla,tapas tour,beach,FC Barcelona stadium",
         True, True, "Schengen visa required for most African nationalities.", "Europe/Madrid", "EUR", "Spanish,Catalan,English",
         16000.0, "BCN", "112", None, ["1583422409516-2c8a76fd18ee", "1539037116277-4db20889f2d7", "1562883676-68a6e0927842"]),
        ("Swiss Alps (Interlaken)", "Switzerland", "Europe",
         "Nestled between Lakes Thun and Brienz, Interlaken is the adventure capital of Europe. Paraglide over turquoise lakes, hike to Jungfraujoch (Top of Europe), and be dwarfed by the Eiger's north face.",
         46.6863, 7.8632, "alpine", "Jun-Sep,Dec-Mar", 9.5, 25000,
         "paragliding,skiing,Jungfraujoch railway,hiking,lake cruises,canyoning",
         False, True, "Schengen visa required for most African nationalities.", "Europe/Zurich", "CHF", "German,French,English",
         30000.0, "ZRH", "112", None, ["1506905925346-21bda4d32df4", "1473448912268-2022ce9509d8", "1489392191049-fc10c97e64b6"]),
        ("Rome", "Italy", "Europe",
         "The Eternal City — 2,700 years of Western civilization layered in one living museum. The Colosseum, Vatican City, Trevi Fountain, and the world's best pasta, gelato, and espresso.",
         41.9028, 12.4964, "mediterranean", "Apr-Jun,Sep-Oct", 8.0, 16000,
         "Colosseum,Vatican,Trevi Fountain,pasta-making class,Trastevere,gelato tour",
         True, True, "Schengen visa required for most African nationalities.", "Europe/Rome", "EUR", "Italian,English",
         15000.0, "FCO", "112", None, ["1552832230-c0197dd311b5", "1515542622106-78bda8ba0e5b", "1529260830199-a09e7e3979b5"]),

        # ===== AMERICAS (6) =====
        ("New York City", "USA", "North America",
         "The city that never sleeps — Broadway's bright lights, Central Park's green oasis, the Statue of Liberty, world-class museums, and 800 languages spoken in the most diverse city on Earth.",
         40.7128, -74.0060, "temperate", "Apr-Jun,Sep-Nov", 8.0, 20000,
         "Statue of Liberty,Broadway,Central Park,Times Square,MoMA,food tours",
         True, True, "ESTA or B1/B2 visa required. Apply well in advance.", "America/New_York", "USD", "English,Spanish",
         25000.0, "JFK", "911", None, ["1534430480872-3498386e7856", "1485871981521-5b1fd3805eee", "1496442226666-8d4d0e62e6e9"]),
        ("Rio de Janeiro", "Brazil", "South America",
         "Christ the Redeemer spreads his arms over a city of samba, sugarloaf peaks, golden beaches, and favela rhythms. Copacabana, Ipanema, and carnival energy that pulses year-round.",
         -22.9068, -43.1729, "tropical", "May-Oct", 7.0, 12000,
         "Christ the Redeemer,Sugarloaf Mountain,Copacabana Beach,samba night,favela tour",
         True, True, "E-visa required for most African nationalities.", "America/Sao_Paulo", "BRL", "Portuguese,English",
         10000.0, "GIG", "190", "Be vigilant with belongings in tourist areas.", ["1483729558449-99ef09a8c325", "1516306580123-e6e52b1b7b5f", "1544735716752-b722c3aee40d"]),
        ("Machu Picchu", "Peru", "South America",
         "The Lost City of the Incas, perched at 2,430m in the Andes. Stone temples emerge from swirling mist above the Urubamba River valley. One of the New Seven Wonders of the World.",
         -13.1631, -72.5450, "subtropical", "Apr-Oct", 7.5, 15000,
         "Inca Trail trek,citadel tour,Huayna Picchu climb,Sacred Valley,Cusco exploration",
         False, True, "Most nationalities visa-free (90 days).", "America/Lima", "PEN", "Spanish,Quechua,English",
         12000.0, "CUZ", "105", "Altitude sickness is common in Cusco (3,400m). Acclimatize 2-3 days.", ["1526392060224-f8acf27a8689", "1551882547-a4fbf41fa08f", "1555400038-ef46cf23e1c"]),
        ("Cancun", "Mexico", "North America",
         "Caribbean turquoise waters, Mayan ruins, and cenote swimming holes. The Riviera Maya combines all-inclusive beach resorts with the ancient wonder of Chichen Itza and the eco-parks of Xcaret.",
         21.1619, -86.8515, "tropical", "Dec-Apr", 8.0, 10000,
         "beach resorts,Chichen Itza,cenote swimming,Xcaret eco-park,snorkeling,Mayan ruins",
         True, False, "Most nationalities visa-free or e-visa.", "America/Cancun", "MXN", "Spanish,English",
         9000.0, "CUN", "911", None, ["1507525428034-b723cf961d3e", "1544735716752-b722c3aee40d", "1516939884455-1445c8652f83"]),

        # ===== OCEANIA (3) =====
        ("Sydney", "Australia", "Oceania",
         "The Harbour City — the iconic Opera House and Harbour Bridge frame a sparkling waterfront. World-class beaches from Bondi to Manly, vibrant dining in Surry Hills, and the Blue Mountains an hour away.",
         -33.8688, 151.2093, "temperate", "Sep-Nov,Mar-May", 9.0, 18000,
         "Opera House,Harbour Bridge climb,Bondi Beach,Blue Mountains,ferry to Manly,surf lessons",
         True, True, "ETA or visa required. Apply online at immi.homeaffairs.gov.au.", "Australia/Sydney", "AUD", "English",
         20000.0, "SYD", "000", None, ["1506973035872-a4ec16b8e8d9", "1524820197278-540916411e85", "1528072164453-f67e7038470a"]),
        ("Queenstown", "New Zealand", "Oceania",
         "The adventure capital of the world, set on the shores of crystal-clear Lake Wakatipu with the Remarkables mountain range as a backdrop. Bungee jumping was born here.",
         -45.0312, 168.6626, "temperate", "Dec-Feb,Jun-Sep", 9.5, 20000,
         "bungee jumping,skiing,jet boating,Milford Sound cruise,wine tasting,skydiving",
         False, True, "NZeTA required for visa-waiver nationalities. Others need a visitor visa.", "Pacific/Auckland", "NZD", "English,Maori",
         22000.0, "ZQN", "111", None, ["1506905925346-21bda4d32df4", "1473448912268-2022ce9509d8", "1489392191049-fc10c97e64b6"]),
        ("Fiji Islands", "Fiji", "Oceania",
         "333 islands of paradise — coral reefs, palm-fringed beaches, and the warmest people on Earth. Traditional kava ceremonies, world-class diving, and the 'Bula!' spirit that welcomes every visitor.",
         -17.7134, 178.0650, "tropical", "May-Oct", 8.5, 15000,
         "island hopping,diving,snorkeling,kava ceremony,village visits,surfing",
         False, False, "Visa-free for most nationalities (4 months).", "Pacific/Fiji", "FJD", "English,Fijian,Hindi",
         14000.0, "NAN", "911", None, ["1544735716752-b722c3aee40d", "1507525428034-b723cf961d3e", "1516939884455-1445c8652f83"]),
    ]

    dests = []
    for (name, country, continent, desc_text, lat, lng, climate, season, safety, price_from,
         activities, featured, visa_req, visa_info, tz_name, local_curr, language,
         avg_cost, airport, emergency, health_adv, unsplash_ids) in destinations_data:
        slug = _slugify(name)
        d = Destination(
            name=name, slug=slug, country=country, continent=continent,
            description=desc_text, short_description=desc_text[:200],
            latitude=lat, longitude=lng, climate=climate, best_season=season,
            safety_score=safety, price_from=float(price_from),
            activities=activities, is_featured=featured, is_active=True,
            visa_required=visa_req, visa_info=visa_info,
            timezone_name=tz_name, local_currency=local_curr, language=language,
            avg_daily_cost=avg_cost, airport_code=airport,
            local_emergency_number=emergency, health_advisory=health_adv,
            popularity_score=random.randint(50, 100),
            rating=round(random.uniform(4.0, 4.9), 1),
            review_count=random.randint(10, 150),
        )
        session.add(d)
        await session.flush()
        dests.append(d)

        # Add images using picsum.photos (reliable, always-available placeholder images)
        # Each destination gets a unique seed based on its index for consistent images
        dest_index = destinations_data.index(
            (name, country, continent, desc_text, lat, lng, climate, season, safety, price_from,
             activities, featured, visa_req, visa_info, tz_name, local_curr, language,
             avg_cost, airport, emergency, health_adv, unsplash_ids)
        )
        for i in range(min(3, len(unsplash_ids))):
            picsum_id = (dest_index * 3 + i) % 1000 + 10  # IDs 10-1009
            img = DestinationImage(
                destination_id=d.id,
                url=f"https://picsum.photos/id/{picsum_id}/800/600",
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
        "mary@example.com": 256000,
        "david@example.com": 200000,
        "sarah.customer@example.com": 175000,
        "james@example.com": 125000,
        "lucy@example.com": 15000,
        "tom@example.com": 67000,
        "grace@example.com": 98000,
        "daniel@example.com": 22000,
        "faith@example.com": 73000,
        "amina@example.com": 340000,
        "kevin@example.com": 92000,
        "esther@example.com": 55000,
        "brian@example.com": 18000,
    }

    wallets = {}
    for email, balance in wallet_balances.items():
        u = users[email]
        w = Wallet(user_id=u.id, balance=float(balance), currency="KES", total_deposited=float(balance * 1.3), total_spent=float(balance * 0.3))
        session.add(w)
        await session.flush()
        wallets[email] = w

        # Wallet transactions — more variety
        txn_count = random.randint(5, 20) if balance > 0 else 0
        running_balance = 0.0
        for i in range(txn_count):
            txn_type_choice = random.choice(["top_up", "top_up", "top_up", "payment", "payment", "cashback", "transfer_in", "transfer_out"])
            if txn_type_choice == "top_up":
                wt_type = WalletTransactionType.TOP_UP
                amount = float(random.choice([1000, 2000, 5000, 10000, 25000, 50000]))
                desc_text = random.choice(["M-Pesa top-up", "M-Pesa top-up via STK push", "Visa card deposit", "Bank transfer deposit"])
            elif txn_type_choice == "payment":
                wt_type = WalletTransactionType.PAYMENT
                amount = float(-random.choice([1000, 3000, 5000, 8000, 15000, 25000]))
                desc_text = random.choice(["Booking payment — Maasai Mara Safari", "Booking payment — Diani Beach Resort", "Guide booking — Joseph Lekishon", "Booking payment — Zanzibar package"])
            elif txn_type_choice == "cashback":
                wt_type = WalletTransactionType.CASHBACK
                amount = float(random.randint(100, 2000))
                desc_text = random.choice(["Cashback reward (3%)", "Booking cashback (5% Gold tier)", "Promotional cashback", "Referral bonus"])
            elif txn_type_choice == "transfer_in":
                wt_type = WalletTransactionType.TRANSFER_IN
                amount = float(random.choice([2000, 5000, 10000]))
                desc_text = "Transfer received from TravelSaver user"
            else:
                wt_type = WalletTransactionType.TRANSFER_OUT
                amount = float(-random.choice([1000, 2500, 5000]))
                desc_text = "Transfer sent to TravelSaver user"
            running_balance += amount
            wt = WalletTransaction(
                wallet_id=w.id, type=wt_type,
                amount=amount, balance_after=max(0, running_balance),
                description=desc_text,
                reference=ref_mpesa() if "M-Pesa" in desc_text else ref_payment(),
                created_at=now - timedelta(days=random.randint(1, 90)),
            )
            session.add(wt)

    await session.flush()

    # ========== SAVINGS GOALS (25) ==========
    goals_data = [
        ("james@example.com", "Maasai Mara Safari Dream", 60000, 42500, 0),
        ("jane@example.com", "Zanzibar Honeymoon", 150000, 87000, 9),
        ("peter@example.com", "Kilimanjaro Summit 2026", 200000, 123000, 10),
        ("sarah.customer@example.com", "Cape Town Family Trip", 300000, 175000, 14),
        ("mary@example.com", "Gorilla Trekking Rwanda", 180000, 45000, 13),
        ("lucy@example.com", "Diani Beach Weekend", 25000, 25000, 1),  # completed
        ("tom@example.com", "Serengeti Migration", 120000, 78000, 8),
        ("grace@example.com", "Marrakech Adventure", 80000, 52000, 16),
        ("daniel@example.com", "Mount Kenya Climb", 50000, 18000, 2),
        ("faith@example.com", "Seychelles Getaway", 200000, 156000, 19),
        ("john@example.com", "Lamu Cultural Tour", 35000, 12000, 3),
        ("mary@example.com", "Mauritius Beach Holiday", 150000, 89000, 17),
        ("david@example.com", "Bali Dream Vacation", 250000, 198000, 20),
        ("faith@example.com", "Amboseli Photography Trip", 70000, 43000, 4),
        ("james@example.com", "Ngorongoro Crater Visit", 80000, 35000, 11),
        ("jane@example.com", "Paris Romantic Escape", 200000, 120000, 27),
        ("peter@example.com", "Tokyo Adventure", 300000, 95000, 21),
        ("sarah.customer@example.com", "Dubai Shopping Trip", 150000, 88000, 25),
        ("mary@example.com", "Cairo Pyramids Tour", 75000, 28000, 18),
        ("tom@example.com", "Bwindi Gorilla Trek", 160000, 92000, 12),
        ("grace@example.com", "Lake Nakuru Safari", 30000, 22000, 5),
        ("amina@example.com", "Maldives Honeymoon", 400000, 320000, 23),
        ("kevin@example.com", "New York City Trip", 350000, 180000, 31),
        ("esther@example.com", "Santorini Summer", 250000, 110000, 28),
        ("brian@example.com", "Sydney Adventure", 200000, 45000, 36),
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
            auto_save_enabled=random.choice([True, False]),
            auto_save_amount=float(random.choice([2000, 5000, 10000])) if random.random() > 0.5 else None,
            auto_save_frequency=random.choice(["weekly", "monthly", None]),
        )
        session.add(g)
        await session.flush()

        # Deposit transactions
        for j in range(random.randint(3, 10)):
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
    guides_data = [
        ("Joseph", "Lekishon", "joseph.lekishon@guides.co.ke", "+254711000001", '["safari","wildlife","cultural"]', "Maa,Swahili,English", "Kenya", "Narok", 12, 1200, 8000, 4.9, 0),
        ("Amina", "Hassan", "amina.hassan@guides.co.ke", "+254711000002", '["cultural","beach","history"]', "Swahili,Arabic,English", "Kenya", "Lamu", 8, 900, 6000, 4.8, 3),
        ("Patrick", "Muturi", "patrick.muturi@guides.co.ke", "+254711000003", '["trekking","climbing","camping"]', "Swahili,English", "Kenya", "Nyeri", 15, 1500, 10000, 4.9, 2),
        ("Fatma", "Bakari", "fatma.bakari@guides.co.ke", "+254711000004", '["diving","snorkeling","marine"]', "Swahili,English", "Kenya", "Mombasa", 6, 800, 5000, 4.7, 1),
        ("Emmanuel", "Nkuranga", "emmanuel.nkuranga@guides.rw", "+250788000001", '["gorilla trekking","wildlife"]', "Kinyarwanda,French,English", "Rwanda", "Musanze", 10, 1800, 12000, 4.9, 13),
        ("Blessing", "Moyo", "blessing.moyo@guides.zw", "+263771000001", '["adventure","cultural"]', "Shona,English", "Zimbabwe", "Victoria Falls", 8, 1000, 7000, 4.6, 14),
        ("Thabo", "Molefe", "thabo.molefe@guides.za", "+27821000001", '["city tours","wine","adventure"]', "Afrikaans,English,Zulu", "South Africa", "Cape Town", 9, 1200, 8000, 4.8, 14),
        ("Wanjiru", "Kariuki", "wanjiru.kariuki@guides.co.ke", "+254711000005", '["city tours","food","cultural"]', "Swahili,English", "Kenya", "Nairobi", 5, 600, 4000, 4.5, 0),
        ("Omar", "Farah", "omar.farah@guides.co.tz", "+255711000001", '["cultural","spice tours","history"]', "Swahili,Arabic,English", "Tanzania", "Zanzibar", 11, 1000, 7000, 4.8, 9),
        ("Isack", "Mollel", "isack.mollel@guides.co.tz", "+255711000002", '["mountaineering","trekking"]', "Swahili,English", "Tanzania", "Moshi", 14, 2200, 15000, 4.9, 10),
        ("Grace", "Namuli", "grace.namuli@guides.ug", "+256771000001", '["gorilla trekking","bird watching"]', "Rukiga,English", "Uganda", "Bwindi", 7, 1500, 10000, 4.7, 12),
        ("Youssef", "El Amrani", "youssef.elamrani@guides.ma", "+212611000001", '["cultural","desert","adventure"]', "Arabic,French,English", "Morocco", "Marrakech", 10, 900, 6000, 4.6, 16),
        ("Sipho", "Dlamini", "sipho.dlamini@guides.za", "+27821000002", '["safari","bush walks","tracking"]', "Zulu,English,Afrikaans", "South Africa", "Hoedspruit", 12, 1300, 9000, 4.8, 15),
        ("Abebe", "Tadesse", "abebe.tadesse@guides.et", "+251911000001", '["cultural","history","trekking"]', "Amharic,English", "Ethiopia", "Lalibela", 8, 700, 5000, 4.7, 18),
        ("Nalini", "Pillay", "nalini.pillay@guides.mu", "+230571000001", '["island tours","water sports","cultural"]', "French,English,Creole", "Mauritius", "Port Louis", 6, 1000, 7000, 4.6, 17),
        # ── Hotel & Accommodation Partners ──
        ("Sarova", "Hotels", "partnerships@sarova.co.ke", "+254711200001", '["hotel","accommodation","hospitality","luxury lodging"]', "English,Swahili", "Kenya", "Nairobi", 30, 5000, 35000, 4.8, 0),
        ("Serena", "Hotels", "partners@serena.co.ke", "+254711200002", '["hotel","accommodation","lodge","resort","hospitality"]', "English,Swahili,French", "Kenya", "Nairobi", 40, 6000, 45000, 4.9, 0),
        ("Hemingways", "Resorts", "info@hemingways.co.ke", "+254711200003", '["hotel","accommodation","lodge","resort"]', "English,Swahili", "Kenya", "Watamu", 25, 4500, 30000, 4.7, 1),
        ("Sopa", "Lodges", "reservations@sopalodges.com", "+254711200004", '["hotel","accommodation","lodge","safari lodge"]', "English,Swahili", "Kenya", "Naivasha", 28, 4000, 28000, 4.6, 0),
        ("Zawadi", "Camp", "info@zawadi.co.tz", "+255711200001", '["hotel","accommodation","luxury lodge","camp"]', "English,Swahili", "Tanzania", "Serengeti", 15, 8000, 55000, 4.9, 9),
        # ── Transport Partners ──
        ("Kenya", "Airways", "cargo@kenya-airways.com", "+254711300001", '["transport","airport transfers","flights","shuttle"]', "English,Swahili", "Kenya", "Nairobi", 50, 10000, 70000, 4.5, 0),
        ("Nairobi", "Shuttle", "bookings@nairobishuttle.co.ke", "+254711300002", '["transport","airport transfers","car rental","shuttle","driver"]', "English,Swahili", "Kenya", "Nairobi", 10, 1500, 12000, 4.7, 0),
        ("Mombasa", "Transfers", "info@mombasatransfers.co.ke", "+254711300003", '["transport","airport transfers","shuttle","transfers","driver"]', "English,Swahili", "Kenya", "Mombasa", 12, 1200, 9000, 4.6, 1),
        ("Avis", "East Africa", "reservations@avis.co.ke", "+254711300004", '["transport","car rental","driver","transfers"]', "English,Swahili", "Kenya", "Nairobi", 20, 2000, 15000, 4.4, 0),
        ("Kilimanjaro", "Transfers", "info@kilitransfers.co.tz", "+255711300001", '["transport","airport transfers","shuttle","transfers"]', "English,Swahili", "Tanzania", "Arusha", 15, 1800, 13000, 4.7, 10),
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
            bio=f"{first} {last} is a trusted travel partner specializing in African travel services. With {exp} years of experience, they offer premium, reliable, and unforgettable experiences.",
            status=GuideStatus.AVAILABLE,
            is_featured=rating >= 4.8,
            is_verified=True,
            total_tours=random.randint(50, 500),
            review_count=random.randint(20, 150),
        )
        session.add(g)
        guide_objs.append(g)

    await session.flush()

    # ========== BOOKINGS (45) ==========
    hotel_names_by_dest = {
        "Kenya": ["Sarova Mara Game Camp", "Serena Beach Resort", "Fairmont Mount Kenya Safari Club", "Hemingways Nairobi", "Diani Reef Beach Resort", "Saruni Mara Lodge", "Giraffe Manor", "Angama Mara"],
        "Tanzania": ["The Sands at Nomad", "Serena Mountain Lodge", "Four Seasons Serengeti", "Zanzibar Serena Inn", "Ngorongoro Crater Lodge"],
        "South Africa": ["Mount Nelson Hotel", "Singita Lebombo", "The Oyster Box", "Twelve Apostles Hotel"],
        "France": ["Hotel Le Meurice", "Shangri-La Paris", "Hotel Plaza Athenee"],
        "Japan": ["Park Hyatt Tokyo", "Aman Tokyo", "The Ritz-Carlton Kyoto"],
        "Indonesia": ["COMO Shambhala", "Four Seasons Bali at Sayan", "Alila Villas Uluwatu"],
        "default": ["Grand Hotel", "Royal Resort", "Paradise Lodge", "Oceanview Hotel", "Mountain Retreat"],
    }
    airlines = ["Kenya Airways", "Ethiopian Airlines", "RwandAir", "South African Airways", "Air Tanzania", "Emirates", "Qatar Airways", "Turkish Airlines", "British Airways"]
    statuses = [BookingStatus.CONFIRMED, BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.COMPLETED, BookingStatus.PENDING, BookingStatus.CANCELLED, BookingStatus.IN_PROGRESS]

    user_emails = [e for e, _, _, _, r in users_data if r == UserRole.USER]
    booking_objs = []
    for i in range(45):
        # Ensure demo user gets the first 5 bookings
        if i < 5:
            email = "james@example.com"
        elif i < 8:
            email = "amina@example.com"  # Platinum user
        elif i < 11:
            email = "mary@example.com"  # Platinum user
        else:
            email = random.choice(user_emails)
        u = users[email]
        dest = random.choice(dests)
        bk_status = random.choice(statuses)

        start = now + timedelta(days=random.randint(-30, 90))
        end = start + timedelta(days=random.randint(2, 14))
        total = float(random.randint(15000, 500000))
        nights = (end - start).days

        # Determine cashback based on tier
        tier = CUSTOMER_TIERS.get(email, "bronze")
        cashback_rate = {"bronze": 0.02, "silver": 0.03, "gold": 0.05, "platinum": 0.07}.get(tier, 0.02)
        cashback_earned = round(total * cashback_rate, 2) if bk_status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else 0.0
        points_earned = int(total / 100) if bk_status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else 0

        b = Booking(
            user_id=u.id, destination_id=dest.id,
            booking_reference=ref_booking(),
            booking_type=random.choice([BookingType.TRIP, BookingType.HOTEL, BookingType.PACKAGE, BookingType.FLIGHT]),
            status=bk_status,
            start_date=start, end_date=end,
            travelers_count=random.randint(1, 4),
            total_amount=total, currency="KES",
            paid_amount=total if bk_status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else (total * 0.3 if bk_status == BookingStatus.PENDING else 0.0),
            payment_method=random.choice(["mpesa", "visa", "mastercard", "paypal", "wallet"]),
            special_requests=random.choice([None, "Vegetarian meals", "Window seat", "Early check-in", "Airport transfer", "Honeymoon setup", "Baby cot needed", "Wheelchair access"]),
            cashback_earned=cashback_earned,
            points_earned=points_earned,
            cancellation_reason="Plans changed" if bk_status == BookingStatus.CANCELLED else None,
            cancelled_at=now - timedelta(days=random.randint(1, 10)) if bk_status == BookingStatus.CANCELLED else None,
            confirmed_at=now - timedelta(days=random.randint(1, 30)) if bk_status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else None,
            completed_at=now - timedelta(days=random.randint(1, 15)) if bk_status == BookingStatus.COMPLETED else None,
            created_at=now - timedelta(days=random.randint(1, 90)),
        )
        session.add(b)
        await session.flush()
        booking_objs.append(b)

        # Hotel booking
        country_hotels = hotel_names_by_dest.get(dest.country, hotel_names_by_dest["default"])
        ppn = float(random.randint(5000, 50000))
        hb = HotelBooking(
            booking_id=b.id,
            hotel_name=random.choice(country_hotels),
            room_type=random.choice(["Standard", "Deluxe", "Suite", "Family Room", "Safari Tent", "Overwater Villa", "Ocean View"]),
            check_in_date=start, check_out_date=end,
            nights=max(1, nights),
            price_per_night=ppn,
            includes_breakfast=random.choice([True, True, False]),
            includes_airport_transfer=random.choice([True, False]),
        )
        session.add(hb)

        # Flight booking for 65% of bookings
        if random.random() > 0.35:
            dep_airports = ["NBO", "MBA", "KIS"]
            arr_airports = ["DAR", "ZNZ", "JRO", "CPT", "KGL", "EBB", "DXB", "CDG", "DPS", "NRT"]
            fb = FlightBooking(
                booking_id=b.id,
                airline=random.choice(airlines),
                flight_number=f"{random.choice(['KQ', 'ET', 'WB', 'SA', 'EK', 'QR', 'TK'])}{random.randint(100, 999)}",
                departure_airport=random.choice(dep_airports),
                arrival_airport=random.choice(arr_airports),
                departure_time=start,
                arrival_time=start + timedelta(hours=random.randint(2, 12)),
                cabin_class=random.choice(["economy", "economy", "business", "first"]),
                price=float(random.randint(8000, 120000)),
                is_round_trip=random.choice([True, True, False]),
            )
            session.add(fb)

        # Travel insurance for 55%
        if random.random() > 0.45:
            coverage_type = random.choice(["basic", "standard", "premium"])
            premium_amt = float(random.randint(2000, 15000))
            ti = TravelInsurance(
                booking_id=b.id,
                plan_name=f"TravelSaver {coverage_type.title()} Cover",
                coverage_type=coverage_type,
                coverage_amount=float(random.randint(100000, 1000000)),
                premium_amount=premium_amt,
                policy_number=f"TSI-{uuid.uuid4().hex[:8].upper()}",
                includes_medical=True,
                includes_cancellation=coverage_type in ("standard", "premium"),
                includes_baggage=coverage_type == "premium",
                includes_flight_delay=coverage_type == "premium",
            )
            session.add(ti)

    await session.flush()

    # ========== SUPPORT TICKETS (20) ==========
    ticket_subjects = [
        ("M-Pesa top-up not reflected in wallet", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("Can I change my Mara safari dates?", TicketPriority.MEDIUM, TicketCategory.BOOKING, TicketStatus.OPEN),
        ("Refund for cancelled Zanzibar trip — 5 days and counting", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("How to book a guide for Kilimanjaro?", TicketPriority.LOW, TicketCategory.GUIDE, TicketStatus.RESOLVED),
        ("Savings goal withdrawal not working — error 500", TicketPriority.HIGH, TicketCategory.TECHNICAL, TicketStatus.IN_PROGRESS),
        ("Request for group booking discount (12 people)", TicketPriority.MEDIUM, TicketCategory.BOOKING, TicketStatus.OPEN),
        ("Unable to login — forgot password reset not sending email", TicketPriority.HIGH, TicketCategory.TECHNICAL, TicketStatus.RESOLVED),
        ("Visa card payment declined but KES 45,000 deducted", TicketPriority.URGENT, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("Want to add travel insurance to existing booking", TicketPriority.LOW, TicketCategory.BOOKING, TicketStatus.OPEN),
        ("Guide cancelled last minute — need urgent replacement", TicketPriority.URGENT, TicketCategory.GUIDE, TicketStatus.IN_PROGRESS),
        ("How do reward points work? Can I convert to cash?", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("PayPal payment stuck in processing for 3 hours", TicketPriority.MEDIUM, TicketCategory.PAYMENT, TicketStatus.OPEN),
        ("Need invoice for business trip to Serengeti", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("Destination info incorrect for Lamu — wrong coordinates on map", TicketPriority.MEDIUM, TicketCategory.GENERAL, TicketStatus.OPEN),
        ("App crashing on savings page when I tap auto-save", TicketPriority.HIGH, TicketCategory.TECHNICAL, TicketStatus.IN_PROGRESS),
        ("Request visa assistance for Rwanda gorilla trek", TicketPriority.MEDIUM, TicketCategory.GENERAL, TicketStatus.OPEN),
        ("Overcharged KES 12,000 for Diani Beach booking", TicketPriority.HIGH, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
        ("Community post incorrectly flagged as spam", TicketPriority.LOW, TicketCategory.GENERAL, TicketStatus.RESOLVED),
        ("Can I split payment across M-Pesa and Visa?", TicketPriority.MEDIUM, TicketCategory.PAYMENT, TicketStatus.OPEN),
        ("Transferred KES 25,000 to wrong wallet — please reverse", TicketPriority.URGENT, TicketCategory.PAYMENT, TicketStatus.IN_PROGRESS),
    ]

    for idx, (subject, priority, category, tk_status) in enumerate(ticket_subjects):
        if idx < 3:
            email = "james@example.com"
        else:
            email = random.choice(user_emails)
        ticket_num = f"TK-2026-{1000 + idx}"
        t = Ticket(
            user_id=users[email].id,
            ticket_number=ticket_num,
            subject=subject,
            description=f"Detailed description of: {subject}. Please help resolve this issue as soon as possible. Thank you.",
            priority=priority,
            category=category,
            status=tk_status,
            assigned_to=users["support@travelsaver.com"].id if tk_status in (TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED) else None,
            resolved_at=now - timedelta(days=random.randint(1, 5)) if tk_status == TicketStatus.RESOLVED else None,
            satisfaction_rating=random.choice([4, 5, 5]) if tk_status == TicketStatus.RESOLVED else None,
            created_at=now - timedelta(days=random.randint(1, 30)),
        )
        session.add(t)
        await session.flush()

        # Initial user message
        msg1 = TicketMessage(
            ticket_id=t.id, sender_id=users[email].id,
            content=f"Hi, I need help with: {subject}. This is affecting my experience and I'd appreciate a quick resolution.",
            created_at=t.created_at,
        )
        session.add(msg1)

        # Agent response for non-open tickets
        if tk_status != TicketStatus.OPEN:
            msg2 = TicketMessage(
                ticket_id=t.id, sender_id=users["support@travelsaver.com"].id,
                content="Thank you for reaching out. We're looking into this and will get back to you shortly. I've escalated this to the relevant team.",
                created_at=t.created_at + timedelta(hours=random.randint(1, 12)),
            )
            session.add(msg2)

        # Additional back-and-forth for resolved tickets
        if tk_status == TicketStatus.RESOLVED:
            msg3 = TicketMessage(
                ticket_id=t.id, sender_id=users[email].id,
                content="Thanks for the update. Any progress on this?",
                created_at=t.created_at + timedelta(hours=random.randint(13, 36)),
            )
            session.add(msg3)
            msg4 = TicketMessage(
                ticket_id=t.id, sender_id=users["support@travelsaver.com"].id,
                content="Great news — this has been resolved! The issue has been fixed and you should see the changes reflected in your account. Please let us know if you need anything else.",
                created_at=t.created_at + timedelta(hours=random.randint(37, 48)),
            )
            session.add(msg4)

    await session.flush()

    # ========== LIVE CHAT SESSIONS (5) ==========
    support_agent_id = users["support@travelsaver.com"].id

    chat_conversations = [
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
        ("How do I top up my wallet via M-Pesa?", "Go to Wallet > Top Up > M-Pesa tab. Enter your Safaricom phone number and amount. You'll receive an STK push on your phone. Enter your M-Pesa PIN to confirm. Funds reflect instantly.", "payment"),
        ("What is the cancellation policy?", "You can cancel bookings up to 48 hours before the start date for a 90% refund. Cancellations within 48 hours receive a 50% refund. No refunds for no-shows. Special packages may have different terms.", "booking"),
        ("How does the savings goal feature work?", "Create a savings goal, set your target amount and deadline, then deposit from your wallet. Track your progress and get milestone notifications at 25%, 50%, 75%, and 100%. You can also enable auto-save for weekly/monthly deposits.", "savings"),
        ("Do I need a visa for Tanzania/Rwanda/Uganda?", "East African Community citizens can travel freely. Other nationalities: Tanzania offers visa on arrival ($50), Rwanda has visa-free for all Africans, Uganda requires an e-visa. Check specific requirements before travel.", "travel"),
        ("What's included in a safari package?", "Safari packages typically include accommodation, game drives, park fees, meals, and transport from Nairobi. Optional extras: hot air balloon, cultural visits, photography guides. International flights are usually separate.", "booking"),
        ("How do I book a tourism guide?", "Browse guides on the Guides page, filter by destination and language. Click 'Book Guide' on their profile. The guide fee is deducted from your wallet. You can also book guides as part of a trip package.", "guide"),
        ("Is my money safe in TravelSaver wallet?", "Yes! All funds are held in regulated trust accounts. Your wallet is protected with PIN/biometric authentication. We're licensed by the Central Bank of Kenya. Two-factor authentication is available for extra security.", "payment"),
        ("What payment methods are accepted?", "We accept M-Pesa (Safaricom), Visa, Mastercard, PayPal, and bank transfers. M-Pesa is the fastest — funds reflect instantly. International cards are processed via Stripe.", "payment"),
        ("How do reward points work?", "Earn 1 point per KES 100 spent on bookings. Points unlock tier benefits: Bronze (0-999), Silver (1000-4999), Gold (5000-14999), Platinum (15000-49999), Diamond (50000+). Points can be redeemed for experiences and upgrades.", "rewards"),
        ("Can I transfer my wallet balance to another user?", "Yes! Go to Wallet > Transfer. Enter the recipient's email and amount. Transfers between TravelSaver wallets are instant and free. Daily transfer limit is KES 500,000.", "payment"),
        ("How does the AI trip planner work?", "Enter your budget, preferred dates, interests, and number of travelers. Our AI analyzes hundreds of options and recommends the best destinations, accommodations, and itineraries tailored to your preferences.", "general"),
        ("What is Group Savings (Chama)?", "Group Savings lets you pool money with friends or family for a shared trip. Create a group, invite members with a code, and everyone deposits toward the target. The group admin books the trip when the goal is reached. No fees for group management.", "savings"),
        ("How do I get a refund?", "For booking cancellations, refunds are processed to your original payment method. M-Pesa refunds are instant, card refunds take 5-10 days, PayPal refunds take 3-5 days. You can track refund status in your booking details.", "payment"),
        ("Can I book for someone else?", "Yes! During booking, you can enter the traveler's details. The booking will be linked to your account but the traveler information will reflect the actual guest. Gift bookings are also available.", "booking"),
        ("What should I do if my payment fails?", "Check your payment method balance, ensure correct details, and try again. If funds were deducted but booking not confirmed, create a support ticket and we'll resolve it within 24 hours. Include the transaction reference from your bank/M-Pesa.", "payment"),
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
        ("james@example.com", "Just completed the Great Migration safari — absolutely magical!", "The wildebeest crossing the Mara River is something you have to see in person. Joseph Lekishon was our guide and he knew exactly where to position us for the best viewing spots. The early morning game drives were incredible — we saw a cheetah hunt! 10/10 would recommend TravelSaver's Mara package.", 45, 0),
        ("jane@example.com", "Budget tips for backpacking through East Africa", "After 3 months traveling through Kenya, Tanzania, and Uganda, here are my top budget tips:\n1. Use M-Pesa everywhere — no need to carry cash\n2. Take matatus instead of taxis for local transport\n3. Eat at local joints — amazing food at 1/5 the restaurant price\n4. Book guides through TravelSaver for best rates\n5. Travel during shoulder season (April-May)\n6. Use the savings goal feature to plan ahead!", 38, 1),
        ("mary@example.com", "Gorilla trekking in Bwindi — worth every shilling!", "Yes, the permit is expensive (KES 70,000), but spending an hour with a silverback gorilla family in the mist of Bwindi is a life-changing experience. The silverback was 3 meters from us! Emmanuel was an incredible guide — his knowledge of gorilla behavior made the whole experience even more special.", 52, 12),
        ("lucy@example.com", "Top 5 beaches in Kenya ranked", "1. Diani Beach - pristine white sand, best kitesurfing\n2. Watamu - incredible snorkeling with whale sharks\n3. Malindi - Italian vibes and great seafood\n4. Lamu - old town charm, no cars!\n5. Nyali - family friendly with beach resorts\n\nWhat's your favorite Kenyan beach?", 29, 1),
        ("peter@example.com", "Mount Kenya vs Kilimanjaro — which should you climb first?", "Having climbed both, here's my take: Start with Mount Kenya (Point Lenana at 4,985m) to acclimatize and build confidence, then tackle Kilimanjaro (5,895m). Kenya is technically harder with rock scrambling but Kili's altitude is the real challenge. Both are bucket-list worthy!", 41, 2),
        ("sarah.customer@example.com", "How I saved KES 300,000 in 8 months for Cape Town", "The TravelSaver savings goal feature was a game changer. I set up auto-save of KES 10,000 weekly via M-Pesa. The milestone notifications kept me motivated — hitting 50% felt amazing! Used the AI planner to optimize our itinerary and got 5% cashback as a Silver tier member.", 36, 14),
        ("tom@example.com", "Serengeti vs Maasai Mara — the definitive comparison", "Both are incredible but different:\n- Serengeti is vaster (14,750 km2 vs 1,510 km2)\n- Mara has more concentrated game viewing\n- Mara is easier to reach from Nairobi (flight or 5hr drive)\n- Serengeti has better year-round game viewing\n- Mara is best Jul-Oct for the crossing\nWhy not do both? TravelSaver has combo packages!", 33, 8),
        ("grace@example.com", "Solo female traveler in Morocco — my experience", "Marrakech can be overwhelming but it's magical. Tips for women traveling solo:\n- Dress modestly (loose clothes covering shoulders and knees)\n- Use registered guides from TravelSaver\n- Stay in riads in the medina for authentic experience\n- Don't miss the sunset from a rooftop cafe\n- The hammam experience is a must!", 44, 16),
        ("daniel@example.com", "First time safari — what to pack", "Essential safari packing list:\n- Binoculars (don't cheap out — 10x42 minimum)\n- Camera with 200mm+ zoom lens\n- Neutral-colored clothes (khaki, green, brown)\n- Sunscreen SPF 50 and lip balm\n- Strong insect repellent (DEET-based)\n- Wide-brimmed hat and buff\n- Comfortable walking shoes\n- Power bank (lodges may have limited power)\n- A good book for afternoon downtime", 27, 0),
        ("faith@example.com", "Zanzibar food guide — you need to try these dishes", "1. Zanzibar pizza (street food, not what you think! — a stuffed crepe)\n2. Octopus curry with coconut rice\n3. Urojo soup — the queen of Stone Town street food\n4. Fresh seafood at Forodhani Gardens night market\n5. Spice tea (chai ya tangawizi)\n6. Biryani Zanzibari-style\n\nYour taste buds will thank you! Book the spice tour — it's only KES 3,000.", 31, 9),
        ("john@example.com", "Lamu Island — Kenya's hidden gem", "No cars on the island, just donkeys and dhows. Lamu Old Town is a UNESCO site and feels like stepping back 200 years. The Swahili architecture is stunning — carved wooden doors, coral stone buildings. Take a dhow cruise at sunset, eat seafood at Whispers cafe, and just slow down.", 25, 3),
        ("mary@example.com", "Why you should use TravelSaver's group savings feature", "Our friend group of 6 used the Chama feature to save for a Diani Beach trip. We each deposited KES 5,000/week and hit our KES 150,000 target in 5 weeks. The invite code system made it easy for everyone to join. Admin controls let me track who contributed. So easy!", 40, 1),
        ("david@example.com", "Planning the ultimate Kilimanjaro climb", "Choosing the Machame route (7 days). Budget: KES 200,000 including everything. Training started 3 months ago — hiking Ngong Hills every weekend. Using Isack Mollel as guide — he has 14 years of Kili experience and a 98% summit success rate. Will update with photos from the top!", 35, 10),
        ("faith@example.com", "Lake Nakuru — more than just flamingos", "Went for the flamingos, stayed for the rhinos! Lake Nakuru National Park has both black and white rhinos — we spotted 4 in one drive. Also saw a leopard resting in a yellow fever tree. Only 2 hours from Nairobi — perfect for a weekend trip. Entry is KES 1,000 for residents.", 22, 5),
        ("amina@example.com", "My first international trip — Dubai blew my mind!", "Used TravelSaver to save for 6 months and finally visited Dubai! The Burj Khalifa views at sunset, the gold souk, desert safari with dune bashing — everything was incredible. Pro tip: book the TravelSaver Dubai package, it includes airport transfers and a city tour. Saved me KES 30,000!", 47, 25),
    ]

    for email, title, content, likes, dest_idx in posts_data:
        p = Post(
            user_id=users[email].id,
            title=title, content=content,
            destination_id=dests[dest_idx % len(dests)].id,
            likes_count=likes,
            comments_count=0,  # Will be updated below
            is_approved=True, is_featured=likes > 40,
            created_at=now - timedelta(days=random.randint(1, 60)),
        )
        session.add(p)
        await session.flush()

        # Add comments
        comment_texts = [
            "Great tips! Thanks for sharing your experience.",
            "This is so helpful! Bookmarking for my trip.",
            "Added to my bucket list! How much was the total cost?",
            "Can't wait to try this! Was the guide good?",
            "Amazing experience! I had something similar last year.",
            "How much did it cost in total? Planning a similar trip.",
            "I had a similar experience — absolutely loved it! The guide made all the difference.",
            "Thanks for the detailed breakdown! Very useful for planning.",
            "Just booked through TravelSaver after reading this!",
            "The photos must have been incredible. Please share!",
        ]
        commenters = random.sample(user_emails, min(6, len(user_emails)))
        comment_count = random.randint(2, 6)
        for j, commenter_email in enumerate(commenters[:comment_count]):
            c = Comment(
                post_id=p.id, user_id=users[commenter_email].id,
                content=random.choice(comment_texts),
                likes_count=random.randint(0, 15),
                is_approved=True,
                created_at=p.created_at + timedelta(hours=random.randint(1, 72)),
            )
            session.add(c)
        p.comments_count = comment_count

    await session.flush()

    # ========== REWARDS TIERS & CATALOG ==========
    tiers_data = [
        ("Bronze", 1, 0, 2.0, 1.0, "Basic member benefits, access to all destinations", "#CD7F32"),
        ("Silver", 2, 50000, 3.0, 1.5, "Priority support, 3% cashback, early access to deals", "#C0C0C0"),
        ("Gold", 3, 150000, 5.0, 2.0, "Free travel insurance, airport lounge access, 5% cashback, dedicated support agent", "#FFD700"),
        ("Platinum", 4, 500000, 7.0, 3.0, "Free guide per trip, concierge service, 7% cashback, room upgrades, priority booking", "#E5E4E2"),
        ("Diamond", 5, 1000000, 10.0, 5.0, "All benefits, exclusive destinations, 10% cashback, private transfers, personal travel advisor", "#B9F2FF"),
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
        ("Free Diani Beach Day Trip", 2000, "A full day at Diani Beach including transport from Mombasa and beach access", "experience", 5000.0, "bronze"),
        ("Safari Photography Workshop", 3500, "Half-day photography workshop in Nairobi National Park with a pro photographer", "experience", 8000.0, "bronze"),
        ("Airport Transfer Nairobi", 1500, "Round-trip airport transfer in Nairobi (JKIA to city center)", "service", 3000.0, "bronze"),
        ("Hot Air Balloon Mara", 8000, "Hot air balloon ride over the Maasai Mara at sunrise with champagne breakfast", "experience", 25000.0, "silver"),
        ("Spa Day at Sarova", 4000, "Full day spa package at Sarova Stanley — massage, facial, and pool access", "experience", 12000.0, "silver"),
        ("Free Guide for a Day", 5000, "One day with a certified tourism guide at any destination", "service", 8000.0, "silver"),
        ("Zanzibar Weekend Upgrade", 10000, "Room upgrade to ocean-view suite for Zanzibar bookings", "upgrade", 15000.0, "gold"),
        ("Business Class Upgrade", 7500, "Upgrade to business class on Kenya Airways domestic flights", "upgrade", 20000.0, "gold"),
        ("Cultural Cooking Class", 2500, "Traditional Kenyan cooking class in Nairobi — learn to make pilau, ugali, and nyama choma", "experience", 5000.0, "bronze"),
        ("Exclusive Treehouse Stay", 15000, "One night at an exclusive treehouse lodge in Laikipia — includes game drive", "experience", 35000.0, "platinum"),
    ]
    for name, points, desc_text, rtype, value, min_tier in rewards_data:
        r = Reward(
            name=name, points_cost=points, description=desc_text,
            reward_type=rtype, value=value, min_tier=min_tier,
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
        ("privacy", "Privacy Policy", True),
        ("cookies", "Cookie Policy", True),
    ]
    # Sections for each page (matching the actual website design)
    page_sections = {
        "home": [
            ("hero", "Hero Section", "hero", "Save Smart. Travel Far. — Start your journey towards your dream destinations with TravelSaver. Save consistently, earn rewards, and book unforgettable experiences across Africa and beyond.", 0),
            ("features", "Why TravelSaver", "features", "Smart Savings Goals — Set travel goals and save automatically. Earn up to 12% rewards.\nSeamless Bookings — Book flights, hotels, and experiences in one place. Best prices guaranteed.\nTravel Community — Connect with fellow travelers, share tips, and find travel buddies.\nAI Trip Planning — Let our AI plan your perfect itinerary based on your budget and preferences.", 1),
            ("destinations", "Featured Destinations", "gallery", "Explore our hand-picked destinations across Africa and the world. From the Maasai Mara to Zanzibar, Diani Beach to Cape Town — your next adventure awaits.", 2),
            ("how-it-works", "How It Works", "steps", "1. Set Your Goal — Choose a destination and set a savings target.\n2. Save Automatically — Auto-save weekly or monthly from M-Pesa or your bank.\n3. Book & Travel — Once you hit your goal, book everything in-app.\n4. Earn Rewards — Get cashback, points, and tier upgrades as you travel.", 3),
            ("testimonials", "What Our Travelers Say", "testimonials", "\"TravelSaver helped me save for my dream trip to Zanzibar. The auto-save feature is a game changer!\" — Sarah K., Nairobi\n\"I love the community features. Found my travel buddy through the app!\" — Marcus O., Mombasa\n\"Best travel savings platform in Kenya. The rewards are amazing.\" — Emma W., Kisumu", 4),
            ("cta", "Start Your Journey", "cta", "Join 50,000+ travelers who are saving smart and traveling far. Download the app or sign up today — your next adventure is just a goal away.", 5),
        ],
        "about": [
            ("intro", "About TravelSaver", "text", "TravelSaver is Africa's leading travel savings and booking platform. Founded in Kenya, we help travelers save consistently, discover amazing destinations, and book unforgettable experiences — all in one place.", 0),
            ("mission", "Our Mission", "text", "To make travel accessible to everyone in Africa by combining smart savings tools with seamless booking experiences. We believe every person deserves to explore the world.", 1),
            ("stats", "By the Numbers", "stats", "50,000+ Active Users\n5,000+ Trips Booked\n25+ Destinations\n4.8 Star Rating", 2),
        ],
        "how-it-works": [
            ("steps", "How TravelSaver Works", "steps", "Step 1: Create Your Account — Sign up in 2 minutes with your phone number or email.\nStep 2: Set a Savings Goal — Pick a destination and target amount. We'll help you plan.\nStep 3: Save Automatically — Link M-Pesa, bank, or card for automatic savings.\nStep 4: Book Everything — Flights, hotels, tours, insurance — all in one place.\nStep 5: Travel & Earn — Enjoy your trip and earn rewards for your next adventure.", 0),
        ],
        "contact": [
            ("info", "Contact Us", "text", "Have questions? We're here to help!\n\nEmail: support@travelsaver.com\nPhone: +254 700 123 456\nOffice: Westlands, Nairobi, Kenya\n\nBusiness Hours: Mon-Fri 8am-6pm EAT", 0),
        ],
        "terms": [
            ("terms", "Terms & Conditions", "hero", "TravelSaver Terms of Service", 0),
            ("agreement", "Agreement", "text", "By using TravelSaver, you agree to these terms. TravelSaver provides travel savings, booking, and community services.\n\nAll financial transactions are processed securely through licensed payment providers including M-Pesa, Stripe, and PayPal.\n\nUser accounts are subject to verification. Savings goals are non-binding — you can withdraw funds at any time.\n\nBooking cancellation policies vary by provider. Check individual booking terms before confirming.", 1),
        ],
        "privacy": [
            ("privacy", "Privacy Policy", "hero", "Your Privacy Matters to Us", 0),
            ("data", "Data We Collect", "text", "TravelSaver collects information you provide directly: name, email, phone number, and payment details for bookings.\n\nWe also collect usage data to improve our services: pages visited, features used, and device information.\n\nYour financial data is encrypted and processed through licensed payment providers. We never store full card numbers.\n\nYou can request a copy of your data or deletion of your account at any time by contacting support@travelsaver.com.", 1),
        ],
        "cookies": [
            ("cookies", "Cookie Policy", "hero", "How We Use Cookies", 0),
            ("types", "Cookie Types", "text", "Essential cookies: Required for login, payments, and basic functionality. Cannot be disabled.\n\nAnalytics cookies: Help us understand how you use TravelSaver so we can improve. Optional.\n\nPreference cookies: Remember your settings like language, currency, and theme. Optional.\n\nYou can manage cookies in your browser settings. Disabling essential cookies may prevent some features from working.", 1),
        ],
    }

    for slug, title, published in pages_data:
        page = Page(
            title=title, slug=slug, is_published=published,
            meta_title=f"{title} | TravelSaver",
            meta_description=f"TravelSaver - {title}",
        )
        session.add(page)
        await session.flush()

        for sections in page_sections.get(slug, [("main", f"{title} Content", "text", f"Content for {title} page.", 0)]):
            sec_id, sec_title, sec_type, sec_content, sec_order = sections
            section = Section(
                page_id=page.id, title=sec_title,
                section_type=sec_type, content=sec_content,
                sort_order=sec_order,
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
    pages_list = ["/", "/destinations", "/wallet", "/savings", "/bookings", "/guides", "/community", "/rewards"]
    for _ in range(200):
        email = random.choice(user_emails)
        evt = AnalyticsEvent(
            user_id=str(users[email].id),
            event_type=random.choice(event_types),
            page_url=random.choice(pages_list),
            device_type=random.choice(devices),
            browser=random.choice(browsers),
            country="Kenya",
            metadata_json=json.dumps({"source": random.choice(["web", "mobile_app", "pwa"])}),
            created_at=now - timedelta(days=random.randint(0, 90)),
        )
        session.add(evt)

    insights_data = [
        ("Diani Beach bookings up 45% this month", InsightType.TREND, 0.92, "booking"),
        ("Users who save 3+ months are 2.3x more likely to book", InsightType.FORECAST, 0.87, "savings"),
        ("M-Pesa is preferred payment (78% of top-ups)", InsightType.TREND, 0.95, "payment"),
        ("Average savings goal completion: 4.2 months", InsightType.TREND, 0.88, "savings"),
        ("Add more budget Nairobi day trips — high search volume, low supply", InsightType.RECOMMENDATION, 0.75, "destination"),
        ("Adventure Seekers segment (35%) prefer mountains and trekking", InsightType.SEGMENT, 0.82, "user"),
        ("Cancellation rate dropped to 8% from 15% after policy update", InsightType.TREND, 0.93, "booking"),
        ("Zanzibar trending for honeymoon travelers — 60% increase in searches", InsightType.TREND, 0.85, "destination"),
        ("Saturday is peak booking day (23% of weekly volume)", InsightType.TREND, 0.90, "booking"),
        ("Referral program could boost signups by 40% based on user surveys", InsightType.RECOMMENDATION, 0.78, "growth"),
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
        ("Your Mara safari booking is confirmed! Ref: TS-BOOK-A1B2C3", "booking", "/bookings"),
        ("KES 25,000 deposited to your wallet via M-Pesa", "payment", "/wallet"),
        ("You're 75% toward your Zanzibar savings goal!", "savings", "/savings"),
        ("New destination added: Bali, Indonesia — explore Asia!", "general", "/destinations"),
        ("Your support ticket has been resolved", "support", "/support"),
        ("Welcome to Gold tier! Enjoy 5% cashback on all bookings", "reward", "/rewards"),
        ("Diani Beach prices dropped 20% — book now!", "promotion", "/destinations/diani-beach"),
        ("Your guide booking with Joseph is confirmed for tomorrow", "booking", "/bookings"),
        ("Price alert: Zanzibar flights dropped below KES 15,000", "promotion", "/destinations/zanzibar"),
        ("New community post: Solo female traveler in Morocco", "general", "/community"),
    ]
    for email in user_emails:
        for title, ntype, action_url in random.sample(notif_data, min(6, len(notif_data))):
            n = Notification(
                user_id=users[email].id,
                title=title,
                message=f"Details: {title}",
                notification_type=ntype,
                is_read=random.choice([True, False, False]),  # More unread than read
                action_url=action_url,
                created_at=now - timedelta(days=random.randint(0, 14)),
            )
            session.add(n)

    await session.flush()

    # ========== REVIEWS (for popular destinations) ==========
    review_texts = [
        ("Absolutely incredible!", "The views were breathtaking and the experience exceeded all expectations. Our guide was phenomenal."),
        ("Worth every shilling", "Don't hesitate — book this trip. The accommodations were perfect and the activities were well-organized."),
        ("A must-visit destination", "We'll definitely come back. The local culture is fascinating and the people are so welcoming."),
        ("Good but could be better", "Overall a good experience. The accommodation was a bit dated but the wildlife viewing made up for it."),
        ("Life-changing trip!", "Africa never disappoints. This trip changed my perspective and gave me memories I'll cherish forever."),
        ("Perfect family vacation", "Traveled with 3 kids and everyone had an amazing time. The guides were patient and knowledgeable."),
        ("Best honeymoon ever", "The romance, the sunsets, the private dinners — everything was perfect. Thank you TravelSaver!"),
        ("Solo traveler approved", "Felt safe and welcomed throughout. The group activities were a great way to meet other travelers."),
    ]
    for dest in dests[:25]:  # Reviews for top 25 destinations
        for _ in range(random.randint(3, 8)):
            email = random.choice(user_emails)
            title, content = random.choice(review_texts)
            r = Review(
                destination_id=dest.id,
                user_id=users[email].id,
                rating=random.choice([4.0, 4.0, 4.5, 4.5, 5.0, 5.0, 5.0, 3.5]),
                title=title,
                content=content,
                is_approved=True,
                helpful_count=random.randint(0, 25),
                created_at=now - timedelta(days=random.randint(1, 90)),
            )
            session.add(r)

    await session.flush()

    # ========== EXCHANGE RATES ==========
    rates = [
        ("KES", "USD", 0.00654), ("KES", "EUR", 0.00603), ("KES", "GBP", 0.00517),
        ("KES", "ZAR", 0.119), ("KES", "TZS", 16.4), ("KES", "UGX", 24.1),
        ("KES", "RWF", 8.45), ("KES", "ETB", 0.372), ("KES", "AED", 0.024),
        ("KES", "JPY", 0.98), ("KES", "THB", 0.228), ("KES", "IDR", 102.5),
        ("KES", "AUD", 0.0099), ("KES", "NZD", 0.0107), ("KES", "BRL", 0.0327),
        ("KES", "CHF", 0.0057), ("KES", "INR", 0.543),
        ("USD", "KES", 153.0), ("EUR", "KES", 165.8), ("GBP", "KES", 193.4),
    ]
    for from_c, to_c, rate in rates:
        er = ExchangeRate(from_currency=from_c, to_currency=to_c, rate=rate)
        session.add(er)

    await session.flush()

    # ========== WEATHER DATA ==========
    conditions = ["sunny", "partly_cloudy", "cloudy", "rainy", "thunderstorm", "clear"]
    for dest in dests[:15]:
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
    advisory_data = [
        ("visa", "low", "Visa information for {country}", "Check visa requirements before traveling to {country}. Most East African countries offer visa on arrival or e-visa options."),
        ("health", "medium", "Health advisory for {country}", "Consult your doctor about recommended vaccinations. Malaria prophylaxis may be required for certain regions."),
        ("safety", "low", "General safety in {country}", "Exercise normal precautions. Keep valuables secure and use registered tour operators."),
    ]
    for dest in dests[:20]:
        adv_type, severity, title_tpl, desc_tpl = random.choice(advisory_data)
        adv = TravelAdvisory(
            destination_id=dest.id,
            advisory_type=adv_type,
            title=title_tpl.format(country=dest.country),
            description=desc_tpl.format(country=dest.country),
            severity=severity,
        )
        session.add(adv)

    await session.flush()

    # ========== GAMIFICATION ==========
    badge_types = ["first_deposit", "week_warrior", "month_master", "first_booking", "review_writer", "community_contributor", "savings_champion", "referral_star"]
    for email in user_emails[:12]:
        for badge in random.sample(badge_types, random.randint(2, 5)):
            ub = UserBadge(user_id=users[email].id, badge_type=badge)
            session.add(ub)

        ss = SavingsStreak(
            user_id=users[email].id,
            current_streak_weeks=random.randint(0, 20),
            longest_streak=random.randint(5, 30),
            xp_total=random.randint(100, 5000),
            level=random.choice(["Beginner Traveler", "Explorer", "Adventurer", "Globetrotter", "World Nomad"]),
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

    group4 = GroupSavingsGoal(
        name="Bali Adventure Fund", target=500000, current_amount=320000,
        created_by=users["amina@example.com"].id,
        destination_id=dests[20].id,
        invite_code="BALI2026",
    )
    session.add(group4)
    await session.flush()
    for email in ["amina@example.com", "kevin@example.com", "esther@example.com", "brian@example.com", "david@example.com", "john@example.com"]:
        gm = GroupMember(group_id=group4.id, user_id=users[email].id, role="admin" if email == "amina@example.com" else "member", contributed_amount=random.randint(30000, 70000))
        session.add(gm)

    await session.flush()

    # ========== BUDDY REQUESTS ==========
    buddy_data = [
        ("james@example.com", 0, 30000, 60000, "safari,photography"),
        ("jane@example.com", 9, 40000, 80000, "beach,snorkeling,culture"),
        ("mary@example.com", 12, 50000, 100000, "gorilla trekking,wildlife"),
        ("tom@example.com", 8, 20000, 50000, "safari,camping"),
        ("grace@example.com", 16, 25000, 60000, "culture,food,shopping"),
        ("faith@example.com", 19, 60000, 120000, "beach,luxury,spa"),
        ("david@example.com", 20, 70000, 150000, "surfing,temples,yoga"),
        ("daniel@example.com", 2, 15000, 35000, "trekking,camping,adventure"),
        ("sarah.customer@example.com", 14, 30000, 70000, "wine,city tours,photography"),
        ("john@example.com", 3, 20000, 45000, "cultural,history"),
        ("amina@example.com", 23, 100000, 200000, "luxury,beach,spa"),
        ("kevin@example.com", 31, 80000, 160000, "city,food,nightlife"),
    ]
    buddy_reqs = []
    for email, dest_idx, bmin, bmax, interests in buddy_data:
        br = TravelBuddyRequest(
            user_id=users[email].id,
            destination_id=dests[dest_idx].id,
            budget_min=float(bmin), budget_max=float(bmax),
            interests=interests,
            description=f"Looking for travel buddies for {dests[dest_idx].name}! Let's explore together.",
            date_start=now + timedelta(days=random.randint(30, 120)),
            date_end=now + timedelta(days=random.randint(130, 180)),
        )
        session.add(br)
        buddy_reqs.append(br)

    await session.flush()

    # Buddy matches
    for i in range(7):
        bm = BuddyMatch(
            request_id=buddy_reqs[i].id,
            matched_user_id=users[random.choice(user_emails)].id,
            match_score=round(random.uniform(0.7, 0.98), 2),
            status=random.choice(["pending", "accepted", "accepted"]),
        )
        session.add(bm)

    await session.flush()

    # ========== PRICE HISTORY ==========
    for dest in dests[:15]:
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
    for email in user_emails[:14]:
        for dest in random.sample(dests, random.randint(3, 7)):
            wl = Wishlist(user_id=users[email].id, destination_id=dest.id)
            session.add(wl)

    await session.flush()

    # ========== COMMUNICATION LOGS ==========
    templates = ["booking_confirmed", "payment_received", "savings_milestone", "welcome", "wallet_top_up", "tier_upgrade", "review_published"]
    for _ in range(60):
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

    # ========== PAYMENT TRANSACTIONS (linked to bookings) ==========
    gateways = ["mpesa", "mpesa", "mpesa", "visa", "mastercard", "paypal", "bank_transfer"]
    for i, booking in enumerate(booking_objs[:35]):
        gw = random.choice(gateways)
        amount = booking.total_amount
        fee = round(amount * 0.029 + 30, 2) if gw in ("visa", "mastercard") else round(amount * 0.0349 + 49, 2) if gw == "paypal" else 0
        pt = PaymentTransaction(
            user_id=booking.user_id,
            reference=ref_payment(gw[:3].upper()),
            gateway=gw,
            gateway_reference=ref_mpesa() if gw == "mpesa" else f"ch_{uuid.uuid4().hex[:16]}",
            transaction_type="booking_payment",
            amount=amount,
            fee=fee,
            net_amount=amount - fee,
            currency="KES",
            status="completed" if booking.status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else "pending",
            description=f"Payment for booking {booking.booking_reference}",
            completed_at=now - timedelta(days=random.randint(0, 60)) if booking.status in (BookingStatus.CONFIRMED, BookingStatus.COMPLETED) else None,
        )
        session.add(pt)

    # Additional wallet top-up payment transactions
    for _ in range(20):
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
            description=f"Wallet top-up via {gw}",
            completed_at=now - timedelta(days=random.randint(0, 60)),
        )
        session.add(pt)

    await session.flush()

    # ========== PAYMENT METHODS ==========
    for email in user_emails[:12]:
        pm1 = PaymentMethod(
            user_id=users[email].id,
            method_type="mpesa",
            label=f"M-Pesa 07{random.randint(10, 99)}***{random.randint(100, 999)}",
            details_json=json.dumps({"phone": f"+2547{random.randint(10000000, 99999999)}"}),
            is_default=True,
        )
        session.add(pm1)
        if random.random() > 0.4:
            last4 = str(random.randint(1000, 9999))
            pm2 = PaymentMethod(
                user_id=users[email].id,
                method_type=random.choice(["visa", "mastercard"]),
                label=f"{'Visa' if random.random() > 0.5 else 'Mastercard'} ending {last4}",
                details_json=json.dumps({"last4": last4, "brand": "visa", "exp": f"{random.randint(1,12):02d}/{random.randint(27,30)}"}),
            )
            session.add(pm2)

    await session.flush()

    # ========== GUIDE REVIEWS ==========
    review_comments = [
        "Best guide ever! Incredibly knowledgeable about local wildlife and culture.",
        "Made our safari unforgettable. Spotted all the Big Five!",
        "Very professional and friendly throughout. Always punctual.",
        "Excellent communication and deep local knowledge. Speaks perfect English.",
        "Would highly recommend to anyone visiting. Worth every penny.",
        "Patient with our kids and made the trip fun for the whole family.",
        "Great storyteller — the cultural insights made the trip special.",
    ]
    for guide in guide_objs:
        for _ in range(random.randint(3, 7)):
            email = random.choice(user_emails)
            gr = GuideReview(
                guide_id=guide.id,
                user_id=users[email].id,
                rating=random.choice([4.0, 4.5, 5.0, 5.0, 5.0]),
                title=random.choice(["Amazing guide!", "Highly recommended", "Best experience", "Wonderful trip", "Fantastic!"]),
                content=random.choice(review_comments),
                is_approved=True,
                created_at=now - timedelta(days=random.randint(1, 90)),
            )
            session.add(gr)

    await session.flush()

    # ========== ACTIVITY LOGS ==========
    actions = ["login", "view_destination", "create_booking", "wallet_topup", "savings_deposit", "search", "view_guide", "redeem_reward", "community_post"]
    for email in user_emails:
        for _ in range(random.randint(5, 15)):
            al = ActivityLog(
                user_id=users[email].id,
                action=random.choice(actions),
                resource_type="user",
                resource_id=str(users[email].id),
                created_at=now - timedelta(days=random.randint(0, 30)),
            )
            session.add(al)

    await session.flush()

    # ========== PRICE ALERTS ==========
    price_alert_data = [
        ("james@example.com", 0, 12000),   # Maasai Mara
        ("jane@example.com", 9, 10000),     # Zanzibar
        ("mary@example.com", 14, 13000),    # Cape Town
        ("tom@example.com", 8, 17000),      # Serengeti
        ("amina@example.com", 23, 25000),   # Maldives
        ("david@example.com", 20, 7000),    # Bali
        ("grace@example.com", 16, 9000),    # Marrakech
        ("kevin@example.com", 31, 18000),   # New York
        ("peter@example.com", 10, 22000),   # Kilimanjaro
        ("faith@example.com", 19, 20000),   # Seychelles
    ]
    for email, dest_idx, target_price in price_alert_data:
        dest = dests[dest_idx % len(dests)]
        pa = PriceAlert(
            user_id=users[email].id,
            destination_id=dest.id,
            target_price=float(target_price),
            current_price=dest.price_from,
            is_triggered=dest.price_from <= target_price,
        )
        session.add(pa)

    await session.flush()

    # ========== DATA REPORTS ==========
    report_data = [
        ("Weekly Report - Mar 3 to Mar 10, 2026", "weekly",
         "Automated weekly business metrics summary",
         json.dumps({"new_users": 42, "total_bookings": 87, "total_revenue": 2450000, "total_deposits": 1890000})),
        ("Weekly Report - Mar 10 to Mar 17, 2026", "weekly",
         "Automated weekly business metrics summary",
         json.dumps({"new_users": 38, "total_bookings": 93, "total_revenue": 2780000, "total_deposits": 2100000})),
        ("Monthly Report - February 2026", "monthly",
         "Monthly performance overview",
         json.dumps({"new_users": 185, "total_bookings": 340, "total_revenue": 9800000, "active_savings_goals": 156, "avg_booking_value": 28824})),
    ]
    for title, rtype, desc, data_json in report_data:
        dr = DataReport(
            id=uuid.uuid4(),
            title=title,
            report_type=rtype,
            description=desc,
            data_json=data_json,
            generated_by="celery:generate_weekly_report" if rtype == "weekly" else "celery:generate_monthly_report",
            date_range_start=now - timedelta(days=14) if rtype == "weekly" else now - timedelta(days=30),
            date_range_end=now - timedelta(days=7) if rtype == "weekly" else now,
        )
        session.add(dr)

    await session.flush()
    await session.commit()
