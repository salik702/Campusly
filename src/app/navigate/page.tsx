import type { Metadata } from "next";
import { Suspense } from "react";
import NavigationExperience from "@/components/nav/NavigationExperience";
import { LoadingPanel } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Walking Navigation",
  description:
    "GPS-guided walking navigation across the University of South Asia Cantt Campus with turn-by-turn steps, landmark photos, step-free routes and automatic recalculation.",
};

export default function NavigatePage() {
  return (
    <Suspense
      fallback={
        <div className="container-page py-10">
          <LoadingPanel label="Preparing navigation…" />
        </div>
      }
    >
      <NavigationExperience />
    </Suspense>
  );
}
