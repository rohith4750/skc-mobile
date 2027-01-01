export function formatCurrency(amount: number): string {
  const n = Number(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);
}

const parseLocalDate = (date: string | Date): Date | null => {
  if (!date) return null;
  if (date instanceof Date) return isNaN(date.getTime()) ? null : date;
  const s = String(date).trim();
  const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  if (literal) return new Date(Number(literal[1]), Number(literal[2]) - 1, Number(literal[3]));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

export function formatDate(date: string | Date): string {
  if (!date) return "";
  const d = parseLocalDate(date);
  if (!d) return "";

  return d.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDateTime(date: string | Date): string {
  if (!date) return "";
  const d = parseLocalDate(date);
  if (!d) return "";

  return d.toLocaleString("en-IN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getOrderDate(order: any): string | Date {
  if (!order) return new Date();
  return order.eventDate || order.createdAt;
}

export function sanitizeMealLabel(label: string): string {
  if (!label) return "";

  let workingLabel = String(label);

  // If it's a long string with hyphens (likely a UUID), return generic label
  if (workingLabel.length > 20 && workingLabel.includes("-")) return "Meal";

  if (workingLabel === "special_order") return "Special Order";

  // Strip tracking suffixes like session_NAME_serial
  if (workingLabel.startsWith("session_")) {
    workingLabel = workingLabel.slice("session_".length);
  }

  // Handle merged suffixes
  workingLabel = workingLabel.replace(/_merged.*$/i, "");

  // Drop trailing numeric serial suffixes like _1, _2, _1700000000
  const cleanLabel = workingLabel.replace(/_\d+$/, "").replace(/_/g, " ").trim();
  if (!cleanLabel || cleanLabel.length > 24) return "Meal";

  // Capitalize each word for consistent display
  return cleanLabel
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}
