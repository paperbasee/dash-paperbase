import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ABANDONED_PARAM, ORDER_PARAM } from "@/lib/orders/orders-panel";
import { ORDERS_VIEW_COOKIE, classicPathFor, ordersViewFrom } from "@/lib/orders/orders-view";
import { ClassicOrdersList } from "./_classic/ClassicOrdersList";
import { SplitOrdersPage } from "./_components/SplitOrdersPage";

type SearchParams = { [key: string]: string | string[] | undefined };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

/**
 * The Orders page in the view this browser chose (owner, 2026-12-04): Split, or Classic -- where an order or the
 * new order form in the address (`?order=`) opens on its own page, so every link to an order works in both.
 */
export default async function OrdersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const view = ordersViewFrom((await cookies()).get(ORDERS_VIEW_COOKIE)?.value);
  if (view === "split") return <SplitOrdersPage />;
  const query = await searchParams;
  const path = classicPathFor(one(query[ORDER_PARAM]), one(query[ABANDONED_PARAM]));
  if (path) {
    const { locale } = await params;
    redirect(`/${locale}${path}`);
  }
  return <ClassicOrdersList />;
}
