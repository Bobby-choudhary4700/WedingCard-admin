/** Mirrors the API's /v1/admin/* responses (backend: src/modules/admin). */

export type OrderStatus = "CREATED" | "PAID" | "REFUNDED";

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AdminOrder {
  id: string;
  status: OrderStatus;
  /** What was charged (after any offer). */
  amountInPaise: number;
  currency: string;
  /** The usual price when an offer applied, else null. */
  listPriceInPaise: number | null;
  discountPercent: number | null;
  createdAt: string;
  paidAt: string | null;
  refundedAt: string | null;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  user: { id: string; name: string; email: string; deleted: boolean };
  template: { id: string; slug: string; name: string };
  invitation: { id: string; slug: string; status: string } | null;
}

export type AdminUserStatus = "active" | "suspended" | "deleted";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "USER" | "ADMIN";
  status: AdminUserStatus;
  emailVerified: boolean;
  signInMethods: ("password" | "google")[];
  createdAt: string;
  deletedAt: string | null;
  lastSeenAt: string | null;
  paidOrders: number;
  /** Paid orders that weren't refunded. */
  spentInPaise: number;
  invitations: number;
  /** Published and not taken offline (guests can open them). */
  liveInvitations: number;
}

export const USER_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "unverified", label: "Email not confirmed", short: "Unconfirmed" },
  { value: "deleted", label: "Deleted" },
  { value: "admins", label: "Admins" },
] as const;
export type UserFilter = (typeof USER_FILTERS)[number]["value"];

export const USER_SORTS = [
  { value: "joined", label: "Newest" },
  { value: "lastSeen", label: "Last seen" },
  { value: "spent", label: "Most spent" },
] as const;
export type UserSort = (typeof USER_SORTS)[number]["value"];

/** GET /admin/users: one page, plus how many accounts each filter has. */
export interface AdminUserList extends Paginated<AdminUser> {
  counts: Record<UserFilter, number>;
}

export interface AdminUserDetail extends AdminUser {
  suspension: {
    at: string;
    reason: string | null;
    by: { id: string; name: string } | null;
  } | null;
  /** Signed-in devices (IP addresses are shortened). */
  devices: {
    id: string;
    device: string;
    ip: string | null;
    lastUsedAt: string;
    createdAt: string;
  }[];
  orders: AdminOrder[];
  invitationList: {
    id: string;
    title: string;
    slug: string;
    status: string;
    updatedAt: string;
    /** Set while the site team has taken the link offline. */
    disabledAt: string | null;
  }[];
  /** The newest admin actions on this account. */
  activity: AdminAction[];
}

export type AdminActionType =
  | "order.refund"
  | "user.delete"
  | "user.suspend"
  | "user.reactivate"
  | "user.sign_out_everywhere"
  | "user.password_reset_email"
  | "user.verification_email"
  | "user.role_change"
  | "user.export_csv"
  | "template.create"
  | "template.update"
  | "template.replace_html"
  | "template.delete"
  | "template.asset_upload"
  | "template.asset_delete"
  | "invitation.disable"
  | "invitation.enable";

export type AdminTargetType =
  "USER" | "ORDER" | "TEMPLATE" | "INVITATION" | "USER_LIST";

/** One entry of the admin activity log (GET /admin/activity). */
export interface AdminAction {
  id: string;
  action: AdminActionType;
  createdAt: string;
  admin: { id: string; name: string; email: string };
  target: { type: AdminTargetType; id: string; label: string };
  details: Record<string, unknown> | null;
}

export interface AdminTemplate {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  /** The usual price. */
  priceInPaise: number;
  /** 1–90, or null for no discount. */
  discountPercent: number | null;
  /** ISO times; null = from now / no end date. */
  discountStartsAt: string | null;
  discountEndsAt: string | null;
  /** What a checkout started now charges. */
  currentPriceInPaise: number;
  discountState: "none" | "scheduled" | "active" | "ended";
  isActive: boolean;
  sortOrder: number;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: string;
  paidOrders: number;
}

export interface AdminTemplates {
  items: AdminTemplate[];
  categories: { slug: string; label: string }[];
}

export interface AdminStats {
  revenue: {
    grossInPaise: number;
    refundedInPaise: number;
    netInPaise: number;
    paidOrders: number;
    refundedOrders: number;
  };
  last30Days: { date: string; orders: number; grossInPaise: number }[];
  byTemplate: {
    templateId: string;
    slug: string;
    name: string;
    paidOrders: number;
    netInPaise: number;
  }[];
  customers: {
    total: number;
    newLast30Days: number;
    /** Signed in or used the site in the last 30 days. */
    activeLast30Days: number;
    /** Since the 1st of this month, India time. */
    newThisMonth: number;
    suspended: number;
  };
  invitations: {
    total: number;
    /** Published and not taken offline. */
    live: number;
    /** Not published and not taken offline. */
    drafts: number;
    /** Taken offline by the site team. */
    disabled: number;
  };
}

export const ORDER_FILTERS = [
  { value: "completed", label: "Paid & refunded" },
  { value: "paid", label: "Paid" },
  { value: "refunded", label: "Refunded" },
  { value: "abandoned", label: "Abandoned" },
  { value: "all", label: "All" },
] as const;

/** One uploaded file of a design (GET /admin/templates/:id). */
export interface TemplateAsset {
  name: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
}

/** GET /admin/templates/:id: catalog fields plus the page source and assets. */
export interface AdminTemplateDetail extends Omit<AdminTemplate, "paidOrders"> {
  thumbnailUrl: string | null;
  html: string;
  assets: TemplateAsset[];
  /** Names the page uses that aren't uploaded yet. */
  missingAssets: string[];
  paidOrders: number;
  invitations: number;
  createdAt: string;
}

/** POST /admin/templates/check (nothing is saved). */
export interface TemplateCheckResult {
  ok: boolean;
  problems: string[];
  warnings: string[];
  manifest: {
    name: string | null;
    description: string | null;
    category: string | null;
    tags: string[];
    priceInPaise: number | null;
    sections: {
      label: string;
      fields: { key: string; label: string; type: string; required: boolean }[];
    }[];
  } | null;
  assetNames: string[];
}

/** Disabled wins: a disabled link that was published is "disabled", not "live". */
export type AdminInvitationStatus = "live" | "draft" | "disabled";

export const INVITATION_FILTERS = [
  { value: "all", label: "All" },
  { value: "live", label: "Live" },
  { value: "draft", label: "Draft" },
  { value: "disabled", label: "Offline" },
] as const;
export type InvitationFilter = (typeof INVITATION_FILTERS)[number]["value"];

/** One invitation link (GET /admin/invitations). */
export interface AdminInvitation {
  id: string;
  slug: string;
  title: string;
  /** https://<slug>.<invite host>/ */
  url: string;
  status: AdminInvitationStatus;
  /** Published by the owner (true for an offline link that was live). */
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  disabled: {
    at: string;
    reason: "ADMIN" | "ACCOUNT_SUSPENDED";
    note: string | null;
  } | null;
  template: { id: string; slug: string; name: string };
  owner: { id: string; name: string; email: string; status: AdminUserStatus };
}

export interface AdminInvitationList extends Paginated<AdminInvitation> {
  counts: Record<InvitationFilter, number>;
  /** Every design, for the "filter by design" menu. */
  designs: { slug: string; name: string }[];
}

export interface AdminInvitationDetail extends AdminInvitation {
  allowIndex: boolean;
  disabledBy: { id: string; name: string } | null;
  order: {
    id: string;
    status: OrderStatus;
    amountInPaise: number;
    receiptNumber: string | null;
    paidAt: string | null;
  };
  /** The newest admin actions on this link. */
  activity: AdminAction[];
}
