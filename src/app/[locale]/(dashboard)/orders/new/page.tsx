import { redirect } from "next/navigation";
import { newOrderHref } from "@/lib/orders/orders-panel";

/**
 * A new order is made on the Orders page now, in the right side where an open order shows (owner,
 * 2026-12-03: Add order no longer opens its own page); keeps old bookmarks and links working, an
 * abandoned checkout's `?abandoned=` included.
 */
export default async function LegacyNewOrderRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { locale } = await params;
  const { abandoned } = await searchParams;
  redirect(`/${locale}${newOrderHref(typeof abandoned === "string" ? abandoned : undefined)}`);
}
