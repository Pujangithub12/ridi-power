import DisclosureShell from "@/components/DisclosureShell";

export default function DisclosureLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DisclosureShell>{children}</DisclosureShell>;
}
