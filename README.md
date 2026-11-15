# Triad — playful 3D tic-tac-toe

A single top-down 3D toy-world board built with Next.js, Three.js and generated GLB models.

## Rules

- Two players: **X** (glossy electric blue) and **O** (inflated pink rubber ring).
- Each player owns **exactly three pieces**. On your first three turns, drop a piece in an empty tile.
- Once all three of your pieces are down, each turn you **lift one of your own pieces and hop it to an empty tile** — you never get a fourth.
- Any straight line of three (8 lines on a 3×3 board) wins. A position repeating three times is a draw.

## Modes

- **Two players** on one screen
- **vs Computer** with Casual and Sharp minimax AI
- **Play online**:
  - **Quick match** pairs you with the next waiting player
  - **Create private room** generates a 5-letter room code and an invite link (`/?room=CODE`)
  - **Join with code** or open someone's invite link to join directly
  - Moves are validated on the server and broadcast live over Server-Sent Events; both players can vote for a rematch.

Online rooms live in the Node process memory, so run on a single persistent Node host (`npm run build && npm start`). Serverless/edge deployments with multiple isolated instances do not share room state.

## Development

```bash
npm install
npm run dev
```

- `npm run models` regenerates every GLB model in `public/models/` from `scripts/generate-models.mjs`.
- `npm run verify` checks the win lines, three-piece relocation rule, undo, and AI.
- `npm run lint` and `npm run build` verify the app.

## Animation & models

`public/models/` ships real GLB assets: the cream raised board frame with nine recessed wells, the lift-able cell pads, the glossy blue X, the inflated pink O, floating score capsules, miniature plants, stones, flowers, and sparkles. Hover lifts cells, drops squash and bounce, invalid moves shake, winning pieces glow and bounce while losing pieces deflate, draws wobble the board, restarts send a ripple across the tiles, and score capsule numbers count up.

## Production

Triad runs as a single persistent Node process (online rooms are in-memory),
so deploy it on one long-lived host — not serverless/lambda:

```bash
npm ci --omit=dev
npx prisma migrate deploy   # applies prisma/migrations/ to DATABASE_URL
npm run build
npm start                   # serves on $PORT (default 3000)
```

Required environment (see `.env.example`): `DATABASE_URL`, `AUTH_SECRET`
(minimum 32 random characters — the server refuses to boot in production
without it), `AUTH_URL`, and optionally `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`.
Never set `AUTH_DEV_BYPASS=1` in production.

- Health probe: `GET /api/health` returns `{ status, db }` (200/503).
- SQLite (`file:./dev.db`) suits a single-node deploy. For a managed
  Postgres, switch the datasource provider in `prisma/schema.prisma`,
  generate a fresh migration, and point `DATABASE_URL` at it.
- Rollback: redeploy the previous build (`git revert` + rebuild). Migrations
  shipped so far are additive; back up the database file before deploying.
