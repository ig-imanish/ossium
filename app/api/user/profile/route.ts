import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { subscriptions, user, userStats } from '@/lib/db/schema';
import { desc, eq } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { getCache, setCache, deleteCache } from '@/lib/cache';

const CACHE_TTL = 180; // 3 minutes
const CACHE_KEY_PREFIX = 'user:profile:';
const PROFILE_LIMITS = {
    name: 50,
    bio: 500,
    website: 200,
    location: 100,
    twitterHandle: 50,
    statusTag: 100,
    gsocStage: 20,
    gsocProgress: 2000 // json string limit
};

// Helper to check if user is admin
function isAdmin(email: string): boolean {
    const adminEmails = process.env.ADMIN_EMAILS?.split(',').map(e => e.trim().toLowerCase()) || [];
    return adminEmails.includes(email.toLowerCase());
}

export async function GET(request: NextRequest) {
    try {
        const session = await auth.api.getSession({ headers: request.headers });

        if (!session?.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const githubUsername = searchParams.get('githubUsername');
        const targetUserId = searchParams.get('userId');
        const targetEmail = searchParams.get('email');

        const isAdminLookup = !!(githubUsername || targetUserId || targetEmail);

        // Admins only, checked before the cache: lookup entries are shared by every caller.
        if (isAdminLookup && (!session.user.email || !isAdmin(session.user.email))) {
            return NextResponse.json({ error: 'Forbidden: Only admins can lookup users' }, { status: 403 });
        }

        // Generate cache key (support lookups by id/email too)
        let cacheKey: string;
        if (githubUsername) {
            cacheKey = `${CACHE_KEY_PREFIX}github:${githubUsername}`;
        } else if (targetUserId) {
            cacheKey = `${CACHE_KEY_PREFIX}userid:${targetUserId}`;
        } else if (targetEmail) {
            cacheKey = `${CACHE_KEY_PREFIX}email:${targetEmail}`;
        } else {
            cacheKey = `${CACHE_KEY_PREFIX}${session.user.id}`;
        }

        // Try cache first
        const cached = await getCache<{
            user: Record<string, unknown>;
            stats: Record<string, unknown> | null;
        }>(cacheKey);
        if (cached) {
            const response = NextResponse.json(cached);
            response.headers.set('X-Cache', 'HIT');
            return response;
        }

        // Admin lookup for any user by githubUsername, userId, or email
        if (isAdminLookup) {
            let whereClause;
            if (githubUsername) {
                whereClause = eq(user.githubUsername, githubUsername);
            } else if (targetUserId) {
                whereClause = eq(user.id, targetUserId);
            } else if (targetEmail) {
                whereClause = eq(user.email, targetEmail);
            }

            type UserWithGSoC = typeof user.$inferSelect & { statusTag?: string | null; gsocStage?: string | null; gsocProgress?: string | null };
            const [targetUser] = await db
                .select()
                .from(user)
                .where(whereClause!)
                .limit(1) as unknown as [UserWithGSoC];

            if (!targetUser) {
                return NextResponse.json({ error: 'User not found' }, { status: 404 });
            }

            // Get stats for the target user (only if GitHub connected)
            let stats = null;
            if (targetUser.githubConnected) {
                const [userStatsData] = await db
                    .select()
                    .from(userStats)
                    .where(eq(userStats.userId, targetUser.id))
                    .limit(1);
                stats = userStatsData || null;
            }

            const result = {
                user: {
                    id: targetUser.id,
                    name: targetUser.name,
                    email: targetUser.email,
                    emailVerified: targetUser.emailVerified,
                    image: targetUser.image,
                    createdAt: targetUser.createdAt,
                    updatedAt: targetUser.updatedAt,
                    githubUsername: targetUser.githubUsername,
                    githubConnected: targetUser.githubConnected,
                    lastGithubSync: targetUser.lastGithubSync,
                    bio: targetUser.bio,
                    website: targetUser.website,
                    isPremium: targetUser.isPremium,
                    premiumExpiresAt: targetUser.premiumExpiresAt,
                    premiumPlanType: targetUser.premiumPlanType,
                    location: targetUser.location,
                    twitterHandle: targetUser.twitterHandle,
                    bannerUrl: targetUser.bannerUrl,
                    statusTag: targetUser.statusTag,
                    gsocStage: targetUser.gsocStage,
                    gsocProgress: targetUser.gsocProgress,
                    emailProductUpdates: targetUser.emailProductUpdates ?? true,
                },
                stats
            };

            // Cache the result
            await setCache(cacheKey, result, CACHE_TTL);

            const response = NextResponse.json(result);
            response.headers.set('X-Cache', 'MISS');
            return response;
        }

        // Regular flow: get current user's profile
        type UserWithGSoC = typeof user.$inferSelect & { statusTag?: string | null; gsocStage?: string | null; gsocProgress?: string | null };
        const [userData] = await db
            .select()
            .from(user)
            .where(eq(user.id, session.user.id))
            .limit(1) as unknown as [UserWithGSoC];

        if (!userData) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        // Get user stats if they exist (only if GitHub connected)
        let stats = null;
        if (userData.githubConnected) {
            const [userStatsData] = await db
                .select()
                .from(userStats)
                .where(eq(userStats.userId, session.user.id))
                .limit(1);
            stats = userStatsData || null;
        }

        // Latest subscription row (current period first). Legacy one-time
        // buyers have a row without dodopaySubscriptionId.
        const [subRow] = await db
            .select({
                planType: subscriptions.planType,
                status: subscriptions.status,
                startDate: subscriptions.startDate,
                endDate: subscriptions.endDate,
                cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
                cancelledAt: subscriptions.cancelledAt,
                dodopaySubscriptionId: subscriptions.dodopaySubscriptionId,
            })
            .from(subscriptions)
            .where(eq(subscriptions.userId, session.user.id))
            .orderBy(desc(subscriptions.endDate))
            .limit(1);

        const result = {
            user: {
                id: userData.id,
                name: userData.name,
                email: userData.email,
                emailVerified: userData.emailVerified,
                image: userData.image,
                createdAt: userData.createdAt,
                updatedAt: userData.updatedAt,
                githubUsername: userData.githubUsername,
                githubConnected: userData.githubConnected,
                lastGithubSync: userData.lastGithubSync,
                bio: userData.bio,
                isPremium: userData.isPremium,
                premiumExpiresAt: userData.premiumExpiresAt,
                premiumPlanType: userData.premiumPlanType,
                website: userData.website,
                location: userData.location,
                twitterHandle: userData.twitterHandle,
                bannerUrl: userData.bannerUrl,
                statusTag: userData.statusTag,
                gsocStage: userData.gsocStage,
                gsocProgress: userData.gsocProgress,
                emailProductUpdates: userData.emailProductUpdates ?? true,
            },
            subscription: subRow ?? null,
            stats
        };

        // Cache the result
        await setCache(cacheKey, result, CACHE_TTL);

        const response = NextResponse.json(result);
        response.headers.set('X-Cache', 'MISS');
        return response;
    } catch (error) {
        console.error('Error fetching user profile:', error);
        return NextResponse.json(
            { error: 'Failed to fetch profile' },
            { status: 500 }
        );
    }
}

export async function PUT(request: NextRequest) {
    try {
        const session = await auth.api.getSession({ headers: request.headers });

        if (!session?.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const {
            githubUsername,
            name,
            bio,
            website,
            location,
            twitterHandle,
            statusTag,
            gsocStage,
            gsocProgress,
            emailProductUpdates,
        } = body;

        if (typeof name === 'string' && name.trim().length > PROFILE_LIMITS.name) {
            return NextResponse.json({ error: `Name must be at most ${PROFILE_LIMITS.name} characters` }, { status: 400 });
        }
        if (typeof bio === 'string' && bio.length > PROFILE_LIMITS.bio) {
            return NextResponse.json({ error: `Bio must be at most ${PROFILE_LIMITS.bio} characters` }, { status: 400 });
        }
        if (typeof website === 'string' && website.length > PROFILE_LIMITS.website) {
            return NextResponse.json({ error: `Website must be at most ${PROFILE_LIMITS.website} characters` }, { status: 400 });
        }
        if (typeof location === 'string' && location.length > PROFILE_LIMITS.location) {
            return NextResponse.json({ error: `Location must be at most ${PROFILE_LIMITS.location} characters` }, { status: 400 });
        }
        if (typeof twitterHandle === 'string' && twitterHandle.length > PROFILE_LIMITS.twitterHandle) {
            return NextResponse.json({ error: `Twitter handle must be at most ${PROFILE_LIMITS.twitterHandle} characters` }, { status: 400 });
        }
        if (typeof statusTag === 'string' && statusTag.length > PROFILE_LIMITS.statusTag) {
            return NextResponse.json({ error: `Status tag must be at most ${PROFILE_LIMITS.statusTag} characters` }, { status: 400 });
        }
        if (typeof gsocStage === 'string' && gsocStage.length > PROFILE_LIMITS.gsocStage) {
            return NextResponse.json({ error: `Stage must be at most ${PROFILE_LIMITS.gsocStage} characters` }, { status: 400 });
        }

        // Validate GitHub username format if provided
        if (githubUsername && !/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(githubUsername)) {
            return NextResponse.json(
                { error: 'Invalid GitHub username format' },
                { status: 400 }
            );
        }

        // Check if GitHub username is already taken by another user
        if (githubUsername) {
            const [existingUser] = await db
                .select()
                .from(user)
                .where(eq(user.githubUsername, githubUsername))
                .limit(1);

            if (existingUser && existingUser.id !== session.user.id) {
                return NextResponse.json(
                    { error: 'GitHub username already connected to another account' },
                    { status: 409 }
                );
            }
        }

        // Update user profile
        const updateData: {
            name?: string;
            bio?: string;
            website?: string;
            location?: string;
            twitterHandle?: string;
            statusTag?: string;
            gsocStage?: string | null;
            gsocProgress?: string | null;
            githubUsername?: string;
            githubConnected?: boolean;
            emailProductUpdates?: boolean;
            updatedAt: Date;
        } = {
            updatedAt: new Date()
        };

        if (typeof name === 'string') {
            const trimmedName = name.trim();
            if (trimmedName.length > 0) {
                updateData.name = trimmedName;
            }
        }
        if (bio !== undefined) updateData.bio = bio;
        if (website !== undefined) updateData.website = website;
        if (location !== undefined) updateData.location = location;
        if (twitterHandle !== undefined) updateData.twitterHandle = twitterHandle;
        if (statusTag !== undefined) updateData.statusTag = statusTag;
        if (gsocStage !== undefined) updateData.gsocStage = gsocStage;
        if (gsocProgress !== undefined) updateData.gsocProgress = gsocProgress;
        if (emailProductUpdates !== undefined) {
            if (typeof emailProductUpdates !== 'boolean') {
                return NextResponse.json(
                    { error: 'emailProductUpdates must be a boolean' },
                    { status: 400 }
                );
            }
            updateData.emailProductUpdates = emailProductUpdates;
        }

        // Fetch existing profile to get previous githubUsername for cache invalidation
        const [existingProfile] = await db
            .select({ githubUsername: user.githubUsername })
            .from(user)
            .where(eq(user.id, session.user.id))
            .limit(1);
        const previousGithubUsername = existingProfile?.githubUsername;

        // SECURITY: githubUsername / githubConnected may only be set via OAuth
        // (connect-github / GitHub callback). Reject free-form claims from the body.
        if (githubUsername !== undefined && githubUsername !== null && githubUsername !== '') {
            const claimed = String(githubUsername).trim();
            if (
                claimed &&
                claimed.toLowerCase() !== (previousGithubUsername || '').toLowerCase()
            ) {
                return NextResponse.json(
                    {
                        error:
                            'GitHub username can only be linked via GitHub OAuth. Use Connect GitHub.',
                    },
                    { status: 400 },
                );
            }
        }

        await db.update(user).set(updateData).where(eq(user.id, session.user.id));
        // Invalidate all possible cache keys
        // 1. Always invalidate the session-based key
        await deleteCache(`${CACHE_KEY_PREFIX}${session.user.id}`);

        // 2. Invalidate old github username key if it existed
        if (previousGithubUsername) {
            await deleteCache(`${CACHE_KEY_PREFIX}github:${previousGithubUsername}`);
        }

        const [updatedUser] = await db
            .select()
            .from(user)
            .where(eq(user.id, session.user.id))
            .limit(1);

        return NextResponse.json({
            success: true,
            user: {
                id: updatedUser.id,
                name: updatedUser.name,
                email: updatedUser.email,
                emailVerified: updatedUser.emailVerified,
                image: updatedUser.image,
                createdAt: updatedUser.createdAt,
                updatedAt: updatedUser.updatedAt,
                githubUsername: updatedUser.githubUsername,
                githubConnected: updatedUser.githubConnected,
                lastGithubSync: updatedUser.lastGithubSync,
                bio: updatedUser.bio,
                isPremium: updatedUser.isPremium,
                premiumExpiresAt: updatedUser.premiumExpiresAt,
                premiumPlanType: updatedUser.premiumPlanType,
                website: updatedUser.website,
                location: updatedUser.location,
                twitterHandle: updatedUser.twitterHandle,
                bannerUrl: updatedUser.bannerUrl,
                statusTag: updatedUser.statusTag,
                emailProductUpdates: updatedUser.emailProductUpdates ?? true,
            }
        });
    } catch (error) {
        console.error('Error updating user profile:', error);
        return NextResponse.json(
            { error: 'Failed to update profile' },
            { status: 500 }
        );
    }
}
