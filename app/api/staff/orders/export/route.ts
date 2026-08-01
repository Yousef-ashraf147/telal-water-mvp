import { withDb } from "@/app/lib/mongo";
import { withAuthorization } from "@/app/lib/authz";
import { recordAudit } from "@/app/lib/audit";
import { findOrders } from "@/app/lib/reports";

/**
 * CSV export of orders for SALES and ADMIN.
 *
 * Exports contain customer names, phone numbers and addresses, so every download is audited.
 */

/**
 * Excel and Sheets treat a leading =, +, - or @ as a formula. A field like
 * `=HYPERLINK(...)` in a customer name would execute on open, so those values are prefixed
 * with a quote to neutralise them before quoting for CSV.
 */
function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const GET = withAuthorization(async (user, request) => {
  const url = new URL(request.url);
  const result = await findOrders({
    status: url.searchParams.get("status") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    payment: url.searchParams.get("payment") ?? undefined,
    search: url.searchParams.get("q") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    brand: url.searchParams.get("brand") ?? undefined,
    sku: url.searchParams.get("sku") ?? undefined,
    city: url.searchParams.get("city") ?? undefined,
    district: url.searchParams.get("district") ?? undefined,
    notification: url.searchParams.get("notification") ?? undefined,
    pageSize: 100,
  });
  const rows = result.rows;

  const header = [
    "Order number", "Created (UTC)", "Status", "Category", "Payment",
    "Customer", "Phone", "City", "Cases", "Total (\u20C1)",
  ];

  const body = rows.map((r) =>
    [
      r.orderNumber,
      r.createdAt.toISOString(),
      r.status,
      r.categoryCode,
      r.paymentMethod,
      r.customerName,
      r.customerPhone,
      r.city,
      r.totalCases,
      r.total,
    ]
      .map(csvCell)
      .join(","),
  );

  await withDb((db) =>
    recordAudit(db, user, "orders.export", { type: "orders", id: "csv" }, { rows: rows.length }),
  );

  // BOM so Excel opens the Arabic customer names as UTF-8 rather than mojibake.
  const csv = "﻿" + [header.map(csvCell).join(","), ...body].join("\r\n");

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="telal-orders.csv"`,
      "cache-control": "no-store",
    },
  });
}, "SALES", "ADMIN");
