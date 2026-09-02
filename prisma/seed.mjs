import { existsSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

if (!process.env.DATABASE_URL && existsSync(".env")) {
  process.loadEnvFile(".env");
}

const prisma = new PrismaClient();

const PLAYERS = [
  { username: "Sakura_V", email: "sakura@triad.test", elo: 2840, peak: 2905, level: 24, xp: 5890, coins: 3280, wins: 148, losses: 42, draws: 10, streak: 8, best: 19, hops: 1420, fav: "O", region: "Garden Grove", board: "cherry-blossom", piece: "blossom-pop" },
  { username: "HexaHop", email: "hexa@triad.test", elo: 2690, peak: 2712, level: 22, xp: 5320, coins: 2410, wins: 136, losses: 54, draws: 10, streak: 4, best: 14, hops: 1310, fav: "X", region: "Garden Grove", board: "ivory-ceramic", piece: "classic-gloss" },
  { username: "Pebble_King", email: "pebble@triad.test", elo: 2580, peak: 2630, level: 20, xp: 4820, coins: 1980, wins: 117, losses: 54, draws: 9, streak: 3, best: 11, hops: 1180, fav: "X", region: "Mossy Hollow", board: "slate-stone", piece: "pebble-matte" },
  { username: "Bonsai_Bolt", email: "bonsai@triad.test", elo: 2510, peak: 2510, level: 18, xp: 4310, coins: 1620, wins: 149, losses: 64, draws: 8, streak: 2, best: 10, hops: 990, fav: "O", region: "Sunbeam Bay", board: "ivory-ceramic", piece: "classic-gloss" },
  { username: "Nimbus", email: "nimbus@triad.test", elo: 2450, peak: 2472, level: 7, xp: 1620, coins: 1240, wins: 128, losses: 42, draws: 6, streak: 5, best: 9, hops: 612, fav: "X", region: "Garden Grove", board: "ivory-ceramic", piece: "classic-gloss" },
  { username: "MossMage", email: "moss@triad.test", elo: 2410, peak: 2440, level: 17, xp: 4080, coins: 1530, wins: 136, losses: 60, draws: 10, streak: 1, best: 8, hops: 870, fav: "O", region: "Garden Grove", board: "moss-velvet", piece: "classic-gloss" },
  { username: "KoiKnight", email: "koi@triad.test", elo: 2360, peak: 2380, level: 16, xp: 3820, coins: 1420, wins: 124, losses: 59, draws: 7, streak: 3, best: 9, hops: 790, fav: "X", region: "Sunbeam Bay", board: "ivory-ceramic", piece: "koi-swirl" },
  { username: "FernGale", email: "fern@triad.test", elo: 2290, peak: 2310, level: 15, xp: 3610, coins: 1310, wins: 118, losses: 61, draws: 8, streak: 0, best: 7, hops: 710, fav: "X", region: "Garden Grove", board: "fern-glass", piece: "classic-gloss" },
  { username: "AcornAce", email: "acorn@triad.test", elo: 2210, peak: 2240, level: 14, xp: 3390, coins: 1180, wins: 110, losses: 58, draws: 9, streak: 2, best: 6, hops: 640, fav: "O", region: "Mossy Hollow", board: "ivory-ceramic", piece: "acorn-gold" },
  { username: "Dewdrop", email: "dewdrop@triad.test", elo: 2150, peak: 2160, level: 13, xp: 3120, coins: 1060, wins: 101, losses: 57, draws: 6, streak: 1, best: 6, hops: 590, fav: "O", region: "Sunbeam Bay", board: "dew-drop", piece: "classic-gloss" },
  { username: "LanternLynx", email: "lantern@triad.test", elo: 2080, peak: 2100, level: 12, xp: 2870, coins: 980, wins: 93, losses: 55, draws: 5, streak: 0, best: 5, hops: 520, fav: "X", region: "Garden Grove", board: "ivory-ceramic", piece: "classic-gloss" },
  { username: "CloverCat", email: "clover@triad.test", elo: 2010, peak: 2040, level: 11, xp: 2610, coins: 890, wins: 86, losses: 54, draws: 7, streak: 2, best: 5, hops: 470, fav: "O", region: "Garden Grove", board: "clover-field", piece: "blossom-pop" },
  { username: "PuddlePip", email: "puddle@triad.test", elo: 1940, peak: 1960, level: 10, xp: 2340, coins: 760, wins: 78, losses: 52, draws: 5, streak: 1, best: 4, hops: 410, fav: "X", region: "Mossy Hollow", board: "ivory-ceramic", piece: "classic-gloss" },
  { username: "Tangerine", email: "tangerine@triad.test", elo: 1860, peak: 1880, level: 9, xp: 2080, coins: 690, wins: 71, losses: 50, draws: 4, streak: 0, best: 4, hops: 360, fav: "O", region: "Sunbeam Bay", board: "citrus-pop", piece: "classic-gloss" },
  { username: "willow_wisp", email: "willow@triad.test", elo: 1780, peak: 1805, level: 8, xp: 1830, coins: 610, wins: 64, losses: 48, draws: 5, streak: 1, best: 3, hops: 320, fav: "X", region: "Garden Grove", board: "ivory-ceramic", piece: "willow-wisp" },
  { username: "CobaltCub", email: "cobalt@triad.test", elo: 1640, peak: 1670, level: 7, xp: 1540, coins: 520, wins: 55, losses: 46, draws: 3, streak: 0, best: 3, hops: 280, fav: "X", region: "Mossy Hollow", board: "ivory-ceramic", piece: "classic-gloss" },
  { username: "PetalPop", email: "petal@triad.test", elo: 1520, peak: 1540, level: 5, xp: 1090, coins: 430, wins: 44, losses: 42, draws: 3, streak: 1, best: 3, hops: 220, fav: "O", region: "Sunbeam Bay", board: "blossom", piece: "blossom-pop" },
  { username: "TinyTurnip", email: "turnip@triad.test", elo: 1390, peak: 1420, level: 4, xp: 820, coins: 340, wins: 35, losses: 39, draws: 2, streak: 0, best: 2, hops: 170, fav: "X", region: "Garden Grove", board: "ivory-ceramic", piece: "classic-gloss" },
];

function tier(elo) {
  if (elo >= 3000) return "Master";
  if (elo >= 2600) return "Platinum";
  if (elo >= 1700) return "Gold";
  if (elo >= 1400) return "Silver";
  if (elo >= 1100) return "Bronze";
  if (elo >= 800) return "Gardener";
  return "Seedling";
}

function utcDay(offsetDays = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const users = {};
  for (const p of PLAYERS) {
    const data = {
      name: p.username,
      username: p.username,
      level: p.level,
      xp: p.xp,
      coins: p.coins,
      elo: p.elo,
      peakElo: p.peak,
      rankTier: tier(p.elo),
      region: p.region,
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
      winStreak: p.streak,
      bestStreak: p.best,
      totalHops: p.hops,
      favoritePiece: p.fav,
      equippedBoardSkin: p.board,
      equippedPieceSkin: p.piece,
      isGuest: false,
    };
    users[p.username] = await prisma.user.upsert({
      where: { email: p.email },
      update: data,
      create: { ...data, email: p.email, emailVerified: new Date() },
    });
  }

  const nimbus = users["Nimbus"];

  // Friendships for Nimbus (accepted + one pending invite)
  for (const friend of ["Sakura_V", "HexaHop", "Pebble_King", "MossMage"]) {
    const requesterId = nimbus.id;
    const addresseeId = users[friend].id;
    await prisma.friendship.upsert({
      where: { requesterId_addresseeId: { requesterId, addresseeId } },
      update: { status: "ACCEPTED" },
      create: { requesterId, addresseeId, status: "ACCEPTED" },
    });
  }
  await prisma.friendship.upsert({
    where: { requesterId_addresseeId: { requesterId: users["KoiKnight"].id, addresseeId: nimbus.id } },
    update: { status: "PENDING" },
    create: { requesterId: users["KoiKnight"].id, addresseeId: nimbus.id, status: "PENDING" },
  });

  // Inventory
  const items = [
    ["ivory-ceramic", "BOARD_SKIN"],
    ["cherry-blossom", "BOARD_SKIN"],
    ["moss-velvet", "BOARD_SKIN"],
    ["classic-gloss", "PIECE_SKIN"],
    ["blossom-pop", "PIECE_SKIN"],
    ["sprout-frame", "AVATAR_FRAME"],
  ];
  for (const [itemId, itemType] of items) {
    await prisma.userInventory.upsert({
      where: { userId_itemId: { userId: nimbus.id, itemId } },
      update: {},
      create: { userId: nimbus.id, itemId, itemType },
    });
  }

  // Recent match history for Nimbus
  const seededMatchIds = ["seed:nimbus:1", "seed:nimbus:2", "seed:nimbus:3", "seed:nimbus:4", "seed:nimbus:5"];
  await prisma.matchHistory.deleteMany({ where: { clientMatchId: { in: seededMatchIds } } });
  const now = Date.now();
  const history = [
    { key: "seed:nimbus:1", mode: "ONLINE_RANKED", xId: nimbus.id, oId: users["HexaHop"].id, winnerId: nimbus.id, winnerSide: "X", moves: 23, hops: 15, dur: 214, dx: 16, dy: -16, ago: 2 },
    { key: "seed:nimbus:2", mode: "ONLINE_RANKED", xId: users["Sakura_V"].id, oId: nimbus.id, winnerId: users["Sakura_V"].id, winnerSide: "X", moves: 18, hops: 11, dur: 168, dx: 14, dy: -14, ago: 5 },
    { key: "seed:nimbus:3", mode: "ONLINE_RANKED", xId: nimbus.id, oId: users["MossMage"].id, winnerId: nimbus.id, winnerSide: "X", moves: 27, hops: 19, dur: 246, dx: 15, dy: -15, ago: 28 },
    { key: "seed:nimbus:4", mode: "AI", aiDifficulty: "sharp", xId: nimbus.id, oId: null, winnerId: nimbus.id, winnerSide: "X", moves: 21, hops: 14, dur: 182, dx: 0, dy: 0, ago: 51 },
    { key: "seed:nimbus:5", mode: "PRIVATE_ROOM", xId: nimbus.id, oId: users["Pebble_King"].id, winnerId: nimbus.id, winnerSide: "X", moves: 25, hops: 17, dur: 199, dx: 0, dy: 0, ago: 74 },
  ];
  for (const h of history) {
    await prisma.matchHistory.create({
      data: {
        mode: h.mode,
        aiDifficulty: h.aiDifficulty ?? null,
        playerXId: h.xId,
        playerOId: h.oId,
        winnerId: h.winnerId,
        winnerSide: h.winnerSide,
        movesCount: h.moves,
        hopsCount: h.hops,
        durationSec: h.dur,
        eloDeltaX: h.dx,
        eloDeltaO: h.dy,
        clientMatchId: h.key,
        createdAt: new Date(now - h.ago * 60 * 60 * 1000),
      },
    });
  }

  // Today's quests for Nimbus (mirrors the reference widgets: win done, hop 2/5)
  const today = utcDay();
  const quests = [
    { key: "WIN_ONLINE_1", progress: 1, target: 1, xp: 100, coin: 50, completed: true },
    { key: "HOP_5_PIECES", progress: 2, target: 5, xp: 40, coin: 20, completed: false },
    { key: "PLAY_3_MATCHES", progress: 1, target: 3, xp: 60, coin: 30, completed: false },
  ];
  for (const q of quests) {
    await prisma.dailyQuestProgress.upsert({
      where: { userId_questKey_resetDate: { userId: nimbus.id, questKey: q.key, resetDate: today } },
      update: {},
      create: {
        userId: nimbus.id,
        questKey: q.key,
        progress: q.progress,
        target: q.target,
        xpReward: q.xp,
        coinReward: q.coin,
        completed: q.completed,
        claimed: false,
        resetDate: today,
      },
    });
  }

  console.log(`Seeded ${PLAYERS.length} players, friendships, inventory, history and quests for Nimbus.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
