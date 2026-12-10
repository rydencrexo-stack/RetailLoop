import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import {
  CustomerChecklistDecision,
  CustomerChecklistItem,
  CustomerTier,
  OrderStatus,
  Product,
} from '../../types/retail';
import { authFetch } from '../../lib/firebase';
import { formatINR } from '../../utils/format';
import { downloadOrderInvoicePdf } from '../../utils/pdfReports';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { CompactSearch } from '../ui/CompactSearch';
import { FilterMenu } from '../ui/FilterMenu';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

/* ---------------- ORDERS SCREEN ---------------- */
export const OrdersScreen: React.FC = () => {
  const {
    orders,
    selectedBranch,
    branches,
    settings,
    setSelectedOrderId,
    setActiveNav,
    showToast,
  } = useRetail();
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'amount-desc' | 'amount-asc'>('newest');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((o) => {
      const matchBranch = selectedBranch === 'all' || o.branchId === selectedBranch;
      const matchStatus = statusFilter === 'All' || o.status === statusFilter;
      const matchSearch =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q);
      return matchBranch && matchStatus && matchSearch;
    });
    if (sortBy === 'amount-desc') return [...list].sort((a, b) => b.totalAmount - a.totalAmount);
    if (sortBy === 'amount-asc') return [...list].sort((a, b) => a.totalAmount - b.totalAmount);
    return list;
  }, [orders, selectedBranch, statusFilter, search, sortBy]);

  const handleExportCsv = () => {
    const header = 'Order ID,Customer,Tier,Branch,Channel,Amount (INR),Status,Date\n';
    const rows = filtered
      .map((o) => {
        const bName = branches.find((b) => b.id === o.branchId)?.name ?? o.branchId;
        return `${o.orderNumber},"${o.customerName}",${o.customerTier},"${bName}",${o.channel},${o.totalAmount},${o.status},"${o.createdAt}"`;
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'urban-threads-orders-inr.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} orders to CSV.`, 'success');
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">Orders ledger</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Track POS and online fulfillment across {settings.storeName} branches.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <MaterialIcon name="download" className="text-[18px]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('billing')}
            className="px-5 py-2 glass-btn-primary text-label-lg font-label inline-flex items-center gap-2 cursor-pointer"
          >
            <MaterialIcon name="point_of_sale" className="text-[18px]" />
            New sale
          </button>
        </div>
      </div>

      <article className="curved-card bg-light-surface border border-light-outline-variant overflow-hidden">
        <div className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <p className="font-label text-label-md text-light-on-surface-variant">
            Status: <span className="text-light-on-surface">{statusFilter}</span> · {filtered.length}{' '}
            {filtered.length === 1 ? 'order' : 'orders'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <AnimatedSelect
                ariaLabel="Sort orders"
                icon="swap_vert"
                align="right"
                value={sortBy}
                onChange={(val) => setSortBy(val as 'newest' | 'amount-desc' | 'amount-asc')}
                buttonClassName="py-1.5"
                options={[
                  { value: 'newest', label: 'Latest first' },
                  { value: 'amount-desc', label: 'Highest amount' },
                  { value: 'amount-asc', label: 'Lowest amount' },
                ]}
              />
            </div>
            <CompactSearch
              value={search}
              onChange={setSearch}
              placeholder="Filter #UT or customer..."
              ariaLabel="Search orders"
            />
            <FilterMenu
              label="Filter orders"
              activeCount={statusFilter !== 'All' ? 1 : 0}
              groups={[
                {
                  id: 'status',
                  label: 'Order Status',
                  value: statusFilter,
                  options: [
                    { value: 'All', label: 'All' },
                    { value: 'Paid', label: 'Paid' },
                    { value: 'Pending', label: 'Pending' },
                    { value: 'Cancelled', label: 'Cancelled' },
                    { value: 'Returned', label: 'Returned' },
                    { value: 'Refunded', label: 'Refunded' },
                  ],
                },
              ]}
              onApply={(vals) => {
                if (vals.status) setStatusFilter(vals.status as 'All' | OrderStatus);
              }}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center gap-2">
            <MaterialIcon name="receipt_long" className="text-[32px] text-light-on-surface-variant" />
            <p className="font-label text-label-lg text-light-on-surface">
              {orders.length === 0 ? 'No orders recorded yet' : 'No orders match'}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {orders.length === 0
                ? 'Create a transaction in POS Billing or Add Customer to see orders here.'
                : 'Try adjusting your status filter or search term.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[34rem] overflow-y-auto card-scroll">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Order ID
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Customer
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Branch
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Channel
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Timestamp
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                    Amount
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((order) => {
                  const branchName =
                    branches.find((b) => b.id === order.branchId)?.name ?? order.branchId;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrderId(order.id)}
                      className="hover:bg-light-surface-container-low cursor-pointer transition duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {order.orderNumber}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {order.customerName}
                          </span>
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {order.customerTier} · {order.itemCount}{' '}
                            {order.itemCount === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        {branchName}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        {order.channel} · {order.paymentMethod}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        {order.createdAt}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right font-body text-body-md text-light-on-surface tabular-nums">
                        <AnimatedNumber value={order.totalAmount} prefix="₹" />
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="text-right">
                            <span
                              className={`font-label text-label-sm font-semibold ${
                                order.status === 'Paid'
                                  ? 'text-on-success-container'
                                  : order.status === 'Pending' || order.status === 'Returned'
                                  ? 'text-on-warning-container'
                                  : 'text-on-danger-container'
                              }`}
                            >
                              {order.status}
                            </span>
                            {order.statusReason && (
                              <p className="font-body text-[11px] text-light-on-surface-variant max-w-[9rem] truncate">
                                {order.statusReason}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            title="Download PDF Invoice"
                            aria-label={`Download PDF invoice for ${order.orderNumber}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const br = branches.find((b) => b.id === order.branchId) ?? null;
                              downloadOrderInvoicePdf(order, settings, br);
                              showToast(`Downloaded PDF invoice for ${order.orderNumber}.`, 'success');
                            }}
                            className="w-7 h-7 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-accent cursor-pointer shrink-0"
                          >
                            <MaterialIcon name="picture_as_pdf" className="text-[15px]" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
};

/* ---------------- PRODUCTS SCREEN ---------------- */
export const ProductsScreen: React.FC = () => {
  const {
    products,
    inventory,
    branches,
    settings,
    setIsAddProductOpen,
    updateProductStatus,
    restockInventoryItem,
    setActiveNav,
  } = useRetail();
  const [catFilter, setCatFilter] = useState<'All' | Product['category']>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | Product['status']>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'top-selling'>('featured');
  const [search, setSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchCat = catFilter === 'All' || p.category === catFilter;
      const matchStatus = statusFilter === 'All' || p.status === statusFilter;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.skuPrefix.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchStatus && matchQuery;
    });
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'top-selling') return [...list].sort((a, b) => b.unitsSold - a.unitsSold);
    return list;
  }, [products, catFilter, statusFilter, search, sortBy]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const selectedProductInventory = useMemo(() => {
    if (!selectedProduct) return [];
    return inventory.filter((item) => item.productId === selectedProduct.id);
  }, [inventory, selectedProduct]);

  useLayoutEffect(() => {
    if (!gridRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-product-card', {
        y: 14,
        opacity: 0,
        scale: 0.97,
        duration: 0.32,
        stagger: 0.04,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, gridRef);
    return () => ctx.revert();
  }, [catFilter, statusFilter, search, sortBy, products.length]);

  useLayoutEffect(() => {
    if (!selectedProduct || !modalRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from(modalRef.current, {
        y: 18,
        scale: 0.96,
        opacity: 0,
        duration: 0.28,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, modalRef);
    return () => ctx.revert();
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedProductId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedProductId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProductId]);

  const activeFilterCount = (catFilter !== 'All' ? 1 : 0) + (statusFilter !== 'All' ? 1 : 0);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">Product catalog</h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Click any product card to inspect pricing, margins, and branch stock details.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsAddProductOpen(true)}
          className="px-5 py-2 glass-btn-primary text-label-lg font-label inline-flex items-center gap-2 self-start cursor-pointer"
        >
          <MaterialIcon name="add" className="text-[18px]" />
          Add product
        </button>
      </div>

      <div className="curved-card bg-light-surface border border-light-outline-variant p-3.5 flex flex-wrap items-center justify-between gap-gutter-sm">
        <p className="font-label text-label-md text-light-on-surface-variant truncate">
          Category: <span className="text-light-on-surface">{catFilter}</span> · Status:{' '}
          <span className="text-light-on-surface">{statusFilter}</span> · {filtered.length}{' '}
          {filtered.length === 1 ? 'product' : 'products'}
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="w-40">
            <AnimatedSelect
              ariaLabel="Sort products"
              icon="swap_vert"
              align="right"
              value={sortBy}
              onChange={(val) =>
                setSortBy(val as 'featured' | 'price-asc' | 'price-desc' | 'top-selling')
              }
              buttonClassName="py-1.5"
              options={[
                { value: 'featured', label: 'Featured' },
                { value: 'top-selling', label: 'Top selling' },
                { value: 'price-asc', label: 'Price: Low to high' },
                { value: 'price-desc', label: 'Price: High to low' },
              ]}
            />
          </div>
          <CompactSearch
            value={search}
            onChange={setSearch}
            placeholder="Search products or SKU..."
            ariaLabel="Search products"
          />
          <FilterMenu
            label="Filter products"
            activeCount={activeFilterCount}
            groups={[
              {
                id: 'category',
                label: 'Category',
                value: catFilter,
                options: [
                  { value: 'All', label: 'All' },
                  { value: 'Knitwear', label: 'Knitwear' },
                  { value: 'Denim', label: 'Denim' },
                  { value: 'Outerwear', label: 'Outerwear' },
                  { value: 'Shirts', label: 'Shirts' },
                  { value: 'Accessories', label: 'Accessories' },
                ],
              },
              {
                id: 'status',
                label: 'Status',
                value: statusFilter,
                options: [
                  { value: 'All', label: 'All' },
                  { value: 'Active', label: 'Active' },
                  { value: 'Archived', label: 'Archived' },
                ],
              },
            ]}
            onApply={(vals) => {
              if (vals.category) setCatFilter(vals.category as 'All' | Product['category']);
              if (vals.status) setStatusFilter(vals.status as 'All' | Product['status']);
            }}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-12 text-center flex flex-col items-center gap-3">
          <MaterialIcon name="apparel" className="text-[34px] text-light-on-surface-variant" />
          <div>
            <p className="font-label text-label-lg text-light-on-surface">
              {products.length === 0 ? 'No products added yet' : 'No products match'}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              {products.length === 0
                ? `Start building your ${settings.storeName} catalog by adding your first product.`
                : 'Try adjusting your filter selection or clearing your search.'}
            </p>
          </div>
          {products.length === 0 && (
            <button
              type="button"
              onClick={() => setIsAddProductOpen(true)}
              className="px-5 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="add" className="text-[18px]" />
              Add first product
            </button>
          )}
        </div>
      ) : (
        <div
          ref={gridRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 max-h-[38rem] overflow-y-auto card-scroll pr-1"
        >
          {filtered.map((p) => {
            const stockSum = inventory
              .filter((i) => i.productId === p.id)
              .reduce((s, i) => s + i.stock, 0);
            const isLowStock = stockSum <= settings.lowStockThreshold;
            return (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedProductId(p.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedProductId(p.id);
                  }
                }}
                aria-label={`View details for ${p.name}`}
                className="gsap-product-card group curved-card bg-light-surface border border-light-outline-variant p-3.5 hover:border-accent/60 cursor-pointer flex flex-col justify-between gap-2.5 text-left focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <div className="flex items-start gap-3">
                  <SmartImage
                    src={p.imageUrl}
                    alt={p.name}
                    fallbackIcon="apparel"
                    className="w-12 h-12 rounded-xl object-cover border border-light-outline-variant shrink-0 transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-label-lg text-light-on-surface leading-snug line-clamp-2">
                      {p.name}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5 truncate">
                      {p.category} · {p.skuPrefix}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/70">
                  <div>
                    <p className="font-title text-title-md text-light-on-surface tabular-nums">
                      <AnimatedNumber value={p.price} prefix="₹" />
                    </p>
                    <p
                      className={`font-label text-label-sm tabular-nums ${
                        isLowStock ? 'text-on-warning-container' : 'text-light-on-surface-variant'
                      }`}
                    >
                      <AnimatedNumber value={stockSum} /> in stock
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-0.5">
                    <span
                      className={`font-label text-[11px] font-semibold ${
                        p.status === 'Active'
                          ? 'text-on-success-container'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {p.status}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-label text-[11px] text-accent opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                      Details
                      <MaterialIcon name="chevron_right" className="text-[14px]" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Product Detail Modal */}
      {selectedProduct && (() => {
        const marginRs = selectedProduct.price - selectedProduct.cost;
        const marginPct = Math.round((marginRs / selectedProduct.price) * 100);
        const totalStock = selectedProductInventory.reduce((sum, i) => sum + i.stock, 0);
        const estimatedRevenue = selectedProduct.price * selectedProduct.unitsSold;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
            onClick={() => setSelectedProductId(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedProduct.name} details`}
          >
            <div
              ref={modalRef}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto curved-card bg-light-surface border border-light-outline-variant rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <SmartImage
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    fallbackIcon="apparel"
                    className="w-20 h-20 rounded-2xl object-cover border border-light-outline-variant shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-label-sm">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        {selectedProduct.skuPrefix}
                      </span>
                      <span aria-hidden="true" className="text-light-on-surface-variant">·</span>
                      <span className="font-label text-accent font-semibold">
                        {selectedProduct.category}
                      </span>
                      <span aria-hidden="true" className="text-light-on-surface-variant">·</span>
                      <span
                        className={`font-label font-semibold ${
                          selectedProduct.status === 'Active'
                            ? 'text-on-success-container'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {selectedProduct.status}
                      </span>
                    </div>
                    <h3 className="font-headline text-headline-lg text-light-on-surface mt-1">
                      {selectedProduct.name}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedProductId(null)}
                  aria-label="Close product details"
                  className="w-9 h-9 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface shrink-0 cursor-pointer"
                >
                  <MaterialIcon name="close" className="text-[20px]" />
                </button>
              </div>

              <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-4">
                <p className="font-label text-label-sm text-light-on-surface-variant mb-1">
                  Product Description
                </p>
                <p className="font-body text-body-md text-light-on-surface leading-relaxed">
                  {selectedProduct.description || 'No description provided for this SKU.'}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Retail Price
                  </p>
                  <p className="font-title text-title-md text-light-on-surface tabular-nums mt-1">
                    <AnimatedNumber value={selectedProduct.price} prefix="₹" />
                  </p>
                </div>
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Unit Cost
                  </p>
                  <p className="font-title text-title-md text-light-on-surface tabular-nums mt-1">
                    <AnimatedNumber value={selectedProduct.cost} prefix="₹" />
                  </p>
                </div>
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Gross Margin
                  </p>
                  <p className="font-title text-title-md text-on-success-container tabular-nums mt-1">
                    <AnimatedNumber value={marginPct} suffix="%" formatIndian={false} />
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    +₹{marginRs.toLocaleString('en-IN')}/unit
                  </p>
                </div>
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Units Sold
                  </p>
                  <p className="font-title text-title-md text-light-on-surface tabular-nums mt-1">
                    <AnimatedNumber value={selectedProduct.unitsSold} />
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    ₹{estimatedRevenue.toLocaleString('en-IN')} rev
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-light-outline-variant overflow-hidden">
                <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Branch & Variant Stock ({totalStock} total units)
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {selectedProductInventory.length} SKU{' '}
                    {selectedProductInventory.length === 1 ? 'listing' : 'listings'}
                  </span>
                </div>
                {selectedProductInventory.length === 0 ? (
                  <p className="p-4 text-center font-body text-body-sm text-light-on-surface-variant">
                    No inventory variants recorded for this product yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-light-outline-variant max-h-60 overflow-y-auto card-scroll">
                    {selectedProductInventory.map((item) => {
                      const branchName =
                        branches.find((b) => b.id === item.branchId)?.name ?? item.branchId;
                      const isOut = item.stock === 0;
                      const isLow = item.stock > 0 && item.stock <= settings.lowStockThreshold;
                      return (
                        <li
                          key={item.id}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <p className="font-label text-label-md text-light-on-surface">
                              {item.variantLabel} · {branchName}
                            </p>
                            <p className="font-mono text-mono-sm text-light-on-surface-variant">
                              {item.sku} · Restocked {item.lastRestocked}
                            </p>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`font-label text-label-sm font-semibold tabular-nums ${
                                isOut
                                  ? 'text-danger'
                                  : isLow
                                  ? 'text-on-warning-container'
                                  : 'text-on-success-container'
                              }`}
                            >
                              {item.stock} units
                            </span>
                            <button
                              type="button"
                              onClick={() => restockInventoryItem(item.id, 20)}
                              className="px-3 py-1 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
                            >
                              +20 Restock
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() =>
                    updateProductStatus(
                      selectedProduct.id,
                      selectedProduct.status === 'Active' ? 'Archived' : 'Active'
                    )
                  }
                  className="px-4 py-2 glass-btn text-label-md font-label text-light-on-surface inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MaterialIcon
                    name={selectedProduct.status === 'Active' ? 'archive' : 'check_circle'}
                    className="text-[18px]"
                  />
                  {selectedProduct.status === 'Active' ? 'Archive Product' : 'Set Active'}
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductId(null);
                      setActiveNav('billing');
                    }}
                    className="px-5 py-2 glass-btn-primary text-label-md font-label inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MaterialIcon name="point_of_sale" className="text-[18px]" />
                    Sell in POS Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProductId(null)}
                    className="px-4 py-2 glass-btn text-label-md font-label text-light-on-surface cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

/* ---------------- INVENTORY SCREEN ---------------- */
export const InventoryScreen: React.FC = () => {
  const {
    inventory,
    selectedBranch,
    branches,
    settings,
    restockLogs,
    restockInventoryItem,
    adjustInventoryStock,
    setIsAddProductOpen,
  } = useRetail();
  const [filter, setFilter] = useState<'all' | 'low' | 'healthy'>('all');
  const [sortBy, setSortBy] = useState<'lowest' | 'highest' | 'name'>('lowest');

  const filtered = useMemo(() => {
    const list = inventory.filter((item) => {
      const matchBranch = selectedBranch === 'all' || item.branchId === selectedBranch;
      const isLow = item.stock <= settings.lowStockThreshold;
      const matchStatus =
        filter === 'all' || (filter === 'low' ? isLow : !isLow);
      return matchBranch && matchStatus;
    });
    if (sortBy === 'lowest') return [...list].sort((a, b) => a.stock - b.stock);
    if (sortBy === 'highest') return [...list].sort((a, b) => b.stock - a.stock);
    return [...list].sort((a, b) => a.productName.localeCompare(b.productName));
  }, [inventory, selectedBranch, settings.lowStockThreshold, filter, sortBy]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Inventory ledger
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Real-time SKU stock levels, reorder thresholds, and restock logs.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="w-40">
            <AnimatedSelect
              ariaLabel="Sort inventory"
              icon="swap_vert"
              align="right"
              value={sortBy}
              onChange={(val) => setSortBy(val as 'lowest' | 'highest' | 'name')}
              buttonClassName="py-1.5"
              options={[
                { value: 'lowest', label: 'Lowest stock first' },
                { value: 'highest', label: 'Highest stock first' },
                { value: 'name', label: 'Product name A–Z' },
              ]}
            />
          </div>
          <FilterMenu
            label="Filter stock status"
            activeCount={filter !== 'all' ? 1 : 0}
            groups={[
              {
                id: 'stockStatus',
                label: 'Stock Level',
                value: filter,
                options: [
                  { value: 'all', label: 'All SKUs' },
                  { value: 'low', label: 'Low & Out' },
                  { value: 'healthy', label: 'Healthy' },
                ],
              },
            ]}
            onApply={(vals) => {
              if (vals.stockStatus) setFilter(vals.stockStatus as 'all' | 'low' | 'healthy');
            }}
          />
        </div>
      </div>

      <article className="curved-card bg-light-surface border border-light-outline-variant overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center gap-3">
            <MaterialIcon name="warehouse" className="text-[34px] text-light-on-surface-variant" />
            <div>
              <p className="font-label text-label-lg text-light-on-surface">
                {inventory.length === 0 ? 'No inventory SKUs yet' : 'No SKUs match this filter'}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                {inventory.length === 0
                  ? 'Adding a product automatically creates its branch inventory SKU.'
                  : 'Try switching your stock level filter.'}
              </p>
            </div>
            {inventory.length === 0 && (
              <button
                type="button"
                onClick={() => setIsAddProductOpen(true)}
                className="px-5 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MaterialIcon name="add" className="text-[18px]" />
                Add first product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[34rem] overflow-y-auto card-scroll">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    SKU & Item
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Branch
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                    Last Restocked
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                    On Hand
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((item) => {
                  const branchName =
                    branches.find((b) => b.id === item.branchId)?.name ?? item.branchId;
                  const isOut = item.stock === 0;
                  const isLow = item.stock > 0 && item.stock <= settings.lowStockThreshold;
                  return (
                    <tr key={item.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm">
                        <p className="font-label text-label-lg text-light-on-surface">
                          {item.productName} · {item.variantLabel}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">
                          {item.sku}
                        </p>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        {branchName}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        {item.lastRestocked}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <span
                          className={`font-label text-label-sm font-semibold tabular-nums ${
                            isOut
                              ? 'text-danger'
                              : isLow
                              ? 'text-on-warning-container'
                              : 'text-on-success-container'
                          }`}
                        >
                          <AnimatedNumber value={item.stock} /> units
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustInventoryStock(item.id, -1)}
                            aria-label="Decrease stock"
                            className="w-7 h-7 glass-btn inline-flex items-center justify-center cursor-pointer"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustInventoryStock(item.id, 1)}
                            aria-label="Increase stock"
                            className="w-7 h-7 glass-btn inline-flex items-center justify-center cursor-pointer"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => restockInventoryItem(item.id, 20)}
                            className="px-3 py-1 glass-btn-primary text-label-sm font-label cursor-pointer"
                          >
                            Restock +20
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {restockLogs.length > 0 && (
        <article className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-gutter-lg">
          <h3 className="font-title text-title-md text-light-on-surface mb-gutter-sm">
            Recent restock purchase orders
          </h3>
          <ul className="divide-y divide-light-outline-variant max-h-56 overflow-y-auto card-scroll pr-1">
            {restockLogs.map((log) => (
              <li key={log.id} className="py-2 flex items-center justify-between text-body-sm">
                <span>
                  <span className="font-mono text-mono-sm text-light-on-surface">{log.sku}</span> ·{' '}
                  {log.productLabel}
                </span>
                <span className="font-label text-label-sm text-on-success-container tabular-nums">
                  +{log.quantityAdded} units · {log.createdAt}
                </span>
              </li>
            ))}
          </ul>
        </article>
      )}
    </div>
  );
};

const PRIORITY_CHOICE_LABELS: Record<
  CustomerChecklistDecision['priorityChoice'],
  string
> = {
  urgent_pickup: 'Urgent Pickup',
  restock_transfer: 'Restock / Transfer',
  tailor_followup: 'Tailor Follow-up',
  routine_reminder: 'Routine Reminder',
};

/* ---------------- CUSTOMERS SCREEN (CASHIER COUNTER CARD SYSTEM) ---------------- */
export const CustomersScreen: React.FC = () => {
  const {
    customers,
    orders,
    inventory,
    settings,
    selectedBranch,
    branches,
    setIsAddCustomerOpen,
    setReceiptOrderId,
    setActiveNav,
    addChecklistItem,
    toggleChecklistItem,
    deleteChecklistItem,
    updateChecklistDecision,
    showToast,
  } = useRetail();
  const [customerView, setCustomerView] = useState<'cards' | 'reports'>('cards');
  const [tierFilter, setTierFilter] = useState<'All' | CustomerTier>('All');
  const [visitFilter, setVisitFilter] = useState<'All' | 'previous' | 'new'>('All');
  const [sortBy, setSortBy] = useState<'recent' | 'spend-desc' | 'orders-desc' | 'loyalty-desc'>('recent');
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  // Customer Bring-List Checklist State
  const [bringItemInput, setBringItemInput] = useState('');
  const [forWhomInput, setForWhomInput] = useState('');
  const [dueDateInput, setDueDateInput] = useState('');
  const [sortByPriority, setSortByPriority] = useState(true);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [checklistAiError, setChecklistAiError] = useState<string | null>(null);
  const [checklistSuccessMsg, setChecklistSuccessMsg] = useState<string | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);
  const previewModalRef = useRef<HTMLDivElement>(null);

  const segmentationReport = useMemo(() => {
    const scoped =
      selectedBranch === 'all'
        ? customers
        : customers.filter((c) => c.preferredBranch === selectedBranch);

    const tierGroups = (['VIP Member', 'Repeat', 'New'] as CustomerTier[]).map((t) => {
      const members = scoped.filter((c) => c.tier === t);
      return {
        label: t,
        count: members.length,
        spend: members.reduce((sum, c) => sum + c.lifetimeSpend, 0),
      };
    });

    const walkOuts = scoped.filter((c) => c.visitFeedback && !c.visitFeedback.purchased);
    const pendingChecklists = scoped.filter((c) =>
      (c.checklist ?? []).some((item) => !item.completed)
    );

    const tagCounts = new Map<string, number>();
    const categoryDemand = new Map<string, number>();
    const noPurchaseCounts = new Map<string, number>();
    const mcqTallies = new Map<string, Map<string, number>>();

    scoped.forEach((c) => {
      (c.segments ?? []).forEach((tag) => {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      });
      (c.visitFeedback?.clothingTypes ?? []).forEach((cat) => {
        categoryDemand.set(cat, (categoryDemand.get(cat) ?? 0) + 1);
      });
      (c.visitFeedback?.noPurchaseReasons ?? []).forEach((reason) => {
        noPurchaseCounts.set(reason, (noPurchaseCounts.get(reason) ?? 0) + 1);
      });
      if (c.customMcqAnswers) {
        Object.entries(c.customMcqAnswers).forEach(([qId, answers]) => {
          const map = mcqTallies.get(qId) ?? new Map<string, number>();
          answers.forEach((ans) => map.set(ans, (map.get(ans) ?? 0) + 1));
          mcqTallies.set(qId, map);
        });
      }
    });

    return {
      total: scoped.length,
      tierGroups,
      walkOutCount: walkOuts.length,
      pendingChecklistCount: pendingChecklists.length,
      tagList: Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]),
      categoryList: Array.from(categoryDemand.entries()).sort((a, b) => b[1] - a[1]),
      noPurchaseList: Array.from(noPurchaseCounts.entries()).sort((a, b) => b[1] - a[1]),
      mcqTallies,
    };
  }, [customers, selectedBranch]);

  const handleExportCustomersCsv = () => {
    const header = 'Name,Phone,Email,Tier,Branch,Total Bills,Lifetime Spend,Loyalty Points,Segments\n';
    const rows = filtered
      .map((c) => {
        const bName = branches.find((b) => b.id === c.preferredBranch)?.name ?? c.preferredBranch;
        return `"${c.name}","${c.phone}","${c.email ?? ''}",${c.tier},"${bName}",${c.totalOrders},${c.lifetimeSpend},${c.loyaltyPoints},"${(c.segments ?? []).join('; ')}"`;
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'customers-segmentation-export.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} customer records to CSV.`, 'success');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      const matchBranch = selectedBranch === 'all' || c.preferredBranch === selectedBranch;
      const matchTier = tierFilter === 'All' || c.tier === tierFilter;
      const isPrev = c.totalOrders > 0;
      const matchVisit =
        visitFilter === 'All' || (visitFilter === 'previous' ? isPrev : !isPrev);
      const matchSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q);
      return matchBranch && matchTier && matchVisit && matchSearch;
    });
    if (sortBy === 'spend-desc') return [...list].sort((a, b) => b.lifetimeSpend - a.lifetimeSpend);
    if (sortBy === 'orders-desc') return [...list].sort((a, b) => b.totalOrders - a.totalOrders);
    if (sortBy === 'loyalty-desc') return [...list].sort((a, b) => b.loyaltyPoints - a.loyaltyPoints);
    return list;
  }, [customers, selectedBranch, tierFilter, visitFilter, search, sortBy]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const customerOrderHistory = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders.filter((o) => o.customerId === selectedCustomer.id);
  }, [orders, selectedCustomer]);

  const sortedChecklist = useMemo(() => {
    const list = selectedCustomer?.checklist ?? [];
    if (!sortByPriority) return list;
    return [...list].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const scoreA = a.aiDecision?.priorityScore ?? -1;
      const scoreB = b.aiDecision?.priorityScore ?? -1;
      return scoreB - scoreA;
    });
  }, [selectedCustomer?.checklist, sortByPriority]);

  useEffect(() => {
    setChecklistAiError(null);
    setChecklistSuccessMsg(null);
    setBringItemInput('');
    setForWhomInput('');
    setDueDateInput('');
  }, [selectedCustomerId]);

  const evaluateChecklistItem = async (
    customerId: string,
    item: CustomerChecklistItem,
    customerName: string,
    customerTier: string,
    branchName: string
  ) => {
    setEvaluatingId(item.id);
    setChecklistAiError(null);
    try {
      const res = await authFetch('/api/checklist-decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerTier,
          branchName,
          itemToBring: item.itemToBring,
          forWhom: item.forWhom,
          dueDate: item.dueDate,
          inventorySummary: inventory.slice(0, 25).map((inv) => ({
            productName: inv.productName,
            variant: inv.variantLabel,
            branch: branches.find((b) => b.id === inv.branchId)?.shortName ?? inv.branchId,
            stock: inv.stock,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CustomerChecklistDecision & {
        error?: string;
      };
      if (!res.ok || data.error || typeof data.priorityScore !== 'number') {
        throw new Error(data.error || 'Unable to score checklist item with Gemini Decision 1.');
      }
      await updateChecklistDecision(customerId, item.id, {
        priorityChoice: data.priorityChoice,
        priorityScore: data.priorityScore,
        priorityLabel: data.priorityLabel,
        needsStaffAction: data.needsStaffAction,
        actionConfidence: data.actionConfidence,
        stockAvailableLikely: data.stockAvailableLikely,
        evaluatedAt: data.evaluatedAt,
      });
      setChecklistSuccessMsg(
        `Scored "${item.itemToBring}": ${data.priorityLabel} (${data.priorityScore}/3).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Decision evaluation failed.';
      setChecklistAiError(msg);
    } finally {
      setEvaluatingId(null);
    }
  };

  useLayoutEffect(() => {
    if (!gridRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-counter-card', {
        y: 14,
        opacity: 0,
        scale: 0.97,
        duration: 0.3,
        stagger: 0.04,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, gridRef);
    return () => ctx.revert();
  }, [tierFilter, visitFilter, selectedBranch, search, sortBy, customers.length]);

  useLayoutEffect(() => {
    if (!selectedCustomer || !previewModalRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from(previewModalRef.current, {
        y: 18,
        scale: 0.96,
        opacity: 0,
        duration: 0.28,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, previewModalRef);
    return () => ctx.revert();
  }, [selectedCustomer?.id]);

  useEffect(() => {
    if (!selectedCustomerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCustomerId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCustomerId]);

  const activeFilterCount = (tierFilter !== 'All' ? 1 : 0) + (visitFilter !== 'All' ? 1 : 0);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Cashier counter cards
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Tap any customer counter card to manage items to bring & for whom, plus full order history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-xl bg-light-surface-container-low border border-light-outline-variant p-0.5">
            <button
              type="button"
              onClick={() => setCustomerView('cards')}
              className={`px-3 py-1.5 rounded-lg text-label-sm font-label cursor-pointer ${
                customerView === 'cards'
                  ? 'glass-btn-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Counter Cards
            </button>
            <button
              type="button"
              onClick={() => setCustomerView('reports')}
              className={`px-3 py-1.5 rounded-lg text-label-sm font-label cursor-pointer ${
                customerView === 'reports'
                  ? 'glass-btn-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Segments & Feedback
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportCustomersCsv}
            disabled={filtered.length === 0}
            className="px-3.5 py-2 glass-btn text-label-sm font-label text-light-on-surface inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <MaterialIcon name="download" className="text-[17px]" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setIsAddCustomerOpen(true)}
            className="px-5 py-2 glass-btn-primary text-label-lg font-label inline-flex items-center gap-2 cursor-pointer"
          >
            <MaterialIcon name="person_add" className="text-[18px]" />
            Add customer
          </button>
        </div>
      </div>

      {customerView === 'reports' ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {segmentationReport.tierGroups.map((grp) => (
              <article
                key={grp.label}
                className="curved-card bg-light-surface border border-light-outline-variant p-4"
              >
                <p className="font-label text-label-sm text-light-on-surface-variant">{grp.label}</p>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                  {grp.count}
                </p>
                <p className="font-mono text-mono-sm text-accent tabular-nums mt-0.5">
                  {formatINR(grp.spend)} LTV
                </p>
              </article>
            ))}
            <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Walk-Out Recovery
              </p>
              <p className="font-headline text-headline-md text-on-warning-container tabular-nums mt-1">
                {segmentationReport.walkOutCount}
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                Visited, no purchase
              </p>
            </article>
            <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
              <p className="font-label text-label-sm text-light-on-surface-variant">
                Bring-List Active
              </p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                {segmentationReport.pendingChecklistCount}
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                Pending follow-ups
              </p>
            </article>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <article className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">
                Apparel Category Demand (Visit Feedback)
              </h3>
              {segmentationReport.categoryList.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-4">
                  Record customer purchases via Add Customer to populate category demand trends.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 max-h-56 overflow-y-auto card-scroll pr-1">
                  {segmentationReport.categoryList.map(([cat, count]) => {
                    const max = Math.max(1, segmentationReport.categoryList[0][1]);
                    return (
                      <div key={cat} className="flex flex-col gap-1">
                        <div className="flex justify-between text-body-sm">
                          <span className="font-label text-light-on-surface">{cat}</span>
                          <span className="font-mono text-mono-sm text-accent tabular-nums">
                            {count} visits
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-light-surface-container overflow-hidden">
                          <div
                            className="h-full bg-accent rounded-full"
                            style={{ width: `${Math.round((count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            <article className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">
                Walk-Out & Non-Purchase Reasons
              </h3>
              {segmentationReport.noPurchaseList.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-4">
                  No non-purchase feedback logged yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 max-h-56 overflow-y-auto card-scroll pr-1">
                  {segmentationReport.noPurchaseList.map(([reason, count]) => {
                    const max = Math.max(1, segmentationReport.noPurchaseList[0][1]);
                    return (
                      <div key={reason} className="flex flex-col gap-1">
                        <div className="flex justify-between text-body-sm gap-2">
                          <span className="font-body text-light-on-surface truncate">{reason}</span>
                          <span className="font-mono text-mono-sm text-on-warning-container tabular-nums shrink-0">
                            {count}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-light-surface-container overflow-hidden">
                          <div
                            className="h-full bg-warning rounded-full"
                            style={{ width: `${Math.round((count / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <article className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">
                Configurable MCQ Survey Report
              </h3>
              {(settings.mcqConfig ?? []).length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Configure MCQ questions in Settings to collect customer preferences.
                </p>
              ) : (
                <div className="flex flex-col gap-4 max-h-64 overflow-y-auto card-scroll pr-1">
                  {(settings.mcqConfig ?? []).map((q) => {
                    const ansMap = segmentationReport.mcqTallies.get(q.id);
                    return (
                      <div key={q.id} className="pb-3 border-b border-light-outline-variant last:border-b-0">
                        <p className="font-label text-label-md text-light-on-surface mb-1.5">
                          {q.question}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 text-body-sm">
                          {q.options.map((opt) => (
                            <div
                              key={opt}
                              className="px-2.5 py-1.5 rounded-lg bg-light-surface-container-low flex items-center justify-between"
                            >
                              <span className="text-light-on-surface-variant truncate pr-2">
                                {opt}
                              </span>
                              <span className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                                {ansMap?.get(opt) ?? 0}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            <article className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">
                Behavioral Segments & Tags
              </h3>
              {segmentationReport.tagList.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant py-4">
                  Assign segment tags in Add Customer to track VIP, festive, and occasion cohorts.
                </p>
              ) : (
                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto card-scroll pr-1">
                  {segmentationReport.tagList.map(([tag, count]) => (
                    <div
                      key={tag}
                      className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between"
                    >
                      <span className="font-label text-label-lg text-light-on-surface">{tag}</span>
                      <span className="font-mono text-mono-sm text-accent tabular-nums">
                        {count} {count === 1 ? 'client' : 'clients'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
        </div>
      ) : (
        <>
          <div className="curved-card bg-light-surface border border-light-outline-variant p-3.5 flex flex-wrap items-center justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant truncate">
              Tier: <span className="text-light-on-surface">{tierFilter}</span> ·{' '}
              {filtered.length} {filtered.length === 1 ? 'counter card' : 'counter cards'}
            </p>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="w-40">
                <AnimatedSelect
                  ariaLabel="Sort customers"
                  icon="swap_vert"
                  align="right"
                  value={sortBy}
                  onChange={(val) =>
                    setSortBy(val as 'recent' | 'spend-desc' | 'orders-desc' | 'loyalty-desc')
                  }
                  buttonClassName="py-1.5"
                  options={[
                    { value: 'recent', label: 'Recent first' },
                    { value: 'spend-desc', label: 'Highest spend' },
                    { value: 'orders-desc', label: 'Most bills' },
                    { value: 'loyalty-desc', label: 'Top loyalty pts' },
                  ]}
                />
              </div>
              <CompactSearch
                value={search}
                onChange={setSearch}
                placeholder="Name, +91 phone, email..."
                ariaLabel="Search customers"
              />
              <FilterMenu
                label="Filter customers"
                activeCount={activeFilterCount}
                groups={[
                  {
                    id: 'tier',
                    label: 'Loyalty Tier',
                    value: tierFilter,
                    options: [
                      { value: 'All', label: 'All' },
                      { value: 'VIP Member', label: 'VIP Member' },
                      { value: 'Repeat', label: 'Repeat' },
                      { value: 'New', label: 'New' },
                    ],
                  },
                  {
                    id: 'visit',
                    label: 'Customer Type',
                    value: visitFilter,
                    options: [
                      { value: 'All', label: 'All' },
                      { value: 'previous', label: 'Previous Customer' },
                      { value: 'new', label: 'New Visitor' },
                    ],
                  },
                ]}
                onApply={(vals) => {
                  if (vals.tier) setTierFilter(vals.tier as 'All' | CustomerTier);
                  if (vals.visit) setVisitFilter(vals.visit as 'All' | 'previous' | 'new');
                }}
              />
            </div>
          </div>

      {filtered.length === 0 ? (
        <div className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-12 text-center flex flex-col items-center gap-3">
          <MaterialIcon name="badge" className="text-[34px] text-light-on-surface-variant" />
          <div>
            <p className="font-label text-label-lg text-light-on-surface">
              {customers.length === 0 ? 'No customer counter cards yet' : 'No matching customers'}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              {customers.length === 0
                ? 'Add a walk-in or returning customer with their +91 mobile number to open their counter card.'
                : 'Try adjusting your filter selection or clearing your search.'}
            </p>
          </div>
          {customers.length === 0 && (
            <button
              type="button"
              onClick={() => setIsAddCustomerOpen(true)}
              className="px-5 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="person_add" className="text-[18px]" />
              Add first customer
            </button>
          )}
        </div>
      ) : (
        <div
          ref={gridRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 max-h-[36rem] overflow-y-auto card-scroll pr-1"
        >
          {filtered.map((c, idx) => {
            const isPreviousCustomer = c.totalOrders > 0;
            const branchShort =
              branches.find((b) => b.id === c.preferredBranch)?.shortName ?? c.preferredBranch;
            const pendingChecklistCount = (c.checklist ?? []).filter((item) => !item.completed).length;

            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedCustomerId(c.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCustomerId(c.id);
                  }
                }}
                aria-label={`Open cashier counter card for ${c.name}`}
                className="gsap-counter-card group curved-card bg-light-surface border border-light-outline-variant p-3.5 hover:border-accent/60 cursor-pointer flex flex-col justify-between gap-2.5 text-left focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {/* Counter Top Strip (Zero Pills) */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-light-on-surface-variant tabular-nums">
                    Counter #{String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {pendingChecklistCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-label font-semibold text-on-warning-container tabular-nums">
                        <MaterialIcon name="checklist" className="text-[13px]" />
                        {pendingChecklistCount}
                      </span>
                    )}
                    {pendingChecklistCount > 0 && (
                      <span aria-hidden="true" className="text-light-on-surface-variant">·</span>
                    )}
                    <span
                      className={`font-label font-semibold ${
                        isPreviousCustomer ? 'text-accent' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {isPreviousCustomer ? 'Previous' : 'New'}
                    </span>
                  </div>
                </div>

                {/* Customer Name + Phone */}
                <div className="min-w-0">
                  <p className="font-title text-title-md text-light-on-surface truncate">
                    {c.name}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums mt-0.5 truncate">
                    {c.phone}
                  </p>
                  <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5 truncate">
                    {branchShort} · {c.tier}
                  </p>
                </div>

                {/* DMart-style Quick Counter Tally */}
                <div className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-light-outline-variant/70 text-center">
                  <div className="rounded-xl bg-light-surface-container-low px-1.5 py-1.5">
                    <p className="font-label text-[10px] text-light-on-surface-variant uppercase">
                      Bills
                    </p>
                    <p className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                      <AnimatedNumber value={c.totalOrders} />
                    </p>
                  </div>
                  <div className="rounded-xl bg-light-surface-container-low px-1.5 py-1.5">
                    <p className="font-label text-[10px] text-light-on-surface-variant uppercase">
                      Pts
                    </p>
                    <p className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                      <AnimatedNumber value={c.loyaltyPoints} />
                    </p>
                  </div>
                  <div className="rounded-xl bg-light-surface-container-low px-1.5 py-1.5">
                    <p className="font-label text-[10px] text-light-on-surface-variant uppercase">
                      Spend
                    </p>
                    <p className="font-mono text-[11px] font-semibold text-accent tabular-nums truncate">
                      {formatINR(c.lifetimeSpend)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-label text-accent">
                  <span>Checklist & order history</span>
                  <MaterialIcon
                    name="chevron_right"
                    className="text-[16px] group-hover:translate-x-0.5 transition-transform"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Customer Counter Preview, Bring-List Checklist & Order History Modal */}
      {selectedCustomer && (() => {
        const branchName =
          branches.find((b) => b.id === selectedCustomer.preferredBranch)?.name ??
          selectedCustomer.preferredBranch;
        const isPrevious = selectedCustomer.totalOrders > 0;
        const vf = selectedCustomer.visitFeedback;
        const pendingCount = (selectedCustomer.checklist ?? []).filter((i) => !i.completed).length;
        const doneCount = (selectedCustomer.checklist ?? []).filter((i) => i.completed).length;

        const handleAddChecklist = async (e: React.FormEvent) => {
          e.preventDefault();
          const itemTxt = bringItemInput.trim();
          const whomTxt = forWhomInput.trim() || 'Self';
          if (!itemTxt) return;

          const createdItem = await addChecklistItem(selectedCustomer.id, {
            itemToBring: itemTxt,
            forWhom: whomTxt,
            dueDate: dueDateInput.trim() || undefined,
          });
          setBringItemInput('');
          setForWhomInput('');
          setDueDateInput('');

          await evaluateChecklistItem(
            selectedCustomer.id,
            createdItem,
            selectedCustomer.name,
            selectedCustomer.tier,
            branchName
          );
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
            onClick={() => setSelectedCustomerId(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedCustomer.name} counter preview, bring checklist, and order history`}
          >
            <div
              ref={previewModalRef}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto curved-card bg-light-surface border border-light-outline-variant rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-label-sm">
                    <span
                      className={`inline-flex items-center gap-1 font-label font-semibold ${
                        isPrevious ? 'text-accent' : 'text-light-on-surface-variant'
                      }`}
                    >
                      <MaterialIcon
                        name={isPrevious ? 'history' : 'person'}
                        className="text-[14px]"
                      />
                      {isPrevious ? 'Previous Customer' : 'New Visitor'}
                    </span>
                    <span aria-hidden="true" className="text-light-on-surface-variant">·</span>
                    <span className="font-label text-light-on-surface font-medium">
                      {selectedCustomer.tier}
                    </span>
                    <span aria-hidden="true" className="text-light-on-surface-variant">·</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {branchName}
                    </span>
                  </div>

                  <h3 className="font-headline text-headline-lg text-light-on-surface mt-1">
                    {selectedCustomer.name}
                  </h3>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    {selectedCustomer.phone}
                    {selectedCustomer.email ? ` · ${selectedCustomer.email}` : ''} · Last visit{' '}
                    {selectedCustomer.lastVisit}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedCustomerId(null)}
                  aria-label="Close customer preview"
                  className="w-9 h-9 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface shrink-0 cursor-pointer"
                >
                  <MaterialIcon name="close" className="text-[20px]" />
                </button>
              </div>

              {/* Counter Summary Metrics */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Total Bills
                  </p>
                  <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                    <AnimatedNumber value={selectedCustomer.totalOrders} />
                  </p>
                </div>
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Loyalty Points
                  </p>
                  <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                    <AnimatedNumber value={selectedCustomer.loyaltyPoints} />
                  </p>
                </div>
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Lifetime Spend
                  </p>
                  <p className="font-headline text-headline-md text-accent tabular-nums mt-1">
                    <AnimatedNumber value={selectedCustomer.lifetimeSpend} prefix="₹" />
                  </p>
                </div>
              </div>

              {/* Bring-List Checklist: What Things To Bring & For Whom */}
              <div className="rounded-2xl border border-light-outline-variant overflow-hidden">
                <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MaterialIcon name="checklist" className="text-[19px] text-accent" />
                    <span className="font-label text-label-lg text-light-on-surface">
                      Items to Bring & For Whom
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      ({pendingCount} pending · {doneCount} done)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSortByPriority((s) => !s)}
                    className={`px-3 py-1 text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer ${
                      sortByPriority ? 'glass-btn-primary' : 'glass-btn text-light-on-surface'
                    }`}
                  >
                    <MaterialIcon name="sort" className="text-[15px]" />
                    {sortByPriority ? 'Sorted by Priority' : 'Latest First'}
                  </button>
                </div>

                {/* Add Checklist Form */}
                <form
                  onSubmit={handleAddChecklist}
                  className="p-3.5 bg-light-surface-container-low/50 border-b border-light-outline-variant flex flex-col gap-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      required
                      type="text"
                      value={bringItemInput}
                      onChange={(e) => setBringItemInput(e.target.value)}
                      placeholder="What to bring (e.g. Olive Kurta XL, Tailored Blazer)"
                      className="sm:col-span-5 px-3 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-accent focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      value={forWhomInput}
                      onChange={(e) => setForWhomInput(e.target.value)}
                      placeholder="For whom (e.g. Wife Priya, Brother)"
                      className="sm:col-span-4 px-3 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={dueDateInput}
                      onChange={(e) => setDueDateInput(e.target.value)}
                      placeholder="When (e.g. Fri 6 PM)"
                      className="sm:col-span-3 px-3 py-2 rounded-xl bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-[12px] text-light-on-surface-variant">
                      Automatically categorized & priority-scored for cashier prep.
                    </span>
                    <button
                      type="submit"
                      disabled={!bringItemInput.trim() || !forWhomInput.trim()}
                      className="px-4 py-1.5 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
                    >
                      <MaterialIcon name="add_task" className="text-[16px]" />
                      Add & Score
                    </button>
                  </div>
                </form>

                {checklistSuccessMsg && !checklistAiError && (
                  <div className="px-4 py-2 bg-success-container text-on-success-container text-body-sm border-b border-success/20 flex items-center justify-between gap-2 font-label">
                    <span className="inline-flex items-center gap-1.5">
                      <MaterialIcon name="check_circle" className="text-[16px]" />
                      {checklistSuccessMsg}
                    </span>
                    <button
                      type="button"
                      onClick={() => setChecklistSuccessMsg(null)}
                      className="text-on-success-container hover:opacity-75 cursor-pointer"
                    >
                      <MaterialIcon name="close" className="text-[16px]" />
                    </button>
                  </div>
                )}

                {checklistAiError && (
                  <div className="px-4 py-2 bg-danger-container text-on-danger-container text-body-sm border-b border-danger/20 flex items-center justify-between gap-2">
                    <span>{checklistAiError}</span>
                    <button
                      type="button"
                      onClick={() => setChecklistAiError(null)}
                      className="text-on-danger-container hover:opacity-75 cursor-pointer"
                    >
                      <MaterialIcon name="close" className="text-[16px]" />
                    </button>
                  </div>
                )}

                {sortedChecklist.length === 0 ? (
                  <p className="p-5 text-center font-body text-body-sm text-light-on-surface-variant">
                    No items added yet. Record what {selectedCustomer.name} needs to bring and for whom.
                  </p>
                ) : (
                  <ul className="divide-y divide-light-outline-variant max-h-64 overflow-y-auto card-scroll">
                    {sortedChecklist.map((item) => {
                      const dec = item.aiDecision;
                      const isEvaluating = evaluatingId === item.id;
                      return (
                        <li
                          key={item.id}
                          className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                            item.completed ? 'bg-light-surface-container-low/40 opacity-70' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleChecklistItem(selectedCustomer.id, item.id)}
                            aria-label={item.completed ? 'Mark as pending' : 'Mark as brought'}
                            className="mt-0.5 text-accent hover:opacity-80 cursor-pointer shrink-0"
                          >
                            <MaterialIcon
                              name={item.completed ? 'check_box' : 'check_box_outline_blank'}
                              className="text-[20px]"
                            />
                          </button>

                          <div className="min-w-0 flex-1">
                            <p
                              className={`font-label text-label-lg ${
                                item.completed
                                  ? 'line-through text-light-on-surface-variant'
                                  : 'text-light-on-surface'
                              }`}
                            >
                              {item.itemToBring}
                            </p>
                            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                              For: <span className="font-semibold text-light-on-surface">{item.forWhom}</span>
                              {item.dueDate ? ` · Needed: ${item.dueDate}` : ''}
                            </p>

                            {dec && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[12px] font-label">
                                <span
                                  className={`font-semibold ${
                                    dec.priorityLabel === 'Critical'
                                      ? 'text-danger'
                                      : dec.priorityLabel === 'High'
                                      ? 'text-on-warning-container'
                                      : 'text-accent'
                                  }`}
                                >
                                  {dec.priorityLabel} ({dec.priorityScore}/3)
                                </span>
                                <span aria-hidden="true" className="text-light-on-surface-variant">
                                  ·
                                </span>
                                <span className="text-light-on-surface-variant">
                                  {PRIORITY_CHOICE_LABELS[dec.priorityChoice]}
                                </span>
                                <span aria-hidden="true" className="text-light-on-surface-variant">
                                  ·
                                </span>
                                <span
                                  className={
                                    dec.needsStaffAction
                                      ? 'text-on-warning-container'
                                      : 'text-light-on-surface-variant'
                                  }
                                >
                                  {dec.needsStaffAction ? 'Staff Prep Needed' : 'Customer Note'}
                                </span>
                                <span aria-hidden="true" className="text-light-on-surface-variant">
                                  ·
                                </span>
                                <span
                                  className={
                                    dec.stockAvailableLikely
                                      ? 'text-on-success-container'
                                      : 'text-light-on-surface-variant'
                                  }
                                >
                                  {dec.stockAvailableLikely ? 'Stock Likely Ready' : 'Verify Stock'}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isEvaluating}
                              onClick={() =>
                                evaluateChecklistItem(
                                  selectedCustomer.id,
                                  item,
                                  selectedCustomer.name,
                                  selectedCustomer.tier,
                                  branchName
                                )
                              }
                              title="Evaluate & score priority with Gemini Decision 1"
                              className="px-2.5 py-1 glass-btn text-[11px] font-label text-light-on-surface inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            >
                              <MaterialIcon
                                name={isEvaluating ? 'progress_activity' : 'auto_awesome'}
                                className={`text-[14px] text-accent ${
                                  isEvaluating ? 'animate-spin' : ''
                                }`}
                              />
                              {isEvaluating ? 'Scoring' : dec ? 'Re-score' : 'Score'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteChecklistItem(selectedCustomer.id, item.id)}
                              aria-label="Delete checklist item"
                              className="w-7 h-7 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-danger cursor-pointer"
                            >
                              <MaterialIcon name="delete_outline" className="text-[16px]" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Latest Visit Feedback */}
              {vf && (
                <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-4">
                  <p className="font-label text-label-sm text-light-on-surface-variant mb-1">
                    Latest Visit Feedback ({vf.recordedAt})
                  </p>
                  {vf.purchased ? (
                    <p className="font-body text-body-md text-on-success-container">
                      Purchased: {vf.clothingTypes?.join(', ') || 'Apparel'}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <p className="font-body text-body-md text-on-warning-container">
                        Did not purchase: {vf.noPurchaseReasons?.join(', ')}
                      </p>
                      {vf.notes && (
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          Note: {vf.notes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Complete Order History */}
              <div className="rounded-2xl border border-light-outline-variant overflow-hidden">
                <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Complete Order History ({customerOrderHistory.length})
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Cashier counter ledger
                  </span>
                </div>

                {customerOrderHistory.length === 0 ? (
                  <p className="p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                    No completed bills for {selectedCustomer.name} yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-light-outline-variant max-h-72 overflow-y-auto card-scroll">
                    {customerOrderHistory.map((ord) => {
                      const ordBranch =
                        branches.find((b) => b.id === ord.branchId)?.name ?? ord.branchId;
                      return (
                        <li key={ord.id} className="p-4 flex flex-col gap-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                                {ord.orderNumber}
                              </span>
                              <span className="ml-2 font-body text-body-sm text-light-on-surface-variant">
                                {ord.createdAt} · {ordBranch} · {ord.paymentMethod}
                              </span>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <span
                                className={`font-label text-label-sm font-semibold ${
                                  ord.status === 'Paid'
                                    ? 'text-on-success-container'
                                    : ord.status === 'Pending'
                                    ? 'text-on-warning-container'
                                    : 'text-on-danger-container'
                                }`}
                              >
                                {ord.status}
                              </span>
                              <span className="font-title text-title-md text-light-on-surface tabular-nums">
                                {formatINR(ord.totalAmount)}
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl bg-light-surface-container-low px-3 py-2 flex flex-col gap-1">
                            {ord.items.map((item, idx) => (
                              <div
                                key={`${item.sku}-${idx}`}
                                className="flex items-center justify-between text-body-sm"
                              >
                                <span className="text-light-on-surface">
                                  {item.productName}{' '}
                                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                    x{item.quantity}
                                  </span>
                                </span>
                                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                                  {formatINR(item.unitPrice * item.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(null);
                                setReceiptOrderId(ord.id);
                              }}
                              className="px-3.5 py-1 glass-btn text-label-sm font-label text-light-on-surface inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <MaterialIcon name="receipt_long" className="text-[15px]" />
                              Print / WhatsApp Receipt
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomerId(null);
                    setActiveNav('billing');
                  }}
                  className="px-5 py-2 glass-btn-primary text-label-md font-label inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MaterialIcon name="point_of_sale" className="text-[18px]" />
                  New POS Bill
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedCustomerId(null)}
                  className="px-4 py-2 glass-btn text-label-md font-label text-light-on-surface cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
        </>
      )}
    </div>
  );
};
