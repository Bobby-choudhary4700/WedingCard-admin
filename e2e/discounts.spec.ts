import {
  expect,
  request,
  test,
  type APIRequestContext,
} from "@playwright/test";
import { SITE, authStatePath } from "./users";

/**
 * An admin puts a design on offer: the website's catalog shows the sale price
 * at once (the API expires the website's cache), and checkout charges it (the
 * API's own tests cover the charge). Uses a starter design that no other
 * admin test edits.
 */

const SLUG = "starlit-mandir";

interface DesignRow {
  id: string;
  slug: string;
  name: string;
  priceInPaise: number;
  discountPercent: number | null;
}

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);

let api: APIRequestContext;
let design: DesignRow;

test.beforeAll(async ({ baseURL }) => {
  api = await request.newContext({
    baseURL,
    storageState: authStatePath("admin"),
  });
  const list = (await (await api.get("/api/v1/admin/templates")).json()) as {
    items: DesignRow[];
  };
  const found = list.items.find((t) => t.slug === SLUG);
  if (!found) throw new Error(`The starter design ${SLUG} is missing`);
  design = found;
  // Start from no offer, whatever an earlier run left.
  if (design.discountPercent !== null) {
    await api.patch(`/api/v1/admin/templates/${design.id}`, {
      data: { discountPercent: null },
    });
  }
});

test.afterAll(async () => {
  if (design) {
    await api.patch(`/api/v1/admin/templates/${design.id}`, {
      data: { discountPercent: null },
    });
  }
  await api?.dispose();
});

test("a discount shows on the website at once, and can be cleared", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    storageState: authStatePath("admin"),
  });
  const page = await ctx.newPage();
  const usual = design.priceInPaise;
  const sale = Math.round((usual * 80) / 100);

  // Warm the website's cache with the usual price.
  const site = await ctx.newPage();
  await site.goto(`${SITE}/templates/${SLUG}`);
  await expect(site.getByRole("heading", { level: 1 })).toHaveText(design.name);
  await expect(site.getByText("% off")).toHaveCount(0);

  await page.goto(`/templates/${design.id}`);
  await page.getByLabel("Percent off").fill("20");
  // The preview uses the API's rounding rule.
  await expect(
    page.getByText(`customers pay ${inr(sale)} instead of ${inr(usual)}`),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Saved. The catalog shows the change now."),
  ).toBeVisible();
  await expect(page.getByTestId("discount-status")).toContainText(
    `On now: 20% off, customers pay ${inr(sale)}`,
  );
  await expect(page.getByLabel("Percent off")).toHaveValue("20");

  await site.reload();
  const main = site.locator("main");
  await expect(main.getByText("20% off").first()).toBeVisible();
  await expect(main.locator("s").first()).toContainText(inr(usual));
  await expect(main.getByText(inr(sale)).first()).toBeVisible();

  // Clear it: the website goes back to the usual price.
  await page.getByRole("button", { name: "Clear discount" }).click();
  await expect(page.getByLabel("Percent off")).toHaveValue("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Saved. The catalog shows the change now."),
  ).toBeVisible();
  await expect(page.getByTestId("discount-status")).toHaveCount(0);

  await site.reload();
  await expect(site.getByRole("heading", { level: 1 })).toHaveText(design.name);
  await expect(site.getByText("% off")).toHaveCount(0);
  await ctx.close();
});
