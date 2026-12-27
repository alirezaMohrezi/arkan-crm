export const stages = {
  inquiry: "استعلام", quote: "پیشنهاد قیمت", sample: "نمونه",
  negotiation: "مذاکره", proforma: "پیش‌فاکتور", confirmed: "تأیید سفارش",
  shipped: "حمل", delivered: "تحویل", lost: "ناموفق"
};
export const currencies = ["USD","EUR","AED","INR","CNY","TRY","GBP"];
export type Case = {
  deal_id: string; revision: string; stage: keyof typeof stages;
  product: string; destination: string; currency: string;
  kg: number; total: number; paid: number;
  terms: string | null; tracking: string | null; notes: string | null; follow_up: string | null;
};
export function amount(input: string, weight = false) {
  const value = input.trim().replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15)).replace("٫",".");
  const pattern = weight ? /^\d{1,9}(\.\d{1,3})?$/ : /^\d{1,12}(\.\d{1,2})?$/;
  return pattern.test(value) ? Number(value) : NaN;
}
export function summary(rows: Case[], today: string) {
  const balances = new Map<string, number>();
  let overdue = 0;
  for (const row of rows) {
    if (row.stage === "lost") continue;
    if (row.follow_up && row.follow_up < today) overdue++;
    if (["confirmed","shipped","delivered"].includes(row.stage)) {
      const cents = Math.round(row.total * 100) - Math.round(row.paid * 100);
      balances.set(row.currency, (balances.get(row.currency) ?? 0) + cents);
    }
  }
  return {overdue, balances};
}
