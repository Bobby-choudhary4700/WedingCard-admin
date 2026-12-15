import { Link } from "@/components/link";
import type { ReactNode } from "react";
import { TableShell } from "@/components/admin-ui";
import { formatDateTime, money } from "@/lib/format";
import type { AdminAction } from "@/lib/api/types";

/** The admin activity log as a table: when, who, and what they did. */
export function ActivityList({
  items,
  showAdmin = true,
}: {
  items: AdminAction[];
  showAdmin?: boolean;
}) {
  return (
    <TableShell>
      <thead>
        <tr>
          <th scope="col">When</th>
          {showAdmin && <th scope="col">Admin</th>}
          <th scope="col">What</th>
        </tr>
      </thead>
      <tbody>
        {items.map((a) => (
          <tr key={a.id}>
            <td className="align-top whitespace-nowrap text-muted-foreground">
              {formatDateTime(a.createdAt)}
            </td>
            {showAdmin && (
              <td className="align-top whitespace-nowrap">
                <Link
                  href={`/activity?admin=${a.admin.id}`}
                  className="hover:underline"
                  title={a.admin.email}
                >
                  {a.admin.name}
                </Link>
              </td>
            )}
            <td className="min-w-64 align-top">{describe(a)}</td>
          </tr>
        ))}
      </tbody>
    </TableShell>
  );
}

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" ? v : null);

function Target({ action }: { action: AdminAction }) {
  const { type, id, label } = action.target;
  const href =
    type === "USER"
      ? `/users/${id}`
      : type === "ORDER"
        ? `/orders/${id}`
        : type === "TEMPLATE" && action.action !== "template.delete"
          ? `/templates/${id}`
          : type === "INVITATION" && label !== "Deleted invitation"
            ? `/invitations/${id}`
            : null;
  if (!href) return <strong className="font-medium">{label}</strong>;
  return (
    <Link href={href} className="font-medium text-primary hover:underline">
      {label}
    </Link>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <span className="mt-0.5 block text-xs break-words text-muted-foreground">
      {children}
    </span>
  );
}

const STATUS_LABELS: Record<string, string> = {
  all: "all customers",
  active: "active customers",
  suspended: "suspended customers",
  unverified: "customers with unconfirmed email",
  deleted: "deleted accounts",
  admins: "admins",
};

/** One sentence per entry, from the action and the facts the API logged. */
function describe(a: AdminAction): ReactNode {
  const d = a.details ?? {};
  const t = <Target action={a} />;
  switch (a.action) {
    case "order.refund": {
      const amount = num(d.amountInPaise);
      return (
        <>
          Refunded order {t}
          {amount !== null && ` (${money(amount)})`}
        </>
      );
    }
    case "user.delete":
      return <>Deleted the account of {t}</>;
    case "user.suspend": {
      const links = num(d.linksTakenOffline);
      return (
        <>
          Suspended {t}
          {links !== null &&
            ` and took ${links} live link${links === 1 ? "" : "s"} offline`}
          {str(d.reason) && <Note>Reason: {str(d.reason)}</Note>}
        </>
      );
    }
    case "user.reactivate": {
      const links = num(d.linksRestored);
      return (
        <>
          Reactivated {t}
          {links !== null &&
            ` and put ${links} link${links === 1 ? "" : "s"} back online`}
        </>
      );
    }
    case "invitation.disable":
      return (
        <>
          Took the link {t} offline
          {str(d.note) && <Note>Note to the owner: {str(d.note)}</Note>}
        </>
      );
    case "invitation.enable":
      return (
        <>
          Put the link {t} back online
          {d.previousReason === "ACCOUNT_SUSPENDED" && (
            <Note>It had gone offline with the owner&apos;s suspension.</Note>
          )}
        </>
      );
    case "user.sign_out_everywhere": {
      const n = num(d.sessions);
      return (
        <>
          Signed {t} out everywhere
          {n !== null && ` (${n} device${n === 1 ? "" : "s"})`}
        </>
      );
    }
    case "user.password_reset_email":
      return <>Sent {t} a password-reset email</>;
    case "user.verification_email":
      return <>Resent the email confirmation to {t}</>;
    case "user.role_change":
      return d.to === "ADMIN" ? (
        <>Made {t} an admin</>
      ) : (
        <>Removed admin rights from {t}</>
      );
    case "user.export_csv":
      return (
        <>
          Exported {STATUS_LABELS[str(d.status) ?? "all"] ?? "customers"} as CSV
          {d.search === true && " (with a search)"}
        </>
      );
    case "template.create":
      return <>Added the design {t}</>;
    case "template.update": {
      const fields = Array.isArray(d.fields)
        ? d.fields.filter((f): f is string => typeof f === "string")
        : [];
      const discount =
        d.discount && typeof d.discount === "object"
          ? (d.discount as Record<string, unknown>)
          : null;
      const percent = discount ? num(discount.percent) : null;
      const startsAt = discount ? str(discount.startsAt) : null;
      const endsAt = discount ? str(discount.endsAt) : null;
      return (
        <>
          Edited the design {t}
          {fields.length > 0 && <Note>Changed: {fields.join(", ")}</Note>}
          {discount && (
            <Note>
              {percent === null
                ? "Discount switched off"
                : `Discount: ${percent}% off` +
                  (startsAt ? ` from ${formatDateTime(startsAt)}` : "") +
                  (endsAt ? ` until ${formatDateTime(endsAt)}` : "")}
            </Note>
          )}
        </>
      );
    }
    case "template.replace_html":
      return <>Replaced the page of the design {t}</>;
    case "template.delete":
      return <>Deleted the design {t}</>;
    case "template.asset_upload":
      return (
        <>
          Uploaded <code className="text-xs">{str(d.name) ?? "a file"}</code> to
          the design {t}
        </>
      );
    case "template.asset_delete":
      return (
        <>
          Removed <code className="text-xs">{str(d.name) ?? "a file"}</code>{" "}
          from the design {t}
        </>
      );
    default:
      return (
        <>
          {String(a.action)} · {t}
        </>
      );
  }
}
