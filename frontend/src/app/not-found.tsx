import { StatusPage } from "@/components/status-page";

export default function NotFound() {
  return (
    <main className="min-h-svh bg-background">
      <StatusPage kind="notFound" className="min-h-svh" />
    </main>
  );
}
