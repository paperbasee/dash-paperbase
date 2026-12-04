"use client";

import { useTranslations } from "next-intl";
import { History, Menu, Search } from "lucide-react";
import { DeferredNavLink } from "@/components/navigation/DeferredNavLink";
import { useSearchModal } from "@/context/SearchModalContext";
import { Button } from "@/components/ui/button";
import NoticesBell from "@/components/notices/NoticesBell";
import { cn } from "@/lib/utils";

interface MobileNavBarProps {
  onMenuClick: () => void;
}

export default function MobileNavBar({ onMenuClick }: MobileNavBarProps) {
  const { setOpen: setSearchOpen } = useSearchModal();
  const tMobile = useTranslations("mobileNav");

  return (
    <div
      className={cn(
        "sticky z-40 flex h-14 items-center justify-between border-b border-border bg-background px-4 md:hidden",
        "top-0"
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label={tMobile("openMenu")}
        onClick={onMenuClick}
        className="-ml-2 px-0"
      >
        <Menu className="size-5" />
      </Button>
      <div className="flex items-center gap-1 -mr-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label={tMobile("searchAria")}
          onClick={() => setSearchOpen(true)}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <Search className="size-5" />
        </Button>
        <NoticesBell />
        <Button
          variant="ghost"
          size="icon"
          asChild
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <DeferredNavLink href="/activities" aria-label={tMobile("activitiesAria")}>
            <History className="size-5" />
          </DeferredNavLink>
        </Button>
      </div>
    </div>
  );
}
