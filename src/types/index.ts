import type { SocialAccount } from "@/lib/storeSocialLinks";

export interface Branding {
  public_id: string;
  logo_url: string | null;
  admin_name: string;
  owner_name: string;
  owner_email: string;
  currency_symbol: string;
  store_type: string;
  contact_email: string;
  phone: string;
  address: string;
  language?: "en" | "bn";
  /** Settings -> Store Info -> Identity's accounts, in the merchant's order (`lib/storeSocialLinks`). */
  social_links?: SocialAccount[];
  brand_showcase?: Array<{
    public_id: string;
    name: string;
    slug: string;
    image_url: string | null;
    redirect_url: string;
    brand_type: string;
    order: number;
    is_active: boolean;
  }>;
}

/** Variant option row on order line items (storefront); admin may use variant_option_labels instead. */
export interface OrderItemVariantOption {
  attribute_public_id: string;
  attribute_slug: string;
  attribute_name: string;
  value_public_id: string;
  value: string;
}

export interface OrderItem {
  public_id: string;
  product?: { public_id: string; name: string } | null;
  product_public_id: string | null;
  product_name: string;
  product_name_snapshot?: string;
  variant_snapshot?: string | null;
  status?: "active" | "deleted";
  is_unavailable?: boolean;
  /** False for another department's line, which a Staff member limited to categories can't change. */
  in_your_categories?: boolean;
  product_brand?: string;
  product_image: string | null;
  variant_public_id?: string | null;
  variant_sku?: string | null;
  variant_inventory_quantity?: number | null;
  variant_option_labels?: string[];
  /** Present on storefront order create responses; admin detail may omit. */
  variant_options?: OrderItemVariantOption[] | null;
  quantity: number;
  unit_price: string;
  unit_price_snapshot?: string;
  original_price: string;
  discount_amount: string;
  line_subtotal: string;
  line_total: string;
  /** Live catalog sell price (admin order detail); null if product removed. */
  catalog_unit_price?: string | null;
  /** Live list/MSRP used for discount display; mirrors catalog at read time. */
  catalog_list_price?: string | null;
}

/** Response from POST admin/orders/pricing-preview/ */
export interface OrderPricingPreview {
  subtotal_before_discount: string;
  discount_total: string;
  subtotal_after_discount: string;
  shipping_cost: string;
  total: string;
  lines?: Array<Record<string, string | number>>;
  /**
   * Every delivery option the chosen area offers for this basket, priced as the order will be (api 1.228.0), in
   * the shop's order: what the delivery picker offers.
   */
  delivery_options?: OrderDeliveryOption[];
  /** The option these totals priced: the one chosen, or the cheapest. */
  shipping_method_public_id?: string | null;
}

/** One delivery option of an area, priced for this basket (`OrderPricingPreview.delivery_options`). */
export interface OrderDeliveryOption {
  method_public_id: string;
  name: string;
  /** Money, as the API writes it ("150.00"); "0.00" is free. */
  price: string;
}

export type OrderStatus =
  | "pending"
  | "payment_pending"
  | "confirmed"
  | "cancelled";

export type OrderPaymentStatus =
  | "none"
  | "submitted"
  | "verified"
  | "failed";

/**
 * An order's customer record. The purchase numbers -- confirmed, and the parcel did not come back,
 * the Customers page's own rule -- come with one order only (api 1.226.0), never with list rows.
 */
export interface OrderCustomer {
  public_id: string;
  name: string;
  phone: string;
  total_orders?: number;
  /** Money, as the API writes it ("3790.00"). */
  total_spent?: string;
  is_repeat_customer?: boolean;
}

/**
 * One thing that happened to an order (api `OrderActivity`): what (`kind` + `detail`), when, and who -- a team
 * member or courier by name, Autopilot, the customer, Paperbase ("system"); null on a line rebuilt for an order older
 * than the recording, where nobody was kept.
 */
export interface OrderActivityLine {
  kind: "placed" | "status" | "payment" | "items" | "customer" | "shipping" | "note" | "flag" | "fraud" | "courier";
  at: string;
  actor: { kind: "staff" | "autopilot" | "customer" | "courier" | "system"; name: string } | null;
  detail: Record<string, unknown>;
  rebuilt: boolean;
}

export interface Order {
  public_id: string;
  order_number: string;
  user_public_id?: string | null;
  email: string;
  status: OrderStatus | string;
  payment_status?: OrderPaymentStatus;
  transaction_id?: string | null;
  payer_number?: string | null;
  /** bKash or Nagad, as the customer chose; blank when the payment did not say. */
  payment_provider?: string | null;
  flag?: string | null;
  subtotal_before_discount: string;
  discount_total: string;
  subtotal_after_discount: string;
  shipping_cost?: string;
  shipping_zone_public_id?: string | null;
  shipping_method_public_id?: string | null;
  /** The delivery area and option by name (one order only, api 1.228.0). */
  shipping_zone_name?: string | null;
  shipping_method_name?: string | null;
  total: string;
  shipping_name: string;
  shipping_address: string;
  phone: string;
  district: string;
  courier_provider?: string;
  courier_consignment_id?: string;
  sent_to_courier?: boolean;
  courier_dispatch_pending?: boolean;
  /** Why the last courier send failed; empty while one runs or once one succeeds. */
  courier_dispatch_error?: string;
  dispatched_by_autopilot?: boolean;
  /** The team made this order from an abandoned checkout (api 1.230.0). */
  from_abandoned_checkout?: boolean;
  customer_confirmation_sent_at?: string | null;
  /**
   * When the order first reached each step (one order only, api 1.226.0): the open order's
   * progress. Absent from list rows and from an older API, so a screen leaves the time out then.
   */
  confirmed_at?: string | null;
  cancelled_at?: string | null;
  dispatched_at?: string | null;
  delivered_at?: string | null;
  returned_at?: string | null;
  /**
   * What happened to the order, newest first, with who and when (one order only, api 1.227.0): the open order's
   * timeline. Absent from list rows, and while the whole order loads.
   */
  activity?: OrderActivityLine[];
  /** The customer record behind the order (one order only); null when there is none. */
  customer?: OrderCustomer | null;
  delivery_status:
    | "not_dispatched"
    | "in_transit"
    | "delivered"
    | "partial_delivered"
    | "cancelled"
    | "unknown";
  delivery_status_updated_at: string | null;
  last_tracking_message: string;
  /** The team's one note on this order; never shown to the shopper. */
  merchant_note?: string;
  merchant_note_updated_at?: string | null;
  merchant_note_updated_by?: string;
  /** The fraud check's colour, kept when the order was checked; "" never checked. */
  fraud_risk?: "safe" | "caution" | "new" | "risky" | "";
  fraud_success_ratio?: number | null;
  fraud_total_parcels?: number | null;
  fraud_checked_at?: string | null;
  /** A fraud report is kept with the order: its check opens it at once. */
  fraud_report?: boolean;
  items?: OrderItem[];
  items_count?: number;
  has_unavailable_products?: boolean;
  unavailable_products_count?: number;
  /** True when created after the user's last orders-page visit (admin list only). */
  is_new?: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Admin product list/detail (`/api/v1/admin/products/`).
 */
export interface Product {
  public_id: string;
  name: string;
  /** Detail only: the brand's `public_id`, which is also what a save sends. */
  brand?: string | null;
  /** Read-only, on both list and detail. The id is not a thing to show anyone. */
  brand_name?: string | null;
  /** List only; the detail shape calls the same value `brand`. */
  brand_public_id?: string | null;
  /**
   * Detail only: the questions the merchant wrote about this product, in their
   * order. Merchant-authored — shoppers never submit here.
   */
  faq?: { question: string; answer: string }[];
  slug: string;
  price: string;
  original_price: string | null;
  /** Admin detail: multipart file field (path/URL). */
  image?: string | null;
  /** Admin list: absolute or relative image URL. */
  image_url?: string | null;
  /** Admin detail: selected category `public_id`. */
  category?: string;
  category_public_id?: string;
  category_slug?: string;
  category_name?: string;
  stock_tracking?: boolean;
  description?: string;
  /** Admin/catalog: sellable quantity (inventory-aligned). */
  available_quantity?: number;
  total_stock?: number;
  stock_source?: string;
  variant_count?: number;
  is_active: boolean;
  /** Ships free on its own flag. Optional: older API builds do not send it. */
  free_delivery?: boolean;
  extra_data?: Record<string, string | number | boolean>;
  images?: ProductImage[];
  /** Admin list: manual sort index within category. */
  display_order?: number;
  /** Prepayment requirement for checkout; applies to all variants. */
  prepayment_type?: ProductPrepaymentType;
  created_at: string;
  updated_at?: string;
}

export type ProductPrepaymentType = "none" | "delivery_only" | "full";

export interface ProductImage {
  public_id: string;
  product_public_id: string;
  image: string;
  order: number;
}

/** Admin API: product variant (SKU) row. */
export interface ProductVariant {
  public_id: string;
  product_public_id: string;
  sku: string;
  price_override: string | null;
  /** Short note shown in the storefront when this variant is selected. */
  price_note: string | null;
  /** Catalog sell price (override or product base); admin list/detail. */
  effective_price?: string;
  available_quantity: number;
  stock_source?: string;
  is_active: boolean;
  attribute_value_public_ids: string[];
  option_labels: string[];
  /** Each option by name, in the labels' order (api 1.228.0): the order editors' chips. */
  options?: ProductVariantOption[];
  created_at: string;
  updated_at: string;
}

/** One option of a variant: Color White. */
export interface ProductVariantOption {
  attribute: string;
  value: string;
  value_public_id: string;
}

/** Admin API: global attribute type (Color, Size, …). */
export interface ProductAttributeAdmin {
  public_id: string;
  name: string;
  slug: string;
  order: number;
  values: ProductAttributeValueAdmin[];
}

export interface ProductAttributeValueAdmin {
  public_id: string;
  attribute_public_id?: string;
  attribute_name?: string;
  value: string;
  order: number;
}

/** Admin `GET /admin/categories/?tree=1` node (nested). */
export interface AdminCategoryTreeNode {
  public_id: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  parent: string | null;
  parent_name: string;
  order: number;
  is_active: boolean;
  /** Every product in this category ships free. Optional: older API builds do not send it. */
  free_delivery?: boolean;
  product_count: number;
  child_count: number;
  children: AdminCategoryTreeNode[];
}

/**
 * One of the shop's brands (`/api/v1/admin/brands/`).
 *
 * `product_count` is what a merchant reads before deleting one. Deleting is
 * safe either way -- the products keep existing and simply stop having a
 * brand -- but a merchant deserves to know how many they are about to touch.
 */
export interface AdminBrand {
  public_id: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  is_active: boolean;
  product_count: number;
  created_at: string;
}

/** One photo on a review (`/api/v1/admin/reviews/`). At most two per review. */
export interface AdminReviewImage {
  public_id: string;
  image: string | null;
  /** The card-sized copy. What the queue shows; `image` is the full one. */
  thumbnail: string | null;
  order: number;
}

/**
 * A review as the Reviews tab reads it.
 *
 * Almost all of it is read-only: a merchant decides, answers, deletes, or adds
 * one of their own. `reply` is the only field of theirs to write — a review the
 * shop can rewrite is not a review.
 */
export interface AdminReview {
  public_id: string;
  product_public_id: string;
  product_name: string;
  /** Empty when the shop added it; `source` is what says so in words. */
  account_public_id: string | null;
  rating: number;
  body: string;
  display_name: string;
  source: "shopper" | "merchant";
  status: "pending" | "published" | "rejected";
  is_verified_buyer: boolean;
  images: AdminReviewImage[];
  reply: string;
  replied_at: string | null;
  created_at: string;
  /** Sent back on Approve, so a review edited since it was read is refused. */
  updated_at: string;
  moderated_at: string | null;
}

export type AdminReviewCounts = Record<AdminReview["status"], number>;

export interface SupportTicketAttachment {
  public_id: string;
  file: string;
  created_at: string;
}

/** Admin API: support ticket (matches AdminSupportTicketSerializer). */
export interface SupportTicket {
  public_id: string;
  store_public_id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  order_number: string | null;
  category: string;
  priority: string;
  status: string;
  internal_notes: string;
  attachments: SupportTicketAttachment[];
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  orders: {
    total: number;
    pending: number;
    confirmed: number;
    cancelled: number;
  };
  revenue: string;
  products: {
    total: number;
    active: number;
    out_of_stock: number;
  };
  category_roots: number;
  category_total: number;
  support_tickets: number;
  /** Reviews WAITING for a decision — the sidebar badge, not a total. */
  reviews_pending?: number;
  customers_count?: number;
  blogs_count?: number;
  recent_orders: Order[];
}

export interface PaginatedResponse<T> {
  next: string | null;
  previous: string | null;
  results: T[];
  count?: number;
  /** Page numbers: every list on the admin paginator carries these; a cursor list does not. */
  page?: number;
  pages?: number;
  page_size?: number;
}

/** Admin trashed product row (`GET/DELETE admin/trash/`, `POST admin/trash/{public_id}/restore/`). */
export interface TrashItem {
  id: string;
  public_id: string;
  name: string;
  trashed_at: string;
  expires_at: string;
}

export interface ActivityActor {
  public_id: string;
  email: string;
  full_name: string;
}

export interface ActivityLog {
  public_id: string;
  created_at: string;
  actor: ActivityActor | null;
  action: "create" | "update" | "delete" | "custom";
  entity_type: string;
  entity_id: string;
  summary: string;
  metadata: Record<string, unknown>;
}

export interface Inventory {
  public_id: string;
  product_public_id: string;
  product_name: string;
  variant_public_id: string | null;
  variant_sku: string | null;
  /** Attribute option lines, same format as variants list (e.g. "Color: Red"). */
  option_labels: string[];
  quantity: number;
  low_stock_threshold: number;
  is_tracked: boolean;
  updated_at: string;
  is_low: boolean;
}

export interface StockMovement {
  public_id: string;
  change: number;
  reason: string;
  reference: string;
  created_at: string;
  actor_public_id: string | null;
}

export interface BlogTag {
  public_id: string;
  name: string;
  slug: string;
  created_at?: string;
}

/** Admin blog CRUD (`/api/v1/admin/blogs/`). Storefront GET uses `featured_image_url`. */
export interface Blog {
  public_id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  featured_image: string | null;
  featured_image_url: string | null;
  meta_title: string;
  meta_description: string;
  tags: BlogTag[];
  published_at: string | null;
  is_featured: boolean;
  is_public: boolean;
  views: number;
  author_name: string;
  created_at: string;
  updated_at: string;
}


/** Store popup image row for `GET/PATCH admin/popups/` + storefront modal payload. */
export interface StorePopupImage {
  public_id: string;
  image_url: string | null;
  order: number;
  created_at?: string;
}

export type StorePopupShowFrequency = "session" | "daily" | "always";

/** Store popup payload for editor + storefront modal. */
export interface StorePopup {
  public_id: string;
  title: string;
  description: string;
  button_text: string;
  button_link: string;
  delay_seconds: number;
  show_frequency: StorePopupShowFrequency;
  show_on_all_pages: boolean;
  is_active: boolean;
  images: StorePopupImage[];
  created_at: string;
  updated_at: string;
}

export interface Customer {
  public_id: string;
  name: string;
  email: string | null;
  phone: string;
  address: string | null;
  total_orders: number;
  total_spent: string | number;
  first_order_at?: string | null;
  last_order_at?: string | null;
  is_repeat_customer?: boolean;
  avg_order_interval_days?: string | number | null;
  created_at: string;
  updated_at?: string;
}

/**
 * A shopper who signed in to the storefront. Distinct from `Customer`, which is
 * the phone-keyed record built from orders: the two are separate tabs of the
 * customers screen and are never merged. A person can appear in both.
 *
 * Read-only — the API exposes no way to create, edit or delete one.
 */
/** One row of the Products page's "Most wished-for" tab. `saved_by` counts
 *  people, not rows: one shopper saving two sizes is one person who wants it. */
/** One line of what somebody had in their basket when they stopped. */
export interface AbandonedCheckoutItem {
  name: string;
  variant: string;
  /** What the New order form starts from when the row is converted. */
  product_public_id: string;
  variant_public_id: string | null;
  quantity: number;
  unit_price: string;
}

/**
 * Somebody who started checking out and did not finish.
 *
 * The phone is the point: an abandoned cart is a statistic, an abandoned
 * checkout is a phone call.
 */
export interface AbandonedCheckout {
  id: number;
  cart_public_id: string;
  account_public_id: string | null;
  name: string;
  phone: string;
  email: string;
  shipping_address: string;
  district: string;
  /** Apart from the address, unlike an order's: the shopper may have left before typing it (api 1.231.0). */
  thana: string;
  items: AbandonedCheckoutItem[];
  item_count: number;
  value: string | number;
  created_at: string;
  updated_at: string;
}

export interface MostWishedForProduct {
  public_id: string;
  name: string;
  slug: string;
  price: string | number;
  image_url: string | null;
  category_name: string | null;
  is_active: boolean;
  saved_by: number;
}

export interface CustomerAccount {
  public_id: string;
  name: string;
  /** The verified address they sign in with; null until one is verified. */
  email: string | null;
  created_at: string;
  last_seen_at: string | null;
  /** Confirmed orders placed while signed in — same definition the Customers tab uses. */
  total_orders: number;
  total_spent: string | number;
  first_order_at?: string | null;
  last_order_at?: string | null;
  /** Derived from the confirmed signed-in order count, not a stored column. */
  is_repeat_customer: boolean;
}

/** How a shopper signs in. Only `email` exists today; the list shape is what makes
 *  a phone or social login a later addition rather than a redesign. */
export interface CustomerIdentity {
  provider: string;
  identifier: string;
  verified_at: string | null;
}

/** One thing a shopper saved, on their own account page. */
export interface CustomerSavedItem {
  product_public_id: string;
  product_name: string;
  variant_public_id: string | null;
  saved_at: string;
}

export interface CustomerAccountDetailsResponse {
  account: {
    public_id: string;
    name: string;
    email: string | null;
    created_at: string;
    last_seen_at: string | null;
  };
  analytics: {
    total_orders: number;
    total_spent: string | number;
    first_order_at: string | null;
    last_order_at: string | null;
    average_order_value: string | number;
  };
  identities: CustomerIdentity[];
  saved_items: CustomerSavedItem[];
}

export interface CustomerDetailsResponse {
  customer: {
    public_id: string;
    name: string;
    email: string | null;
    phone: string;
    address: string | null;
  };
  analytics: {
    total_orders: number;
    total_spent: string;
    first_order_at: string | null;
    last_order_at: string | null;
    is_repeat_customer: boolean;
    avg_order_interval_days: string | number | null;
  };
}

/**
 * The Shipping page: a delivery area with its options and their prices (api 1.228.0, admin/shipping-areas/).
 * `delivery_time` is in days, as the shop shows it ("1-2").
 */
export interface ShippingArea {
  public_id: string;
  name: string;
  delivery_time: string;
  is_default: boolean;
  is_active: boolean;
  options: ShippingAreaOption[];
}

/**
 * An option of an area: one price (`price`, and `free_from` when it is free from an order total), or -- priced any
 * other way -- only its `bands`, which are always given.
 */
export interface ShippingAreaOption {
  method_public_id: string;
  name: string;
  is_active: boolean;
  price: string | null;
  free_from: string | null;
  bands: ShippingAreaBand[];
}

/** From `min` up to `max` order total (either open), at `price`. Money as the API writes it. */
export interface ShippingAreaBand {
  min: string | null;
  max: string | null;
  price: string;
}

export interface ShippingZone {
  public_id: string;
  name: string;
  is_active: boolean;
  /** The area the shop's checkout starts on; at most one per shop. */
  is_default?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Courier {
  public_id: string;
  provider: "steadfast";
  api_key_masked: string;
  secret_key_masked: string;
  has_webhook_token?: boolean;
  /** False once disconnected: the account stays, its keys are gone. */
  is_connected: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface IntegrationEventSettings {
  track_purchase: boolean;
  track_initiate_checkout: boolean;
  track_add_to_cart: boolean;
  track_view_content: boolean;
}

export interface MarketingIntegration {
  public_id: string;
  provider: "facebook" | "google_analytics" | "tiktok";
  pixel_id: string;
  access_token_masked: string;
  /** False once disconnected: the pixel and its settings stay, the token is gone. */
  is_connected: boolean;
  test_event_code: string;
  is_active: boolean;
  event_settings: IntegrationEventSettings | null;
  created_at: string;
  updated_at: string;
}

/**
 * A discount code, as the dashboard reads it.
 *
 * `times_used` and `total_discount` are counted by the server over the
 * redemptions, never stored on the row — a stored tally drifts the first time
 * anything fails halfway, and a wrong one either refuses a good code or
 * honours a spent one. `times_used` excludes cancelled orders, exactly as the
 * usage limit does, so the number a merchant reads is the number deciding
 * whether the next shopper gets in.
 */
export interface Coupon {
  public_id: string;
  code: string;
  kind: "percent" | "fixed";
  value: string;
  min_spend: string | null;
  max_discount: string | null;
  usage_limit: number | null;
  per_customer_limit: number | null;
  starts_at: string | null;
  expires_at: string | null;
  applies_to: "all" | "products" | "categories";
  product_public_ids: string[];
  category_public_ids: string[];
  is_active: boolean;
  created_at: string;
  times_used: number;
  total_discount: string;
}

export interface CouponWrite {
  code?: string;
  kind?: "percent" | "fixed";
  value?: string;
  min_spend?: string | null;
  max_discount?: string | null;
  usage_limit?: number | null;
  per_customer_limit?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
  applies_to?: "all" | "products" | "categories";
  is_active?: boolean;
}
