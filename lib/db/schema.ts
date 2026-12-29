import { pgTable, text, timestamp, boolean, integer, decimal, foreignKey, uniqueIndex, index } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),

  // Admin flag
  isAdmin: boolean('is_admin').notNull().default(false),

  // GitHub Integration
  githubUsername: text('github_username').unique(),
  githubConnected: boolean('github_connected').notNull().default(false),
  lastGithubSync: timestamp('last_github_sync'),

  isPremium: boolean('is_premium').default(false),
  premiumExpiresAt: timestamp('premium_expires_at'),
  premiumPlanType: text('premium_plan_type'), // 'monthly' | 'sixmonth' | 'yearly'
  premiumGrantedBy: text('premium_granted_by'), // Admin user ID who granted premium
  dodopayCustomerId: text('dodopay_customer_id'), // Dodo Payments customer, for portal access

  // User Profile
  bio: text('bio'),
  website: text('website'),
  location: text('location'),
  twitterHandle: text('twitter_handle'),
  bannerUrl: text('banner_url'),
  statusTag: text('status_tag'),
  // GSoC applicant journey
  gsocStage: text('gsoc_stage'), // 'exploring' | 'applying' | 'selected' | 'coding' | 'alumni'
  gsocProgress: text('gsoc_progress'), // JSON string: { completed: string[], updatedAt?: string }

  // Email preferences — product updates / changelog (default on)
  emailProductUpdates: boolean('email_product_updates').notNull().default(true),
});

// Admin audit log for security tracking
export const adminAuditLog = pgTable('admin_audit_log', {
  id: text('id').primaryKey(),
  adminId: text('admin_id').notNull().references(() => user.id),
  targetUserId: text('target_user_id').notNull().references(() => user.id),
  action: text('action').notNull(), // grant_premium, revoke_premium, etc.
  details: text('details'), // JSON string with additional info
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const payments = pgTable('payments', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id),
  dodopayPaymentId: text('dodopay_payment_id').notNull().unique(),
  amount: integer('amount').notNull(), // in paise/cents
  currency: text('currency').default('INR'),
  status: text('status').notNull(), // pending, completed, failed, refunded
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const featuredProjectBooking = pgTable('featured_project_booking', {
  id: text('id').primaryKey(),
  source: text('source').notNull(), // open-source | closed-source
  tier: text('tier').notNull(), // oss_top | oss_second | closed_source
  slotKey: text('slot_key').notNull(),
  status: text('status').notNull(), // checkout_pending | payment_processing | active | checkout_failed
  projectName: text('project_name').notNull(),
  category: text('category').notNull(),
  projectUrl: text('project_url').notNull(),
  description: text('description').notNull(),
  logoUrl: text('logo_url'),
  contactName: text('contact_name').notNull(),
  contactEmail: text('contact_email').notNull(),
  amount: integer('amount').notNull(), // USD cents; one-time 30-day listing
  currency: text('currency').notNull().default('USD'),
  dodoCheckoutSessionId: text('dodo_checkout_session_id').unique(),
  dodoPaymentId: text('dodo_payment_id').unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
}, (table) => ({
  tierStatusExpiryIdx: index('featured_project_booking_tier_status_expiry_idx')
    .on(table.tier, table.status, table.expiresAt),
  statusExpiryIdx: index('featured_project_booking_status_expiry_idx')
    .on(table.status, table.expiresAt),
}));

export const subscriptions = pgTable('subscriptions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id),
  startDate: timestamp('start_date').notNull(),
  // Current billing period end (= Dodo next_billing_date). For legacy one-time
  // rows this is the date premium was purchased until.
  endDate: timestamp('end_date').notNull(),
  isActive: boolean('is_active').default(true),
  paymentId: text('payment_id'),
  // Unique: Dodo webhook redeliveries must never create duplicate rows for one
  // subscription (multiple NULLs allowed, so legacy one-time rows are fine).
  dodopaySubscriptionId: text('dodopay_subscription_id').unique(),
  createdAt: timestamp('created_at').defaultNow(),

  // Recurring subscription model
  planType: text('plan_type'), // 'monthly' | 'yearly' (legacy one-time rows may be 'sixmonth')
  status: text('status'), // raw Dodo lifecycle status: pending|active|on_hold|paused|cancelled|failed|expired
  currentPeriodStart: timestamp('current_period_start'), // = previous_billing_date
  dodopayCustomerId: text('dodopay_customer_id'),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false),
  cancelledAt: timestamp('cancelled_at'),
});

// Organizations table for grouping PRs/Issues
export const organization = pgTable("organization", {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// Tracked Pull Requests table
export const trackedPr = pgTable("tracked_pr", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),

  // GitHub PR Data
  prNumber: integer('pr_number').notNull(),
  repoOwner: text('repo_owner').notNull(),
  repoName: text('repo_name').notNull(),
  title: text('title').notNull(),
  state: text('state').notNull(), // open, closed, merged
  url: text('url').notNull(),

  // Custom fields
  customName: text('custom_name'),
  notes: text('notes'),
  priority: text('priority'), // low, medium, high, critical

  // GitHub metadata (cached)
  author: text('author'),
  authorAvatar: text('author_avatar'),
  additions: integer('additions'),
  deletions: integer('deletions'),
  changedFiles: integer('changed_files'),
  labels: text('labels'), // JSON string
  isCreatedByUser: boolean('is_created_by_user').notNull().default(false),
  isValidForLeaderboard: boolean('is_valid_for_leaderboard').notNull().default(false), // Validated open source contribution
  invalidReason: text('invalid_reason'), // Reason for invalid leaderboard PR

  // Latest activity preview
  latestActivityType: text('latest_activity_type'), // comment, review, commit, state_change
  latestActivityMessage: text('latest_activity_message'),
  latestActivityAuthor: text('latest_activity_author'),
  latestActivityAt: timestamp('latest_activity_at'),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  lastSyncedAt: timestamp('last_synced_at'),
  lastViewedAt: timestamp('last_viewed_at') // Track when user last viewed this PR
});

// Tracked Issues table
export const trackedIssue = pgTable("tracked_issue", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'set null' }),

  // GitHub Issue Data
  issueNumber: integer('issue_number').notNull(),
  repoOwner: text('repo_owner').notNull(),
  repoName: text('repo_name').notNull(),
  title: text('title').notNull(),
  state: text('state').notNull(), // open, closed
  url: text('url').notNull(),

  // Custom fields
  customName: text('custom_name'),
  notes: text('notes'),
  priority: text('priority'), // low, medium, high, critical

  // GitHub metadata (cached)
  author: text('author'),
  authorAvatar: text('author_avatar'),
  labels: text('labels'), // JSON string
  commentsCount: integer('comments_count'),
  isCreatedByUser: boolean('is_created_by_user').notNull().default(false),

  // AI Analysis fields
  aiAnalysisSummary: text('ai_analysis_summary'),
  aiComplexityScore: integer('ai_complexity_score'), // 1-10 scale
  aiSuggestedLabels: text('ai_suggested_labels'), // JSON string
  aiAnalyzedAt: timestamp('ai_analyzed_at'),

  // Latest activity preview
  latestActivityType: text('latest_activity_type'), // comment, state_change, label_change
  latestActivityMessage: text('latest_activity_message'),
  latestActivityAuthor: text('latest_activity_author'),
  latestActivityAt: timestamp('latest_activity_at'),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  lastSyncedAt: timestamp('last_synced_at'),
  lastViewedAt: timestamp('last_viewed_at') // Track when user last viewed this issue
});

// Comments table for user notes on PRs/Issues
export const prIssueComment = pgTable("pr_issue_comment", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),

  // Can be linked to either PR or Issue
  trackedPrId: text('tracked_pr_id').references(() => trackedPr.id, { onDelete: 'cascade' }),
  trackedIssueId: text('tracked_issue_id').references(() => trackedIssue.id, { onDelete: 'cascade' }),

  content: text('content').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

export const session = pgTable("session", {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  deviceLabel: text('device_label'),
  location: text('location'),
  revokedAt: timestamp('revoked_at'),
  lastActiveAt: timestamp('last_active_at'),
});

export const account = pgTable("account", {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull()
});

export const verification = pgTable("verification", {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at'),
  updatedAt: timestamp('updated_at')
});

// Contributors table - track GitHub contributors across repositories
export const contributor = pgTable("contributor", {
  id: text('id').primaryKey(),
  githubUsername: text('github_username').notNull().unique(),
  githubId: integer('github_id').notNull().unique(),

  // Profile data (auto-imported from GitHub)
  name: text('name'),
  avatarUrl: text('avatar_url'),
  bio: text('bio'),
  company: text('company'),
  location: text('location'),
  blog: text('blog'),
  twitterUsername: text('twitter_username'),

  // Contribution stats
  totalCommits: integer('total_commits').default(0),
  totalPRs: integer('total_prs').default(0),
  totalIssues: integer('total_issues').default(0),
  totalReviews: integer('total_reviews').default(0),
  contributionScore: integer('contribution_score').default(0), // Weighted score for leaderboard

  // GitHub API data
  followersCount: integer('followers_count').default(0),
  publicRepos: integer('public_repos').default(0),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  lastSyncedAt: timestamp('last_synced_at')
});

// Bounty Issues - special issues with monetary rewards
export const bountyIssue = pgTable("bounty_issue", {
  id: text('id').primaryKey(),
  organizationWebsite: text('organization_website'),
  createdBy: text('created_by').notNull().references(() => user.id, { onDelete: 'cascade' }),

  // Issue reference
  issueUrl: text('issue_url').notNull(),
  repoOwner: text('repo_owner').notNull(),
  repoName: text('repo_name').notNull(),
  issueNumber: integer('issue_number').notNull(),
  title: text('title').notNull(),
  description: text('description'),

  // Bounty details
  bountyAmount: decimal('bounty_amount', { precision: 10, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('USD'),
  status: text('status').notNull().default('open'), // open, claimed, completed, paid, cancelled

  // Payment & assignment
  assignedTo: text('assigned_to'), // GitHub username
  claimedBy: text('claimed_by').references(() => user.id),
  claimedAt: timestamp('claimed_at'),
  completedAt: timestamp('completed_at'),
  paidAt: timestamp('paid_at'),

  // Requirements
  requirements: text('requirements'), // JSON string with detailed requirements
  difficulty: text('difficulty'), // easy, medium, hard, expert
  estimatedHours: integer('estimated_hours'),
  tags: text('tags'), // JSON array

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at')
});

// Custom Templates - PR/Issue templates per org or standalone
export const customTemplate = pgTable("custom_template", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').references(() => organization.id, { onDelete: 'cascade' }),

  // Template metadata
  name: text('name').notNull(),
  description: text('description'),
  type: text('type').notNull(), // 'pr' or 'issue'

  // Template content (Markdown)
  content: text('content').notNull(),

  // Settings
  isDefault: boolean('is_default').default(false), // Auto-apply to new items
  isPublic: boolean('is_public').default(false), // Share with community

  // Usage tracking
  usageCount: integer('usage_count').default(0),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// User GitHub Tokens - allow users to contribute their own tokens
export const userGithubToken = pgTable("user_github_token", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),

  // Token (encrypted)
  tokenEncrypted: text('token_encrypted').notNull(),
  tokenHash: text('token_hash').notNull().unique(), // For deduplication

  // Token metadata
  scopes: text('scopes'), // JSON array of scopes
  rateLimit: integer('rate_limit'),
  rateLimitRemaining: integer('rate_limit_remaining'),
  rateLimitReset: timestamp('rate_limit_reset'),

  // Status
  isActive: boolean('is_active').default(true),
  lastUsedAt: timestamp('last_used_at'),
  errorCount: integer('error_count').default(0), // Track failures

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// GSOC Organizations - track Google Summer of Code participating orgs
export const gsocOrganization = pgTable("gsoc_organization", {
  id: text('id').primaryKey(),

  // Organization info
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  website: text('website'),
  logoUrl: text('logo_url'),

  // GitHub info
  githubOrg: text('github_org'),
  githubUrl: text('github_url'),

  // GSOC participation
  participationYears: text('participation_years'), // JSON array of years
  totalYears: integer('total_years').default(0),
  totalProjects: integer('total_projects').default(0),

  // Technologies
  technologies: text('technologies'), // JSON array
  topics: text('topics'), // JSON array

  // Contact
  contactEmail: text('contact_email'),
  ircChannel: text('irc_channel'),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// GSOC Projects - individual projects per org per year
export const gsocProject = pgTable("gsoc_project", {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => gsocOrganization.id, { onDelete: 'cascade' }),

  // Project details
  year: integer('year').notNull(),
  title: text('title').notNull(),
  description: text('description'),

  // Student & mentor info
  studentName: text('student_name'),
  studentGithub: text('student_github'),
  mentorNames: text('mentor_names'), // JSON array

  // Project links
  projectUrl: text('project_url'),
  repoUrl: text('repo_url'),

  // Status
  status: text('status'), // accepted, completed, failed

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// User Stats - aggregated statistics for leaderboard
export const userStats = pgTable("user_stats", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }).unique(),
  githubUsername: text('github_username').notNull(),

  // PR Statistics
  totalPRs: integer('total_prs').notNull().default(0),
  mergedPRs: integer('merged_prs').notNull().default(0),
  openPRs: integer('open_prs').notNull().default(0),
  closedPRs: integer('closed_prs').notNull().default(0),

  // Issue Statistics
  totalIssues: integer('total_issues').notNull().default(0),
  closedIssues: integer('closed_issues').notNull().default(0),
  openIssues: integer('open_issues').notNull().default(0),

  // Code Contribution Statistics
  totalAdditions: integer('total_additions').notNull().default(0),
  totalDeletions: integer('total_deletions').notNull().default(0),
  totalCommits: integer('total_commits').notNull().default(0),

  // Contribution Score (weighted)
  contributionScore: integer('contribution_score').notNull().default(0),

  // Metadata
  lastSyncedAt: timestamp('last_synced_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// Issue Watch Rules - Premium feature for watching organizations/technologies
export const issueWatchRule = pgTable("issue_watch_rule", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),

  // Watch criteria
  name: text('name').notNull(), // User-friendly name like "React Good First Issues"
  type: text('type').notNull(), // 'organization' or 'technology'

  // For organization watch
  githubOrgs: text('github_orgs'), // JSON array e.g., ["facebook", "vercel"]
  orgOperator: text('org_operator').notNull().default('OR'), // 'AND' or 'OR'

  // For technology watch
  technologies: text('technologies'), // JSON array e.g., ["react", "typescript"]
  techOperator: text('tech_operator').notNull().default('OR'), // 'AND' or 'OR'

  // Filters
  labels: text('labels'), // JSON array e.g., ["good first issue", "help wanted"]
  labelOperator: text('label_operator').notNull().default('AND'), // 'AND' or 'OR'
  excludeLabels: text('exclude_labels'), // JSON array e.g., ["wontfix"]
  minStars: integer('min_stars'), // Minimum repo stars

  // Notification settings
  notifyInApp: boolean('notify_in_app').notNull().default(true),
  notifyEmail: boolean('notify_email').notNull().default(false),
  digestFrequency: text('digest_frequency').notNull().default('instant'), // instant, daily, weekly

  // Status
  isActive: boolean('is_active').notNull().default(true),
  lastCheckedAt: timestamp('last_checked_at'),

  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
});

// Issue Alerts - Discovered issues matching watch rules
export const issueAlert = pgTable("issue_alert", {
  id: text('id').primaryKey(),
  watchRuleId: text('watch_rule_id').notNull().references(() => issueWatchRule.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),

  // Issue details
  repoOwner: text('repo_owner').notNull(),
  repoName: text('repo_name').notNull(),
  issueNumber: integer('issue_number').notNull(),
  issueTitle: text('issue_title').notNull(),
  issueUrl: text('issue_url').notNull(),
  issueBody: text('issue_body'),

  // Metadata
  labels: text('labels'), // JSON array
  repoStars: integer('repo_stars'),
  repoLanguage: text('repo_language'),

  // Notification status
  isRead: boolean('is_read').notNull().default(false),
  isBookmarked: boolean('is_bookmarked').notNull().default(false),
  notifiedAt: timestamp('notified_at'),
  emailSent: boolean('email_sent').notNull().default(false),

  // Issue metadata
  issueCreatedAt: timestamp('issue_created_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow()
});

// GSoC Proposal Drafts - user owned, org-aware, for Proposal Builder feature
// Optimized: denorm org name for fast lists, JSON for structured content + checklist
export const gsocProposal = pgTable("gsoc_proposal", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  gsocOrgSlug: text('gsoc_org_slug').notNull(), // e.g. "pal-robotics" or lower name key
  gsocOrgName: text('gsoc_org_name'), // denormalized for perf in lists
  year: integer('year'),
  title: text('title').notNull(),
  content: text('content').notNull(), // markdown or JSON string of sections
  checklistState: text('checklist_state'), // JSON string { "item-id": boolean }
  isPublic: boolean('is_public').notNull().default(false), // for community templates
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
}, (table) => [
  foreignKey({
    columns: [table.userId],
    foreignColumns: [user.id],
    name: "gsoc_proposal_user_id_user_id_fk"
  }).onDelete("cascade"),
]);

// GSoC Alumni/Community Tips - small UGC, admin approved, tagged
export const gsocTip = pgTable("gsoc_tip", {
  id: text('id').primaryKey(),
  gsocOrgSlug: text('gsoc_org_slug'), // null = general tip
  year: integer('year'),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  submittedBy: text('submitted_by').notNull().references(() => user.id, { onDelete: 'cascade' }),
  approved: boolean('approved').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow()
}, (table) => [
  foreignKey({
    columns: [table.submittedBy],
    foreignColumns: [user.id],
    name: "gsoc_tip_submitted_by_user_id_fk"
  }).onDelete("cascade"),
]);

// Dedicated Community Forum posts (simple posts, optional org mention)
export const forumPost = pgTable("forum_post", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  orgSlug: text('org_slug'),
  imageUrl: text('image_url'), // for uploaded image, like twitter media
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (table) => [
  foreignKey({
    columns: [table.userId],
    foreignColumns: [user.id],
    name: "forum_post_user_id_user_id_fk"
  }).onDelete("cascade"),
]);

export const forumLike = pgTable("forum_like", {
  id: text('id').primaryKey(),
  postId: text('post_id').notNull().references(() => forumPost.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [
  foreignKey({
    columns: [table.postId],
    foreignColumns: [forumPost.id],
    name: "forum_like_post_id_forum_post_id_fk"
  }).onDelete("cascade"),
  foreignKey({
    columns: [table.userId],
    foreignColumns: [user.id],
    name: "forum_like_user_id_user_id_fk"
  }).onDelete("cascade"),
]);

export const forumRepost = pgTable("forum_repost", {
  id: text('id').primaryKey(),
  postId: text('post_id').notNull().references(() => forumPost.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [
  foreignKey({
    columns: [table.postId],
    foreignColumns: [forumPost.id],
    name: "forum_repost_post_id_forum_post_id_fk"
  }).onDelete("cascade"),
  foreignKey({
    columns: [table.userId],
    foreignColumns: [user.id],
    name: "forum_repost_user_id_user_id_fk"
  }).onDelete("cascade"),
]);

export const forumDislike = pgTable("forum_dislike", {
  id: text('id').primaryKey(),
  postId: text('post_id').notNull().references(() => forumPost.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [
  foreignKey({
    columns: [table.postId],
    foreignColumns: [forumPost.id],
    name: "forum_dislike_post_id_forum_post_id_fk"
  }).onDelete("cascade"),
  foreignKey({
    columns: [table.userId],
    foreignColumns: [user.id],
    name: "forum_dislike_user_id_user_id_fk"
  }).onDelete("cascade"),
]);


// Export schema for Better Auth
export const ossistantChat = pgTable("ossistant_chat", {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id),
  title: text('title').notNull().default('New Chat'),
  model: text('model').notNull().default('openai/gpt-4o-mini'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const ossistantMessage = pgTable("ossistant_message", {
  id: text('id').primaryKey(),
  chatId: text('chat_id').notNull().references(() => ossistantChat.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  content: text('content').notNull(),
  sources: text('sources'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Public OSS project submissions for Top OSS list (mirrors OSS.json entry shape). */
export const ossSubmission = pgTable("oss_submission", {
  id: text('id').primaryKey(),
  company: text('company').notNull(),
  repo: text('repo').notNull(), // owner/name
  logo: text('logo'),
  overrideLogo: text('override_logo').notNull().default('no'), // "yes" | "no"
  email: text('email'),
  status: text('status').notNull().default('pending'), // pending | accepted | rejected
  rejectionReason: text('rejection_reason'),
  reviewedAt: timestamp('reviewed_at'),
  reviewedBy: text('reviewed_by'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

/**
 * Claimed OSS projects — verified ownership via GitHub (owner match or admin perms).
 */
export const claimedProject = pgTable("claimed_project", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  repoFullName: text("repo_full_name").notNull().unique(),
  githubUsername: text("github_username").notNull(),
  verificationMethod: text("verification_method").notNull(),
  status: text("status").notNull().default("verified"),
  claimedAt: timestamp("claimed_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Marketplace / hiring listings — only claim holders can post. */
export const marketplaceJob = pgTable("marketplace_job", {
  id: text("id").primaryKey(),
  claimedProjectId: text("claimed_project_id")
    .notNull()
    .references(() => claimedProject.id, { onDelete: "cascade" }),
  postedByUserId: text("posted_by_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  companyName: text("company_name").notNull(),
  employmentType: text("employment_type").notNull().default("full-time"),
  location: text("location"),
  isRemote: boolean("is_remote").notNull().default(true),
  salaryMin: integer("salary_min"),
  salaryMax: integer("salary_max"),
  salaryCurrency: text("salary_currency").default("USD"),
  skills: text("skills"),
  contactEmail: text("contact_email"),
  contactUrl: text("contact_url"),
  applyUrl: text("apply_url"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Repo Analyzer daily usage tracking (privacy-first: URL + IP only, no code stored).
 * Used for Free (3/day) vs Premium (44/day) quotas. Rows older than ~2 days are pruned.
 * Apply via `pnpm db:push` or migration `drizzle/0024_analysis_request.sql`.
 */
export const analysisRequest = pgTable("analysis_request", {
  id: text("id").primaryKey(),
  ip: text("ip").notNull(),
  repoUrl: text("repo_url").notNull(),
  userId: text("user_id"), // optional; dashboard flow always sets for logged-in users
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * User-saved OSS repositories (Top OSS / repo detail bookmarks).
 * Apply via `pnpm db:push` or migration `drizzle/0030_oss_repo_bookmark.sql`.
 */
export const ossRepoBookmark = pgTable(
  "oss_repo_bookmark",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** owner/repo lowercase */
    repoFullName: text("repo_full_name").notNull(),
    repoOwner: text("repo_owner").notNull(),
    repoName: text("repo_name").notNull(),
    /** Snapshot fields for list UI without re-fetching GitHub */
    description: text("description"),
    language: text("language"),
    stargazersCount: integer("stargazers_count"),
    logoUrl: text("logo_url"),
    htmlUrl: text("html_url"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("oss_repo_bookmark_user_repo_uidx").on(
      t.userId,
      t.repoFullName,
    ),
  ],
);

/**
 * Custom issue timelines — user-picked repo lists for scrolling issues.
 * Free: 1 timeline, Premium: 5. Max 7 repos per timeline.
 * Apply via `pnpm db:push` or migration `drizzle/0032_custom_timeline.sql`.
 */
export const customTimeline = pgTable(
  "custom_timeline",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("custom_timeline_user_name_uidx").on(t.userId, t.name)],
);

export const customTimelineRepo = pgTable(
  "custom_timeline_repo",
  {
    id: text("id").primaryKey(),
    timelineId: text("timeline_id")
      .notNull()
      .references(() => customTimeline.id, { onDelete: "cascade" }),
    /** owner/repo lowercase */
    repoFullName: text("repo_full_name").notNull(),
    repoOwner: text("repo_owner").notNull(),
    repoName: text("repo_name").notNull(),
    description: text("description"),
    language: text("language"),
    stargazersCount: integer("stargazers_count"),
    logoUrl: text("logo_url"),
    htmlUrl: text("html_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("custom_timeline_repo_timeline_repo_uidx").on(
      t.timelineId,
      t.repoFullName,
    ),
  ],
);

/**
 * Ossium GitHub Selfbot — per-repo installation (configured from dashboard only).
 * Apply via `pnpm db:push` or migration `drizzle/0025_ossium_bot.sql`.
 */
export const botInstallation = pgTable("bot_installation", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  repoFullName: text("repo_full_name").notNull().unique(), // owner/repo lowercase
  repoOwner: text("repo_owner").notNull(),
  repoName: text("repo_name").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  maintainerName: text("maintainer_name"), // used for {{maintainer}} placeholder
  /** GitHub login of installer — skip events from this user to avoid command loops */
  installerGithubLogin: text("installer_github_login"),
  webhookId: integer("webhook_id"), // GitHub webhook id when auto-created
  webhookSecret: text("webhook_secret").notNull(),
  githubAppInstallationId: integer("github_app_installation_id"),
  lastEventAt: timestamp("last_event_at"),
  /** Last skip/error about token (e.g. no_token) for dashboard health */
  lastTokenError: text("last_token_error"),
  lastTokenErrorAt: timestamp("last_token_error_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Reusable message bodies with optional @mentions (JSON string array). */
export const botMessageTemplate = pgTable("bot_message_template", {
  id: text("id").primaryKey(),
  installationId: text("installation_id")
    .notNull()
    .references(() => botInstallation.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  content: text("content").notNull(),
  /** Optional default association: welcome/goodbye event key or null for library-only */
  eventType: text("event_type"),
  mentions: text("mentions"), // JSON array e.g. ["@user", "@org/team"]
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Per-event on/off + active template.
 * eventType keys: issue_opened, pr_opened, pr_merged, pr_closed,
 * issue_closed, issue_closed_via_pr
 */
export const botEventConfig = pgTable(
  "bot_event_config",
  {
    id: text("id").primaryKey(),
    installationId: text("installation_id")
      .notNull()
      .references(() => botInstallation.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    category: text("category").notNull(), // 'welcome' | 'goodbye'
    enabled: boolean("enabled").notNull().default(true),
    templateId: text("template_id").references(() => botMessageTemplate.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bot_event_config_install_event_uidx").on(
      t.installationId,
      t.eventType,
    ),
  ],
);

/** Comment shorthand → canned reply (e.g. /guide). */
export const botCustomCommand = pgTable(
  "bot_custom_command",
  {
    id: text("id").primaryKey(),
    installationId: text("installation_id")
      .notNull()
      .references(() => botInstallation.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // without leading slash preferred; we normalize
    response: text("response").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bot_custom_command_install_name_uidx").on(
      t.installationId,
      t.name,
    ),
  ],
);

/** Tracks first issue / PR / any contribution per GitHub user on a repo. */
export const botContributor = pgTable(
  "bot_contributor",
  {
    id: text("id").primaryKey(),
    installationId: text("installation_id")
      .notNull()
      .references(() => botInstallation.id, { onDelete: "cascade" }),
    githubUsername: text("github_username").notNull(),
    firstIssueAt: timestamp("first_issue_at"),
    firstPrAt: timestamp("first_pr_at"),
    firstContributionAt: timestamp("first_contribution_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bot_contributor_install_user_uidx").on(
      t.installationId,
      t.githubUsername,
    ),
  ],
);

/** Idempotency for GitHub webhook deliveries. */
export const botProcessedDelivery = pgTable("bot_processed_delivery", {
  id: text("id").primaryKey(),
  deliveryId: text("delivery_id").notNull().unique(),
  installationId: text("installation_id").references(() => botInstallation.id, {
    onDelete: "set null",
  }),
  eventName: text("event_name"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Full transparency log — every bot action (posts, skips, command replies, errors).
 * Apply via `pnpm db:push` or migration `drizzle/0026_bot_activity_log.sql`.
 */
export const botActivityLog = pgTable("bot_activity_log", {
  id: text("id").primaryKey(),
  installationId: text("installation_id")
    .notNull()
    .references(() => botInstallation.id, { onDelete: "cascade" }),
  /** message_posted | command_reply | command_trigger_deleted | skipped | error | webhook */
  kind: text("kind").notNull(),
  /** success | skipped | failed */
  status: text("status").notNull(),
  /** issue_opened, pr_merged, command:guide, etc. */
  eventType: text("event_type"),
  /** GitHub webhook event name: issues, pull_request, issue_comment */
  githubEvent: text("github_event"),
  githubUsername: text("github_username"),
  issueNumber: integer("issue_number"),
  prNumber: integer("pr_number"),
  title: text("title"),
  /** Body the bot posted (or would have posted) */
  messageBody: text("message_body"),
  /**
   * GitHub comment ids exceed 32-bit int (e.g. 5033284800).
   * Store as text so we never overflow Postgres integer / JS issues.
   */
  githubCommentId: text("github_comment_id"),
  targetUrl: text("target_url"),
  deliveryId: text("delivery_id"),
  skipReason: text("skip_reason"),
  errorMessage: text("error_message"),
  /** Extra JSON metadata if needed */
  meta: text("meta"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const schema = {
  user,
  account,
  session,
  verification,
  organization,
  trackedPr,
  trackedIssue,
  prIssueComment,
  contributor,
  bountyIssue,
  userStats,
  customTemplate,
  userGithubToken,
  gsocOrganization,
  gsocProject,
  adminAuditLog,
  payments,
  featuredProjectBooking,
  subscriptions,
  issueWatchRule,
  issueAlert,
  gsocProposal,
  gsocTip,
  forumPost,
  forumLike,
  forumRepost,
  forumDislike,
  ossistantChat,
  ossistantMessage,
  ossSubmission,
  claimedProject,
  marketplaceJob,
  analysisRequest,
  botInstallation,
  botMessageTemplate,
  botEventConfig,
  botCustomCommand,
  botContributor,
  botProcessedDelivery,
  botActivityLog,
  ossRepoBookmark,
  customTimeline,
  customTimelineRepo,
};
