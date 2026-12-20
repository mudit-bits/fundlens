import Link from "next/link";
import { SearchX } from "lucide-react";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="p-4 md:p-6">
      <StateMessage
      icon={SearchX}
      title="Page not found"
      description="The page you are looking for does not exist."
      action={
        <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Back to Discover
        </Link>
      }
      />
    </div>
  );
}
