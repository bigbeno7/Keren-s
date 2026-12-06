"use client";

import { createContext, useContext } from "react";
import type { Product } from "@/data/types";

const Ctx = createContext<Product[]>([]);

export function CatalogProvider({ products, children }: { products: Product[]; children: React.ReactNode }) {
  return <Ctx.Provider value={products}>{children}</Ctx.Provider>;
}

export const useCatalog = () => useContext(Ctx);
