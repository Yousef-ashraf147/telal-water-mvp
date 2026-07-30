import { withAuthorization } from "@/app/lib/authz";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type ImageKind = { extension: "png" | "jpg" | "webp" | "gif"; contentType: string };

function detectImage(bytes: Uint8Array): ImageKind | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { extension: "png", contentType: "image/png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { extension: "jpg", contentType: "image/jpeg" };
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return { extension: "webp", contentType: "image/webp" };
  }
  if (
    bytes.length >= 6 &&
    ["GIF87a", "GIF89a"].includes(String.fromCharCode(...bytes.slice(0, 6)))
  ) {
    return { extension: "gif", contentType: "image/gif" };
  }
  return null;
}

export const POST = withAuthorization(async (user, request) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose an image file." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "Image must be between 1 byte and 5 MB." }, { status: 400 });
  }

  const body = await file.arrayBuffer();
  const kind = detectImage(new Uint8Array(body, 0, Math.min(body.byteLength, 16)));
  if (!kind) {
    return Response.json(
      { error: "Only real PNG, JPEG, WebP or GIF images are accepted." },
      { status: 400 },
    );
  }

  const key = `media/uploads/products/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${kind.extension}`;
  // Dynamic so Node-based SSR tests can import the route graph; the binding is resolved only
  // when this Cloudflare-only upload handler actually executes.
  const { env } = await import("cloudflare:workers");
  await env.MEDIA.put(key, body, {
    httpMetadata: {
      contentType: kind.contentType,
      cacheControl: "public, max-age=31536000, immutable",
      contentDisposition: "inline",
    },
    customMetadata: {
      uploadedBy: user.id,
      originalName: file.name.slice(0, 160),
    },
  });

  return Response.json(
    { url: `/${key}`, key, contentType: kind.contentType, size: file.size },
    { status: 201 },
  );
}, "ADMIN");
