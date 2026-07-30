export type NotificationJob =
  | {
      kind: "order";
      orderNumber: string;
      template: "order-internal" | "order-confirmation" | "whatsapp-internal";
    }
  | {
      kind: "auth";
      template: "verify-email" | "password-reset";
      to: string;
      name?: string;
      url: string;
      locale: "ar" | "en";
    };

export function isNotificationJob(value: unknown): value is NotificationJob {
  if (!value || typeof value !== "object") return false;
  const job = value as Record<string, unknown>;
  if (job.kind === "order") {
    return (
      typeof job.orderNumber === "string" &&
      ["order-internal", "order-confirmation", "whatsapp-internal"].includes(String(job.template))
    );
  }
  return (
    job.kind === "auth" &&
    ["verify-email", "password-reset"].includes(String(job.template)) &&
    typeof job.to === "string" &&
    typeof job.url === "string" &&
    (job.locale === "ar" || job.locale === "en")
  );
}

export function retryDelaySeconds(attempts: number): number {
  return [60, 300, 1800, 7200][Math.min(Math.max(attempts - 1, 0), 3)];
}
