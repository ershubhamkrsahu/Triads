# Triad

A handcrafted 3D garden tabletop take on three-in-a-row built with Next.js 16, Three.js, Framer Motion, Auth.js, and Prisma + PostgreSQL.

## Rules

- Two players: cobalt **X** and coral **O**.
- Each player owns **exactly three pieces**. Place your first three pieces into recessed wells on an empty tile.
- Once all three pieces are down, **hop one of your own pieces** to any open tile each turn.
- First line of three (rows, columns, diagonals) wins. Threefold repetition draws.

## Modes

- **Play Local**: Two players on one device.
- **VS AI**: Three difficulty tiers (`Seedling`, `Gardener`, `Master`).
- **Quick Match**: Server-backed online matchmaking via PostgreSQL + live SSE updates.
- **Private Room**: 5-character room codes & shareable invite links (`/play?room=CODE`).

## Local Development

```bash
cp .env.example .env
docker compose up -d
npm install
npm run db:deploy
npm run dev
```

- `npm run models`: Regenerate every GLB model in `public/models/` from `scripts/generate-models.mjs`.
- `npm run verify`: Verify rules, relocation legality, undo/redo, and AI play.
- `npm run lint` & `npm run build`: Lint and build production output.

## Deploying to Vercel

Triad is ready for Vercel Serverless + Managed PostgreSQL (Neon, Vercel Postgres, Supabase, or Prisma Postgres):

1. Provision a PostgreSQL database (for example Neon via Vercel Marketplace) and connect its `DATABASE_URL`.
2. Configure environment variables in Vercel Project Settings:
   - `DATABASE_URL`: PostgreSQL connection string (`postgresql://...`)
   - `AUTH_SECRET`: 32+ random chars (`openssl rand -base64 32`)
   - `AUTH_URL` / `NEXT_PUBLIC_SITE_URL`: optional canonical URL (`https://your-app.vercel.app`)
   - `AUTH_GOOGLE_ID` & `AUTH_GOOGLE_SECRET`: optional Google OAuth credentials (redirect URI `https://your-app.vercel.app/api/auth/callback/google`)
   - Leave `AUTH_DEV_BYPASS` unset (`0`); it is automatically disabled on Vercel.
3. Deploy via Git push or Vercel CLI (`vercel deploy`). Vercel executes `npm run vercel-build`, which runs `prisma generate`, applies `prisma migrate deploy` when `DATABASE_URL` points to Postgres, and builds Next.js.

- Health probe: `GET /api/health` returns `{ status, db }` (`200` / `503`) with `Cache-Control: no-store`.
