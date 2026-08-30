export function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function fmtAbbrev(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}b`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}m`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return fmt(n);
}

export function fmtDecimal(n: number, digits = 1): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function fmtHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${fmtDecimal(hours, 1)} h`;
  return `${fmtDecimal(hours / 24, 1)} days`;
}
