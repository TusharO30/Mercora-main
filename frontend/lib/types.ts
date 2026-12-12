export interface Product {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  category?: string | null;
  brand?: string | null;
  price: number;
  /** List price ("MRP"). A discount is shown only when mrp > price. */
  mrp?: number | null;
  retailerId?: string | null;
  active?: boolean;
  updatedAt?: string;
}

export interface Page<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }
export interface FacetValue { name: string; count: number }
export interface Facets { categories: FacetValue[]; brands: FacetValue[]; priceRange: { min: number; max: number } }
/** productId -> live sellable stock. A missing key means unknown. */
export type StockMap = Record<string, number>;

export interface CartLine {
  productId: string; sku: string; name: string; brand?: string | null; category?: string | null;
  price: number; mrp?: number | null; quantity: number;
}
export interface OrderLineItem { productId: string; quantity: number; unitPrice: number }
export interface PlaceOrderResponse {
  orderId: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'FULFILLED';
  totalAmount: number; items: OrderLineItem[]; createdAt: string; holdExpiresAt: string;
}
export type Role = 'ADMIN' | 'CUSTOMER' | 'RETAILER' | 'BULK_BUYER';
