/**
 * OSS Perks catalog — free tools, credits, and services for open-source projects.
 * Source: oss-perks.md (awesome-oss-perks)
 */

export type OssPerk = {
  name: string;
  url: string;
  description: string;
};

export type OssPerkCategory = {
  id: string;
  title: string;
  perks: OssPerk[];
};

export const OSS_PERK_CATEGORIES: OssPerkCategory[] = [
  {
    "id": "ai-and-machine-learning",
    "title": "AI & Machine Learning",
    "perks": [
      {
        "name": "Anthropic",
        "url": "https://claude.com/contact-sales/claude-for-oss",
        "description": "Anthropic provides 6 months of free Claude Max 20x to open-source maintainers and contributors as a thank-you for keeping the ecosystem running."
      },
      {
        "name": "CodeRabbit",
        "url": "https://www.coderabbit.ai/blog/coderabbit-commits-1-million-to-open-source",
        "description": "CodeRabbit provides free AI-driven code reviews for public repositories on GitHub and GitLab, backed by a $1 million commitment to open-source sponsorships."
      },
      {
        "name": "GitHub",
        "url": "https://docs.github.com/en/copilot/managing-copilot/managing-copilot-as-an-individual-subscriber/managing-your-github-copilot-pro-subscription/getting-free-access-to-copilot-pro-as-a-student-teacher-or-maintainer",
        "description": "GitHub provides free Copilot Pro access to maintainers of popular open-source repositories, enabling AI-assisted coding at no cost."
      },
      {
        "name": "Greptile",
        "url": "https://www.greptile.com/open-source",
        "description": "Free AI code review for open source projects. Non-commercial projects with MIT, Apache, or GPL licenses get full access to Greptile's GitHub PR review bot at no cost."
      },
      {
        "name": "OpenAI",
        "url": "https://openai.com/form/codex-for-oss/",
        "description": "OpenAI offers 6 months of free ChatGPT Pro with Codex access, API credits, and conditional Codex Security access for open-source maintainers."
      },
      {
        "name": "OpenAI",
        "url": "https://openai.com/form/codex-open-source-fund/",
        "description": "A $1 million grant initiative providing one-time API credit grants of up to $25,000 for open source projects integrating Codex CLI or OpenAI models — separate from the Codex for Open Source subscription benefit."
      },
      {
        "name": "Pullfrog",
        "url": "https://pullfrog.com/for-oss",
        "description": "Pullfrog aims to cover model costs for impactful open source projects by providing unlimited Kimi K2.6 usage."
      },
      {
        "name": "Sourcery",
        "url": "https://sourcery.ai/pricing",
        "description": "Free AI-powered code reviews for open source projects on public repositories, with full Pro-tier functionality including IDE integration and security scans."
      },
      {
        "name": "Tembo",
        "url": "https://www.tembo.io/oss",
        "description": "Tembo offers free access to its platform for open-source projects with OSI-approved licenses."
      }
    ]
  },
  {
    "id": "analytics",
    "title": "Analytics",
    "perks": [
      {
        "name": "OpenPanel",
        "url": "https://openpanel.dev/open-source",
        "description": "OpenPanel offers free analytics for open-source projects with up to 2.5 million events per month, full feature access, and unlimited team members."
      },
      {
        "name": "PostHog",
        "url": "https://posthog.com/startups",
        "description": "Free credits for small open-source projects covering product analytics, session replay, feature flags, error tracking, and more."
      },
      {
        "name": "Sleek Anlytics",
        "url": "https://getsleek.io/oss",
        "description": "1 year of Pro plan"
      }
    ]
  },
  {
    "id": "ci-cd",
    "title": "CI/CD",
    "perks": [
      {
        "name": "Blacksmith",
        "url": "https://www.blacksmith.sh/pricing#oss",
        "description": "Free high-performance GitHub Actions runners for open source projects. Blacksmith provides 2x faster hardware and 4x faster cache downloads, currently supporting projects like Celery, Ladybird, Zen, and Limbo."
      },
      {
        "name": "CircleCI",
        "url": "https://circleci.com/open-source/",
        "description": "CircleCI provides generous free build credits for open-source projects on the Free Plan, covering Linux, Arm, Docker, macOS, and Windows builds."
      },
      {
        "name": "Semaphore",
        "url": "https://semaphore.io/open-source",
        "description": "Free unlimited CI/CD minutes for open source projects with four parallel Linux machines and one macOS machine, plus build badges and secret management."
      }
    ]
  },
  {
    "id": "communication",
    "title": "Communication",
    "perks": [
      {
        "name": "Zulip",
        "url": "https://zulip.com/for/open-source/",
        "description": "Zulip Cloud Standard is free for open-source projects, providing organized team chat with topics, full message history, and powerful integrations."
      }
    ]
  },
  {
    "id": "credentials-and-secrets",
    "title": "Credentials & Secrets",
    "perks": [
      {
        "name": "1Password",
        "url": "https://github.com/1Password/for-open-source",
        "description": "1Password provides a free Teams account to open-source projects, enabling secure storage and sharing of credentials, API tokens, SSH keys, and secrets."
      }
    ]
  },
  {
    "id": "developer-tools",
    "title": "Developer Tools",
    "perks": [
      {
        "name": "Algolia",
        "url": "https://www.algolia.com/for-open-source",
        "description": "Free or discounted Algolia plans for qualifying open-source and non-profit projects, including 200,000 records and 200,000 search requests per month."
      },
      {
        "name": "Atlassian",
        "url": "https://www.atlassian.com/software/views/open-source-license-request",
        "description": "Free Atlassian Standard cloud products including Rovo, Jira, Confluence, Trello, Bitbucket, and more for qualifying open-source projects."
      },
      {
        "name": "Cal.com",
        "url": "https://cal.com/help/event-types/sponsor",
        "description": "Cal.com sponsors open source projects with free access to their scheduling platform. Projects must display a 'Book us with Cal.com' banner in their README and website footer."
      },
      {
        "name": "Crowdin",
        "url": "https://crowdin.com/page/open-source-project-setup-request",
        "description": "Free localization platform for open source projects with an OSI-approved license, including translation memory, glossaries, 700+ integrations, and GitHub/GitLab/Bitbucket sync."
      },
      {
        "name": "cubic",
        "url": "https://cubic.dev",
        "description": "The leading AI code review platform – used by teams like Resend, n8n, Better Auth, and thousands of other open source teams."
      },
      {
        "name": "GitBook",
        "url": "https://docs.gitbook.com/account-management/plans/apply-for-the-non-profit-open-source-plan",
        "description": "Free Community plan for open source projects with access to all Ultimate features (except SAML SSO), GitHub/GitLab sync, unlimited contributors, and no hosting fees."
      },
      {
        "name": "GitLab",
        "url": "https://about.gitlab.com/solutions/open-source/",
        "description": "GitLab provides free Ultimate-tier features and 50,000 compute minutes for qualifying open-source projects through the GitLab for Open Source Program."
      },
      {
        "name": "JetBrains",
        "url": "https://www.jetbrains.com/community/opensource/",
        "description": "JetBrains offers free All Products Pack subscriptions for open-source project core teams, covering all JetBrains IDEs for development."
      },
      {
        "name": "Mintlify",
        "url": "https://www.mintlify.com/oss-program",
        "description": "Non-commercial open source projects get Mintlify's Pro plan for free (normally $300/month), including custom domains, advanced analytics, API playground, AI chat, and version control."
      },
      {
        "name": "Sanity",
        "url": "https://www.sanity.io/docs/open-source-plan",
        "description": "Sanity offers its Growth plan for free to non-monetized open source projects, including 3 datasets, 25 users, SAML SSO, and no credit card required as long as you stay within quotas."
      },
      {
        "name": "Stainless",
        "url": "https://stainless.com/pricing",
        "description": "Free Starter plan (normally $79/mo per generator) for qualifying non-commercial open-source projects, including SDK, documentation site, and MCP server generation from OpenAPI specs."
      },
      {
        "name": "Webclaw",
        "url": "https://webclaw.io/oss",
        "description": "webclaw for OSS gives open-source builders 100,000 free web-scraping credits a month, a feature on webclaw.io, and a direct line to the team. You ship the tool. Your users find webclaw."
      }
    ]
  },
  {
    "id": "funding",
    "title": "Funding",
    "perks": [
      {
        "name": "Microsoft",
        "url": "https://github.com/microsoft/foss-fund",
        "description": "The Microsoft FOSS Fund provides a direct way for Microsoft engineers to participate in the nomination and selection process to sponsor open source projects they are passionate about."
      }
    ]
  },
  {
    "id": "hosting-and-deployment",
    "title": "Hosting & Deployment",
    "perks": [
      {
        "name": "Netlify",
        "url": "https://www.netlify.com/open-source/",
        "description": "Netlify offers a dedicated Open Source plan with generous credits, unlimited team members, and free production deploys for qualifying projects."
      },
      {
        "name": "Vercel",
        "url": "https://vercel.com/open-source-program",
        "description": "Vercel provides platform credits, community support, and an OSS Starter Pack with third-party credits to power open-source projects."
      }
    ]
  },
  {
    "id": "infrastructure",
    "title": "Infrastructure",
    "perks": [
      {
        "name": "Cloudflare",
        "url": "https://www.cloudflare.com/en-gb/lp/project-alexandria/",
        "description": "Project Alexandria provides recurring annual credits for open-source projects, including Zero Trust access, R2 storage, Workers, Pages, and plan upgrades."
      },
      {
        "name": "Convex",
        "url": "https://www.convex.dev/open-source-program",
        "description": "Convex sponsors open-source developers building tools, frameworks, and apps that strengthen the ecosystem with free Pro credits, swag, and direct community support."
      },
      {
        "name": "DigitalOcean",
        "url": "https://digitalocean.com/open-source/credits-for-projects",
        "description": "Annual credit grants for open source projects tiered by GitHub stars, from $60/year (100+ stars) to $20,000/year (10,000+ stars), plus swag, co-marketing, and direct access to the open source team."
      },
      {
        "name": "Docker",
        "url": "https://docs.docker.com/docker-hub/repos/manage/trusted-content/dsos-program/",
        "description": "The Docker-Sponsored Open Source (DSOS) Program provides verified badges, repository logo customization, insights and analytics, Docker Scout access, and removal of rate limiting for open-source projects."
      },
      {
        "name": "Neon",
        "url": "https://neon.com/programs/open-source",
        "description": "Up to $5,000 in annual Neon credits for open source projects that use Postgres, plus cash payouts through GitHub Sponsorships and promotional support to Neon's 1M+ developer community."
      },
      {
        "name": "Upstash",
        "url": "https://upstash.com/open-source",
        "description": "Upstash supports open-source projects with monthly credit grants, direct technical support, and co-marketing opportunities."
      }
    ]
  },
  {
    "id": "monitoring-and-observability",
    "title": "Monitoring & Observability",
    "perks": [
      {
        "name": "12happy",
        "url": "https://www.12hpy.com/open-source",
        "description": "12happy gives eligible open-source projects its Pro plan at no cost for 12 months, renewed each year while the project is active: 20 monitors checked as often as every 60 seconds, up to 3 status pages, and every alert channel except SMS. Visual monitors are not included."
      },
      {
        "name": "Datadog",
        "url": "https://www.datadoghq.com/partner/open-source/",
        "description": "Free Datadog accounts for open source projects providing cloud observability and security monitoring. Used by the Apache Software Foundation, Python Software Foundation, ElectronJS, Ruby, and Linux Mint."
      },
      {
        "name": "Sentry",
        "url": "https://sentry.io/for/open-source/",
        "description": "Sentry provides free error tracking and performance monitoring for open-source projects with generous usage limits and no term limit."
      },
      {
        "name": "Unstatus",
        "url": "https://unstatus.app/oss",
        "description": "Unstatus Scale plan for qualifying open-source projects."
      }
    ]
  },
  {
    "id": "security",
    "title": "Security",
    "perks": [
      {
        "name": "Codacy",
        "url": "https://www.codacy.com/pricing",
        "description": "Free Team plan forever for open source projects, with full cloud platform access including PR integration, quality gates, and security scanning across 49 supported languages."
      },
      {
        "name": "Code Climate",
        "url": "https://codeclimate.com/quality/pricing",
        "description": "Free forever for all open source projects. Code Climate (now Qlty) provides code coverage, maintainability analysis, linting, and auto-formatting with unlimited contributors."
      },
      {
        "name": "DeepSource",
        "url": "https://deepsource.com/pricing",
        "description": "Free static analysis, SAST, code coverage, and automated code reviews for open source projects with unlimited public repositories and unlimited team members."
      },
      {
        "name": "SignPath",
        "url": "https://signpath.io/solutions/open-source-community",
        "description": "Open-source projects can apply for a free code signing certificate through the SignPath Foundation, with secure signing, pipeline integrity, and full audit trails at no cost."
      },
      {
        "name": "Snyk",
        "url": "https://snyk.io/open-source/",
        "description": "Snyk provides full Enterprise License access with unlimited usage for open-source projects, covering vulnerability scanning, dependency analysis, and security advisories."
      },
      {
        "name": "Socket",
        "url": "https://x.com/feross/status/2039744122261778502",
        "description": "The Socket for Open Source program offers a free Team plan to open source maintainers to protect their projects from supply chain attacks."
      },
      {
        "name": "SonarSource",
        "url": "https://www.sonarsource.com/open-source-editions/sonarqube-cloud/",
        "description": "Free static analysis for open-source projects on SonarQube Cloud, with unlimited members, feature branch analysis, and custom quality standards."
      }
    ]
  },
  {
    "id": "support",
    "title": "Support",
    "perks": [
      {
        "name": "Cossistant",
        "url": "https://cossistant.com/open-source-program",
        "description": "Free Cossistant Pro plan for open source projects, including credits, a dofollow listing, guest blog posts, and integration support."
      }
    ]
  },
  {
    "id": "testing",
    "title": "Testing",
    "perks": [
      {
        "name": "Argos",
        "url": "https://argos-ci.com/docs/open-source",
        "description": "Free visual regression testing for open source projects. Argos sponsors qualifying OSS projects with full access to their visual testing platform in exchange for a README badge."
      },
      {
        "name": "BrowserStack",
        "url": "https://www.browserstack.com/open-source",
        "description": "BrowserStack provides lifetime access to its full testing platform for open-source projects, including cross-browser, real device, and visual testing."
      },
      {
        "name": "Chromatic",
        "url": "https://chromatic.com/docs/open-source",
        "description": "Free visual testing plan for qualifying open source projects, built by the Storybook team. Includes 35,000 Chrome snapshots per month with cross-browser testing across Chrome, Firefox, Safari, and Edge."
      },
      {
        "name": "Codecov",
        "url": "https://about.codecov.io/for/open-source/",
        "description": "Free forever code coverage for open source projects with unlimited public repositories, PR comments, status checks, and API access. Trusted by over 60,000 OSS projects."
      },
      {
        "name": "Coveralls",
        "url": "https://coveralls.io/",
        "description": "Free forever code coverage tracking for open source projects with support for C/C++, Go, Java, JavaScript, Python, Ruby, PHP, .NET, and more."
      }
    ]
  }
];

export const OSS_PERKS_TOTAL = OSS_PERK_CATEGORIES.reduce(
  (sum, c) => sum + c.perks.length,
  0,
);
