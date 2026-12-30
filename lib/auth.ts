import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { schema } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { getClientInfoWithLocation, type ClientInfo } from '@/lib/client-info';
import { sendWelcomeEmail, sendLoginAlertEmail } from '@/lib/email/template';

if (!process.env.NEXT_PUBLIC_APP_URL) {
  throw new Error("NEXT_PUBLIC_APP_URL not set");
}
if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET not set");
}
if (!process.env.GOOGLE_CLIENT_ID) {
  throw new Error("GOOGLE_CLIENT_ID not set");
}
if (!process.env.GOOGLE_CLIENT_SECRET) {
  throw new Error("GOOGLE_CLIENT_SECRET not set");
}
if (!process.env.GITHUB_CLIENT_ID) {
  throw new Error("GITHUB_CLIENT_ID not set");
}
if (!process.env.GITHUB_CLIENT_SECRET) {
  throw new Error("GITHUB_CLIENT_SECRET not set");
}

const isProd = process.env.NODE_ENV === "production";

const discordConfigured =
  !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;
const microsoftConfigured =
  !!process.env.MICROSOFT_CLIENT_ID && !!process.env.MICROSOFT_CLIENT_SECRET;

export type SocialProvider = 'google' | 'github' | 'discord' | 'microsoft';

export const configuredSocialProviders: SocialProvider[] = [
  'google',
  'github',
  ...(discordConfigured ? (['discord'] as SocialProvider[]) : []),
  ...(microsoftConfigured ? (['microsoft'] as SocialProvider[]) : []),
];

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      // public_repo: issue/PR comments + webhooks on public repos (Selfbot + claims)
      // read:org: list org membership so Selfbot install can show org repos you admin
      scope: ["read:user", "user:email", "public_repo", "read:org"],
    },
    ...(discordConfigured ? {
      discord: {
        clientId: process.env.DISCORD_CLIENT_ID!,
        clientSecret: process.env.DISCORD_CLIENT_SECRET!,
      },
    } : {}),
    ...(microsoftConfigured ? {
      microsoft: {
        clientId: process.env.MICROSOFT_CLIENT_ID!,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
        tenantId: process.env.MICROSOFT_TENANT_ID || 'common',
        // Discard base64-encoded profile images to avoid exceeding HTTP header limits
        mapProfileToUser: () => ({
          image: undefined,
        }),
      },
    } : {}),
  },

  // Explicit account linking (settings "Connect GitHub") must keep the current
  // session. Google and GitHub emails often differ, so allowDifferentEmails is required.
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ['google', 'github', ...configuredSocialProviders.filter(p => p !== 'google' && p !== 'github')],
      allowDifferentEmails: true,
    },
  },

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.NEXT_PUBLIC_APP_URL,

  logger: {
    level: "debug",
    disabled: false,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 24 hours
    cookieCache: {
      enabled: false,
      maxAge: 60 * 5 // 5 minutes
    }
  },

  user: {
    additionalFields: {
      // returned: true so getSession / client session include these (needed for premium gates)
      isPremium: {
        type: "boolean",
        defaultValue: false,
        required: false,
        returned: true,
        input: false,
      },
      premiumExpiresAt: {
        type: "date",
        required: false,
        returned: true,
        input: false,
      },
      githubUsername: {
        type: "string",
        required: false,
        returned: true,
        input: false,
      },
      premiumPlanType: {
        type: "string",
        required: false,
        returned: true,
        input: false,
        // Expected values: 'monthly' | 'yearly'
      },
      emailProductUpdates: {
        type: "boolean",
        defaultValue: true,
        required: false,
        returned: true,
        input: false,
      },
    },
  },

  cookies: {
    sessionToken: {
      name: "better-auth.session_token",
      options: {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProd,
        path: '/',
      },
      // Safeguard: log and reject large tokens
      validate: (token: string) => {
        if (token.length > 1024) {
          console.warn("Session token too large, possible header bloat.", token.length);
          return false;
        }
        return true;
      }
    },
  },

  trustedOrigins: isProd
    ? ["https://osbase.vercel.app", "https://mx-ossium.vercel.app", "https://ossium.in"]
    : ["http://localhost:3000", "https://dev.ossium.in"],

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          logger.info('New user account created', {
            userId: user.id,
            email: user.email,
            name: user.name,
            createdAt: new Date().toISOString(),
            source: 'better-auth',
          });
          if (user.email) {
            try {
              await sendWelcomeEmail({ email: user.email, name: user.name ?? undefined });
            } catch (err) {
              logger.error('Welcome email failed', { userId: user.id, error: err });
            }
          }
        },
      },
    },
    session: {
      create: {
        after: async (session, ctx) => {
          let info: ClientInfo = {
            ip: null,
            ua: null,
            deviceLabel: null,
            location: null,
          };
          if (ctx?.request?.headers) {
            info = await getClientInfoWithLocation(ctx.request.headers);
          }

          try {
            await db
              .update(schema.session)
              .set({
                ipAddress: info.ip,
                userAgent: info.ua,
                deviceLabel: info.deviceLabel,
                location: info.location,
                lastActiveAt: new Date(),
              })
              .where(eq(schema.session.id, session.id));
          } catch (err) {
            logger.error('Session metadata capture failed', {
              sessionId: session.id,
              error: err,
            });
          }

          try {
            const user = await db.query.user.findFirst({
              where: (u, { eq }) => eq(u.id, session.userId),
            });

            if (user?.email) {
              await sendLoginAlertEmail({
                email: user.email,
                name: user.name ?? undefined,
                ip: info.ip ?? undefined,
                location: info.location ?? undefined,
                device: info.deviceLabel ?? undefined,
                time: new Date(),
              });
            }
          } catch (err) {
            logger.error('Login alert email failed', {
              sessionId: session.id,
              error: err,
            });
          }
        },
      },
    },
  },
});
