interface CloudflareEnv {
  STATE: import('@cloudflare/workers-types').DurableObjectNamespace;
  ASSETS: import('@cloudflare/workers-types').Fetcher;
  IMAGES: import('@cloudflare/workers-types').ImagesBinding;
  VINEXT_KV_CACHE: import('@cloudflare/workers-types').KVNamespace;
  HYPERDRIVE: import('@cloudflare/workers-types').Hyperdrive;
  JOBS: import('@cloudflare/workers-types').Workflow<import('../lib/cron/workflow').JobPayload>;
  APP_ENV: 'local' | 'preview' | 'production';
  CRON_SECRET: string;
  SENTRY_DSN?: string;
}

declare module 'cloudflare:workers' {
  export const DurableObject: typeof import('@cloudflare/workers-types').CloudflareWorkersModule.DurableObject;
  export const WorkflowEntrypoint: typeof import('@cloudflare/workers-types').CloudflareWorkersModule.WorkflowEntrypoint;
  export type WorkflowEvent<T> = import('@cloudflare/workers-types').CloudflareWorkersModule.WorkflowEvent<T>;
  export type WorkflowStep = import('@cloudflare/workers-types').CloudflareWorkersModule.WorkflowStep;
}

declare module 'virtual:vinext-worker-entry' {
  const handler: { fetch(request: Request, env: CloudflareEnv, ctx: import('@cloudflare/workers-types').ExecutionContext): Promise<Response> };
  export default handler;
}
