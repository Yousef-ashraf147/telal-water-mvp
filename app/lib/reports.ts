import { withDb } from "@/app/lib/mongo";
import { buildOrderQuery, type OrderFilters } from "@/app/lib/order-query";
export type { OrderFilters } from "@/app/lib/order-query";

export type OrderRow = {
  orderNumber: string;
  createdAt: Date;
  status: string;
  categoryCode: string;
  paymentMethod: string;
  customerName: string;
  customerPhone: string;
  city: string;
  district: string;
  totalCases: number;
  total: number;
  notifications: {
    email: string;
    whatsapp: string;
    customerEmail: string;
  };
};

const MAX_PAGE = 100;
const DEFAULT_PAGE_SIZE = 25;

export type OrderPage = {
  rows: OrderRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/**
 * Server-side order queries for the staff dashboards. Filters run in MongoDB rather than in
 * the browser so a staff user can never widen their own result set, and the page size is
 * capped here so a crafted request cannot pull the whole collection.
 */
export async function findOrders(filters: OrderFilters = {}): Promise<OrderPage> {
  const query = buildOrderQuery(filters);
  const pageSize = Math.min(Math.max(filters.pageSize ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE);
  const requestedPage = Math.max(filters.page ?? 1, 1);

  const { docs, total } = await withDb(async (db) => {
    const orders = db.collection("orders");
    const total = await orders.countDocuments(query);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const docs = await orders
      .find(query, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray();
    return { docs, total };
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const rows = docs.map((d) => ({
    orderNumber: String(d.orderNumber ?? ""),
    createdAt: d.createdAt instanceof Date ? d.createdAt : new Date(d.createdAt ?? Date.now()),
    status: String(d.status ?? "new"),
    categoryCode: String(d.customerCategory?.code ?? d.customerCategory ?? ""),
    paymentMethod: String(d.paymentMethod ?? ""),
    customerName: String(d.customer?.fullName ?? ""),
    customerPhone: String(d.customer?.phone ?? ""),
    city: String(d.delivery?.city ?? ""),
    district: String(d.delivery?.district ?? ""),
    totalCases: Number(d.totals?.totalCases ?? 0),
    total: Number(d.totals?.totalHalalas ?? 0) / 100 || Number(d.totals?.total ?? 0),
    notifications: {
      email: String(d.notifications?.email?.status ?? "pending"),
      whatsapp: String(d.notifications?.whatsapp?.status ?? "pending"),
      customerEmail: String(d.notifications?.customerEmail?.status ?? "pending"),
    },
  }));

  return { rows, total, page, pageSize, totalPages };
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
