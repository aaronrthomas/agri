const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatINR(paise: string | number | null | undefined, compactDecimals = false): string {
  const num = Number(paise ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  const rupees = num / 100;
  if (compactDecimals && num % 100 === 0) return inrWholeFormatter.format(rupees);
  return inrFormatter.format(rupees);
}

export function paiseToRupees(paise: string | number | null | undefined): string {
  const num = Number(paise ?? 0);
  if (!Number.isFinite(num)) return '0';
  return (num / 100).toString();
}

export function rupeesToPaise(rupees: string | number): number {
  const num = Number(rupees);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function formatQty(thousandths: string | number | null | undefined, unit?: string | null): string {
  const q = Number(thousandths ?? 0) / 1000;
  const formatted = Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, '');
  return unit ? `${formatted} ${unit}${q === 1 ? '' : 's'}` : formatted;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toLocalDateTimeInput(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localInputToISO(value: string): string {
  return new Date(value).toISOString();
}

export function labelize(str: string | null | undefined): string {
  if (!str) return '—';
  return str
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function calcInvoicePreviewPaise(ratePaise: number, units: number, discountPaise = 0): number {
  const qty = Math.round(units * 1000);
  if (qty <= 0 || ratePaise < 0) return 0;
  const raw = Math.round((ratePaise * qty) / 1000);
  return Math.max(0, raw - Math.max(0, discountPaise));
}
