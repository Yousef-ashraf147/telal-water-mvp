"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, PackageSearch } from "lucide-react";

/**
 * not-found.tsx cannot read route params, and the header-based guesses (x-invoke-path, referer)
 * are not populated here — the English 404 came out in Arabic. usePathname is the one source
 * that is always correct, so the copy is chosen on the client from the real URL.
 */
export function NotFoundBody() {
  const pathname = usePathname() ?? "";
  const seg = pathname.split("/")[1];

  // A path with no locale prefix (/nope) genuinely has no language context, so both are
  // offered rather than guessing. An unmatched path under /en still falls through to the root
  // not-found, which is why this has to read the URL rather than rely on the segment.
  if (seg !== "ar" && seg !== "en") {
    return (
      <section className="notfound-page">
        <p className="notfound-code" aria-hidden="true">404</p>
        <h1>لم نجد هذه الصفحة · Page not found</h1>
        <p>
          الرابط غير صحيح أو لم يعد متاحًا.
          <br />
          That link is not valid or is no longer available.
        </p>
        <div className="notfound-actions">
          <Link className="primary-button" href="/ar"><Home size={17} /> الصفحة الرئيسية</Link>
          <Link className="secondary-button" href="/en"><Home size={17} /> English home</Link>
        </div>
      </section>
    );
  }

  const isArabic = seg === "ar";
  const locale = seg;

  return (
    <section className="notfound-page">
      <p className="notfound-code" aria-hidden="true">404</p>
      <h1>{isArabic ? "لم نجد هذه الصفحة" : "We could not find that page"}</h1>
      <p>
        {isArabic
          ? "قد يكون الرابط قديمًا أو مكتوبًا بشكل غير صحيح. يمكنك العودة إلى الرئيسية أو تصفح منتجاتنا."
          : "The link may be out of date or mistyped. Head back home, or browse the products."}
      </p>
      <div className="notfound-actions">
        <Link className="primary-button" href={`/${locale}`}>
          <Home size={17} /> {isArabic ? "الصفحة الرئيسية" : "Go home"}
        </Link>
        <Link className="secondary-button" href={`/${locale}/products`}>
          <PackageSearch size={17} /> {isArabic ? "تصفح المنتجات" : "Browse products"}
        </Link>
      </div>
    </section>
  );
}
