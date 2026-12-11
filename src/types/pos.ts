export const PRODUCT_CATEGORIES = [
  'Semen & Pasir',
  'Besi & Baja',
  'Cat & Pelapis',
  'Pipa & Sanitasi',
  'Keramik & Granit',
  'Alat & Paku',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const BASE_UNITS = [
  'Sak',
  'Batang',
  'Dus',
  'Kaleng',
  'Kubik',
  'Meter',
  'Kg',
  'Roll',
  'Pcs',
] as const;

export type BaseUnit = (typeof BASE_UNITS)[number];

export type UserRole = 'ADMIN' | 'STAFF';

export interface UserAccount {
  id?: number;
  name: string;
  email: string;
  pin: string;
  password: string;
  role: UserRole;
  active: boolean;
  synced: boolean;
  updatedAt: string;
}

export type CustomerRole = 'Umum' | 'Tukang/Mandor' | 'Kontraktor';
export type PriceTier = 'Eceran' | 'Tukang' | 'Grosir';
export type PaymentMethod = 'Tunai' | 'Transfer/QRIS' | 'Kasbon/Tempo';
export type TransactionStatus = 'Lunas' | 'Belum Lunas';

export type StockMovementType =
  | 'MASUK_SUPPLIER'
  | 'KELUAR_PENJUALAN'
  | 'KONVERSI_SATUAN'
  | 'OPNAME_RUSAK';

export type SyncEntityType =
  | 'product'
  | 'productImage'
  | 'customer'
  | 'transaction'
  | 'stockMovement'
  | 'user'
  | 'monthlyReport';

export type SyncAction = 'CREATE' | 'UPDATE' | 'DELETE';
export type SyncStatus = 'PENDING' | 'SYNCED';

export interface Product {
  id?: number;
  sku: string;
  name: string;
  category: ProductCategory;
  baseUnit: BaseUnit;
  retailUnit?: string;
  conversionRate?: number;
  stock: number;
  retailStock?: number;
  minStock: number;
  costPrice: number;
  retailPrice: number;
  contractorPrice: number;
  wholesalePrice: number;
  unitWeightKg: number;
  imageUrl?: string;
  synced: boolean;
  updatedAt: string;
}

export interface Customer {
  id?: number;
  name: string;
  role: CustomerRole;
  phone: string;
  address: string;
  totalDebt: number;
  synced: boolean;
  updatedAt: string;
}

export interface TransactionItem {
  productId: number;
  sku: string;
  name: string;
  unit: string;
  isRetailUnit?: boolean;
  qty: number;
  price: number;
  costPrice: number;
  unitWeightKg?: number;
  subtotal: number;
}

export interface Transaction {
  id?: number;
  invoiceNumber: string;
  date: string;
  customerId?: number;
  customerName: string;
  priceTier: PriceTier;
  items: TransactionItem[];
  totalAmount: number;
  totalCost: number;
  totalWeightKg?: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  changeAmount: number;
  dueDate?: string;
  deliveryRequired: boolean;
  deliveryAddress?: string;
  driverName?: string;
  status: TransactionStatus;
  synced: boolean;
  updatedAt: string;
}

export interface StockMovement {
  id?: number;
  date: string;
  productId: number;
  productName: string;
  unit: string;
  type: StockMovementType;
  qtyChange: number;
  remainingStock: number;
  note: string;
  synced: boolean;
  updatedAt: string;
}

export interface SyncQueueItem {
  id?: number;
  entityType: SyncEntityType;
  entityId: number;
  action: SyncAction;
  payload: string;
  timestamp: string;
  status: SyncStatus;
}
