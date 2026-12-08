import type { Metadata } from "next";
import { WishlistView } from "@/components/WishlistView";
export const metadata: Metadata = { title: "רשימת משאלות", robots: { index: false, follow: true } };
export default function Page() {
  return <WishlistView />;
}
