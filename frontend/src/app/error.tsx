"use client";

import { RouteError } from "@/components/route-error";

export default function RootError(props: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="min-h-svh bg-background">
      <RouteError {...props} className="min-h-svh" />
    </main>
  );
}
