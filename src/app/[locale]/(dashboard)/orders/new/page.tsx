import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dashboardSegmentTitle } from "@/lib/dashboard-document-title";
import { newOrderHref } from "@/lib/orders/orders-panel";
import { ORDERS_VIEW_COOKIE, ordersViewFrom } from "@/lib/orders/orders-view";
import { ClassicNewOrderPage } from "../_classic/ClassicNewOrderPage";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return dashboardSegmentTitle(locale, "orderNew");
}

/**
 * The Add order page in Classic (owner, 2026-12-04); in Split the form opens on the Orders page, an abandoned
 * checkout's `?abandoned=` with it.
 */
export default async function NewOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (ordersViewFrom((await cookies()).get(ORDERS_VIEW_COOKIE)?.value) === "classic") {
    // The form reads `?abandoned=` (converting an abandoned checkout); reading search params needs a boundary.
    return (
      <Suspense fallback={null}>
        <ClassicNewOrderPage />
      </Suspense>
    );
  }
  const { locale } = await params;
  const { abandoned } = await searchParams;
  redirect(`/${locale}${newOrderHref(typeof abandoned === "string" ? abandoned : undefined)}`);
}
