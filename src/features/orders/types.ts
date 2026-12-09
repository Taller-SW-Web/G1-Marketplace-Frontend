export type OrderSummary = {
  orderId: string;
  state: string;
  total: { amount: number; currency: string };
  createdAt: string;
};

export type OrderDetail = OrderSummary & {
  payment?: { subtotal?: number; discount?: number; shipping?: number };
  delivery?: { address?: string; district?: string; province?: string; department?: string };
  history?: Array<{ state: string; at: string }>;
};

export type OrderLine = {
  sku: string;
  quantity: number;
  description?: string;
  product?: { productId: string; slug: string; name: string; image?: { url: string; alt: string } };
  purchaseUnitPrice?: OrderSummary["total"];
};

export type OrderTracking = {
  state: string;
  estimatedDelivery?: string;
  milestones: Array<{ state: string; at: string }>;
  orderMilestones?: Array<{ state: string; at: string }>;
  delivery?: OrderDetail["delivery"];
  maskedContact?: { email?: string; phone?: string };
};

export type OrdersPageData = {
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type OrderHistoryEntry = OrderSummary & { lines?: OrderLine[] };

export type OrdersHistoryResponse = {
  data: OrderHistoryEntry[];
  page: OrdersPageData;
};

export type OrdersSource = "MOCK" | "REAL" | "UNCONFIGURED";

export type OrdersHistoryState =
  | { status: "loading" }
  | { status: "ready"; data: OrdersHistoryResponse; source: OrdersSource }
  | { status: "error"; message: string; code: string };
