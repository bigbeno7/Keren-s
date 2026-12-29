import { StoreProvider } from "@/components/Store";
import { CatalogProvider } from "@/components/Catalog";
import { Header } from "@/components/Header";
import { MobileMenu, SearchOverlay, BagDrawer, Toasts } from "@/components/Overlays";
import { Footer } from "@/components/Footer";
import { Track } from "@/components/Track";
import { getCatalog } from "@/server/catalog";

// The catalog comes from the database (Keren's admin app), so render per request.
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const products = await getCatalog();
  return (
    <CatalogProvider products={products}>
      <StoreProvider>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:z-[100] focus:bg-espresso focus:px-4 focus:py-2 focus:text-ivory">
          דילוג לתוכן
        </a>
        <Header />
        <MobileMenu />
        <SearchOverlay />
        <BagDrawer />
        <main id="main">{children}</main>
        <Footer />
        <Toasts />
        <Track />
      </StoreProvider>
    </CatalogProvider>
  );
}
