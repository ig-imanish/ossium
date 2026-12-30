import {
  consoleLoggingIntegration,
  defineCloudflareOptions,
} from "@sentry/nextjs/cloudflare";

export default defineCloudflareOptions<CloudflareEnv>((env) => ({
  dsn: env.SENTRY_DSN,
  environment: env.APP_ENV === "local" ? "development" : env.APP_ENV,
  tracesSampleRate: env.APP_ENV === "production" ? 0.1 : 1.0,
  integrations: [
    consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
}));
