/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import {
  deliverNotificationJob,
  recoverPendingOrderNotifications,
} from "../app/lib/notification-queue";
import {
  isNotificationJob,
  retryDelaySeconds,
  type NotificationJob,
} from "../app/lib/notification-job";

function imageOutputFormat(format: string): ImageOutputOptions["format"] {
  switch (format) {
    case "jpg":
    case "jpeg":
    case "image/jpeg":
      return "image/jpeg";
    case "png":
    case "image/png":
      return "image/png";
    case "gif":
    case "image/gif":
      return "image/gif";
    case "avif":
    case "image/avif":
      return "image/avif";
    case "rgb":
    case "rgba":
      return format;
    default:
      return "image/webp";
  }
}

async function enforceRateLimit(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  // Local development has one synthetic client identity, so browser retries and auth smoke
  // tests can exhaust the shared bucket and lock every developer out. Production still passes
  // through the Cloudflare bindings below.
  if (
    import.meta.env.DEV &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1")
  ) {
    return null;
  }
  const pathname = url.pathname;
  const isMutation = request.method !== "GET" && request.method !== "HEAD";
  const client = request.headers.get("cf-connecting-ip") ?? "local";
  const limiter = pathname.startsWith("/api/auth/") && isMutation
    ? env.AUTH_RATE_LIMITER
    : pathname.startsWith("/api/account/") && isMutation
      ? env.AUTH_RATE_LIMITER
    : pathname === "/api/orders" && request.method === "POST"
      ? env.ORDER_RATE_LIMITER
      : pathname.startsWith("/api/admin/") && isMutation
        ? env.ADMIN_RATE_LIMITER
        : pathname.startsWith("/api/staff/") && isMutation
          ? env.ADMIN_RATE_LIMITER
        : pathname === "/api/staff/orders/export" && request.method === "GET"
        ? env.ADMIN_RATE_LIMITER
        : null;
  if (!limiter) return null;

  const { success } = await limiter.limit({ key: `${pathname}:${client}` });
  if (success) return null;
  return Response.json(
    { error: "Too many requests. Please wait a minute and try again." },
    { status: 429, headers: { "retry-after": "60", "cache-control": "no-store" } },
  );
}

async function serveMedia(request: Request, env: Env, key: string): Promise<Response> {
  const object = await env.MEDIA.get(key, {
    onlyIf: request.headers,
    range: request.headers,
  });
  if (!object) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", object.httpMetadata?.cacheControl ?? "public, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  if (request.method === "HEAD") return new Response(null, { status: 200, headers });
  return new Response("body" in object ? object.body : null, {
    status: "body" in object ? 200 : 412,
    headers,
  });
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Keep one canonical hostname. Both custom domains reach this Worker, and the redirect
    // preserves the full path and query string while consolidating every search signal.
    if (url.hostname.toLowerCase() === "www.telalwater.com") {
      url.hostname = "telalwater.com";
      return Response.redirect(url, 308);
    }

    const limited = await enforceRateLimit(request, env);
    if (limited) return limited;

    if (
      (request.method === "GET" || request.method === "HEAD") &&
      url.pathname.startsWith("/media/uploads/")
    ) {
      return serveMedia(request, env, url.pathname.slice(1));
    }

    if (url.pathname === "/_vinext/image") {
      // Cloudflare supplies ASSETS and IMAGES in production, but the local preview may not.
      // Redirect a valid local image path to its original asset so cached optimizer URLs never crash HMR.
      const assets = env.ASSETS;
      const images = env.IMAGES;
      if (!assets || !images) {
        const imagePath = url.searchParams.get("url")?.replaceAll("\\", "/");
        if (!imagePath || !imagePath.startsWith("/") || imagePath.startsWith("//")) {
          return new Response("Invalid image URL", { status: 400 });
        }
        return Response.redirect(new URL(imagePath, request.url), 307);
      }

      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => assets.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await images
            .input(body)
            .transform(width > 0 ? { width } : {})
            .output({ format: imageOutputFormat(format), quality });
          return result.response();
        },
      }, allowedWidths);
    }

    // The locale segment sits below the root layout. Pass it as a trusted internal header so
    // crawlers receive the correct server-rendered html lang/dir values without client scripts.
    const appHeaders = new Headers(request.headers);
    appHeaders.set("x-telal-locale", url.pathname === "/en" || url.pathname.startsWith("/en/") ? "en" : "ar");
    const appRequest = new Request(request, { headers: appHeaders });
    return handler.fetch(appRequest, { ASSETS: env.ASSETS }, ctx);
  },

  async queue(batch: MessageBatch<unknown>): Promise<void> {
    await Promise.all(
      batch.messages.map(async (message) => {
        if (!isNotificationJob(message.body)) {
          console.error(JSON.stringify({
            message: "invalid notification queue payload",
            id: message.id,
          }));
          message.ack();
          return;
        }
        const job: NotificationJob = message.body;
        try {
          const result = await deliverNotificationJob(job);
          console.log(JSON.stringify({
            message: "notification processed",
            kind: job.kind,
            template: job.template,
            provider: result.provider,
            status: result.status,
          }));
          if (result.status === "failed" && message.attempts < 5) {
            console.warn(JSON.stringify({
              message: "notification retry scheduled",
              kind: job.kind,
              template: job.template,
              attempts: message.attempts,
            }));
            message.retry({ delaySeconds: retryDelaySeconds(message.attempts) });
            return;
          }
          message.ack();
        } catch (error) {
          console.error(JSON.stringify({
            message: "notification consumer failed",
            id: message.id,
            attempts: message.attempts,
            error: error instanceof Error ? error.message : "Unknown error",
          }));
          message.retry({ delaySeconds: retryDelaySeconds(message.attempts) });
        }
      }),
    );
  },

  scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): void {
    ctx.waitUntil(
      recoverPendingOrderNotifications(env.NOTIFICATION_QUEUE)
        .then((count) => {
          if (count > 0) {
            console.log(JSON.stringify({
              message: "notification outbox recovered",
              count,
            }));
          }
        })
        .catch((error) => {
          console.error(JSON.stringify({
            message: "notification outbox recovery failed",
            error: error instanceof Error ? error.message : "Unknown error",
          }));
        }),
    );
  },
} satisfies ExportedHandler<Env>;

export default worker;
