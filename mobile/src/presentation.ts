// Keep API values intact for requests. Only translate them at the display boundary.
export function countLabel(n: number, unit: string) {
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

export function placeLabel(label: string) {
  return label.replace(/GPS\s+-?\d+\.\d+,\s*-?\d+\.\d+/gi, "Pinned location");
}

export function paymentName(method: string) {
  if (method === "ewallet") return "Wallet";
  if (method === "cash") return "Cash";
  return "Other payment";
}

const statuses = new Map([
  ["started", "On the way"],
  ["arrived", "Arrived"],
  ["scheduled", "Scheduled"],
  ["open", "Available"],
  ["full", "Fully booked"],
  ["confirmed", "Confirmed"],
  ["no_show", "No-show"],
  ["no-show", "No-show"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
  ["canceled", "Cancelled"],
  ["pending", "Pending"],
  ["failed", "Failed"],
  ["waiting", "Waiting for driver"],
]);
export function statusLabel(status: string) {
  return statuses.get(status) ?? "Status unavailable";
}

const transactions = new Map([
  ["topup", "Top-up"],
  ["withdraw", "Withdrawal"],
  ["ride_payment", "Ride payment"],
  ["ride_earning", "Ride earnings"],
  ["prepayment", "Ride prepayment"],
  ["refund", "Refund"],
  ["adjustment", "Balance adjustment"],
  ["app_fee", "Service fee"],
]);
export function transactionName(type: string) {
  return transactions.get(type) ?? "Wallet activity";
}

export function dayLabel(date: Date, now = new Date()) {
  if (date.toDateString() === now.toDateString()) return "Today";
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export function timeLabel(date: Date) {
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
