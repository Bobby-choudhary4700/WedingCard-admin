import { useQueryClient } from "@tanstack/react-query";
import { useActionState, useState, type MouseEvent } from "react";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { AdminTemplate } from "@/lib/api/types";
import {
  discountedAmount,
  MAX_DISCOUNT_PERCENT,
  MIN_CHARGE_IN_PAISE,
  toIstInput,
} from "@/lib/discount";
import { formatDateTime, money } from "@/lib/format";
import {
  rupeesToPaise,
  saveTemplate,
  type SaveTemplateState,
} from "@/lib/save-template";

const initial: SaveTemplateState = { status: "idle" };

/** Catalog fields of one design. Saves through the API (see saveTemplate). */
export function TemplateForm({
  template,
  categories,
}: {
  template: AdminTemplate;
  categories: { slug: string; label: string }[];
}) {
  const queryClient = useQueryClient();
  // What's typed in the price and discount fields, for the "customers pay"
  // preview. null = the saved values (React resets the form after saving).
  const [draft, setDraft] = useState<PriceDraft | null>(null);
  const [state, action, pending] = useActionState(
    async (prev: SaveTemplateState, formData: FormData) => {
      const next = await saveTemplate(template, prev, formData);
      // Re-read the design (and the designs list) before the action ends:
      // React then resets the form to the saved values, not the old ones.
      if (next.status === "saved") {
        await queryClient.invalidateQueries({ queryKey: ["api"] });
      }
      setDraft(null);
      return next;
    },
    initial,
  );
  const shown = draft ?? {
    price: (template.priceInPaise / 100).toString(),
    percent: template.discountPercent?.toString() ?? "",
  };

  function readDraft(form: HTMLFormElement) {
    const value = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    setDraft({ price: value("price"), percent: value("discountPercent") });
  }

  function clearDiscount(e: MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form;
    if (!form) return;
    for (const name of [
      "discountPercent",
      "discountStartsAt",
      "discountEndsAt",
    ]) {
      const input = form.elements.namedItem(name) as HTMLInputElement | null;
      if (input) input.value = "";
    }
    readDraft(form);
  }
  const err = (name: string) => state.fieldErrors?.[name];
  const describe = (name: string, hint?: boolean) =>
    [hint && `${name}-hint`, err(name) && `${name}-error`]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <form
      action={action}
      className="flex flex-col gap-6"
      noValidate
      onInput={(e) => readDraft(e.currentTarget)}
    >
      {state.status === "error" && state.message && (
        <FormAlert tone="error">{state.message}</FormAlert>
      )}
      {state.status === "saved" && (
        <FormAlert tone="success">{state.message}</FormAlert>
      )}

      <FieldGroup>
        <Field data-invalid={!!err("name")}>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input
            id="name"
            name="name"
            defaultValue={template.name}
            maxLength={80}
            required
            aria-invalid={!!err("name")}
            aria-describedby={describe("name")}
          />
          <FieldErrorText name="name" message={err("name")} />
        </Field>

        <Field data-invalid={!!err("description")}>
          <FieldLabel htmlFor="description">Description</FieldLabel>
          <Textarea
            id="description"
            name="description"
            defaultValue={template.description}
            rows={4}
            maxLength={600}
            required
            aria-invalid={!!err("description")}
            aria-describedby={describe("description")}
          />
          <FieldErrorText name="description" message={err("description")} />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!err("price")}>
            <FieldLabel htmlFor="price">Price (₹)</FieldLabel>
            <Input
              id="price"
              name="price"
              inputMode="decimal"
              defaultValue={(template.priceInPaise / 100).toString()}
              required
              aria-invalid={!!err("price")}
              aria-describedby={describe("price", true)}
            />
            <FieldDescription id="price-hint">
              Including taxes. Applies to checkouts started after saving.
            </FieldDescription>
            <FieldErrorText name="price" message={err("price")} />
          </Field>

          <Field data-invalid={!!err("category")}>
            <FieldLabel htmlFor="category">Category</FieldLabel>
            <select
              id="category"
              name="category"
              defaultValue={template.category}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              aria-invalid={!!err("category")}
              aria-describedby={describe("category")}
            >
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
            <FieldErrorText name="category" message={err("category")} />
          </Field>
        </div>

        <FieldSet className="rounded-xl border p-4">
          <FieldLegend>Discount</FieldLegend>
          <DiscountStatus template={template} />
          <div className="grid gap-6 sm:grid-cols-3">
            <Field data-invalid={!!err("discountPercent")}>
              <FieldLabel htmlFor="discountPercent">Percent off</FieldLabel>
              <Input
                id="discountPercent"
                name="discountPercent"
                type="number"
                min={1}
                max={MAX_DISCOUNT_PERCENT}
                step={1}
                inputMode="numeric"
                defaultValue={template.discountPercent ?? ""}
                aria-invalid={!!err("discountPercent")}
                aria-describedby={describe("discountPercent", true)}
              />
              <FieldDescription id="discountPercent-hint">
                1 to {MAX_DISCOUNT_PERCENT}. Empty for no discount.
              </FieldDescription>
              <FieldErrorText
                name="discountPercent"
                message={err("discountPercent")}
              />
            </Field>
            <Field data-invalid={!!err("discountStartsAt")}>
              <FieldLabel htmlFor="discountStartsAt">
                Starts (optional)
              </FieldLabel>
              <Input
                id="discountStartsAt"
                name="discountStartsAt"
                type="datetime-local"
                defaultValue={toIstInput(template.discountStartsAt)}
                aria-invalid={!!err("discountStartsAt")}
                aria-describedby={describe("discountStartsAt", true)}
              />
              <FieldDescription id="discountStartsAt-hint">
                India time. Empty: starts when you save.
              </FieldDescription>
              <FieldErrorText
                name="discountStartsAt"
                message={err("discountStartsAt")}
              />
            </Field>
            <Field data-invalid={!!err("discountEndsAt")}>
              <FieldLabel htmlFor="discountEndsAt">Ends (optional)</FieldLabel>
              <Input
                id="discountEndsAt"
                name="discountEndsAt"
                type="datetime-local"
                defaultValue={toIstInput(template.discountEndsAt)}
                aria-invalid={!!err("discountEndsAt")}
                aria-describedby={describe("discountEndsAt", true)}
              />
              <FieldDescription id="discountEndsAt-hint">
                India time. Empty: runs until you remove it.
              </FieldDescription>
              <FieldErrorText
                name="discountEndsAt"
                message={err("discountEndsAt")}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <DiscountPreview draft={shown} />
            <Button type="button" variant="outline" onClick={clearDiscount}>
              Clear discount
            </Button>
          </div>
          <FieldDescription>
            The website shows the usual price struck through next to the sale
            price. Checkouts started while the offer is on pay the sale price;
            orders already paid keep what they paid. To end an offer now, clear
            it and save.
          </FieldDescription>
        </FieldSet>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!err("tags")}>
            <FieldLabel htmlFor="tags">Tags</FieldLabel>
            <Input
              id="tags"
              name="tags"
              defaultValue={template.tags.join(", ")}
              aria-invalid={!!err("tags")}
              aria-describedby={describe("tags", true)}
            />
            <FieldDescription id="tags-hint">
              Comma-separated. Used by catalog search.
            </FieldDescription>
            <FieldErrorText name="tags" message={err("tags")} />
          </Field>

          <Field data-invalid={!!err("sortOrder")}>
            <FieldLabel htmlFor="sortOrder">Sort order</FieldLabel>
            <Input
              id="sortOrder"
              name="sortOrder"
              type="number"
              step={1}
              defaultValue={template.sortOrder}
              aria-invalid={!!err("sortOrder")}
              aria-describedby={describe("sortOrder", true)}
            />
            <FieldDescription id="sortOrder-hint">
              Lower numbers appear first in the catalog.
            </FieldDescription>
            <FieldErrorText name="sortOrder" message={err("sortOrder")} />
          </Field>
        </div>

        <Field orientation="horizontal">
          <Checkbox
            id="isActive"
            name="isActive"
            value="on"
            defaultChecked={template.isActive}
            aria-describedby="isActive-hint"
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="isActive">For sale</FieldLabel>
            <FieldDescription id="isActive-hint">
              Hidden designs leave the catalog and can&apos;t be bought.
              Invitations already made with them keep working.
            </FieldDescription>
          </div>
        </Field>

        <Field data-invalid={!!err("seoTitle")}>
          <FieldLabel htmlFor="seoTitle">Search title (optional)</FieldLabel>
          <Input
            id="seoTitle"
            name="seoTitle"
            defaultValue={template.seoTitle ?? ""}
            maxLength={70}
            aria-invalid={!!err("seoTitle")}
            aria-describedby={describe("seoTitle", true)}
          />
          <FieldDescription id="seoTitle-hint">
            Up to 70 characters. Leave empty to use the name.
          </FieldDescription>
          <FieldErrorText name="seoTitle" message={err("seoTitle")} />
        </Field>

        <Field data-invalid={!!err("seoDescription")}>
          <FieldLabel htmlFor="seoDescription">
            Search description (optional)
          </FieldLabel>
          <Textarea
            id="seoDescription"
            name="seoDescription"
            defaultValue={template.seoDescription ?? ""}
            rows={2}
            maxLength={160}
            aria-invalid={!!err("seoDescription")}
            aria-describedby={describe("seoDescription", true)}
          />
          <FieldDescription id="seoDescription-hint">
            Up to 160 characters. Leave empty to use the description.
          </FieldDescription>
          <FieldErrorText
            name="seoDescription"
            message={err("seoDescription")}
          />
        </Field>
      </FieldGroup>

      <div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? (
            <>
              <Spinner /> Saving…
            </>
          ) : (
            "Save changes"
          )}
        </Button>
      </div>
    </form>
  );
}

interface PriceDraft {
  price: string;
  percent: string;
}

/** Where the saved discount stands right now. */
function DiscountStatus({ template: t }: { template: AdminTemplate }) {
  if (t.discountState === "none" || t.discountPercent === null) return null;
  const until = t.discountEndsAt
    ? ` until ${formatDateTime(t.discountEndsAt)}`
    : ", with no end date";
  let text: string;
  if (t.discountState === "active") {
    text = `On now: ${t.discountPercent}% off, customers pay ${money(t.currentPriceInPaise)} instead of ${money(t.priceInPaise)}${until}.`;
  } else if (t.discountState === "scheduled") {
    text = `Scheduled: ${t.discountPercent}% off from ${t.discountStartsAt ? formatDateTime(t.discountStartsAt) : "now"}${until}. Until then customers pay ${money(t.priceInPaise)}.`;
  } else {
    text = `Ended${t.discountEndsAt ? ` ${formatDateTime(t.discountEndsAt)}` : ""}. Customers pay the usual price, ${money(t.priceInPaise)}. Remove the discount or set new dates.`;
  }
  return (
    <p className="text-sm font-medium" data-testid="discount-status">
      {text}
    </p>
  );
}

/** What customers would pay with the typed price and discount. */
function DiscountPreview({ draft }: { draft: PriceDraft }) {
  const priceOk = /^\d{1,6}(\.\d{1,2})?$/.test(draft.price.trim());
  const percent = Number(draft.percent);
  const percentOk =
    /^\d{1,2}$/.test(draft.percent.trim()) &&
    percent >= 1 &&
    percent <= MAX_DISCOUNT_PERCENT;
  if (!priceOk || !percentOk) {
    return (
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {draft.percent.trim() === ""
          ? "No discount: customers pay the usual price."
          : `Enter a whole number from 1 to ${MAX_DISCOUNT_PERCENT}.`}
      </p>
    );
  }
  const price = rupeesToPaise(draft.price.trim());
  const sale = discountedAmount(price, percent);
  return (
    <p className="text-sm" aria-live="polite">
      {sale < MIN_CHARGE_IN_PAISE ? (
        "The price after the discount must be at least ₹1."
      ) : (
        <>
          While it&apos;s on, customers pay{" "}
          <strong className="font-semibold">{money(sale)}</strong> instead of{" "}
          {money(price)} (save {money(price - sale)}).
        </>
      )}
    </p>
  );
}

function FieldErrorText({ name, message }: { name: string; message?: string }) {
  if (!message) return null;
  return <FieldError id={`${name}-error`}>{message}</FieldError>;
}
