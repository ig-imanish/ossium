# Ossium

Ossium helps developers discover open-source repositories and issues, track contributions, explore GSoC opportunities, and use community and AI-assisted tools. The hosted service is at [ossium.in](https://ossium.in); this repository contains its web application and Cloudflare Worker.

## Stack and requirements

Next.js App Router, React, TypeScript, vinext/Vite on Cloudflare Workers, PostgreSQL with Drizzle, Better Auth, and Cloudflare KV, Images, Hyperdrive, Durable Objects. Integrations include GitHub, Cloudinary, Resend, and OpenRouter. Use Node 22.13+ and pnpm 11.25+.

## Install and configure

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
cp .dev.vars.example .dev.vars
```

Fill in the values for the integrations you use. `.env.local` supplies build-time public values; `.dev.vars` supplies local Worker secrets. Both are ignored by Git. The committed `wrangler.jsonc` has local emulator bindings and account-specific remote bindings; contributors deploying their own instance must configure their own Cloudflare resources and secrets. A PostgreSQL database is required for data-backed features. Review migrations before running `pnpm db:migrate`.

## Run and verify

```sh
pnpm dev
```

In another terminal, or after stopping the development server, run:

```sh
pnpm content:generate
pnpm lint
pnpm typecheck
pnpm test:markdown-negotiation
pnpm test:agent-skills
pnpm test:worker
pnpm build:local
pnpm start
```

`pnpm dev` starts the local Worker on port 3000. `pnpm build` targets the configured production environment; use `pnpm build:local` for a local build. See scripts in `package.json` for other supported tasks. Local startup and integration features need valid service credentials and Cloudflare bindings.

## Project structure

- `app/`: pages and API routes
- `components/`: UI components
- `lib/`: application services and shared utilities
- `drizzle/`: database schema and migrations
- `workers/`, `worker.ts`: Worker runtime and state
- `scripts/`: build, maintenance, and test scripts
- `public/`, `content/`, `data/`: static assets and content
- `docs/`: deployment and operational documentation

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Contributors ♥️ Thanks

We extend our gratitude to all our numerous contributors.

<br/>

<a href="https://github.com/ig-imanish/ossium/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ig-imanish/ossium&max=400&columns=20" />
</a>

## License

Licensed under the MIT License, Copyright © 2026-present Ossium
