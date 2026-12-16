import type { Metadata } from "next";
import { DesignersView } from "@/components/DesignersView";
export const metadata: Metadata = { title: "בתי אופנה", alternates: { canonical: "/designers" } };
export default function Page() {
  return <DesignersView />;
}
