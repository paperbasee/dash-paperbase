import { redirect } from "next/navigation";

/**
 * An order opens on the Orders page now, where it is also edited (owner, 2026-12-02: the order's own
 * page is gone); keeps old bookmarks and links working.
 */
export default async function LegacyOrderRedirect({
  params,
}: {
  params: Promise<{ locale: string; public_id: string }>;
}) {
  const { locale, public_id } = await params;
  redirect(`/${locale}/orders?order=${encodeURIComponent(public_id)}`);
}
