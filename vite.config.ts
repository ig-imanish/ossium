import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { sentryCloudflareVitePlugin } from "@sentry/cloudflare/vite";
import { sentryVitePlugin } from "@sentry/bundler-plugins/vite";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";

export default defineConfig(({ command }) => {
  if (command === 'build' && (process.env.CI || process.env.WRANGLER_CI_OVERRIDE_NAME) &&
      !['production', 'preview'].includes(process.env.CLOUDFLARE_ENV || '')) {
    throw new Error('CI builds require a Cloudflare environment. Run pnpm build:production or pnpm build:preview.');
  }
  return {
  plugins: [
    vinext({
      cache: { data: kvDataAdapter() },
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      configPath: "wrangler.jsonc",
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
    sentryCloudflareVitePlugin(),
    sentryVitePlugin({
      org: "ossium",
      project: "ossium",
      authToken: process.env.SENTRY_AUTH_TOKEN || undefined,
      sourcemaps: { delete: true },
    }),
  ],
  };
});
