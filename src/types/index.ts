export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  type: string | string[]; // backend stores string[]; legacy records may be string
  price?: number | null;
  isActive: boolean;
  createdAt?: string;
}

export interface OrderItem {
  id?: string;
  menuItemId: string;
  name: string;
  quantity: number;
  price?: number;
}

export type OrderStatus =
  | 'quotation'
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface Order {
  id: string;
  customerId: string;
  customer?: Customer;
  eventName?: string;
  eventDate?: string;
  venue?: string;
  orderType?: string;
  items: OrderItem[];
  totalAmount: number;
  advancePaid?: number;
  remainingAmount?: number;
  status: OrderStatus;
  deliveryDate?: string;
  address?: string;
  location?: { lat: number; lng: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentEntry {
  id: string;
  amount: number;
  date: string;
  method: string;
}

export interface Bill {
  id: string;
  orderId: string;
  order?: Order;
  totalAmount: number;
  paidAmount: number;
  dueAmount?: number;
  remainingAmount?: number;
  status: 'PENDING' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'pending' | 'unpaid' | 'partial' | 'paid';
  paymentHistory?: PaymentEntry[];
  createdAt?: string;
}

export interface AuthUser {
  id: string;
  username: string;
  email?: string;
  role: string;
}
