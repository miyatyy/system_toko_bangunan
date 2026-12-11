import { db } from '../db/database';
import type {
  Customer,
  PaymentMethod,
  PriceTier,
  Product,
  StockMovement,
  Transaction,
  TransactionItem,
  UserAccount,
  UserRole,
} from '../types/pos';
import { enqueueSyncItem } from './syncService';

function roundQty(val: number): number {
  return Math.round(val * 100) / 100;
}

async function generateInvoiceNumber(): Promise<string> {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = `INV-${datePart}-`;
  const todayCount = await db.transactions
    .where('invoiceNumber')
    .startsWith(prefix)
    .count();
  const seq = String(todayCount + 1).padStart(4, '0');
  return `${prefix}${seq}`;
}

export async function authenticateByPin(pin: string): Promise<UserAccount | null> {
  const user = await db.users.where('pin').equals(pin.trim()).first();
  if (!user || !user.active) return null;
  return user;
}

export async function authenticateByEmail(
  email: string,
  password: string
): Promise<UserAccount | null> {
  const user = await db.users.where('email').equals(email.trim().toLowerCase()).first();
  if (!user || !user.active || user.password !== password) return null;
  return user;
}

export async function saveUserAccount(params: {
  id?: number;
  name: string;
  email: string;
  pin: string;
  password: string;
  role: UserRole;
}): Promise<UserAccount> {
  const pin = params.pin.trim();
  if (!/^\d{6}$/.test(pin)) {
    throw new Error('PIN harus terdiri dari 6 digit angka.');
  }
  const email = params.email.trim().toLowerCase();
  const existingEmail = await db.users.where('email').equals(email).first();
  if (existingEmail && existingEmail.id !== params.id) {
    throw new Error('Email sudah digunakan akun lain.');
  }

  const now = new Date().toISOString();
  let saved!: UserAccount;

  await db.transaction('rw', db.users, db.syncQueue, async () => {
    if (params.id !== undefined) {
      const current = await db.users.get(params.id);
      if (!current) throw new Error('Akun tidak ditemukan.');
      saved = {
        ...current,
        name: params.name.trim(),
        email,
        pin,
        password: params.password || current.password,
        role: params.role,
        synced: false,
        updatedAt: now,
      };
      await db.users.put(saved);
      await enqueueSyncItem('user', params.id, 'UPDATE', saved);
    } else {
      const newUser: Omit<UserAccount, 'id'> = {
        name: params.name.trim(),
        email,
        pin,
        password: params.password || '123456',
        role: params.role,
        active: true,
        synced: false,
        updatedAt: now,
      };
      const id = (await db.users.add(newUser)) as number;
      saved = { ...newUser, id };
      await enqueueSyncItem('user', id, 'CREATE', saved);
    }
  });

  return saved;
}

export type ProductInput = Omit<Product, 'id' | 'synced' | 'updatedAt'>;

export async function saveProduct(
  input: ProductInput,
  existingId?: number
): Promise<Product> {
  const sku = input.sku.trim().toUpperCase();
  const duplicate = await db.products.where('sku').equals(sku).first();
  if (duplicate && duplicate.id !== existingId) {
    throw new Error(`SKU "${sku}" sudah digunakan oleh ${duplicate.name}.`);
  }

  const now = new Date().toISOString();
  let saved!: Product;

  await db.transaction('rw', db.products, db.syncQueue, async () => {
    if (existingId !== undefined) {
      const current = await db.products.get(existingId);
      if (!current) throw new Error('Produk tidak ditemukan.');
      saved = {
        ...current,
        ...input,
        sku,
        name: input.name.trim(),
        unitWeightKg: Number(input.unitWeightKg) || 0,
        synced: false,
        updatedAt: now,
      };
      await db.products.put(saved);
      await enqueueSyncItem('product', existingId, 'UPDATE', saved);
    } else {
      const newProduct: Omit<Product, 'id'> = {
        ...input,
        sku,
        name: input.name.trim(),
        retailStock: input.retailStock ?? 0,
        unitWeightKg: Number(input.unitWeightKg) || 0,
        synced: false,
        updatedAt: now,
      };
      const id = (await db.products.add(newProduct)) as number;
      saved = { ...newProduct, id };
      await enqueueSyncItem('product', id, 'CREATE', saved);
    }
  });

  return saved;
}

export async function bulkImportProducts(
  rows: ProductInput[],
  duplicateMode: 'UPDATE' | 'SKIP'
): Promise<{ inserted: number; updated: number; skipped: number }> {
  const now = new Date().toISOString();
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  await db.transaction('rw', db.products, db.syncQueue, async () => {
    for (const row of rows) {
      const sku = row.sku.trim().toUpperCase();
      const existing = await db.products.where('sku').equals(sku).first();

      if (existing && existing.id !== undefined) {
        if (duplicateMode === 'SKIP') {
          skipped += 1;
          continue;
        }
        const updatedProduct: Product = {
          ...existing,
          ...row,
          sku,
          name: row.name.trim(),
          synced: false,
          updatedAt: now,
        };
        await db.products.put(updatedProduct);
        await enqueueSyncItem('product', existing.id, 'UPDATE', updatedProduct);
        updated += 1;
      } else {
        const newProduct: Omit<Product, 'id'> = {
          ...row,
          sku,
          name: row.name.trim(),
          retailStock: row.retailStock ?? 0,
          synced: false,
          updatedAt: now,
        };
        const id = (await db.products.add(newProduct)) as number;
        await enqueueSyncItem('product', id, 'CREATE', { ...newProduct, id });
        inserted += 1;
      }
    }
  });

  return { inserted, updated, skipped };
}

export async function deleteProduct(productId: number): Promise<void> {
  await db.transaction('rw', db.products, db.syncQueue, async () => {
    const product = await db.products.get(productId);
    if (!product) return;
    await db.products.delete(productId);
    await enqueueSyncItem('product', productId, 'DELETE', product);
  });
}

export type CustomerInput = Omit<Customer, 'id' | 'totalDebt' | 'synced' | 'updatedAt'>;

export async function saveCustomer(input: CustomerInput): Promise<Customer> {
  const now = new Date().toISOString();
  let saved!: Customer;

  await db.transaction('rw', db.customers, db.syncQueue, async () => {
    const newCustomer: Omit<Customer, 'id'> = {
      ...input,
      name: input.name.trim(),
      totalDebt: 0,
      synced: false,
      updatedAt: now,
    };
    const id = (await db.customers.add(newCustomer)) as number;
    saved = { ...newCustomer, id };
    await enqueueSyncItem('customer', id, 'CREATE', saved);
  });

  return saved;
}

export interface CheckoutParams {
  customerId?: number;
  customerName: string;
  priceTier: PriceTier;
  items: TransactionItem[];
  paymentMethod: PaymentMethod;
  amountPaid: number;
  dueDate?: string;
  deliveryRequired: boolean;
  deliveryAddress?: string;
  driverName?: string;
}

export async function checkoutTransaction(params: CheckoutParams): Promise<Transaction> {
  if (params.items.length === 0) {
    throw new Error('Keranjang belanja masih kosong.');
  }
  if (params.paymentMethod === 'Kasbon/Tempo' && !params.customerId) {
    throw new Error('Transaksi Catat Hutang wajib memilih nama Pelanggan / Tukang.');
  }

  const now = new Date().toISOString();
  const invoiceNumber = await generateInvoiceNumber();

  let createdTx!: Transaction;

  await db.transaction(
    'rw',
    db.products,
    db.customers,
    db.transactions,
    db.stockMovements,
    db.syncQueue,
    async () => {
      let totalWeightKg = 0;

      for (const item of params.items) {
        const product = await db.products.get(item.productId);
        if (!product || product.id === undefined) {
          throw new Error(`Produk "${item.name}" tidak ditemukan.`);
        }
        if (item.qty <= 0) {
          throw new Error(`Kuantitas untuk "${item.name}" harus lebih dari 0.`);
        }

        const itemWeightPerUnit =
          item.isRetailUnit && product.conversionRate
            ? product.unitWeightKg / product.conversionRate
            : product.unitWeightKg;
        totalWeightKg += itemWeightPerUnit * item.qty;

        if (item.isRetailUnit) {
          const availRetail = product.retailStock ?? 0;
          if (item.qty > availRetail) {
            throw new Error(
              `Stok eceran ${product.name} tidak cukup (tersisa ${availRetail} ${item.unit}).`
            );
          }
          const updatedProduct: Product = {
            ...product,
            retailStock: roundQty(availRetail - item.qty),
            synced: false,
            updatedAt: now,
          };
          await db.products.put(updatedProduct);
          await enqueueSyncItem('product', product.id, 'UPDATE', updatedProduct);

          const movement: Omit<StockMovement, 'id'> = {
            date: now,
            productId: product.id,
            productName: product.name,
            unit: item.unit,
            type: 'KELUAR_PENJUALAN',
            qtyChange: -item.qty,
            remainingStock: updatedProduct.retailStock ?? 0,
            note: `Nota ${invoiceNumber} (${params.customerName})`,
            synced: false,
            updatedAt: now,
          };
          const movId = (await db.stockMovements.add(movement)) as number;
          await enqueueSyncItem('stockMovement', movId, 'CREATE', { ...movement, id: movId });
        } else {
          if (item.qty > product.stock) {
            throw new Error(
              `Stok ${product.name} tidak cukup (tersisa ${product.stock} ${product.baseUnit}).`
            );
          }
          const updatedProduct: Product = {
            ...product,
            stock: roundQty(product.stock - item.qty),
            synced: false,
            updatedAt: now,
          };
          await db.products.put(updatedProduct);
          await enqueueSyncItem('product', product.id, 'UPDATE', updatedProduct);

          const movement: Omit<StockMovement, 'id'> = {
            date: now,
            productId: product.id,
            productName: product.name,
            unit: product.baseUnit,
            type: 'KELUAR_PENJUALAN',
            qtyChange: -item.qty,
            remainingStock: updatedProduct.stock,
            note: `Nota ${invoiceNumber} (${params.customerName})`,
            synced: false,
            updatedAt: now,
          };
          const movId = (await db.stockMovements.add(movement)) as number;
          await enqueueSyncItem('stockMovement', movId, 'CREATE', { ...movement, id: movId });
        }
      }

      const totalAmount = Math.round(
        params.items.reduce((sum, i) => sum + i.subtotal, 0)
      );
      const totalCost = Math.round(
        params.items.reduce((sum, i) => sum + i.costPrice * i.qty, 0)
      );

      let effectivePaid = params.amountPaid;
      let changeAmount = 0;
      let status: 'Lunas' | 'Belum Lunas' = 'Lunas';

      if (params.paymentMethod === 'Tunai') {
        if (params.amountPaid < totalAmount) {
          throw new Error('Uang tunai yang diterima kurang dari total tagihan.');
        }
        changeAmount = Math.round(params.amountPaid - totalAmount);
        effectivePaid = totalAmount;
        status = 'Lunas';
      } else if (params.paymentMethod === 'Transfer/QRIS') {
        effectivePaid = totalAmount;
        changeAmount = 0;
        status = 'Lunas';
      } else if (params.paymentMethod === 'Kasbon/Tempo') {
        effectivePaid = Math.min(Math.max(0, params.amountPaid), totalAmount);
        changeAmount = 0;
        const remainingDebt = totalAmount - effectivePaid;
        status = remainingDebt <= 0 ? 'Lunas' : 'Belum Lunas';

        if (remainingDebt > 0 && params.customerId) {
          const customer = await db.customers.get(params.customerId);
          if (customer && customer.id !== undefined) {
            const updatedCustomer: Customer = {
              ...customer,
              totalDebt: Math.round(customer.totalDebt + remainingDebt),
              synced: false,
              updatedAt: now,
            };
            await db.customers.put(updatedCustomer);
            await enqueueSyncItem('customer', customer.id, 'UPDATE', updatedCustomer);
          }
        }
      }

      const txPayload: Omit<Transaction, 'id'> = {
        invoiceNumber,
        date: now,
        customerId: params.customerId,
        customerName: params.customerName,
        priceTier: params.priceTier,
        items: params.items,
        totalAmount,
        totalCost,
        totalWeightKg: Math.round(totalWeightKg * 10) / 10,
        paymentMethod: params.paymentMethod,
        amountPaid: effectivePaid,
        changeAmount,
        dueDate: params.paymentMethod === 'Kasbon/Tempo' ? params.dueDate : undefined,
        deliveryRequired: params.deliveryRequired,
        deliveryAddress: params.deliveryRequired ? params.deliveryAddress?.trim() : undefined,
        driverName: params.deliveryRequired ? params.driverName?.trim() : undefined,
        status,
        synced: false,
        updatedAt: now,
      };

      const txId = (await db.transactions.add(txPayload)) as number;
      createdTx = { ...txPayload, id: txId };
      await enqueueSyncItem('transaction', txId, 'CREATE', createdTx);
    }
  );

  return createdTx;
}

export async function stockInSupplier(params: {
  productId: number;
  qty: number;
  newCostPrice: number;
  costMethod: 'REPLACE' | 'AVERAGE';
  note: string;
}): Promise<void> {
  if (params.qty <= 0) throw new Error('Jumlah stok masuk harus lebih dari 0.');
  const now = new Date().toISOString();

  await db.transaction('rw', db.products, db.stockMovements, db.syncQueue, async () => {
    const product = await db.products.get(params.productId);
    if (!product || product.id === undefined) throw new Error('Produk tidak ditemukan.');

    let finalCostPrice = params.newCostPrice;
    if (params.costMethod === 'AVERAGE' && product.stock + params.qty > 0) {
      const currentVal = Math.max(0, product.stock) * product.costPrice;
      const incomingVal = params.qty * params.newCostPrice;
      finalCostPrice = Math.round(
        (currentVal + incomingVal) / (Math.max(0, product.stock) + params.qty)
      );
    }

    const updatedProduct: Product = {
      ...product,
      stock: roundQty(product.stock + params.qty),
      costPrice: finalCostPrice,
      synced: false,
      updatedAt: now,
    };
    await db.products.put(updatedProduct);
    await enqueueSyncItem('product', product.id, 'UPDATE', updatedProduct);

    const movement: Omit<StockMovement, 'id'> = {
      date: now,
      productId: product.id,
      productName: product.name,
      unit: product.baseUnit,
      type: 'MASUK_SUPPLIER',
      qtyChange: params.qty,
      remainingStock: updatedProduct.stock,
      note: params.note.trim() || 'Barang Masuk Supplier',
      synced: false,
      updatedAt: now,
    };
    const movId = (await db.stockMovements.add(movement)) as number;
    await enqueueSyncItem('stockMovement', movId, 'CREATE', { ...movement, id: movId });
  });
}

export async function convertBaseToRetail(params: {
  productId: number;
  baseQtyToOpen: number;
}): Promise<void> {
  if (params.baseQtyToOpen <= 0) throw new Error('Jumlah kemasan yang dibuka harus > 0.');
  const now = new Date().toISOString();

  await db.transaction('rw', db.products, db.stockMovements, db.syncQueue, async () => {
    const product = await db.products.get(params.productId);
    if (!product || product.id === undefined) throw new Error('Produk tidak ditemukan.');
    if (!product.retailUnit || !product.conversionRate) {
      throw new Error('Produk ini belum memiliki konfigurasi satuan eceran.');
    }
    if (params.baseQtyToOpen > product.stock) {
      throw new Error(
        `Stok ${product.baseUnit} tidak mencukupi (tersedia ${product.stock} ${product.baseUnit}).`
      );
    }

    const addedRetail = roundQty(params.baseQtyToOpen * product.conversionRate);
    const updatedProduct: Product = {
      ...product,
      stock: roundQty(product.stock - params.baseQtyToOpen),
      retailStock: roundQty((product.retailStock ?? 0) + addedRetail),
      synced: false,
      updatedAt: now,
    };
    await db.products.put(updatedProduct);
    await enqueueSyncItem('product', product.id, 'UPDATE', updatedProduct);

    const movement: Omit<StockMovement, 'id'> = {
      date: now,
      productId: product.id,
      productName: product.name,
      unit: `${product.baseUnit} -> ${product.retailUnit}`,
      type: 'KONVERSI_SATUAN',
      qtyChange: -params.baseQtyToOpen,
      remainingStock: updatedProduct.stock,
      note: `Buka ${params.baseQtyToOpen} ${product.baseUnit} menjadi +${addedRetail} ${product.retailUnit}`,
      synced: false,
      updatedAt: now,
    };
    const movId = (await db.stockMovements.add(movement)) as number;
    await enqueueSyncItem('stockMovement', movId, 'CREATE', { ...movement, id: movId });
  });
}

export async function stockOpnameDamage(params: {
  productId: number;
  qtyAdjust: number;
  note: string;
}): Promise<void> {
  if (params.qtyAdjust === 0) throw new Error('Jumlah penyesuaian tidak boleh 0.');
  const now = new Date().toISOString();

  await db.transaction('rw', db.products, db.stockMovements, db.syncQueue, async () => {
    const product = await db.products.get(params.productId);
    if (!product || product.id === undefined) throw new Error('Produk tidak ditemukan.');

    const nextStock = roundQty(product.stock + params.qtyAdjust);
    if (nextStock < 0) {
      throw new Error('Stok akhir tidak boleh menjadi negatif.');
    }

    const updatedProduct: Product = {
      ...product,
      stock: nextStock,
      synced: false,
      updatedAt: now,
    };
    await db.products.put(updatedProduct);
    await enqueueSyncItem('product', product.id, 'UPDATE', updatedProduct);

    const movement: Omit<StockMovement, 'id'> = {
      date: now,
      productId: product.id,
      productName: product.name,
      unit: product.baseUnit,
      type: 'OPNAME_RUSAK',
      qtyChange: params.qtyAdjust,
      remainingStock: nextStock,
      note: params.note.trim() || 'Catat Barang Rusak',
      synced: false,
      updatedAt: now,
    };
    const movId = (await db.stockMovements.add(movement)) as number;
    await enqueueSyncItem('stockMovement', movId, 'CREATE', { ...movement, id: movId });
  });
}

export async function receiveDebtPayment(params: {
  transactionId: number;
  paymentAmount: number;
}): Promise<void> {
  if (params.paymentAmount <= 0) throw new Error('Nominal pembayaran harus lebih dari 0.');
  const now = new Date().toISOString();

  await db.transaction('rw', db.transactions, db.customers, db.syncQueue, async () => {
    const tx = await db.transactions.get(params.transactionId);
    if (!tx || tx.id === undefined) throw new Error('Nota hutang tidak ditemukan.');

    const remainingBefore = Math.max(0, tx.totalAmount - tx.amountPaid);
    if (remainingBefore <= 0) throw new Error('Nota ini sudah lunas.');

    const appliedPayment = Math.min(params.paymentAmount, remainingBefore);
    const newAmountPaid = Math.round(tx.amountPaid + appliedPayment);
    const isNowPaid = newAmountPaid >= tx.totalAmount;

    const updatedTx: Transaction = {
      ...tx,
      amountPaid: newAmountPaid,
      status: isNowPaid ? 'Lunas' : 'Belum Lunas',
      synced: false,
      updatedAt: now,
    };
    await db.transactions.put(updatedTx);
    await enqueueSyncItem('transaction', tx.id, 'UPDATE', updatedTx);

    if (tx.customerId) {
      const customer = await db.customers.get(tx.customerId);
      if (customer && customer.id !== undefined) {
        const updatedCustomer: Customer = {
          ...customer,
          totalDebt: Math.max(0, Math.round(customer.totalDebt - appliedPayment)),
          synced: false,
          updatedAt: now,
        };
        await db.customers.put(updatedCustomer);
        await enqueueSyncItem('customer', customer.id, 'UPDATE', updatedCustomer);
      }
    }
  });
}
