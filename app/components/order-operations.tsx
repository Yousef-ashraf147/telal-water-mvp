"use client";

import { FormEvent, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MessageSquarePlus,
  PhoneCall,
  RotateCcw,
  Send,
} from "lucide-react";
import type { Locale } from "@/app/lib/catalog";

export type OrderStatus = "new" | "contacted" | "done";
type OrderEvent = {
  type: string;
  previousStatus?: string | null;
  status: string;
  note?: string | null;
  actorName: string;
  actorRole: string;
  createdAt: string;
};

const STATUS_COPY: Record<OrderStatus, { ar: string; en: string }> = {
  new: { ar: "جديد", en: "New" },
  contacted: { ar: "تم التواصل مع العميل", en: "Customer contacted" },
  done: { ar: "مكتمل", en: "Done" },
};

/**
 * Compact workflow control for order tables. The full detail page still owns notes and history;
 * this gives Sales and Admin a fast, auditable status update without leaving their queue.
 */
export function OrderStatusControl({
  locale,
  orderNumber,
  initialStatus,
}: {
  locale: Locale;
  orderNumber: string;
  initialStatus: string;
}) {
  const isArabic = locale === "ar";
  const [status, setStatus] = useState<OrderStatus>(
    ["new", "contacted", "done"].includes(initialStatus)
      ? initialStatus as OrderStatus
      : "new",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changeStatus(nextStatus: OrderStatus) {
    const previousStatus = status;
    setError("");
    setBusy(true);
    const response = await fetch(`/api/staff/orders/${encodeURIComponent(orderNumber)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "Accept-Language": locale },
      body: JSON.stringify({ status: nextStatus, expectedStatus: previousStatus }),
    });
    const result = await response.json().catch(() => ({})) as {
      error?: string;
      currentStatus?: OrderStatus;
      status?: OrderStatus;
    };
    setBusy(false);

    if (!response.ok || !result.status) {
      setStatus(result.currentStatus ?? previousStatus);
      setError(
        isArabic
          ? "تعذر تحديث الحالة. حدّث الصفحة وحاول مرة أخرى."
          : (result.error ?? "Could not update the status."),
      );
      return;
    }
    setStatus(result.status);
  }

  return (
    <div className={`compact-order-status is-${status}`}>
      <div>
        <select
          value={status}
          disabled={busy}
          onChange={(event) => void changeStatus(event.target.value as OrderStatus)}
          aria-label={isArabic ? `حالة الطلب ${orderNumber}` : `Status for order ${orderNumber}`}
        >
          {(Object.keys(STATUS_COPY) as OrderStatus[]).map((value) => (
            <option key={value} value={value}>{STATUS_COPY[value][locale]}</option>
          ))}
        </select>
        {busy && <LoaderCircle className="spin" size={15} aria-hidden="true" />}
      </div>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

export function OrderOperations({
  locale,
  orderNumber,
  initialStatus,
  initialEvents,
}: {
  locale: Locale;
  orderNumber: string;
  initialStatus: string;
  initialEvents: OrderEvent[];
}) {
  const isArabic = locale === "ar";
  const [status, setStatus] = useState<OrderStatus>(
    ["new", "contacted", "done"].includes(initialStatus)
      ? initialStatus as OrderStatus
      : "new",
  );
  const [events, setEvents] = useState(initialEvents);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function apply(nextStatus?: OrderStatus) {
    setError("");
    setSuccess("");
    if (!nextStatus && !note.trim()) {
      return setError(isArabic ? "اكتب ملاحظة أولًا." : "Write a note first.");
    }
    setBusy(true);
    const response = await fetch(`/api/staff/orders/${encodeURIComponent(orderNumber)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "Accept-Language": locale },
      body: JSON.stringify({
        status: nextStatus,
        expectedStatus: nextStatus ? status : undefined,
        note: note.trim() || undefined,
      }),
    });
    const result = await response.json().catch(() => ({})) as {
      error?: string;
      currentStatus?: OrderStatus;
      status?: OrderStatus;
      event?: OrderEvent;
    };
    setBusy(false);
    if (!response.ok || !result.event || !result.status) {
      if (result.currentStatus) setStatus(result.currentStatus);
      return setError(result.error ?? (isArabic ? "تعذر تحديث الطلب." : "Could not update the order."));
    }
    setStatus(result.status);
    setEvents((current) => [result.event!, ...current]);
    setNote("");
    setSuccess(
      nextStatus
        ? isArabic ? "تم تحديث حالة الطلب." : "Order status updated."
        : isArabic ? "تمت إضافة الملاحظة." : "Note added.",
    );
  }

  function submitNote(event: FormEvent) {
    event.preventDefault();
    void apply();
  }

  const fmt = (value: string) =>
    new Intl.DateTimeFormat(isArabic ? "ar-SA" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Riyadh",
    }).format(new Date(value));

  return (
    <section className="order-operations">
      <div className="order-operations-heading">
        <div>
          <p className="eyebrow">{isArabic ? "إدارة الطلب" : "Order workflow"}</p>
          <h2>{isArabic ? "التواصل وحالة التنفيذ" : "Contact and completion"}</h2>
          <p>{isArabic ? "كل تغيير يُحفظ في سجل الطلب مع اسم الموظف والوقت." : "Every change is stored with the staff member and timestamp."}</p>
        </div>
        <span className={`order-current-status is-${status}`}>
          {status === "new" ? <Clock3 size={17} /> : status === "contacted" ? <PhoneCall size={17} /> : <CheckCircle2 size={17} />}
          {STATUS_COPY[status][locale]}
        </span>
      </div>

      <div className="order-workflow-actions">
        <button type="button" className={status === "contacted" ? "is-active" : ""} disabled={busy || status === "contacted"} onClick={() => void apply("contacted")}>
          <span><PhoneCall size={21} /></span>
          <div><strong>{isArabic ? "تم التواصل مع العميل" : "Customer contacted"}</strong><small>{isArabic ? "سجّل أن فريق المبيعات تواصل معه" : "Record a successful customer contact"}</small></div>
          {status === "contacted" && <Check size={18} />}
        </button>
        <button type="button" className={status === "done" ? "is-active is-done" : ""} disabled={busy || status === "done"} onClick={() => void apply("done")}>
          <span><CheckCircle2 size={21} /></span>
          <div><strong>{isArabic ? "إنهاء الطلب" : "Mark as done"}</strong><small>{isArabic ? "اكتمل التعامل مع هذا الطلب" : "The order workflow is complete"}</small></div>
          {status === "done" && <Check size={18} />}
        </button>
        {status !== "new" && (
          <button type="button" className="is-reset" disabled={busy} onClick={() => void apply("new")}>
            <RotateCcw size={18} />{isArabic ? "إعادة إلى جديد" : "Reset to new"}
          </button>
        )}
      </div>

      <form className="order-note-composer" onSubmit={submitNote}>
        <span><MessageSquarePlus size={20} /></span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder={isArabic ? "أضف ملاحظة داخلية لفريق المبيعات أو التوصيل…" : "Add an internal note for Sales or delivery…"}
        />
        <div>
          <small>{note.length}/500</small>
          <button type="submit" disabled={busy || !note.trim()}><Send size={16} />{isArabic ? "إضافة الملاحظة" : "Add note"}</button>
        </div>
      </form>

      {(error || success) && <p className={error ? "form-error" : "form-notice"} role={error ? "alert" : "status"}>{error || success}</p>}

      <div className="order-timeline">
        <h3>{isArabic ? "سجل المتابعة" : "Activity timeline"}</h3>
        {events.length === 0 ? (
          <div className="order-timeline-empty"><Clock3 size={22} /><span>{isArabic ? "لا توجد تحديثات حتى الآن." : "No operational updates yet."}</span></div>
        ) : events.map((event, index) => (
          <article key={`${event.createdAt}-${index}`}>
            <span className={`timeline-dot is-${event.status}`} />
            <div>
              <div>
                <strong>
                  {event.type === "status_changed"
                    ? STATUS_COPY[event.status as OrderStatus]?.[locale] ?? event.status
                    : isArabic ? "ملاحظة داخلية" : "Internal note"}
                </strong>
                <time>{fmt(event.createdAt)}</time>
              </div>
              {event.note && <p>{event.note}</p>}
              <small>{event.actorName} · {event.actorRole}</small>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
