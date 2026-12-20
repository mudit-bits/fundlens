import { Database } from "lucide-react";
import { StateMessage } from "@/components/state-message";

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Discover</h1>
        <p className="text-sm text-muted-foreground">
          Sourced profiles of Indian venture capital funds.
        </p>
      </div>
      <StateMessage
        icon={Database}
        title="No funds yet"
        description="Fund data will appear here once the database is set up."
      />
    </div>
  );
}
