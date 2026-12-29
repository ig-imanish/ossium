import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const secretNames = [
  'BETTER_AUTH_SECRET', 'CRON_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET',
  'GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_CONNECT_CLIENT_ID', 'GITHUB_CONNECT_CLIENT_SECRET',
  'DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET',
  'MICROSOFT_TENANT_ID', 'GITHUB_TOKEN', 'ADMIN_EMAILS', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL',
  'CONTACT_EMAIL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET',
  'DODO_PAYMENTS_API_KEY', 'DODO_PAYMENTS_WEBHOOK_KEY', 'DODO_PAYMENTS_ENVIRONMENT',
  'DODO_PAYMENTS_RETURN_URL', 'DODO_FEATURED_OSS_TOP_PRODUCT_ID',
  'DODO_FEATURED_OSS_SECOND_PRODUCT_ID', 'DODO_FEATURED_CLOSED_PRODUCT_ID',
  'DODO_TEST_FEATURED_OSS_TOP_PRODUCT_ID', 'DODO_TEST_FEATURED_OSS_SECOND_PRODUCT_ID',
  'DODO_TEST_FEATURED_CLOSED_PRODUCT_ID',
];
const required = [
  'BETTER_AUTH_SECRET', 'CRON_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET',
  'GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'GITHUB_TOKEN', 'ADMIN_EMAILS',
  'RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY',
];
export const readEnv = file => fs.existsSync(file) ? parseEnv(fs.readFileSync(file, 'utf8')) : {};
const usable = value => typeof value === 'string' && value.length > 0 && !/^(replace|placeholder|re_replace)/i.test(value);
const writeEnv = (file, values) => fs.writeFileSync(file,
  '# Generated locally; ignored by Git. Never commit or share values.\n' +
  Object.entries(values).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n') + '\n', { mode: 0o600 });

function credentials(environment) {
  const development = readEnv('.env');
  const source = environment === 'production' ? readEnv('.env.production') : development;
  const secrets = Object.fromEntries(secretNames.filter(name => usable(source[name])).map(name => [name, source[name]]));
  // Existing shared media/AI accounts are the only deliberate production fallbacks.
  for (const name of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'OPENROUTER_API_KEY']) {
    if (!secrets[name] && usable(development[name])) secrets[name] = development[name];
  }
  return { secrets, source, development };
}

function wrangler(args, input) {
  const child = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args], {
    input, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
  });
  // Never print CLI failure bodies: providers may include submitted values.
  if (child.status !== 0) throw new Error(`Wrangler ${args.slice(0, 2).join(' ')} failed (exit ${child.status}); no secret values logged`);
  return child.stdout;
}

async function main() {
  const [action, environment, flag] = process.argv.slice(2);
  if (action === 'local') {
    const { secrets, development } = credentials('local');
    const previous = readEnv('.dev.vars');
    for (const name of ['BETTER_AUTH_SECRET', 'CRON_SECRET']) {
      secrets[name] = usable(previous[name]) ? previous[name] : randomBytes(32).toString('hex');
    }
    if (!usable(development.DATABASE_URL)) throw new Error('Development DATABASE_URL is missing from .env');
    secrets.DATABASE_URL = development.DATABASE_URL;
    secrets.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = development.DATABASE_URL;
    const missing = required.filter(name => !usable(secrets[name]));
    if (missing.length) throw new Error(`Missing local settings: ${missing.join(', ')}`);
    writeEnv('.dev.vars', secrets);
    const publicSettings = {};
    writeEnv('.env.local', { ...readEnv('.env.local'), ...publicSettings, NEXT_PUBLIC_APP_URL: 'http://localhost:3000' });
    console.log('Configured ignored .dev.vars and .env.local from development credentials; local auth/cron secrets are independent.');
    return;
  }
  if (!['check', 'sync'].includes(action) || !['preview', 'production'].includes(environment) || (flag && flag !== '--replace')) {
    throw new Error('Usage: cloudflare-env.mjs local | check <preview|production> | sync <preview|production> [--replace]');
  }
  const args = ['--config', 'wrangler.jsonc', '--env', environment];
  const listed = JSON.parse(wrangler(['secret', 'list', ...args]));
  const existing = new Set(listed.map(secret => secret.name));
  if (action === 'check') {
    const missing = required.filter(name => !existing.has(name));
    console.log(JSON.stringify({ environment, secretCount: existing.size, missing }, null, 2));
    if (missing.length) process.exitCode = 1;
    return;
  }
  const { secrets } = credentials(environment);
  const updates = {};
  for (const name of secretNames) {
    // Preserve independently generated remote secrets, including on --replace.
    if (['BETTER_AUTH_SECRET', 'CRON_SECRET'].includes(name)) {
      if (!existing.has(name)) updates[name] = randomBytes(32).toString('hex');
    } else if (usable(secrets[name]) && (flag === '--replace' || !existing.has(name))) {
      updates[name] = secrets[name];
    }
  }
  const missing = required.filter(name => !existing.has(name) && !updates[name]);
  if (missing.length) throw new Error(`Missing credentials: ${missing.join(', ')}`);
  if (Object.keys(updates).length) wrangler(['secret', 'bulk', ...args], JSON.stringify(updates));
  console.log(JSON.stringify({ environment, updatedNames: Object.keys(updates), preservedAuthAndCron: true }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
