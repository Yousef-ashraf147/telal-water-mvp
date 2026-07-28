export default function Loading() {
  return (
    <section className="staff-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div style={{ maxWidth: 420, marginBottom: 26 }}>
        <div className="skeleton skeleton-line" style={{ width: "26%" }} />
        <div className="skeleton skeleton-line" style={{ width: "54%", height: 30 }} />
      </div>
      <div className="skeleton skeleton-table" />
    </section>
  );
}
