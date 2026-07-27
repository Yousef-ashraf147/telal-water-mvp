import { withDb } from "@/app/lib/mongo";

export type OrderFilters = {
  status?: string;
  category?: string;
  payment?: string;
  search?: string;
  limit?: number;
};

export type OrderRow = {
  orderNumber: string;
  createdAt: Date;
  status: string;
  categoryCode: string;
  paymentMethod: string;
  customerName: string;
  customerPhone: string;
  city: string;
  totalCases: number;
  total: number;
};

const MAX_PAGE = 100;

/**
 * Server-side order queries for the staff dashboards. Filters run in MongoDB rather than in
 * the browser so a staff user can never widen their own result set, and the page size is
 * capped here so a crafted request cannot pull the whole collection.
 */
export async function findOrders(filters: OrderFilters = {}): Promise<OrderRow[]> {
  const query: Record<string, unknown> = {};

  if (filters.status) query.status = filters.status;
  if (filters.category) query["customerCategory.code"] = filters.category;
  if (filters.payment) query.paymentMethod = filters.payment;

  if (filters.search) {
    // Escaped before it reaches the regex: an unescaped value lets a user inject a pattern
    // and turn a lookup into a table scan.
    const safe = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    query.$or = [
      { orderNumber: rx },
      { "customer.fullName": rx },
      { "customer.email": rx },
      { "customer.phone": rx },
    ];
  }

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), MAX_PAGE);
  const docs = await withDb((db) =>
    db
      .collection("orders")
      .find(query, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray(),
  );

  return docs.map((d) => ({
    orderNumber: String(d.orderNumber ?? ""),
    createdAt: d.createdAt instanceof Date ? d.createdAt : new Date(d.createdAt ?? Date.now()),
    status: String(d.status ?? "new"),
    categoryCode: String(d.customerCategory?.code ?? d.customerCategory ?? ""),
    paymentMethod: String(d.paymentMethod ?? ""),
    customerName: String(d.customer?.fullName ?? ""),
    customerPhone: String(d.customer?.phone ?? ""),
    city: String(d.delivery?.city ?? ""),
    totalCases: Number(d.totals?.totalCases ?? 0),
    total: Number(d.totals?.totalHalalas ?? 0) / 100 || Number(d.totals?.total ?? 0),
  }));
}

export async function orderSummary(): Promise<{
  today: number;
  total: number;
  cases: number;
  revenue: number;
}> {
  return withDb(async (db) => {
  const orders = db.collection("orders");

  // Saudi Arabia is UTC+3 and does not observe DST, so "today" for staff is a fixed offset.
  const now = new Date();
  const riyadhMidnight = new Date(now.getTime() + 3 * 3600_000);
  riyadhMidnight.setUTCHours(0, 0, 0, 0);
  const since = new Date(riyadhMidnight.getTime() - 3 * 3600_000);

  const [today, total, agg] = await Promise.all([
    orders.countDocuments({ createdAt: { $gte: since } }),
    orders.countDocuments({}),
    orders
      .aggregate([
        {
          $group: {
            _id: null,
            cases: { $sum: { $ifNull: ["$totals.totalCases", 0] } },
            revenue: { $sum: { $ifNull: ["$totals.total", 0] } },
          },
        },
      ])
      .toArray(),
  ]);

  return {
    today,
    total,
    cases: Number(agg[0]?.cases ?? 0),
    revenue: Number(agg[0]?.revenue ?? 0),
  };
  });
}

export async function catalogSummary(): Promise<{ products: number; brands: number; customers: number; staff: number }> {
  return withDb(async (db) => {
  const [products, brands, customers, staff] = await Promise.all([
    db.collection("products").countDocuments({ archivedAt: null }),
    db.collection("brands").countDocuments({ archivedAt: null }),
    db.collection("users").countDocuments({ role: "CUSTOMER" }),
    db.collection("users").countDocuments({ role: { $in: ["SALES", "ADMIN"] } }),
  ]);
  return { products, brands, customers, staff };
  });
}
