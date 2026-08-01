import { getPublicProducts } from "@/app/lib/catalog-repo";
import type { Locale } from "@/app/lib/catalog";
import { localeUrl, SITE_ORIGIN } from "@/app/lib/seo";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value.replace(/[<>&'\"]/g, (character) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    "\"": "&quot;",
  })[character]!);
}

function sitemapEntry(path: string) {
  const localized = (locale: Locale) => localeUrl(locale, path);
  return (["ar", "en"] as Locale[]).map((locale) => [
    "  <url>",
    `    <loc>${escapeXml(localized(locale))}</loc>`,
    `    <xhtml:link rel="alternate" hreflang="ar-SA" href="${escapeXml(localized("ar"))}" />`,
    `    <xhtml:link rel="alternate" hreflang="en-SA" href="${escapeXml(localized("en"))}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(localized("ar"))}" />`,
    "  </url>",
  ].join("\n")).join("\n");
}

export async function GET() {
  const products = await getPublicProducts();
  const paths = ["", "/products", ...products.map((product) => `/products/${encodeURIComponent(product.slug)}`)];
  const xml = [
    "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
    "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:xhtml=\"http://www.w3.org/1999/xhtml\">",
    ...paths.map(sitemapEntry),
    "</urlset>",
    "",
  ].join("\n");

  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "content-location": `${SITE_ORIGIN}/sitemap.xml`,
    },
  });
}
