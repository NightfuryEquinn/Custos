/** Format an amount for email copy, always two decimals, falling back to `CODE 123.00` for unknown codes. */
export function formatMoneyLabel(amount: number, currency?: string): string {
  const code = (currency || "MYR").toUpperCase();

  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}
