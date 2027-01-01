import type { Metadata } from "next";
import { Suspense } from "react";
import CompanionChat from "@/components/companion/CompanionChat";
import { LoadingPanel } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "AI Campus Companion",
  description:
    "Ask CAMPUSLY Companion about places and student life at the University of South Asia Cantt Campus. Server-side Groq AI with an offline guide fallback.",
};

export default function CompanionPage() {
  return (
    <Suspense
      fallback={
        <div className="container-page py-10">
          <LoadingPanel label="Waking up your campus companion…" />
        </div>
      }
    >
      <CompanionChat />
    </Suspense>
  );
}
