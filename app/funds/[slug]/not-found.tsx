import Link from "next/link";
import { SearchX } from "lucide-react";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";

export default function FundNotFound() {
  return (
    <div className="p-4 md:p-6">
      <StateMessage
        icon={SearchX}
        title="Fund not found"
        description="There is no fund at this address. It may have been renamed or removed."
        action={
          <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Back to Discover
          </Link>
        }
      />
    </div>
  );
}
