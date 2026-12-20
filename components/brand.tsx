import Link from "next/link";
import { Landmark } from "lucide-react";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
      <span className="flex size-6 items-center justify-center rounded-sm bg-brand text-white">
        <Landmark aria-hidden className="size-3.5" />
      </span>
      FundLens
    </Link>
  );
}
