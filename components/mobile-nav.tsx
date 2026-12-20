"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { AppNav } from "@/components/app-nav";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/** Top bar with the menu, shown below the md breakpoint instead of the sidebar. */
export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <div className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-background px-3 md:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open menu" />}>
          <Menu />
        </SheetTrigger>
        <SheetContent side="left" className="w-64 gap-0 p-0">
          <div className="flex h-12 items-center border-b px-4">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <Brand />
          </div>
          <div className="p-2">
            <AppNav onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <Brand />
    </div>
  );
}
