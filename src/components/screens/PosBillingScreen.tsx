import React, { useMemo, useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ConcreteBranchId, Order, OrderLineItem, Product } from '../../types/retail';
import { formatINR } from '../../utils/format';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { CompactSearch } from '../ui/CompactSearch';
import { FilterMenu } from '../ui/FilterMenu';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

interface CartEntry extends OrderLineItem {
  imageUrl?: string;
}

export const PosBillingScreen: React.FC = () => {
  const {
    branches,
    selectedBranch,
    products,
    customers,
    coupons,
    settings,
    createOrder,
    addCoupon,
    preselectedPosCustomerId,
    setPreselectedPosCustomerId,
    setIsAddCustomerOpen,
    setIsAddProductOpen,
    setReceiptOrderId,
    showToast,
  } = useRetail();

  const defaultBranchId =
    selectedBranch === 'all' ? branches[0]?.id ?? 'flagship' : selectedBranch;
  const [posBranch, setPosBranch] = useState<ConcreteBranchId>(defaultBranchId);
  const [categoryFilter, setCategoryFilter] = useState<'All' | Product['category']>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'top-selling'>('featured');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    preselectedPosCustomerId ?? ''
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [referralCodeUsed, setReferralCodeUsed] = useState('');
  const [autoBasketBonus, setAutoBasketBonus] = useState(true);
  const [showQuickOfferForm, setShowQuickOfferForm] = useState(false);
  const [quickOfferCode, setQuickOfferCode] = useState('VIP10');
  const [quickOfferPercent, setQuickOfferPercent] = useState('10');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'Cash'>('UPI');
  const [lastReceipt, setLastReceipt] = useState<Order | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);

  React.useEffect(() => {
    if (branches.length > 0 && !branches.some((b) => b.id === posBranch)) {
      setPosBranch(branches[0].id);
    }
  }, [branches, posBranch]);

  React.useEffect(() => {
    setPointsToRedeem(0);
  }, [selectedCustomerId]);

  React.useEffect(() => {
    if (preselectedPosCustomerId) {
      setSelectedCustomerId(preselectedPosCustomerId);
      setPreselectedPosCustomerId(null);
    }
  }, [preselectedPosCustomerId, setPreselectedPosCustomerId]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (p.status !== 'Active') return false;
      const matchesCat = categoryFilter === 'All' || p.category === categoryFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.skuPrefix.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'top-selling') return [...list].sort((a, b) => b.unitsSold - a.unitsSold);
    return list;
  }, [products, categoryFilter, query, sortBy]);

  const addToCart = (product: Product) => {
    setLastReceipt(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id);
      if (existing) {
        return prev.map((c) =>
          c.productId === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          sku: `${product.skuPrefix}-STD`,
          quantity: 1,
          unitPrice: product.price,
          imageUrl: product.imageUrl,
        },
      ];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const activeCoupon = useMemo(
    () =>
      appliedCouponCode
        ? coupons.find((c) => c.code === appliedCouponCode && c.active) ?? null
        : null,
    [appliedCouponCode, coupons]
  );

  // Spend-Tier AOV Booster logic
  const basketTier = useMemo(() => {
    if (subtotal >= 10000) {
      return {
        unlockedLabel: '10% VIP Basket Privilege + Free Alteration',
        percent: 10,
        code: 'VIPTIER10',
        nextTarget: null as number | null,
        nextLabel: null as string | null,
        progress: 100,
      };
    }
    if (subtotal >= 5000) {
      return {
        unlockedLabel: '5% Instant Spend Bonus + Free Alteration',
        percent: 5,
        code: 'TIER5',
        nextTarget: 10000,
        nextLabel: '10% VIP Privilege',
        progress: Math.min(100, Math.round((subtotal / 10000) * 100)),
      };
    }
    if (subtotal >= 3000) {
      return {
        unlockedLabel: 'Free Express Alteration & Gift Wrap',
        percent: 0,
        code: null as string | null,
        nextTarget: 5000,
        nextLabel: '5% Instant Bonus',
        progress: Math.min(100, Math.round((subtotal / 5000) * 100)),
      };
    }
    return {
      unlockedLabel: null as string | null,
      percent: 0,
      code: null as string | null,
      nextTarget: 3000,
      nextLabel: 'Free Alteration & Gift Wrap',
      progress: Math.min(100, Math.round((subtotal / 3000) * 100)),
    };
  }, [subtotal]);

  const couponDiscountAmount = useMemo(() => {
    if (!activeCoupon || subtotal < activeCoupon.minSpend) return 0;
    if (activeCoupon.discountType === 'percent') {
      return Math.round(subtotal * (activeCoupon.value / 100));
    }
    return Math.min(subtotal, activeCoupon.value);
  }, [activeCoupon, subtotal]);

  const tierDiscountAmount = useMemo(() => {
    if (!autoBasketBonus || basketTier.percent === 0) return 0;
    return Math.round(subtotal * (basketTier.percent / 100));
  }, [autoBasketBonus, basketTier.percent, subtotal]);

  const usingTierOverCoupon = tierDiscountAmount > couponDiscountAmount;
  const discountAmount = Math.max(couponDiscountAmount, tierDiscountAmount);
  const appliedDiscountLabel =
    discountAmount === 0
      ? null
      : usingTierOverCoupon
      ? `${basketTier.code} (${basketTier.percent}% tier)`
      : activeCoupon?.code ?? null;

  // Smart Counter Cross-Sell suggestions (complementary categories not yet in cart)
  const upsellRecommendations = useMemo(() => {
    if (products.length === 0) return [];
    const inCartIds = new Set(cart.map((c) => c.productId));
    const inCartCategories = new Set(
      cart
        .map((c) => products.find((p) => p.id === c.productId)?.category)
        .filter(Boolean)
    );
    const neededForNextTier = basketTier.nextTarget
      ? Math.max(0, basketTier.nextTarget - subtotal)
      : 0;

    return products
      .filter((p) => p.status === 'Active' && !inCartIds.has(p.id))
      .sort((a, b) => {
        const aComplement = inCartCategories.size > 0 && !inCartCategories.has(a.category) ? 1 : 0;
        const bComplement = inCartCategories.size > 0 && !inCartCategories.has(b.category) ? 1 : 0;
        if (aComplement !== bComplement) return bComplement - aComplement;
        if (neededForNextTier > 0) {
          const aClosesGap = a.price >= neededForNextTier ? 0 : 1;
          const bClosesGap = b.price >= neededForNextTier ? 0 : 1;
          if (aClosesGap !== bClosesGap) return aClosesGap - bClosesGap;
          return Math.abs(a.price - neededForNextTier) - Math.abs(b.price - neededForNextTier);
        }
        return b.unitsSold - a.unitsSold;
      })
      .slice(0, 3);
  }, [products, cart, basketTier.nextTarget, subtotal]);

  const selectedCustomer = useMemo(
    () => (selectedCustomerId ? customers.find((c) => c.id === selectedCustomerId) ?? null : null),
    [customers, selectedCustomerId]
  );

  const pointValueINR = settings.loyaltyPointValueINR ?? 5;
  const maxRedeemablePoints = useMemo(() => {
    if (!selectedCustomer || selectedCustomer.loyaltyPoints <= 0) return 0;
    const afterDiscount = Math.max(0, subtotal - discountAmount);
    const maxByBill = Math.floor(afterDiscount / Math.max(1, pointValueINR));
    return Math.min(selectedCustomer.loyaltyPoints, maxByBill);
  }, [selectedCustomer, subtotal, discountAmount, pointValueINR]);

  const effectivePointsToRedeem = Math.min(pointsToRedeem, maxRedeemablePoints);
  const loyaltyDiscountAmount = effectivePointsToRedeem * pointValueINR;

  const taxableAmount = Math.max(0, subtotal - discountAmount - loyaltyDiscountAmount);
  const taxAmount = Math.round(taxableAmount * (settings.taxRate / 100));
  const totalAmount = Math.round(taxableAmount + taxAmount);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = coupons.find((c) => c.code === code && c.active);
    if (!found) {
      showToast(`Coupon "${code}" is invalid or inactive.`, 'warning');
      return;
    }
    if (found.expiresAt) {
      const parsedExp = Date.parse(found.expiresAt);
      if (!Number.isNaN(parsedExp) && parsedExp < Date.now() - 86400000) {
        showToast(`Coupon ${found.code} expired on ${found.expiresAt}.`, 'warning');
        return;
      }
    }
    if (found.maxUses !== undefined && found.maxUses > 0 && found.usageCount >= found.maxUses) {
      showToast(`Coupon ${found.code} has reached its max usage limit (${found.maxUses}).`, 'warning');
      return;
    }
    if (found.branchId && found.branchId !== 'all' && found.branchId !== posBranch) {
      const bName = branches.find((b) => b.id === found.branchId)?.name ?? found.branchId;
      showToast(`Coupon ${found.code} is valid only at ${bName}.`, 'warning');
      return;
    }
    if (subtotal < found.minSpend) {
      showToast(
        `Minimum spend of ${formatINR(found.minSpend)} required for ${found.code}.`,
        'warning'
      );
      return;
    }
    setAppliedCouponCode(found.code);
    showToast(`Applied coupon ${found.code}.`, 'success');
  };

  const handleCreateQuickOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = quickOfferCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const pct = Math.min(50, Math.max(1, Number(quickOfferPercent) || 10));
    if (!code) return;
    const existing = coupons.find((c) => c.code === code && c.active);
    if (!existing) {
      await addCoupon({
        code,
        description: `Counter flash offer (${pct}% off)`,
        discountType: 'percent',
        value: pct,
        minSpend: 0,
        expiresAt: '2027-12-31',
      });
    }
    setCouponInput(code);
    setAppliedCouponCode(code);
    setShowQuickOfferForm(false);
    showToast(`Counter offer ${code} (${pct}% off) created & applied.`, 'success');
  };

  const handleCheckout = async () => {
    if (cart.length === 0 || checkingOut) return;
    setCheckingOut(true);
    try {
      const created = await createOrder({
        branchId: posBranch,
        customerId: selectedCustomerId || null,
        paymentMethod,
        items: cart.map(({ productId, productName, sku, quantity, unitPrice }) => ({
          productId,
          productName,
          sku,
          quantity,
          unitPrice,
        })),
        discountCode: usingTierOverCoupon ? basketTier.code ?? undefined : activeCoupon?.code,
        discountAmount,
        loyaltyPointsRedeemed: effectivePointsToRedeem,
        loyaltyDiscountAmount,
        referralCodeUsed: referralCodeUsed.trim().toUpperCase() || undefined,
        taxAmount,
        totalAmount,
      });
      setLastReceipt(created);
      setCart([]);
      setAppliedCouponCode(null);
      setCouponInput('');
      setPointsToRedeem(0);
      setReferralCodeUsed('');
      setSelectedCustomerId('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to complete checkout.';
      showToast(msg, 'warning');
    } finally {
      setCheckingOut(false);
    }
  };

  const activeFilterCount =
    (categoryFilter !== 'All' ? 1 : 0) +
    (branches[0]?.id && posBranch !== branches[0].id ? 1 : 0);
  const activeBranchName =
    branches.find((b) => b.id === posBranch)?.name ?? branches[0]?.name ?? 'Main Studio';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
      {/* Left: Catalog Picker (7 cols) */}
      <section className="lg:col-span-7 flex flex-col gap-gutter-md">
        <div className="curved-card bg-light-surface border border-light-outline-variant p-3.5 flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="min-w-0">
            <p className="font-label text-label-lg text-light-on-surface truncate">
              {activeBranchName}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant truncate">
              Category: {categoryFilter} · {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'item' : 'items'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="w-36">
              <AnimatedSelect
                ariaLabel="Sort catalog items"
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
                  { value: 'price-asc', label: 'Price: Low' },
                  { value: 'price-desc', label: 'Price: High' },
                ]}
              />
            </div>
            <CompactSearch
              value={query}
              onChange={setQuery}
              placeholder="Scan SKU or apparel..."
              ariaLabel="Search POS items"
            />
            <FilterMenu
              label="Filter catalog & register"
              activeCount={activeFilterCount}
              groups={[
                {
                  id: 'branch',
                  label: 'POS Register Branch',
                  value: posBranch,
                  options: branches.map((b) => ({ value: b.id, label: b.name })),
                },
                {
                  id: 'category',
                  label: 'Clothing Category',
                  value: categoryFilter,
                  options: [
                    { value: 'All', label: 'All' },
                    { value: 'Knitwear', label: 'Knitwear' },
                    { value: 'Denim', label: 'Denim' },
                    { value: 'Outerwear', label: 'Outerwear' },
                    { value: 'Shirts', label: 'Shirts' },
                    { value: 'Accessories', label: 'Accessories' },
                  ],
                },
              ]}
              onApply={(vals) => {
                if (vals.branch) setPosBranch(vals.branch as ConcreteBranchId);
                if (vals.category) setCategoryFilter(vals.category as 'All' | Product['category']);
              }}
            />
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-10 text-center flex flex-col items-center gap-3">
            <MaterialIcon name="apparel" className="text-[32px] text-light-on-surface-variant" />
            <div>
              <p className="font-label text-label-lg text-light-on-surface">
                {products.length === 0 ? 'No products in catalog yet' : 'No matching items'}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                {products.length === 0
                  ? 'Add your apparel products to start billing at the POS register.'
                  : 'Try clearing your search or changing the category filter.'}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md max-h-[34rem] overflow-y-auto card-scroll pr-1">
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => addToCart(product)}
                className="curved-card bg-light-surface border border-light-outline-variant rounded-2xl p-gutter-md flex items-center gap-gutter-md text-left hover:border-accent hover:bg-light-surface-container-low/50 cursor-pointer group"
              >
                <SmartImage
                  src={product.imageUrl}
                  alt={product.name}
                  fallbackIcon="apparel"
                  className="w-16 h-16 rounded-xl object-cover border border-light-outline-variant shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-label text-label-lg text-light-on-surface truncate">
                    {product.name}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    {product.skuPrefix} · {product.category}
                  </p>
                  <p className="mt-1 font-title text-title-md text-light-on-surface tabular-nums">
                    <AnimatedNumber value={product.price} prefix="₹" />
                  </p>
                </div>
                <span className="w-9 h-9 rounded-full glass-btn group-hover:bg-light-primary group-hover:text-light-on-primary inline-flex items-center justify-center text-light-on-surface shrink-0">
                  <MaterialIcon name="add" className="text-[18px]" />
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Smart Counter Cross-Sell Strip (Complete the Look — AOV Booster) */}
        {upsellRecommendations.length > 0 && (
          <div className="curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Counter upsell suggestions
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                  {basketTier.nextTarget && subtotal > 0
                    ? `Suggest an add-on to cross ${formatINR(basketTier.nextTarget)} (${basketTier.nextLabel})`
                    : 'Complementary items to increase basket value at checkout'}
                </p>
              </div>
              <MaterialIcon name="trending_up" className="text-[20px] text-accent shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {upsellRecommendations.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    addToCart(item);
                    showToast(`Upsold "${item.name}" (+${formatINR(item.price)}) to ticket.`, 'success');
                  }}
                  className="p-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant hover:border-accent text-left flex items-center justify-between gap-2 cursor-pointer transition-colors group"
                >
                  <div className="min-w-0">
                    <p className="font-label text-label-sm text-light-on-surface truncate">
                      {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {item.category} · {formatINR(item.price)}
                    </p>
                  </div>
                  <span className="w-7 h-7 rounded-full glass-btn group-hover:bg-light-primary group-hover:text-light-on-primary inline-flex items-center justify-center shrink-0">
                    <MaterialIcon name="add" className="text-[16px]" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Right: Current Ticket / Checkout (5 cols) */}
      <aside className="curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant flex flex-col overflow-hidden sticky top-20">
        <header className="px-5 py-3.5 border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-title text-title-md text-light-on-surface">Current sale ticket</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {branches.find((b) => b.id === posBranch)?.name} · Register #01
            </p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="px-3 py-1 glass-btn font-label text-label-sm text-on-danger-container cursor-pointer"
            >
              Clear
            </button>
          )}
        </header>

        {/* Customer Attachment */}
        <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <AnimatedSelect
                ariaLabel="Select customer"
                icon="person"
                value={selectedCustomerId}
                onChange={setSelectedCustomerId}
                buttonClassName="py-1.5 rounded-full bg-light-surface"
                options={[
                  {
                    value: '',
                    label: 'Walk-in Guest',
                    sublabel: 'No loyalty profile',
                  },
                  ...customers.map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: `${c.totalOrders > 0 ? 'Previous' : 'New'} · ${c.loyaltyPoints} pts`,
                  })),
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => setIsAddCustomerOpen(true)}
              title="New customer"
              className="w-8 h-8 glass-btn inline-flex items-center justify-center text-light-on-surface cursor-pointer shrink-0"
            >
              <MaterialIcon name="person_add" className="text-[16px]" />
            </button>
          </div>
          {selectedCustomer && selectedCustomer.totalOrders > 0 && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-md bg-accent-container/60 text-on-accent-container text-label-sm font-label">
              <span className="inline-flex items-center gap-1.5">
                <MaterialIcon name="history" className="text-[15px]" />
                Previous Customer · {selectedCustomer.tier}
              </span>
              <span className="font-mono text-mono-sm tabular-nums">
                {selectedCustomer.totalOrders} orders · {formatINR(selectedCustomer.lifetimeSpend)}
              </span>
            </div>
          )}
        </div>

        {/* Receipt Confirmation Banner */}
        {lastReceipt && cart.length === 0 && (
          <div className="m-gutter-md p-gutter-md rounded-md bg-success-container border border-success/20 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-lg text-on-success-container">
                Sale Completed · {lastReceipt.orderNumber}
              </span>
              <span className="font-mono text-mono-sm text-on-success-container tabular-nums">
                {formatINR(lastReceipt.totalAmount)}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-success-container">
              Paid via {lastReceipt.paymentMethod} for {lastReceipt.customerName}. Inventory updated.
            </p>
            <button
              type="button"
              onClick={() => setReceiptOrderId(lastReceipt.id)}
              className="self-start px-4 py-1.5 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="receipt_long" className="text-[16px]" />
              Preview, Print & WhatsApp Receipt
            </button>
          </div>
        )}

        {/* Cart Items */}
        {cart.length === 0 ? (
          <div className="p-gutter-xl text-center flex flex-col items-center gap-2">
            <MaterialIcon
              name="point_of_sale"
              className="text-[32px] text-light-on-surface-variant"
            />
            <p className="font-label text-label-lg text-light-on-surface">Ticket is empty</p>
            <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
              Select garments from the catalog on the left to build a POS transaction.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-light-outline-variant max-h-72 overflow-y-auto card-scroll px-gutter-lg">
            {cart.map((item) => (
              <li
                key={item.productId}
                className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-label text-label-lg text-light-on-surface truncate">
                    {item.productName}
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    {formatINR(item.unitPrice)} each
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, -1)}
                    aria-label="Decrease quantity"
                    className="w-7 h-7 glass-btn inline-flex items-center justify-center cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-mono text-mono-sm tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, 1)}
                    aria-label="Increase quantity"
                    className="w-7 h-7 glass-btn inline-flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <span className="w-24 text-right font-label text-label-lg text-light-on-surface tabular-nums shrink-0">
                  {formatINR(item.unitPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {/* Spend-Tier AOV Booster Progress Bar */}
        <div className="px-gutter-lg py-3 border-t border-light-outline-variant bg-light-surface flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface">
              {basketTier.nextTarget
                ? `Add ${formatINR(Math.max(0, basketTier.nextTarget - subtotal))} for ${basketTier.nextLabel}`
                : `Unlocked: ${basketTier.unlockedLabel}`}
            </span>
            <button
              type="button"
              onClick={() => setAutoBasketBonus((prev) => !prev)}
              className={`text-[11px] font-label cursor-pointer whitespace-nowrap shrink-0 ${
                autoBasketBonus ? 'text-accent font-semibold' : 'text-light-on-surface-variant'
              }`}
            >
              {autoBasketBonus ? 'Auto-bonus ON' : 'Auto-bonus OFF'}
            </button>
          </div>
          <div className="h-1.5 w-full rounded-full bg-light-surface-container overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-all duration-300"
              style={{ width: `${basketTier.progress}%` }}
            />
          </div>
          {basketTier.unlockedLabel && basketTier.nextTarget && (
            <p className="font-body text-[12px] text-on-success-container">
              Active perk: {basketTier.unlockedLabel}
            </p>
          )}
        </div>

        {/* Coupon + Totals + Checkout */}
        <div className="p-gutter-lg border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-2">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Promo code (e.g. VIP10)"
                className="flex-1 min-w-0 px-3.5 py-1.5 rounded-full bg-light-surface border border-light-outline-variant text-body-sm font-mono uppercase focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={cart.length === 0}
                className="px-3.5 py-1.5 glass-btn text-label-sm font-label text-light-on-surface disabled:opacity-50 cursor-pointer shrink-0"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setShowQuickOfferForm((prev) => !prev)}
                className="px-3 py-1.5 glass-btn text-label-sm font-label text-on-accent-container cursor-pointer shrink-0 whitespace-nowrap"
              >
                {showQuickOfferForm ? 'Close' : '+ Offer'}
              </button>
            </form>

            {showQuickOfferForm && (
              <form
                onSubmit={handleCreateQuickOffer}
                className="p-2.5 rounded-xl bg-light-surface border border-light-outline-variant flex items-center gap-2"
              >
                <input
                  type="text"
                  value={quickOfferCode}
                  onChange={(e) => setQuickOfferCode(e.target.value)}
                  placeholder="Code"
                  className="w-24 px-2.5 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono uppercase focus:border-accent focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={quickOfferPercent}
                  onChange={(e) => setQuickOfferPercent(e.target.value)}
                  className="w-16 px-2 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono tabular-nums focus:border-accent focus:outline-none"
                />
                <span className="font-label text-label-sm text-light-on-surface-variant">% off</span>
                <button
                  type="submit"
                  className="ml-auto px-3 py-1 glass-btn-primary text-label-sm font-label cursor-pointer whitespace-nowrap"
                >
                  Save & Apply
                </button>
              </form>
            )}
            {/* Loyalty Redemption & Referral Code */}
            {selectedCustomer && selectedCustomer.loyaltyPoints > 0 && cart.length > 0 && (
              <div className="p-2.5 rounded-xl bg-light-surface border border-light-outline-variant flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-light-on-surface">
                    Redeem Loyalty ({selectedCustomer.loyaltyPoints} pts · ₹{pointValueINR}/pt)
                  </p>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Max {maxRedeemablePoints} pts on this ticket
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={maxRedeemablePoints}
                    value={effectivePointsToRedeem}
                    onChange={(e) =>
                      setPointsToRedeem(
                        Math.max(0, Math.min(maxRedeemablePoints, Number(e.target.value) || 0))
                      )
                    }
                    className="w-16 px-2 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPointsToRedeem(effectivePointsToRedeem > 0 ? 0 : maxRedeemablePoints)
                    }
                    className="px-2.5 py-1 glass-btn text-[11px] font-label cursor-pointer"
                  >
                    {effectivePointsToRedeem > 0 ? 'Clear' : 'Max'}
                  </button>
                </div>
              </div>
            )}

            <input
              type="text"
              value={referralCodeUsed}
              onChange={(e) => setReferralCodeUsed(e.target.value.toUpperCase())}
              placeholder="Referral code (Optional, rewards referrer)"
              className="px-3.5 py-1.5 rounded-full bg-light-surface border border-light-outline-variant text-body-sm font-mono uppercase text-light-on-surface focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5 text-body-sm">
            <div className="flex justify-between text-light-on-surface-variant">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatINR(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-on-success-container">
                <span>Discount ({appliedDiscountLabel})</span>
                <span className="tabular-nums">-{formatINR(discountAmount)}</span>
              </div>
            )}
            {loyaltyDiscountAmount > 0 && (
              <div className="flex justify-between text-on-success-container">
                <span>Loyalty Redeemed ({effectivePointsToRedeem} pts)</span>
                <span className="tabular-nums">-{formatINR(loyaltyDiscountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-light-on-surface-variant">
              <span>GST ({settings.taxRate}%)</span>
              <span className="tabular-nums">{formatINR(taxAmount)}</span>
            </div>
            <div className="flex justify-between font-headline text-headline-md text-light-on-surface pt-2 border-t border-light-outline-variant">
              <span>Total due</span>
              <span className="tabular-nums">{formatINR(totalAmount)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['UPI', 'Card', 'Cash'] as const).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`py-2 text-label-sm font-label cursor-pointer ${
                  paymentMethod === method
                    ? 'glass-btn-primary'
                    : 'glass-btn text-light-on-surface'
                }`}
              >
                {method}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={cart.length === 0 || checkingOut}
            onClick={handleCheckout}
            className="w-full py-2.5 glass-btn-primary font-label text-label-lg disabled:opacity-40 cursor-pointer"
          >
            {checkingOut ? 'Processing sale...' : `Complete sale · ${formatINR(totalAmount)}`}
          </button>
        </div>
      </aside>
    </div>
  );
};
