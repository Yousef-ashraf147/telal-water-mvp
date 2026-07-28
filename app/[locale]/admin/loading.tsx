export default function Loading() {
  return (
    <section className="staff-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div style={{ maxWidth: 420, marginBottom: 28 }}>
        <div className="skeleton skeleton-line" style={{ width: "28%" }} />
        <div className="skeleton skeleton-line" style={{ width: "56%", height: 30 }} />
      </div>
      <div className="skeleton-stats">
        <div className="skeleton" /><div className="skeleton" /><div className="skeleton" /><div className="skeleton" />
      </div>
      <div className="skeleton skeleton-table" />
    </section>
  );
}
