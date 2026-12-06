import type { Metadata } from "next";
import { SellView } from "@/components/SellView";
export const metadata: Metadata = { title: "השכירי דרכנו" };
export default function Page() {
  return <SellView />;
}
