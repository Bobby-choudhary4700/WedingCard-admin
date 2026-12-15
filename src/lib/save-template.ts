import { z } from "zod";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { AdminTemplate } from "@/lib/api/types";
import {
  discountedAmount,
  fromIstInput,
  MAX_DISCOUNT_PERCENT,
  MIN_CHARGE_IN_PAISE,
  toIstInput,
} from "@/lib/discount";

export interface SaveTemplateState {
  status: "idle" | "saved" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
}

const formSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(80),
  description: z
    .string()
    .trim()
    .min(10, "At least 10 characters")
    .max(600, "At most 600 characters"),
  category: z.string().min(1),
  tags: z.string().max(400),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,6}(\.\d{1,2})?$/, "A price in rupees, like 1499 or 999.50"),
  sortOrder: z.coerce.number().int().min(-1000).max(1000),
  isActive: z.literal("on").optional(),
  seoTitle: z.string().trim().max(70, "At most 70 characters"),
  seoDescription: z.string().trim().max(160, "At most 160 characters"),
  // Empty = no discount.
  discountPercent: z
    .string()
    .trim()
    .regex(/^\d{0,2}$/, `A whole number from 1 to ${MAX_DISCOUNT_PERCENT}`)
    .refine(
      (v) => v === "" || (Number(v) >= 1 && Number(v) <= MAX_DISCOUNT_PERCENT),
      `A whole number from 1 to ${MAX_DISCOUNT_PERCENT}`,
    ),
  // `datetime-local` values, read as India time. Empty = from now / no end.
  discountStartsAt: z.string().default(""),
  discountEndsAt: z.string().default(""),
});

/**
 * Saves a design's catalog fields and discount (the form action of
 * TemplateForm). The API then asks the website to drop its cached catalog, so
 * the new name, price or offer shows on the public pages at once.
 *
 * Discount fields are sent only when they differ from the saved ones: the API
 * refuses an end date in the past, and an offer that has already ended must
 * not block saving the other fields.
 */
export async function saveTemplate(
  template: AdminTemplate,
  _prev: SaveTemplateState,
  formData: FormData,
): Promise<SaveTemplateState> {
  const parsed = formSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [String(i.path[0]), i.message]),
      ),
    };
  }
  const f = parsed.data;
  const priceInPaise = rupeesToPaise(f.price);
  const discount: Record<string, number | string | null> = {};
  if (f.discountPercent === "") {
    if (f.discountStartsAt || f.discountEndsAt) {
      return fieldError(
        "discountPercent",
        "Enter the discount, or clear the dates",
      );
    }
    // Switching the discount off also clears its dates (API side).
    if (template.discountPercent !== null) discount.discountPercent = null;
  } else {
    const percent = Number(f.discountPercent);
    if (discountedAmount(priceInPaise, percent) < MIN_CHARGE_IN_PAISE) {
      return fieldError(
        "discountPercent",
        "The price after the discount must be at least ₹1",
      );
    }
    if (
      f.discountStartsAt &&
      f.discountEndsAt &&
      f.discountEndsAt <= f.discountStartsAt
    ) {
      return fieldError("discountEndsAt", "The end must be after the start");
    }
    if (percent !== template.discountPercent) {
      discount.discountPercent = percent;
    }
    if (f.discountStartsAt !== toIstInput(template.discountStartsAt)) {
      discount.discountStartsAt = fromIstInput(f.discountStartsAt);
    }
    if (f.discountEndsAt !== toIstInput(template.discountEndsAt)) {
      discount.discountEndsAt = fromIstInput(f.discountEndsAt);
    }
  }
  try {
    await apiFetch(`/admin/templates/${template.id}`, {
      method: "PATCH",
      body: {
        name: f.name,
        description: f.description,
        category: f.category,
        tags: f.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        // Rupees → paise without floating-point surprises ("999.5" → 99950).
        priceInPaise,
        sortOrder: f.sortOrder,
        isActive: f.isActive === "on",
        seoTitle: f.seoTitle || null,
        seoDescription: f.seoDescription || null,
        ...discount,
      },
    });
  } catch (err) {
    if (!(err instanceof ApiError)) {
      return {
        status: "error",
        message: "Couldn't reach the server. Please try again.",
      };
    }
    return {
      status: "error",
      message:
        err.status === 401 || err.status === 403
          ? "Your session has expired or you're no longer an admin. Sign in again."
          : err.message || "Couldn't save the changes.",
      fieldErrors: Object.fromEntries(
        err.detailIssues.map((d) => [
          d.path === "priceInPaise" ? "price" : d.path.split(".")[0],
          d.message,
        ]),
      ),
    };
  }
  return {
    status: "saved",
    message: "Saved. The catalog shows the change now.",
  };
}

function fieldError(field: string, message: string): SaveTemplateState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: { [field]: message },
  };
}

export function rupeesToPaise(value: string): number {
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
