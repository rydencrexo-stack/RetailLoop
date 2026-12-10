import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { ConcreteBranchId, NavSectionId, OrderStatus, Product } from '../../types/retail';
import { formatINR } from '../../utils/format';
import { downloadOrderInvoicePdf } from '../../utils/pdfReports';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { MaterialIcon } from '../ui/MaterialIcon';
import { AddCustomerModal } from './AddCustomerModal';
import { OrderReceiptModal } from './OrderReceiptModal';

export const GlobalOverlays: React.FC = () => {
  const {
    toasts,
    dismissToast,
    isSearchOpen,
    setIsSearchOpen,
    isAddProductOpen,
    setIsAddProductOpen,
    isAddCustomerOpen,
    setIsAddCustomerOpen,
    selectedOrderId,
    setSelectedOrderId,
    receiptOrderId,
    setReceiptOrderId,
    orders,
    products,
    inventory,
    customers,
    branches,
    settings,
    setActiveNav,
    addProduct,
    updateOrderStatus,
    showToast,
  } = useRetail();

  const [searchQuery, setSearchQuery] = useState('');
  const spotlightRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isSearchOpen || !spotlightRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        spotlightRef.current,
        { opacity: 0, scale: 0.96, y: -12 },
        { opacity: 1, scale: 1, y: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }, spotlightRef);
    return () => ctx.revert();
  }, [isSearchOpen]);

  useEffect(() => {
    if (!isSearchOpen) {
      setSearchQuery('');
    }
  }, [isSearchOpen]);

  // Add Product Form State (INR)
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<Product['category']>('Knitwear');
  const [prodSkuPrefix, setProdSkuPrefix] = useState('UT-NEW');
  const [prodVariant, setProdVariant] = useState('Charcoal M');
  const [prodPrice, setProdPrice] = useState('4490');
  const [prodCost, setProdCost] = useState('1790');
  const [prodStock, setProdStock] = useState('20');
  const [prodBranch, setProdBranch] = useState<ConcreteBranchId>(branches[0]?.id ?? 'flagship');
  const [prodDesc, setProdDesc] = useState('');

  // Order lifecycle drawer state (Cancel / Return / Refund)
  const [pendingActionStatus, setPendingActionStatus] = useState<
    Extract<OrderStatus, 'Cancelled' | 'Returned' | 'Refunded'> | null
  >(null);
  const [statusReason, setStatusReason] = useState('');
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState(false);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;

  useEffect(() => {
    if (branches.length > 0 && !branches.some((b) => b.id === prodBranch)) {
      setProdBranch(branches[0].id);
    }
  }, [branches, prodBranch]);

  useEffect(() => {
    setPendingActionStatus(null);
    setStatusReason('');
    setRefundAmountInput(selectedOrder ? String(selectedOrder.totalAmount) : '');
    setUpdatingOrder(false);
  }, [selectedOrder?.id, selectedOrder?.totalAmount]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSearchOpen) setIsSearchOpen(false);
        if (isAddProductOpen) setIsAddProductOpen(false);
        if (isAddCustomerOpen) setIsAddCustomerOpen(false);
        if (selectedOrderId) setSelectedOrderId(null);
        if (receiptOrderId) setReceiptOrderId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSearchOpen,
    isAddProductOpen,
    isAddCustomerOpen,
    selectedOrderId,
    receiptOrderId,
    setIsSearchOpen,
    setIsAddProductOpen,
    setIsAddCustomerOpen,
    setSelectedOrderId,
    setReceiptOrderId,
  ]);

  const quickSections: Array<{ id: NavSectionId; label: string; icon: string }> = [
    { id: 'overview', label: 'Overview Dashboard', icon: 'dashboard' },
    { id: 'billing', label: 'POS Billing & Checkout', icon: 'point_of_sale' },
    { id: 'orders', label: 'Orders Ledger', icon: 'receipt_long' },
    { id: 'closing', label: 'Daily Closing & Z-Reports', icon: 'summarize' },
    { id: 'products', label: 'Product Catalog', icon: 'apparel' },
    { id: 'inventory', label: 'Inventory & Stock', icon: 'warehouse' },
    { id: 'suppliers', label: 'Suppliers & Stock Transfers', icon: 'local_shipping' },
    { id: 'customers', label: 'Customers Directory', icon: 'group' },
    { id: 'marketing', label: 'Campaigns & Coupons', icon: 'campaign' },
    { id: 'loyalty', label: 'Loyalty & Referrals', icon: 'loyalty' },
    { id: 'analytics', label: 'Analytics & Insights', icon: 'bar_chart' },
    { id: 'staff', label: 'Staff & Attendance', icon: 'badge' },
    { id: 'branches', label: 'Branches & Permissions', icon: 'store' },
    { id: 'audit', label: 'Security & Audit Logs', icon: 'policy' },
    { id: 'settings', label: 'Business Profile & Settings', icon: 'settings' },
  ];

  const q = searchQuery.trim().toLowerCase();
  const matchedSections = q
    ? quickSections.filter((s) => s.label.toLowerCase().includes(q)).slice(0, 3)
    : quickSections.slice(0, 4);

  const matchedProducts = q
    ? products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.skuPrefix.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : [];

  const matchedOrders = q
    ? orders
        .filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(q) ||
            o.customerName.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : orders.slice(0, 3);
  const matchedSkus = q
    ? inventory
        .filter(
          (i) =>
            i.sku.toLowerCase().includes(q) ||
            i.productName.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : inventory.slice(0, 3);
  const matchedCustomers = q
    ? customers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.email ?? '').toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : [];

  const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    addProduct({
      name: prodName.trim(),
      category: prodCategory,
      skuPrefix: prodSkuPrefix.trim() || 'UT-ITM',
      price: Math.max(100, Number(prodPrice) || 3490),
      cost: Math.max(50, Number(prodCost) || 1290),
      description: prodDesc.trim() || `Seasonal ${settings.storeName} apparel release.`,
      initialStock: Math.max(0, Number(prodStock) || 0),
      branchId: prodBranch,
      variantLabel: prodVariant.trim() || 'Standard',
    });
    setProdName('');
    setProdDesc('');
    setIsAddProductOpen(false);
  };

  return (
    <>
      {/* MacBook Spotlight-Style Global Search Overlay */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md flex items-start justify-center pt-[12vh] px-4"
          onClick={() => setIsSearchOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Spotlight search"
        >
          <div
            ref={spotlightRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-light-surface/95 backdrop-blur-xl border border-light-outline-variant rounded-3xl shadow-[0_24px_64px_rgba(15,23,42,0.28)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-light-outline-variant">
              <MaterialIcon name="search" className="text-[22px] text-accent shrink-0" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Spotlight Search — orders (#UT-8492), products, SKUs, customers..."
                className="flex-1 bg-transparent text-title-md font-body text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="w-6 h-6 rounded-full bg-light-surface-container hover:bg-light-surface-container-high inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                >
                  <MaterialIcon name="close" className="text-[14px]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="px-2.5 py-1 glass-btn text-label-sm font-mono text-light-on-surface-variant cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto divide-y divide-light-outline-variant">
              {matchedSections.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Quick Jump
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {matchedSections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          setActiveNav(sec.id);
                          setIsSearchOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-2xl hover:bg-light-surface-container-low flex items-center gap-2.5 text-left cursor-pointer transition-colors"
                      >
                        <MaterialIcon name={sec.icon} className="text-[18px] text-accent shrink-0" />
                        <span className="font-body text-body-sm text-light-on-surface truncate">
                          {sec.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedProducts.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Products
                  </p>
                  {matchedProducts.map((prod) => (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => {
                        setActiveNav('products');
                        setIsSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-2xl hover:bg-light-surface-container-low flex items-center justify-between text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MaterialIcon name="apparel" className="text-[18px] text-light-on-surface-variant shrink-0" />
                        <span className="font-body text-body-sm text-light-on-surface truncate">
                          {prod.name}
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                          {prod.skuPrefix}
                        </span>
                      </div>
                      <span className="font-label text-label-sm text-accent tabular-nums shrink-0">
                        {formatINR(prod.price)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchedOrders.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Orders
                  </p>
                  {matchedOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrderId(ord.id);
                        setIsSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-2xl hover:bg-light-surface-container-low flex items-center justify-between text-left cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span className="font-mono text-mono-sm text-light-on-surface tabular-nums shrink-0">
                          {ord.orderNumber}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface truncate">
                          {ord.customerName}
                        </span>
                      </div>
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
                        {formatINR(ord.totalAmount)} · {ord.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchedSkus.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Inventory SKUs
                  </p>
                  {matchedSkus.map((sku) => (
                    <button
                      key={sku.id}
                      type="button"
                      onClick={() => {
                        setActiveNav('inventory');
                        setIsSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-2xl hover:bg-light-surface-container-low flex items-center justify-between text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-body text-body-sm text-light-on-surface">
                          {sku.productName} · {sku.variantLabel}
                        </span>
                        <span className="ml-2 font-mono text-mono-sm text-light-on-surface-variant">
                          {sku.sku}
                        </span>
                      </div>
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
                        {sku.stock} in stock
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchedCustomers.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider">
                    Customers
                  </p>
                  {matchedCustomers.map((cust) => (
                    <button
                      key={cust.id}
                      type="button"
                      onClick={() => {
                        setActiveNav('customers');
                        setIsSearchOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-2xl hover:bg-light-surface-container-low flex items-center justify-between text-left cursor-pointer transition-colors"
                    >
                      <span className="font-body text-body-sm text-light-on-surface truncate">
                        {cust.name} · {cust.phone}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
                        {formatINR(cust.lifetimeSpend)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {q &&
                matchedSections.length === 0 &&
                matchedProducts.length === 0 &&
                matchedOrders.length === 0 &&
                matchedSkus.length === 0 &&
                matchedCustomers.length === 0 && (
                  <div className="p-10 text-center">
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      No matching pages, products, orders, SKUs, or customers for "{searchQuery}".
                    </p>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {isAddProductOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsAddProductOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-light-surface border border-light-outline-variant rounded-md shadow-[0_16px_40px_rgba(15,23,42,0.24)] overflow-hidden"
          >
            <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Add new product
              </h2>
              <button
                type="button"
                onClick={() => setIsAddProductOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 glass-btn inline-flex items-center justify-center text-light-on-surface-variant cursor-pointer"
              >
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            </header>

            <form onSubmit={handleProductSubmit} className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="sm:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Product name
                  </span>
                  <input
                    required
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Khadi Cotton Bandhgala Jacket"
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Category</span>
                  <AnimatedSelect<Product['category']>
                    ariaLabel="Product category"
                    value={prodCategory}
                    onChange={setProdCategory}
                    options={[
                      { value: 'Knitwear', label: 'Knitwear' },
                      { value: 'Denim', label: 'Denim' },
                      { value: 'Outerwear', label: 'Outerwear' },
                      { value: 'Shirts', label: 'Shirts' },
                      { value: 'Accessories', label: 'Accessories' },
                    ]}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">SKU Prefix</span>
                  <input
                    type="text"
                    value={prodSkuPrefix}
                    onChange={(e) => setProdSkuPrefix(e.target.value)}
                    placeholder="UT-CRD"
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Retail Price (₹)
                  </span>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Unit Cost (₹)
                  </span>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={prodCost}
                    onChange={(e) => setProdCost(e.target.value)}
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Initial Variant
                  </span>
                  <input
                    type="text"
                    value={prodVariant}
                    onChange={(e) => setProdVariant(e.target.value)}
                    placeholder="Charcoal M"
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Initial Branch & Stock
                  </span>
                  <div className="flex gap-2">
                    <div className="flex-1 min-w-0">
                      <AnimatedSelect<ConcreteBranchId>
                        ariaLabel="Initial branch"
                        value={prodBranch}
                        onChange={setProdBranch}
                        options={branches.map((b) => ({ value: b.id, label: b.shortName }))}
                      />
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      className="w-20 px-2 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <label className="sm:col-span-2 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Description
                  </span>
                  <textarea
                    rows={2}
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="Fabric weight, fit details, and care notes..."
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(false)}
                  className="px-5 py-2 glass-btn text-label-lg font-label text-light-on-surface cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 glass-btn-primary text-label-lg font-label cursor-pointer"
                >
                  Save product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-step Add Customer + MCQ Modal */}
      <AddCustomerModal />

      {/* Full Order Details Preview & Print / WhatsApp Receipt Modal */}
      <OrderReceiptModal />

      {/* Order Detail Slide-Over Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedOrderId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-light-surface h-full border-l border-light-outline-variant shadow-xl flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
                <div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {selectedOrder.createdAt}
                  </span>
                  <h2 className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    Order {selectedOrder.orderNumber}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  aria-label="Close drawer"
                  className="w-8 h-8 glass-btn inline-flex items-center justify-center text-light-on-surface-variant cursor-pointer"
                >
                  <MaterialIcon name="close" className="text-[18px]" />
                </button>
              </header>

              <div className="p-gutter-lg flex flex-col gap-gutter-lg">
                <div className="grid grid-cols-2 gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
                  <div>
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      Customer
                    </p>
                    <p className="font-label text-label-lg text-light-on-surface">
                      {selectedOrder.customerName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {selectedOrder.customerTier}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      Branch & Channel
                    </p>
                    <p className="font-label text-label-lg text-light-on-surface">
                      {branches.find((b) => b.id === selectedOrder.branchId)?.name}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {selectedOrder.channel} · {selectedOrder.paymentMethod}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-title text-title-md text-light-on-surface mb-gutter-sm">
                    Line Items
                  </h3>
                  <ul className="divide-y divide-light-outline-variant border border-light-outline-variant rounded-sm">
                    {selectedOrder.items.map((item, idx) => (
                      <li
                        key={`${item.sku}-${idx}`}
                        className="px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-label-lg text-light-on-surface truncate">
                            {item.productName}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant">
                            {item.sku} · Qty {item.quantity}
                          </p>
                        </div>
                        <span className="font-body text-body-md text-light-on-surface tabular-nums shrink-0">
                          {formatINR(item.unitPrice * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-light-surface-container-low rounded-sm p-gutter-md flex flex-col gap-2 border border-light-outline-variant">
                  {selectedOrder.discountAmount > 0 && (
                    <div className="flex justify-between text-body-sm text-on-success-container">
                      <span>Discount ({selectedOrder.discountCode || 'PROMO'})</span>
                      <span className="tabular-nums">
                        -{formatINR(selectedOrder.discountAmount)}
                      </span>
                    </div>
                  )}
                  {(selectedOrder.loyaltyDiscountAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-body-sm text-on-success-container">
                      <span>Loyalty Points ({selectedOrder.loyaltyPointsRedeemed ?? 0} pts)</span>
                      <span className="tabular-nums">
                        -{formatINR(selectedOrder.loyaltyDiscountAmount ?? 0)}
                      </span>
                    </div>
                  )}
                  {selectedOrder.referralCodeUsed && (
                    <div className="flex justify-between text-body-sm text-light-on-surface-variant">
                      <span>Referral Code</span>
                      <span className="font-mono text-mono-sm">{selectedOrder.referralCodeUsed}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-body-sm text-light-on-surface-variant">
                    <span>GST</span>
                    <span className="tabular-nums">{formatINR(selectedOrder.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between font-title text-title-md text-light-on-surface pt-2 border-t border-light-outline-variant">
                    <span>Total</span>
                    <span className="tabular-nums">{formatINR(selectedOrder.totalAmount)}</span>
                  </div>
                  {selectedOrder.refundedAmount && selectedOrder.refundedAmount > 0 ? (
                    <div className="flex justify-between text-body-sm text-on-danger-container pt-1">
                      <span>Refunded / Reversed</span>
                      <span className="tabular-nums">
                        {formatINR(selectedOrder.refundedAmount)}
                      </span>
                    </div>
                  ) : null}
                  {selectedOrder.statusReason && (
                    <p className="text-body-sm text-light-on-surface-variant pt-1">
                      Note: {selectedOrder.statusReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedOrder.id;
                      setSelectedOrderId(null);
                      setReceiptOrderId(id);
                    }}
                    className="flex-1 py-2.5 glass-btn-primary text-label-sm font-label inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MaterialIcon name="receipt_long" className="text-[18px]" />
                    Receipt & WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const br = branches.find((b) => b.id === selectedOrder.branchId) ?? null;
                      downloadOrderInvoicePdf(selectedOrder, settings, br);
                      showToast(`Downloaded PDF invoice for ${selectedOrder.orderNumber}.`, 'success');
                    }}
                    className="px-4 py-2.5 glass-btn text-label-sm font-label text-light-on-surface inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MaterialIcon name="picture_as_pdf" className="text-[18px]" />
                    PDF
                  </button>
                </div>

                {/* Inline Cancel / Return / Refund Workflow */}
                {pendingActionStatus && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setUpdatingOrder(true);
                      try {
                        const parsedRefund = Number(refundAmountInput);
                        await updateOrderStatus(
                          selectedOrder.id,
                          pendingActionStatus,
                          statusReason.trim() || `${pendingActionStatus} at POS desk`,
                          Number.isFinite(parsedRefund) ? parsedRefund : selectedOrder.totalAmount
                        );
                        setPendingActionStatus(null);
                      } finally {
                        setUpdatingOrder(false);
                      }
                    }}
                    className="p-3.5 rounded-xl bg-light-surface-container-low border border-danger/30 flex flex-col gap-2.5"
                  >
                    <p className="font-label text-label-sm font-semibold text-on-danger-container">
                      Confirm {pendingActionStatus} · Restores SKU stock
                    </p>
                    <input
                      required
                      type="text"
                      value={statusReason}
                      onChange={(e) => setStatusReason(e.target.value)}
                      placeholder="Reason (e.g. Size exchange, customer cancelled)"
                      className="px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                    />
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] text-light-on-surface-variant">
                        Refund / Reversal Amount (₹ max {formatINR(selectedOrder.totalAmount)})
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={selectedOrder.totalAmount}
                        value={refundAmountInput}
                        onChange={(e) => setRefundAmountInput(e.target.value)}
                        className="px-3 py-1.5 rounded-lg bg-light-surface border border-light-outline-variant text-body-sm font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingActionStatus(null)}
                        className="px-3 py-1 glass-btn text-label-sm font-label cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={updatingOrder}
                        className="px-4 py-1 glass-btn-primary text-label-sm font-label disabled:opacity-50 cursor-pointer"
                      >
                        {updatingOrder ? 'Saving...' : `Confirm ${pendingActionStatus}`}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <footer className="p-gutter-lg border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <span
                className={`font-label text-label-sm font-semibold ${
                  selectedOrder.status === 'Paid'
                    ? 'text-on-success-container'
                    : selectedOrder.status === 'Pending'
                    ? 'text-on-warning-container'
                    : 'text-on-danger-container'
                }`}
              >
                Status: {selectedOrder.status}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedOrder.status === 'Pending' && (
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, 'Paid')}
                    className="px-3.5 py-1.5 glass-btn-primary text-label-sm font-label cursor-pointer"
                  >
                    Mark Paid
                  </button>
                )}
                {(selectedOrder.status === 'Paid' || selectedOrder.status === 'Pending') && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPendingActionStatus('Cancelled')}
                      className="px-3 py-1.5 glass-btn text-on-danger-container text-label-sm font-label cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingActionStatus('Returned')}
                      className="px-3 py-1.5 glass-btn text-on-warning-container text-label-sm font-label cursor-pointer"
                    >
                      Return
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingActionStatus('Refunded')}
                      className="px-3 py-1.5 glass-btn text-on-danger-container text-label-sm font-label cursor-pointer"
                    >
                      Refund
                    </button>
                  </>
                )}
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* Semantic Toast Notification Stack (Zero Pill Capsules) */}
      <div className="no-print fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 pointer-events-none max-w-sm">
        {toasts.map((toast) => {
          const toneClasses =
            toast.tone === 'success'
              ? 'bg-success-container text-on-success-container border-success/35'
              : toast.tone === 'warning'
              ? 'bg-warning-container text-on-warning-container border-warning/35'
              : 'bg-light-surface text-light-on-surface border-light-outline-variant';
          const iconColor =
            toast.tone === 'success'
              ? 'text-success'
              : toast.tone === 'warning'
              ? 'text-warning'
              : 'text-accent';

          return (
            <div
              key={toast.id}
              role="status"
              aria-live="polite"
              className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-[0_12px_30px_-8px_rgba(15,23,42,0.2)] backdrop-blur-md ${toneClasses}`}
            >
              <MaterialIcon
                name={
                  toast.tone === 'success'
                    ? 'check_circle'
                    : toast.tone === 'warning'
                    ? 'warning'
                    : 'info'
                }
                className={`text-[18px] mt-0.5 shrink-0 ${iconColor}`}
              />
              <div className="min-w-0 flex-1">
                <p className="font-label text-[11px] font-semibold uppercase tracking-wide opacity-80">
                  {toast.tone === 'success'
                    ? 'Success'
                    : toast.tone === 'warning'
                    ? 'Attention'
                    : 'Update'}
                </p>
                <p className="font-body text-body-sm font-medium leading-snug">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0 mt-0.5"
              >
                <MaterialIcon name="close" className="text-[15px]" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
};
