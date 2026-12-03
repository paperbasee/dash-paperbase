import { listPageKey, type ListPageParams } from "@/lib/paging";

import type { AnalyticsBucket } from "@/lib/basicAnalyticsService";

export const brandingQueryKey = ["branding", "admin"] as const;

export const navCountsQueryKey = ["nav-counts"] as const;

export const featuresQueryKey = ["features"] as const;

/** The shop's own policies (Settings -> Policies), also read by the theme editor. */
export const policiesQueryKey = ["policies"] as const;

export const myPermissionsQueryKey = ["me", "permissions"] as const;
export const teamRolesQueryKey = ["team", "roles"] as const;
export const teamMembersQueryKey = ["team", "members"] as const;
export const teamInvitesQueryKey = ["team", "invites"] as const;

export const systemNotificationActiveQueryKey = ["system-notifications", "active"] as const;

export const inventoryCountsQueryKey = ["inventory", "counts"] as const;

/** @deprecated Use inventoryCountsQueryKey */
export const inventoryStatusQueryKey = inventoryCountsQueryKey;

/** Everything the home page asks for: an order event or Refresh reloads it all. */
export const homeQueryKeyRoot = ["home"] as const;

/** The orders panel for the period the home page's switch picks. */
export function dashboardAnalyticsQueryKey(filters: {
  startDate: string;
  endDate: string;
  bucket: AnalyticsBucket;
}) {
  return [...homeQueryKeyRoot, "orders-panel", filters] as const;
}

/** The home page's "right now" numbers: the order flow and what needs attention. */
export const homeNumbersQueryKey = [...homeQueryKeyRoot, "numbers"] as const;

/** The money the courier holds for the shop (owner and Admins). */
export const courierBalanceQueryKey = [...homeQueryKeyRoot, "courier-balance"] as const;

/** The analytics page: one report per section, for the days asked. */
export const analyticsQueryKeyRoot = ["analytics", "sections"] as const;

export function analyticsSectionQueryKey(section: string, periodQuery: string) {
  return [...analyticsQueryKeyRoot, section, periodQuery] as const;
}

export const analyticsLiveQueryKey = [...analyticsQueryKeyRoot, "live"] as const;

export const couponsQueryKeyRoot = ["coupons"] as const;

export function couponsQueryKey(params: ListPageParams) {
  return [...couponsQueryKeyRoot, ...listPageKey(params)] as const;
}

export const shippingZonesQueryKey = ["shipping", "zones"] as const;

/** The Shipping page: every area with its options (admin/shipping-areas/). */
export const shippingAreasQueryKey = ["shipping", "areas"] as const;

export const ordersListQueryKeyRoot = ["orders", "list"] as const;

export type OrdersListParams = Record<string, string>;

export function ordersListQueryKey(params: OrdersListParams) {
  return [...ordersListQueryKeyRoot, params] as const;
}

export const orderDetailQueryKeyRoot = ["orders", "detail"] as const;

export function orderDetailQueryKey(publicId: string) {
  return [...orderDetailQueryKeyRoot, publicId] as const;
}

export const productsListQueryKeyRoot = ["products", "list"] as const;

export type ProductsListParams = Record<string, string>;

export function productsListQueryKey(params: ProductsListParams) {
  return [...productsListQueryKeyRoot, params] as const;
}

export function productDetailQueryKey(publicId: string) {
  return ["products", "detail", publicId] as const;
}

export const customersListQueryKeyRoot = ["customers", "list"] as const;

export type CustomersListParams = Record<string, string | number>;

export function customersListQueryKey(params: CustomersListParams) {
  return [...customersListQueryKeyRoot, params] as const;
}

export function customerDetailQueryKey(publicId: string) {
  return ["customers", "detail", publicId] as const;
}

export const customerAccountsListQueryKeyRoot = ["customer-accounts", "list"] as const;

export function customerAccountsListQueryKey(params: CustomersListParams) {
  return [...customerAccountsListQueryKeyRoot, params] as const;
}

export const abandonedCheckoutsQueryKeyRoot = ["abandoned-checkouts", "list"] as const;

export function abandonedCheckoutsQueryKey(params: CustomersListParams) {
  return [...abandonedCheckoutsQueryKeyRoot, params] as const;
}

export const mostWishedForQueryKey = ["products", "most-wished-for"] as const;

export function customerAccountDetailQueryKey(publicId: string) {
  return ["customer-accounts", "detail", publicId] as const;
}

export type InventoryListParams = Record<string, string | number>;

export const inventoryListQueryKey = (params?: InventoryListParams) =>
  ["inventory", "list", ...(params ? [params] : [])] as const;

export type SupportTicketsListParams = Record<string, string | number>;

export const supportTicketsListQueryKey = (params?: SupportTicketsListParams) =>
  ["support-tickets", "list", ...(params ? [params] : [])] as const;

export const supportTicketDetailQueryKey = (publicId: string) =>
  ["support-tickets", "detail", publicId] as const;

export const categoriesQueryKey = ["categories"] as const;

export const brandsQueryKey = ["brands"] as const;

export const reviewsQueryKeyRoot = ["reviews"] as const;

/** One page of the Reviews tab: the list depends on the status filter. */
export const reviewsQueryKey = (status: string, params: ListPageParams) =>
  [...reviewsQueryKeyRoot, "list", status, ...listPageKey(params)] as const;

export const reviewCountsQueryKey = [...reviewsQueryKeyRoot, "counts"] as const;

export const variantsQueryKeyRoot = ["variants"] as const;

/** Product picker on the Variants page: one page of products per typed search. */
export function variantsProductSearchQueryKey(search: string) {
  return [...variantsQueryKeyRoot, "product-search", search] as const;
}

/** The product selected on the Variants page (price, variant count). */
export function variantsProductQueryKey(productId: string) {
  return [...variantsQueryKeyRoot, "product", productId] as const;
}

export const variantsAttributesQueryKey = [...variantsQueryKeyRoot, "attributes"] as const;

/** Every variant of one product (Variants page, product selected). */
export const variantsListQueryKeyRoot = [...variantsQueryKeyRoot, "list"] as const;

export function variantsListQueryKey(productId: string) {
  return [...variantsListQueryKeyRoot, productId] as const;
}

/** Store-wide variant search, loaded one page at a time. */
export const variantsSearchQueryKeyRoot = [...variantsQueryKeyRoot, "search"] as const;

export function variantsSearchQueryKey(search: string, status: string) {
  return [...variantsSearchQueryKeyRoot, search, status] as const;
}

/**
 * Active variants (with stock) of one product, as the order editors (order edit and new order)
 * show them. Under the variants root so a Variants page save invalidates it; never shared with
 * variantsListQueryKey, whose fetcher includes inactive variants.
 */
export const orderEditorVariantsQueryKeyRoot = [...variantsQueryKeyRoot, "order-editor"] as const;

export function orderEditorVariantsQueryKey(productId: string) {
  return [...orderEditorVariantsQueryKeyRoot, productId] as const;
}

export const popupsQueryKey = ["popups"] as const;

export const blogsListQueryKeyRoot = ["blogs", "list"] as const;

export type BlogsListParams = Record<string, string>;

export function blogsListQueryKey(params?: BlogsListParams) {
  return [...blogsListQueryKeyRoot, ...(params ? [params] : [])] as const;
}

export function blogDetailQueryKey(publicId: string) {
  return ["blogs", "detail", publicId] as const;
}

export const blogTagsQueryKey = ["blog-tags"] as const;

export const trashQueryKeyRoot = ["trash", "list"] as const;

export function trashQueryKey(params: { page: number; pageSize: number }) {
  return [...trashQueryKeyRoot, params.page, params.pageSize] as const;
}

export const couriersQueryKey = ["couriers"] as const;

export const districtsQueryKey = ["districts"] as const;

export const checkoutSettingsQueryKey = ["checkout-settings"] as const;
/** Settings > Payments: the shop's bKash and Nagad numbers (owner only). */
export const paymentNumbersQueryKey = ["payment-numbers"] as const;
/** Settings > Fraud check: Paperbase's check or the shop's own key (phase 5a); the orders list warns from it too. */
export const fraudKeyQueryKey = ["fraud-key"] as const;


export const domainsQueryKey = ["domains"] as const;

export const marketingIntegrationsQueryKey = ["marketing-integrations"] as const;
export const purchaseTimingQueryKey = ["marketing-integrations", "purchase-timing"] as const;

export const storeSettingsCurrentQueryKey = ["store-settings", "current"] as const;

export const emailNotificationPrefsQueryKey = storeSettingsCurrentQueryKey;


export const themePresetsQueryKey = ["theming", "presets"] as const;

/**
 * Theme library (Settings > Customization) and the theme editor. Outside ["theming"],
 * so the card style picker's invalidations never refetch them, and never persisted
 * to IndexedDB (their queries set meta.persist: false): a draft and its revision
 * must come from the server, not from a copy up to 15 days old.
 */
export const themesQueryKey = ["themes"] as const;

export const themeEditorQueryKey = ["themeEditor"] as const;

/** One category, product and blog post the editor's preview can show; dropped with the editor. */
export const themeEditorExamplesQueryKey = ["themeEditor", "examples"] as const;

/** The saved versions the editor's History sheet lists; read again each time it opens. */
/** The pictures this shop has already placed, for the editor's picture picker. */
export const themeEditorImagesQueryKey = ["themeEditor", "images"] as const;

/** The home page's setup guide (GET store/setup-guide/), the owner's only. */
export const setupGuideQueryKey = ["store", "setup-guide"] as const;

/** The active shop itself (GET store/), readable by every team member; the sidebar reads its live address. */
export const storeQueryKey = ["store", "current"] as const;

/** A new shop's free trial in days (GET billing/trial/), for the sign-up page. */
export const trialOfferQueryKey = ["billing", "trial"] as const;

/** Settings > Billing: the overview (GET billing/overview/), and Paperbase's plans (GET billing/plans/). */
export const billingOverviewQueryKey = ["billing", "overview"] as const;
export const billingPlansQueryKey = ["billing", "plans"] as const;

/** The owner's Sessions tab: live sign-ins, and one page of sign-in history. */
export const activeSessionsQueryKey = ["sessions", "active"] as const;
export function sessionHistoryQueryKey({ page, pageSize }: { page: number; pageSize: number }) {
  return ["sessions", "history", page, pageSize] as const;
}
