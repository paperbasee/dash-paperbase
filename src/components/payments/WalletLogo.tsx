import Image from "next/image";

import type { Wallet } from "@/lib/payment-numbers";
import { cn } from "@/lib/utils";

/**
 * Each wallet's logo for the light and the dark theme. bKash's "Kash" letters are near-black, so
 * the dark theme has its own copy with white letters; Nagad's red and orange read on both.
 */
const LOGOS: Record<Wallet, { light: string; dark: string }> = {
  bkash: {
    light: "/assets/payment-provider/BKash-bKash2-Logo.wine.svg",
    dark: "/assets/payment-provider/BKash-bKash2-Logo.dark.svg",
  },
  nagad: {
    light: "/assets/payment-provider/Nagad-Logo.wine.svg",
    dark: "/assets/payment-provider/Nagad-Logo.wine.svg",
  },
};

/** A wallet's logo; `label` names it where nothing beside it does (its alt text), else it is decoration. */
export function WalletLogo({
  wallet,
  width,
  height,
  className,
  label = "",
}: {
  wallet: Wallet;
  width: number;
  height: number;
  className: string;
  label?: string;
}) {
  const { light, dark } = LOGOS[wallet];
  const look = cn("w-auto select-none object-contain object-center [-webkit-user-drag:none]", className);
  if (light === dark) {
    return <Image src={light} alt={label} width={width} height={height} draggable={false} className={look} />;
  }
  return (
    <>
      <Image src={light} alt={label} width={width} height={height} draggable={false} className={cn(look, "dark:hidden")} />
      <Image src={dark} alt={label} width={width} height={height} draggable={false} className={cn(look, "hidden dark:block")} />
    </>
  );
}
