import { createRequire } from "node:module";
import vinext from "vinext";
import { defineConfig, type Plugin } from "vite";
import hostingConfig from "./.openai/hosting.json";
import { sites } from "./build/sites-vite-plugin";

/**
 * The MongoDB driver reaches punycode via
 * mongodb-connection-string-url -> whatwg-url -> tr46, which calls `require("punycode/")`.
 * The trailing slash forces the npm package rather than the Node builtin, and workerd has no
 * `require`, so the worker throws at module-load time.
 *
 * A `resolve.alias` entry is not enough here: the Cloudflare plugin runs its own `rsc` and
 * `ssr` environments, which do not inherit the top-level resolve config. A pre-enforced
 * resolveId hook applies to every environment, so the specifier is rewritten to punycode's
 * ESM build and bundled normally.
 */
function punycodeEsm(): Plugin {
  const require = createRequire(import.meta.url);
  let resolved: string | null = null;
  return {
    name: "telal:punycode-esm",
    enforce: "pre",
    resolveId(source) {
      if (source !== "punycode/" && source !== "punycode") return null;
      resolved ??= require.resolve("punycode/punycode.es6.js");
      return resolved;
    },
  };
}

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  "00000000-0000-4000-8000-000000000000";

const { d1, r2 } = hostingConfig;

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_date: "2026-05-22",
  compatibility_flags: ["nodejs_compat"],
  // Safe production defaults. Credentials remain Worker secrets; these non-secret values are
  // versioned so a deployment can never accidentally fall back to demo orders.
  vars: {
    ORDER_DEMO_MODE: "false",
    // Keep the public catalogue visible during a short MongoDB outage. Checkout still validates
    // every SKU and current category price against MongoDB before accepting an order.
    CATALOG_SEED_FALLBACK: "true",
    ORDER_NOTIFICATION_EMAIL: "a.zaky@telalwater.com",
    EMAIL_FROM: "Telal Water <noreply@telalwater.com>",
    EMAIL_REPLY_TO: "a.zaky@telalwater.com",
    // Verified live through Cloudflare Queue + Resend before enabling signup enforcement.
    REQUIRE_EMAIL_VERIFICATION: "true",
  },
  assets: { binding: "ASSETS", directory: "./public" },
  observability: {
    enabled: true,
    logs: { enabled: true, head_sampling_rate: 1 },
  },
  images: { binding: "IMAGES" },
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "site-creator-d1",
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  // Product and brand media uploaded through the admin UI. Static assets committed under
  // public/ keep being served by the ASSETS binding; only runtime uploads go here, because
  // Workers static assets are immutable between deploys.
  r2_buckets: [
    { binding: "MEDIA", bucket_name: "telal-bucket" },
    ...(r2 ? [{ binding: r2, bucket_name: "site-creator-r2" }] : []),
  ],
  // Independent namespaces keep authentication, checkout and media traffic from consuming one
  // another's allowance. The Worker keys each limit by the connecting client IP.
  ratelimits: [
    { name: "AUTH_RATE_LIMITER", namespace_id: "1001", simple: { limit: 10, period: 60 as const } },
    { name: "ORDER_RATE_LIMITER", namespace_id: "1002", simple: { limit: 6, period: 60 as const } },
    { name: "ADMIN_RATE_LIMITER", namespace_id: "1003", simple: { limit: 30, period: 60 as const } },
  ],
  queues: {
    producers: [
      { binding: "NOTIFICATION_QUEUE", queue: "telal-notifications" },
    ],
    consumers: [
      {
        queue: "telal-notifications",
        max_batch_size: 5,
        max_batch_timeout: 5,
        max_retries: 5,
        dead_letter_queue: "telal-notifications-dlq",
        retry_delay: 60,
      },
    ],
  },
  triggers: {
    crons: ["*/5 * * * *"],
  },
};

export default defineConfig(async () => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  // The driver's URL parser chain must be bundled, not externalized. Left external, rolldown
  // emits a runtime `require("punycode/")`, which workerd cannot satisfy.
  const driverChain = [
    "mongodb",
    "mongodb-connection-string-url",
    "whatwg-url",
    "tr46",
    "punycode",
    "@better-auth/mongo-adapter",
  ];

  // Pre-bundling must stay ON: the driver is CJS, and excluding it from the optimizer breaks
  // Vite's CJS module runner in the worker environment. The punycode specifier is fixed at its
  // source instead - see patches/tr46+5.1.1.patch.
  const bundleForWorkerd = {
    resolve: { noExternal: driverChain },
  };

  return {
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    environments: { rsc: bundleForWorkerd, ssr: bundleForWorkerd },
    plugins: [
      punycodeEsm(),
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
