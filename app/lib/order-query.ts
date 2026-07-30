export type OrderFilters = {
  status?: string;
  category?: string;
  payment?: string;
  search?: string;
  from?: string;
  to?: string;
  brand?: string;
  sku?: string;
  city?: string;
  district?: string;
  notification?: string;
  page?: number;
  pageSize?: number;
};

function escapedRegex(value: string): RegExp {
  return new RegExp(value.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function dayBoundary(value: string, endExclusive: boolean): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  if (endExclusive) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

/**
 * Build one backward-compatible MongoDB query. New orders use normalized snapshots while the
 * alternate clauses keep historical orders filterable during migration.
 */
export function buildOrderQuery(filters: OrderFilters): Record<string, unknown> {
  const clauses: Record<string, unknown>[] = [];

  if (filters.status) clauses.push({ status: filters.status.slice(0, 40) });
  if (filters.payment) clauses.push({ paymentMethod: filters.payment.slice(0, 40) });
  if (filters.category) {
    const category = filters.category.slice(0, 40);
    clauses.push({ $or: [{ "customerCategory.code": category }, { customerCategory: category }] });
  }
  if (filters.brand) {
    const rx = escapedRegex(filters.brand);
    clauses.push({ $or: [{ "items.brandSlug": rx }, { "items.brand": rx }] });
  }
  if (filters.sku) clauses.push({ "items.sku": escapedRegex(filters.sku) });
  if (filters.city) clauses.push({ "delivery.city": escapedRegex(filters.city) });
  if (filters.district) clauses.push({ "delivery.district": escapedRegex(filters.district) });
  if (filters.notification) {
    const status = filters.notification.slice(0, 40);
    clauses.push({
      $or: [
        { "notifications.email.status": status },
        { "notifications.whatsapp.status": status },
        { "notifications.customerEmail.status": status },
      ],
    });
  }
  if (filters.search) {
    const rx = escapedRegex(filters.search);
    clauses.push({
      $or: [
        { orderNumber: rx },
        { "customer.fullName": rx },
        { "customer.email": rx },
        { "customer.phone": rx },
      ],
    });
  }

  const from = filters.from ? dayBoundary(filters.from, false) : null;
  const to = filters.to ? dayBoundary(filters.to, true) : null;
  if (from || to) {
    clauses.push({
      createdAt: {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lt: to } : {}),
      },
    });
  }

  if (clauses.length === 0) return {};
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
}

