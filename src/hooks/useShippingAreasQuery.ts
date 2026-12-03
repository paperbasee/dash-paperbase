"use client";

import { useQuery } from "@tanstack/react-query";

import api from "@/lib/api";
import { shippingAreasQueryKey } from "@/lib/query-keys";
import type { ShippingArea } from "@/types";

/** Every delivery area with its options and their prices: the Shipping page (api 1.228.0). */
export function useShippingAreasQuery() {
  return useQuery({
    queryKey: shippingAreasQueryKey,
    queryFn: async () => (await api.get<ShippingArea[]>("admin/shipping-areas/")).data,
  });
}
