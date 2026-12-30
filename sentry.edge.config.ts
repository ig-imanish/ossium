import * as Sentry from "@sentry/nextjs";

const isDevelopment = process.env.NODE_ENV === "development";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment:
    process.env.APP_ENV === "local"
      ? "development"
      : (process.env.APP_ENV ?? (isDevelopment ? "development" : "production")),
  tracesSampleRate: isDevelopment ? 1.0 : 0.1,
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});
