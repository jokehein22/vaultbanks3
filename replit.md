# VaultBanks - Telegram Mini App

## Overview
VaultBanks is a Telegram Mini App (WebApp) that allows users to earn points by completing CPA offers, watching ads, and visiting content lockers. Points can be converted to USD based on a geo-tiered payout system and withdrawn to bank accounts.

## Tech Stack
- **Frontend**: React + TypeScript + Vite + TailwindCSS + Shadcn UI
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL (Neon) with Drizzle ORM
- **Routing**: Wouter (frontend), Express (backend)
- **State Management**: TanStack Query

## Project Structure
```
├── client/
│   ├── src/
│   │   ├── components/     # React components
│   │   │   ├── Dashboard.tsx      # Main balance & stats display
│   │   │   ├── OfferWall.tsx      # Offers grid + ad buttons
│   │   │   ├── WithdrawForm.tsx   # Withdrawal form
│   │   │   ├── History.tsx        # Earnings & withdrawals history
│   │   │   └── Navigation.tsx     # Bottom tab bar
│   │   ├── pages/
│   │   │   ├── Home.tsx           # Main app page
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
│   └── telegram.ts         # Telegram initData validation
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

## Security Features
- **Postback Duplicate Prevention**: Each click_id can only be converted once (checked before processing)
- **Postback Cooldown**: 60-second cooldown between leads, checked against actual lead records (not user-cached timestamp)
- **Popup Reward Protection**: 
  - ymid format validation (must include user's Telegram ID prefix)
  - Server-side 30-second rate limiting between popup rewards
  - Daily limit of 40 popups per user
  - Unique ymid constraint to prevent replay attacks
- **Geo Detection**: Uses Cloudflare headers, Telegram language_code mapping, or falls back to US tier
- **Telegram Auth**: initData validation with HMAC-SHA256 (bypassed in dev mode)

## API Endpoints
- `GET /api/me` - Get user profile (auth via Telegram initData)
- `GET /api/offers` - List active offers
- `POST /api/click` - Track offer click, generate click_id
- `POST /api/postback` - CPA network postback (60s cooldown)
- `GET /api/leads` - User's lead history
- `GET /api/withdrawals` - User's withdrawal history
- `POST /api/withdraw` - Submit withdrawal request
- `POST /api/rewarded-popup` - Claim popup reward (+30 pts)
- `POST /api/inapp-reward` - Claim in-app ad reward (+20 pts)
- `POST /api/admin/seed-offers` - Seed 10 default offers

## Environment Variables
- `DATABASE_URL` - PostgreSQL connection string
- `TELEGRAM_BOT_TOKEN` - For validating Telegram initData (optional in dev)
- `POSTBACK_SECRET` - Secret for CPA postback validation (optional)
- `MONETAG_ZONE_ID` - Monetag ad zone ID (3130840)

## Database Tables
- `users` - Telegram users with points balance
- `offers` - CPA offers (10 seeded)
- `clicks` - Click tracking with click_id
- `leads` - Completed offers (CPA postbacks)
- `withdrawals` - Withdrawal requests
- `rewarded_popups` - Popup ad rewards
- `inapp_rewards` - In-app ad session rewards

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
- Dark theme optimized for Telegram
- Gold (#EAB308) and Green (#22C55E) accent colors
- Mobile-first responsive design
- Bottom navigation with 4 tabs
