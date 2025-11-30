# VaultBanks - Telegram Mini App

## Overview
VaultBanks is a Telegram Mini App (WebApp) that allows users to earn points by completing CPA offers, watching ads, and visiting content lockers. Points can be converted to USD based on a geo-tiered payout system and withdrawn to bank accounts via Wise API integration.

## Tech Stack
- **Frontend**: React + TypeScript + Vite + TailwindCSS + Shadcn UI
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL (Neon) with Drizzle ORM
- **Routing**: Wouter (frontend), Express (backend)
- **State Management**: TanStack Query
- **Payment Processing**: Wise API integration

## Project Structure
```
├── client/
│   ├── src/
│   │   ├── components/     # React components
│   │   │   ├── Dashboard.tsx      # Main balance & stats display
│   │   │   ├── OfferWall.tsx      # Offers grid + ad buttons
│   │   │   ├── WithdrawForm.tsx   # Withdrawal form
│   │   │   ├── History.tsx        # Earnings & withdrawals history
│   │   │   ├── Referral.tsx       # Referral system UI
│   │   │   └── Navigation.tsx     # Bottom tab bar
│   │   ├── pages/
│   │   │   ├── Home.tsx           # Main app page
│   │   │   ├── Admin.tsx          # Admin panel (6 tabs)
│   │   │   └── not-found.tsx
│   │   ├── lib/
│   │   │   ├── telegram.ts        # Telegram WebApp SDK helpers
│   │   │   └── queryClient.ts
│   │   └── hooks/
│   └── index.html          # Includes Telegram WebApp SDK
├── server/
│   ├── index.ts            # Express entry point
│   ├── routes.ts           # API routes
│   ├── storage.ts          # Database operations
│   ├── db.ts               # Drizzle/Neon connection
│   ├── telegram.ts         # Telegram initData validation
│   └── wise.ts             # Wise API integration
└── shared/
    └── schema.ts           # Drizzle models + geo payout config
```

## Key Features
1. **User Profile & Balance** - Dashboard showing points, USD value, tier, and stats
2. **Offer Wall** - 10 CPA offers with click tracking and smart links
3. **Ad Rewards** - Watch Ad (+20 pts) and Visit & Earn popup (+30 pts)
4. **Geo-Based Payouts**:
   - Tier 1 (US, CA, GB, AU, etc.): 2000 pts = $20
   - Tier 2 (EU, LATAM, etc.): 2000 pts = $10
   - Tier 3 (CN, IN, and rest of world): 2000 pts = $2.50
5. **Withdrawal System** - Minimum 2000 points, bank info collection
6. **CPA Postback** - `/api/postback` endpoint for network callbacks
7. **Referral System** - 10% bonus on referee earnings, signup bonuses
8. **Multi-CPA Network Support** - Network-specific secrets, payout multipliers
9. **Wise API Integration** - Automated withdrawal processing via Wise

## Security Features
- **Postback Duplicate Prevention**: Each click_id can only be converted once (checked before processing)
- **Postback Cooldown**: 60-second cooldown between leads, checked against actual lead records (not user-cached timestamp)
- **Popup Reward Protection**: 
  - ymid format validation (must include user's Telegram ID prefix)
  - Server-side 30-second rate limiting between popup rewards
  - Daily limit of 40 popups per user
  - Unique ymid constraint to prevent replay attacks
- **Geo Detection**: Country detection with fallback tracking
  - Priority: Cloudflare headers → Telegram language_code → Vercel/proxy headers → null (default TIER_3)
  - API returns `isCountryDetected: boolean` and `estimatedUsd` to indicate detection status
  - Users with undetected country get TIER_3 (lowest) payout rate
  - Dashboard shows "Auto (Default rate)" when country wasn't detected
- **Telegram Auth**: initData validation with HMAC-SHA256 (bypassed in dev mode)
- **Wise Refund Protection**: Atomic transaction-based refund with SQL increment to prevent race conditions

## Withdrawal Statuses
- `pending` - Newly submitted, awaiting admin review
- `approved` - Admin approved, ready for Wise processing
- `rejected` - Admin rejected the withdrawal
- `processing` - Wise transfer in progress (quote/recipient creation)
- `wise_pending` - Transfer funded, waiting for Wise to complete payout
- `wise_failed` - Wise transfer failed
- `completed` - Successfully paid out
- `refunded` - Cancelled and points restored to user

## API Endpoints
- `GET /api/me` - Get user profile (auth via Telegram initData)
- `GET /api/offers` - List active offers
- `POST /api/click` - Track offer click, generate click_id
- `POST /api/postback` - CPA network postback (60s cooldown, network_id support)
- `GET /api/leads` - User's lead history
- `GET /api/withdrawals` - User's withdrawal history
- `POST /api/withdraw` - Submit withdrawal request
- `POST /api/rewarded-popup` - Claim popup reward (+30 pts)
- `POST /api/inapp-reward` - Claim in-app ad reward (+20 pts)
- `GET /api/referral/stats` - Get referral statistics
- `POST /api/referral/apply` - Apply a referral code
- `POST /api/admin/seed-offers` - Seed 10 default offers

### Wise API Endpoints (Admin)
- `GET /api/admin/wise/status` - Check Wise API configuration and balance
- `POST /api/admin/wise/process/:id` - Process withdrawal via Wise
- `GET /api/admin/wise/transfer/:id` - Get Wise transfer status
- `POST /api/admin/wise/sync/:id` - Sync withdrawal status from Wise
- `POST /api/admin/wise/cancel/:id` - Cancel Wise transfer
- `POST /api/admin/wise/sync-all` - Batch sync all pending Wise transfers
- `GET /api/admin/wise/requirements/:currency` - Get bank requirements for currency
- `POST /api/webhooks/wise` - Wise webhook for status updates

## Environment Variables
- `DATABASE_URL` - PostgreSQL connection string
- `TELEGRAM_BOT_TOKEN` - For validating Telegram initData (optional in dev)
- `POSTBACK_SECRET` - Secret for CPA postback validation (optional)
- `MONETAG_ZONE_ID` - Monetag ad zone ID (3130840)
- `WISE_API_TOKEN` - Wise API token for payment processing
- `WISE_PROFILE_ID` - Wise business profile ID
- `WISE_API_URL` - Wise API URL (defaults to sandbox)

## Database Tables
- `users` - Telegram users with points balance, referral codes
- `offers` - CPA offers (10 seeded), with network assignment
- `clicks` - Click tracking with click_id
- `leads` - Completed offers (CPA postbacks), with network tracking
- `withdrawals` - Withdrawal requests with Wise transfer tracking
- `rewarded_popups` - Popup ad rewards
- `inapp_rewards` - In-app ad session rewards
- `cpa_networks` - Multi-network configuration
- `referrals` - Referral tracking between users

## Development
- Run `npm run dev` to start the app
- Run `npm run db:push` to push schema changes
- Offers are seeded via `POST /api/admin/seed-offers`
- In development mode, Telegram auth is bypassed with a mock user

## Telegram Integration
- WebApp SDK loaded in index.html
- initData validation in `server/telegram.ts`
- Haptic feedback on user interactions
- Header/background color customization

## Design
- Dark "vault" cozy theme optimized for Telegram
- Neon accent colors: Blue (#3B82F6), Purple (#A855F7), Soft Green (#34D399)
- Animated gradient background with slow color shifts
- VB circular badge logo with neon gradient
- Soft cards with rounded corners and subtle glow on hover/tap
- Mobile-first responsive design
- Bottom navigation with 5 tabs (Home, Offers, Invite, History, Wallet)

### UI Components
- **Dashboard**: VB badge logo, personalized greeting with wave emoji, points balance with neon gradient text, payout rate info, "Start Offer" CTA button
- **Offer Wall**: Quick Rewards section (Watch Ad +20pts, Visit & Earn +30pts), CPA offers grid with color-coded cards
- **Withdraw Form**: Full bank details (Name, Country, Bank, IBAN, SWIFT/BIC), security notices, masked info storage
- **History**: Friendly time format ("5 min ago"), color-coded status badges
- **Referral**: Share code functionality, earnings stats, referral list
