import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/page-skeleton";

import { ParticipantRoute } from "./participant-route";

export const metadata: Metadata = { title: "Задание" };

export default function ParticipantPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ParticipantRoute />
    </Suspense>
  );
}
