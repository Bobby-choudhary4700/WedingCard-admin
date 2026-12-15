import { Plus } from "lucide-react";
import { Link } from "@/components/link";
import { Suspense } from "react";
import { AdminLoading } from "@/components/admin-loading";
import { AdminHeader, TableShell } from "@/components/admin-ui";
import { money } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { AdminTemplates } from "@/lib/api/types";
import { useApi } from "@/lib/api/query";

export function TemplatesPage() {
  return (
    <div className="flex flex-col gap-6">
      <AdminHeader title="Designs">
        <Link href="/templates/new" className={buttonVariants()}>
          <Plus aria-hidden /> New design
        </Link>
      </AdminHeader>
      <p className="max-w-2xl text-sm text-muted-foreground">
        Each design is one HTML page with its files. Open a design to change how
        it&apos;s sold (name, price, category, visibility), its page or its
        files.
      </p>
      <Suspense fallback={<AdminLoading label="Loading designs…" />}>
        <Templates />
      </Suspense>
    </div>
  );
}

function Templates() {
  const data = useApi<AdminTemplates>("/admin/templates");
  const label = new Map(data.categories.map((c) => [c.slug, c.label]));

  return (
    <TableShell>
      <thead>
        <tr>
          <th scope="col">Design</th>
          <th scope="col">Category</th>
          <th scope="col" className="text-right">
            Price
          </th>
          <th scope="col" className="text-right">
            Paid orders
          </th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {data.items.map((t) => (
          <tr key={t.id}>
            <td>
              <Link
                href={`/templates/${t.id}`}
                className="block font-medium text-primary hover:underline"
              >
                {t.name}
              </Link>
              <span className="block text-xs text-muted-foreground">
                /templates/{t.slug}
              </span>
            </td>
            <td>{label.get(t.category) ?? t.category}</td>
            <td className="text-right tabular-nums">
              {t.discountState === "active" ? (
                <>
                  {money(t.currentPriceInPaise)}
                  <s className="ml-1.5 text-xs text-muted-foreground">
                    <span className="sr-only">usual price </span>
                    {money(t.priceInPaise)}
                  </s>
                  <span className="block text-xs text-primary">
                    {t.discountPercent}% off
                  </span>
                </>
              ) : (
                <>
                  {money(t.priceInPaise)}
                  {t.discountState === "scheduled" && (
                    <span className="block text-xs text-muted-foreground">
                      {t.discountPercent}% off scheduled
                    </span>
                  )}
                </>
              )}
            </td>
            <td className="text-right tabular-nums">{t.paidOrders}</td>
            <td>
              {t.isActive ? (
                <Badge variant="secondary">For sale</Badge>
              ) : (
                <Badge variant="outline">Hidden</Badge>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}
