/**
 * Shown while a locale route's server components resolve. The shapes mirror the real layout so
 * content does not jump when it arrives. aria-busy + a polite live region announce the wait
 * instead of leaving screen-reader users on a silent page.
 */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <section className="inner-hero skeleton skeleton-hero" />
      <section className="catalog-section">
        <div style={{ maxWidth: 520, marginBottom: 34 }}>
          <div className="skeleton skeleton-line" style={{ width: "34%" }} />
          <div className="skeleton skeleton-line" style={{ width: "68%", height: 30 }} />
        </div>
        <div className="skeleton-cards">
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      </section>
    </div>
  );
}
