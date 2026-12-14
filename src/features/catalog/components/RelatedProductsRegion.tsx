"use client";
import { useRelatedProducts } from "../hooks/useRelatedProducts";
import { RelatedProducts } from "./RelatedProducts";

/**
 * Envoltorio de F-015: la región se carga de forma independiente debajo de la
 * ficha. Un resultado vacío o un fallo se omiten visualmente sin fusionar sus
 * estados en el adaptador.
 */
export function RelatedProductsRegion({ slug }: { slug: string }) {
  const { state } = useRelatedProducts(slug);
  return <RelatedProducts state={state} />;
}
