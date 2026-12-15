/**
 * Discount helpers for the design form. The API decides what customers pay
 * (backend `src/modules/templates/pricing.ts`); `discountedAmount` mirrors its
 * rule exactly, only to preview the result before saving.
 */

export const MAX_DISCOUNT_PERCENT = 90;
export const MIN_CHARGE_IN_PAISE = 100;

/** 99900 at 20% → 79920. Rounded to the nearest paisa, like the API. */
export function discountedAmount(priceInPaise: number, percent: number) {
  return Math.round((priceInPaise * (100 - percent)) / 100);
}

const IST_OFFSET_MS = 330 * 60 * 1000;

/** An ISO time → a `datetime-local` value in India time ("2026-12-20T10:00"). */
export function toIstInput(iso: string | null): string {
  if (!iso) return "";
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS)
    .toISOString()
    .slice(0, 16);
}

/** A `datetime-local` value, read as India time → an ISO time with offset. */
export function fromIstInput(value: string): string | null {
  return value ? `${value.slice(0, 16)}:00+05:30` : null;
}
