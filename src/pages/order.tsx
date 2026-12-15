import { Link } from "@/components/link";
import { Suspense, useState } from "react";
import { AdminLoading } from "@/components/admin-loading";
import { AdminHeader, Details, OrderStatusBadge } from "@/components/admin-ui";
import { formatDateTime, money } from "@/lib/format";
import { RefundButton } from "@/components/refund-button";
import { useParams } from "react-router";
import type { AdminOrder } from "@/lib/api/types";
import { useApiOrNull } from "@/lib/api/query";
import { REFUND_WINDOW_DAYS } from "@/lib/config";
import { NotFound } from "@/pages/not-found";

export function OrderPage() {
  return (
    <Suspense fallback={<AdminLoading label="Loading the order…" />}>
      <Order />
    </Suspense>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between `iso` and `now`. */
function daysSince(iso: string, now: number): number {
  return Math.floor((now - new Date(iso).getTime()) / DAY_MS);
}

function Order() {
  const { id = "" } = useParams();
  const order = useApiOrNull<AdminOrder>(`/admin/orders/${id}`);
  // When the page opened (the clock isn't read during re-renders).
  const [openedAt] = useState(() => Date.now());
  if (!order) return <NotFound what="order" />;

  const published = order.invitation?.status === "PUBLISHED";
  // Mirrors the Refund Policy, to help the admin decide. Not enforced: a
  // technical failure or a duplicate charge is refundable at any time.
  const daysSincePaid = order.paidAt ? daysSince(order.paidAt, openedAt) : null;
  const withinWindow =
    daysSincePaid !== null && daysSincePaid < REFUND_WINDOW_DAYS;

  return (
    <div className="flex flex-col gap-6">
      <AdminHeader
        title={`${order.template.name} · ${money(order.amountInPaise)}`}
        back={{ href: "/orders", label: "Orders" }}
      >
        <OrderStatusBadge status={order.status} />
      </AdminHeader>

      <Details
        rows={[
          [
            "Customer",
            order.user.deleted ? (
              <span className="text-muted-foreground">Deleted account</span>
            ) : (
              <Link
                href={`/users/${order.user.id}`}
                className="text-primary hover:underline"
              >
                {order.user.name} ({order.user.email})
              </Link>
            ),
          ],
          ["Design", order.template.name],
          [
            "Amount",
            order.listPriceInPaise === null
              ? money(order.amountInPaise)
              : `${money(order.amountInPaise)} (${order.discountPercent ?? "?"}% off ${money(order.listPriceInPaise)})`,
          ],
          ["Started", formatDateTime(order.createdAt)],
          ["Paid", order.paidAt ? formatDateTime(order.paidAt) : null],
          [
            "Refunded",
            order.refundedAt ? formatDateTime(order.refundedAt) : null,
          ],
          [
            "Invitation",
            order.invitation ? (
              <Link
                key="invitation"
                href={`/invitations/${order.invitation.id}`}
                className="text-primary hover:underline"
              >
                {order.invitation.slug} ({published ? "published" : "draft"})
              </Link>
            ) : null,
          ],
          ["Order ID", <code key="id">{order.id}</code>],
          ["Razorpay order", <code key="rzo">{order.razorpayOrderId}</code>],
          [
            "Razorpay payment",
            order.razorpayPaymentId ? (
              <code key="rzp">{order.razorpayPaymentId}</code>
            ) : null,
          ],
          [
            "Razorpay refund",
            order.razorpayRefundId ? (
              <code key="rzr">{order.razorpayRefundId}</code>
            ) : null,
          ],
        ]}
      />

      {order.status === "PAID" && (
        <section
          aria-labelledby="refund-heading"
          className="flex flex-col gap-3 rounded-xl border p-5"
        >
          <h2
            id="refund-heading"
            className="font-heading text-2xl font-semibold"
          >
            Refund
          </h2>
          <p className="text-sm text-muted-foreground">
            {withinWindow && !published
              ? `Paid ${daysSincePaid} day${daysSincePaid === 1 ? "" : "s"} ago and never published: within the ${REFUND_WINDOW_DAYS}-day refund window.`
              : published
                ? "This invitation has been published, so the Refund Policy only covers technical failures we couldn't fix, or duplicate charges."
                : `Paid more than ${REFUND_WINDOW_DAYS} days ago, so the Refund Policy only covers technical failures or duplicate charges.`}
          </p>
          <div>
            <RefundButton
              orderId={order.id}
              amount={money(order.amountInPaise)}
              customer={order.user.deleted ? "The customer" : order.user.name}
              hasInvitation={order.invitation !== null}
            />
          </div>
        </section>
      )}
    </div>
  );
}
