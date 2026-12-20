import { AppNav } from "@/components/app-nav";
import { Brand } from "@/components/brand";

export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-svh w-[220px] shrink-0 flex-col border-r bg-sidebar md:flex">
      <div className="flex h-12 items-center border-b px-4">
        <Brand />
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <AppNav />
      </div>
      <p className="border-t px-4 py-3 text-[11px] leading-snug text-muted-foreground">
        Indian venture capital intelligence. Every fact links to its source.
      </p>
    </aside>
  );
}
