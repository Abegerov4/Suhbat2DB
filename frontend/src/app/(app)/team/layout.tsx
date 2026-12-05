import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Команда", template: "%s · Suhbat2DB" },
};

export default function TeamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
