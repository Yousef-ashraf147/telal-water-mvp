"use client";

/**
 * Full-screen feedback for a redirect the router cannot cover.
 *
 * `loading.tsx` only fires for soft navigations inside the App Router. Auth redirects use a
 * full document load, because the server components must be re-rendered with the new session
 * cookie — and during that load React is gone, so no Suspense boundary can show anything.
 * This overlay is painted before the navigation starts and stays until the browser swaps the
 * document, which keeps the feedback continuous rather than leaving a frozen page.
 */
export function RouteTransition({ label }: { label: string }) {
  return (
    <div className="route-transition" role="status" aria-live="assertive">
      <div className="route-transition-card">
        <span className="route-spinner" aria-hidden="true" />
        <p>{label}</p>
      </div>
    </div>
  );
}
