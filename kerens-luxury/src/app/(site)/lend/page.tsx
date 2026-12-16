import type { Metadata } from "next";
import { SellView } from "@/components/SellView";
export const metadata: Metadata = { title: "השכירי דרכנו", alternates: { canonical: "/lend" } };
export default function Page() {
  return <SellView />;
}
