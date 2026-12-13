import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import { prisma } from "@/lib/prisma";
import { isMockAuthEnabled, MOCK_USERS } from "@/lib/server/auth-flags";
import { assertServerEnv } from "@/lib/server/env";

assertServerEnv();

async function uniqueUsername(raw: string): Promise<string> {
  const clean = raw
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}_ ]/gu, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 18);
  const base = clean || "Gardener";
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = attempt === 0 ? base : `${base.slice(0, 12)}_${Math.floor(1000 + Math.random() * 9000)}`;
    const taken = await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  return `${base.slice(0, 8)}_${Date.now().toString(36)}`;
}

const baseAdapter = PrismaAdapter(prisma);

const adapter: Adapter = {
  ...baseAdapter,
  async createUser(data: Omit<AdapterUser, "id">) {
    const username = await uniqueUsername(data.name || data.email?.split("@")[0] || "Gardener");
    return prisma.user.create({
      data: {
        email: data.email ?? null,
        name: data.name ?? username,
        image: data.image ?? null,
        emailVerified: data.emailVerified ?? null,
        username,
        lastSeenAt: new Date(),
      },
    }) as unknown as AdapterUser;
  },
};

const providers: NextAuthConfig["providers"] = [
  Google({
    clientId: process.env.AUTH_GOOGLE_ID || "google-client-id-not-configured",
    clientSecret: process.env.AUTH_GOOGLE_SECRET || "google-client-secret-not-configured",
    allowDangerousEmailAccountLinking: true,
  }),
];

if (isMockAuthEnabled()) {
  providers.push(
    Credentials({
      id: "dev-mock",
      name: "Dev mock player",
      credentials: {
        email: { label: "Email", type: "email" },
      },
      async authorize(credentials) {
        const raw = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const email = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(raw) ? raw : "nimbus@triad.test";
        const known = MOCK_USERS[email];
        let user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
          const local = email.split("@")[0];
          user = await prisma.user.create({
            data: {
              email,
              name: known?.name ?? local.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
              username: await uniqueUsername(known?.username ?? local),
              lastSeenAt: new Date(),
            },
          });
        } else {
          user = await prisma.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
        }
        return { id: user.id, email: user.email, name: user.username, image: user.image };
      },
    })
  );
}

export const authConfig: NextAuthConfig = {
  adapter,
  secret:
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "triad-development-secret-change-me-in-production",
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  providers,
  pages: {},
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      if (!token.uid && typeof token.sub === "string") token.uid = token.sub;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const uid = typeof token.uid === "string" ? token.uid : token.sub;
        if (uid) session.user.id = uid;
      }
      return session;
    },
  },
  events: {
    async signIn({ user, account, profile }) {
      if (!user.id) return;
      const data: { lastSeenAt: Date; googleId?: string } = { lastSeenAt: new Date() };
      if (account?.provider === "google") {
        const sub = (profile as { sub?: string } | undefined)?.sub;
        if (sub) data.googleId = sub;
      }
      await prisma.user.update({ where: { id: user.id }, data }).catch(() => undefined);
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
