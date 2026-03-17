# TravelSaver — Privacy Policy

> **Effective Date:** March 17, 2026 | **Version:** 2.0
> **Data Controller:** TravelSaver Ltd, Nairobi, Kenya
> **Applicable Law:** Kenya Data Protection Act, 2019

---

## 1. Information We Collect

### 1.1 Personal Information

| Data | Purpose | Collected When |
|------|---------|----------------|
| Full name | Account identity | Registration |
| Email address | Authentication, communication | Registration |
| Phone number | M-Pesa payments, SMS alerts | Profile setup |
| Date of birth | Age verification | Profile setup |
| Nationality | Visa requirements, travel planning | Profile setup |
| Passport number | Booking verification | Profile setup (optional) |
| Country & city | Localization, recommendations | Profile setup |
| Emergency contact | Travel safety | Profile setup (optional) |

### 1.2 Financial Information

| Data | Purpose | Collected When |
|------|---------|----------------|
| M-Pesa phone number | Payment processing | Wallet top-up |
| Card details (tokenized) | Payment processing | Card payment |
| PayPal email | Payment processing | PayPal payment |
| Bank reference | Payment verification | Bank transfer |
| Transaction history | Account management | Ongoing |
| Wallet balance | Service provision | Ongoing |
| Savings goal details | Service provision | Goal creation |

**Note:** We do NOT store raw card numbers. Card details are tokenized; only masked numbers (last 4 digits) are retained.

### 1.3 Usage Information

| Data | Purpose | Collected When |
|------|---------|----------------|
| Pages visited | Analytics, recommendations | Browsing |
| Search queries | Service improvement | Searching |
| Booking history | Recommendations, support | Booking |
| Device type & browser | Technical support | Every visit |
| IP address | Security, geolocation | Every request |
| Login timestamps | Security audit | Authentication |

### 1.4 Device Information (Mobile App)

| Data | Purpose | Collected When |
|------|---------|----------------|
| Device model & OS | Compatibility | App install |
| Push notification token | Notifications | Permission granted |
| App version | Support | App launch |

---

## 2. How We Use Information

We use your information to:

1. **Provide our services** — Process bookings, manage wallet, savings goals
2. **Process payments** — Route transactions through appropriate gateways
3. **Personalize experience** — AI recommendations, destination suggestions
4. **Communicate** — Booking confirmations, payment receipts, support responses
5. **Security** — Fraud detection, account lockout, 2FA verification
6. **Analytics** — Platform improvement, feature development
7. **Legal compliance** — Anti-money laundering, tax reporting
8. **Marketing** — Travel promotions (with your consent)

### Legal Basis for Processing

| Processing Activity | Legal Basis |
|--------------------|-------------|
| Account management | Contractual necessity |
| Payment processing | Contractual necessity |
| Security measures | Legitimate interest |
| Analytics | Legitimate interest |
| Marketing communications | Consent |
| Legal compliance | Legal obligation |

---

## 3. Payment Data Handling

### PCI Compliance Approach

- Card numbers are **tokenized** at the point of entry — we never store full card numbers
- Only the last 4 digits are stored for display purposes (e.g., ****4242)
- All payment transmission occurs over HTTPS/TLS
- Payment processing fees are calculated server-side

### M-Pesa Data

- Phone numbers used for STK Push are stored securely
- M-Pesa transaction codes are stored for reconciliation
- We comply with Safaricom's M-Pesa API terms of use

### Wallet Security

- Wallet balances stored in our database with access controls
- All wallet transactions create audit trail entries
- Wallet freeze capability for suspected fraud

---

## 4. Data Sharing

We share your data ONLY in these circumstances:

| Recipient | Data Shared | Purpose |
|-----------|-------------|---------|
| Payment processors (M-Pesa, card networks, PayPal) | Transaction details | Payment processing |
| Hotels & airlines | Booking details, traveler name | Reservation fulfillment |
| Tourism guides | Name, booking dates | Guide booking |
| Insurance providers | Name, travel dates, coverage tier | Insurance policy |
| Law enforcement | As required by court order | Legal compliance |

**We do NOT sell your personal data to third parties.**

---

## 5. Data Retention

| Data Type | Retention Period | Rationale |
|-----------|-----------------|-----------|
| Account data | Until deletion requested | Service provision |
| Transaction records | 7 years | Financial regulations (Kenya) |
| Activity logs | 2 years | Security audit |
| Support tickets | 3 years | Service improvement |
| Chat messages | 1 year | Support quality |
| Analytics events | 1 year | Platform improvement |
| Deleted account data | 90 days post-deletion | Recovery period, then purged |

---

## 6. Your Rights

Under the Kenya Data Protection Act, 2019 and GDPR (where applicable), you have the right to:

| Right | How to Exercise |
|-------|-----------------|
| **Access** | Request a copy of your data via `GET /users/me` or email DPO |
| **Rectification** | Update your profile via `PUT /users/me` or contact support |
| **Erasure** | Request account deletion via support ticket |
| **Restriction** | Request processing limitation via DPO |
| **Portability** | Request data export in machine-readable format |
| **Object** | Opt out of marketing via notification preferences |
| **Withdraw Consent** | Update marketing preferences in-app at any time |

We will respond to data rights requests within **30 days**.

---

## 7. Cookie Policy

### Cookies We Use

| Cookie | Type | Purpose | Duration |
|--------|------|---------|----------|
| Session token | Essential | Authentication | Session |
| Theme preference | Functional | UI customization | 1 year |
| Language preference | Functional | Localization | 1 year |

### We Do NOT Use

- Third-party advertising cookies
- Cross-site tracking cookies
- Behavioral profiling cookies

---

## 8. Security Measures

We implement the following security controls:

- **Encryption in transit:** TLS 1.2+ for all communications
- **Password hashing:** bcrypt with salt
- **Two-factor authentication:** TOTP-based 2FA available for all users
- **Account lockout:** 5 failed attempts triggers 30-minute lock
- **Card tokenization:** No raw card storage
- **Role-based access:** 8-level RBAC for platform access
- **Audit trails:** All significant actions logged
- **Backup codes:** SHA-256 hashed storage

---

## 9. Children's Privacy

TravelSaver is not intended for users under 18 years of age. We do not knowingly collect personal information from children. If we discover that a child under 18 has created an account, we will delete the account and associated data promptly.

---

## 10. International Data Transfers

Your data is primarily stored on servers in [hosting location]. If data is transferred outside Kenya, we ensure adequate protection through:

- Standard Contractual Clauses (SCCs)
- Adequacy decisions where applicable
- Compliance with the Kenya Data Protection Act cross-border transfer provisions

---

## 11. Changes to This Policy

We may update this Privacy Policy periodically. Material changes will be communicated via:
- In-app notification
- Email to registered address
- Website banner

Changes take effect 30 days after notification.

---

## 12. Contact — Data Protection Officer

**TravelSaver Ltd**
Data Protection Officer
Email: dpo@travelsaver.com
Address: Nairobi, Kenya
Phone: +254 700 000 000

**Office of the Data Protection Commissioner (Kenya)**
Website: https://www.odpc.go.ke

---

*Last updated: March 17, 2026*
