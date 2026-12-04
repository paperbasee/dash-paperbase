import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dashboardSegmentTitle } from "@/lib/dashboard-document-title";
import { ORDERS_VIEW_COOKIE, ordersViewFrom, splitPathFor } from "@/lib/orders/orders-view";
import { ClassicOrderPage } from "../_classic/ClassicOrderPage";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return dashboardSegmentTitle(locale, "orderDetails");
}

/**
 * An order's own page in Classic (owner, 2026-12-04); in Split the order opens on the Orders page, so old
 * bookmarks and links keep working.
 */
export default async function OrderPage({
  params,
}: {
  params: Promise<{ locale: string; public_id: string }>;
}) {
  if (ordersViewFrom((await cookies()).get(ORDERS_VIEW_COOKIE)?.value) === "classic") return <ClassicOrderPage />;
  const { locale, public_id } = await params;
  redirect(`/${locale}${splitPathFor(public_id)}`);
}
