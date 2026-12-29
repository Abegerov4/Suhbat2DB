"use client";

import { useParams } from "next/navigation";

import { ParticipantView } from "@/components/study/participant-view";

export function ParticipantRoute() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return <ParticipantView key={sessionId} sessionId={sessionId} />;
}
