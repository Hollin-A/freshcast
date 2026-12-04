"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { ProductInput, ProductListItem, ProductResponse, UpdateProductBody } from "@freshcast/shared";
import { apiRequest } from "@/lib/api-client";

// Served by the API through the switchboard (#36). Unset fields are omitted,
// not null (ADR-023).
export type Product = ProductListItem;

// POST and PATCH return the Product without the list's 7-day figures.
export type ProductRecord = ProductResponse;

export function useProducts(active = true) {
  return useQuery<{ products: Product[] }>({
    queryKey: ["products", { active }],
    queryFn: async () => {
      const products = await apiRequest<Product[]>(`/api/products?active=${active}`, undefined, {
        fallbackMessage: "Failed to fetch products",
      });
      return { products };
    },
  });
}

export function useAddProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: ProductInput) => {
      return apiRequest<ProductRecord>(
        "/api/products",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
        { fallbackMessage: "Failed to add product" }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...changes }: UpdateProductBody & { id: string }) => {
      return apiRequest<ProductRecord>(
        `/api/products/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(changes),
        },
        { fallbackMessage: "Failed to update product" }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}
