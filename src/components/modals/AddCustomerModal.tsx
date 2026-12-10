import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import {
  ConcreteBranchId,
  Customer,
  CustomerTier,
  OrderLineItem,
  Product,
} from '../../types/retail';
import { formatINR } from '../../utils/format';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { MaterialIcon } from '../ui/MaterialIcon';

const CLOTHING_TYPE_OPTIONS: { id: Product['category']; label: string }[] = [
  { id: 'Knitwear', label: 'Knitwear & Sweaters' },
  { id: 'Denim', label: 'Denim & Trousers' },
  { id: 'Outerwear', label: 'Outerwear & Coats' },
  { id: 'Shirts', label: 'Linen & Casual Shirts' },
  { id: 'Accessories', label: 'Accessories & Scarves' },
];

const NO_PURCHASE_REASONS = [
  'Preferred size was not available',
  'Desired color or shade was out of stock',
  'Fit or style did not match preference',
  'Price / budget mismatch',
  'Just browsing / will decide later',
];

const SEGMENT_TAGS = ['Festive Buyer', 'Occasion & Bridal', 'Office Essentials', 'Repeat VIP', 'Alteration Priority'];

function getLast10Digits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export const AddCustomerModal: React.FC = () => {
  const {
    isAddCustomerOpen,
    setIsAddCustomerOpen,
    customers,
    branches,
    products,
    settings,
    selectedBranch,
    addCustomer,
    recordCustomerVisit,
    createOrder,
    setReceiptOrderId,
    showToast,
  } = useRetail();

  const modalCardRef = useRef<HTMLDivElement>(null);
  const stepBodyRef = useRef<HTMLFormElement>(null);

  const defaultBranchId =
    selectedBranch === 'all' ? branches[0]?.id ?? 'flagship' : selectedBranch;

  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Customer Details
  const [name, setName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [email, setEmail] = useState('');
  const [tier, setTier] = useState<CustomerTier>('New');
  const [branchId, setBranchId] = useState<ConcreteBranchId>(defaultBranchId);
  const [segments, setSegments] = useState<string[]>([]);
  const [referredByCode, setReferredByCode] = useState('');
  const [selectedExistingId, setSelectedExistingId] = useState<string | null>(null);
  const [step1Error, setStep1Error] = useState('');

  // Step 2: MCQ Visit Questions
  const [purchased, setPurchased] = useState<boolean | null>(null);
  const [selectedClothingTypes, setSelectedClothingTypes] = useState<Product['category'][]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'Cash'>('UPI');
  const [noPurchaseReasons, setNoPurchaseReasons] = useState<string[]>([]);
  const [customMcqAnswers, setCustomMcqAnswers] = useState<Record<string, string[]>>({});
  const [notes, setNotes] = useState('');
  const [step2Error, setStep2Error] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const mcqQuestions = settings.mcqConfig ?? [];

  React.useEffect(() => {
    if (branches.length > 0 && !branches.some((b) => b.id === branchId)) {
      setBranchId(branches[0].id);
    }
  }, [branches, branchId]);

  // Auto-detect Previous Customer by exact 10-digit phone or explicit selection
  const matchedPreviousCustomer: Customer | null = useMemo(() => {
    if (selectedExistingId) {
      return customers.find((c) => c.id === selectedExistingId) ?? null;
    }
    if (phoneDigits.length === 10) {
      return customers.find((c) => getLast10Digits(c.phone) === phoneDigits) ?? null;
    }
    return null;
  }, [customers, phoneDigits, selectedExistingId]);

  // Suggestions while typing name or partial phone digits
  const quickMatches = useMemo(() => {
    if (matchedPreviousCustomer) return [];
    const nameQ = name.trim().toLowerCase();
    const phoneQ = phoneDigits.trim();
    if (nameQ.length < 2 && phoneQ.length < 3) return [];
    return customers
      .filter((c) => {
        const matchName = nameQ.length >= 2 && c.name.toLowerCase().includes(nameQ);
        const matchPhone = phoneQ.length >= 3 && getLast10Digits(c.phone).includes(phoneQ);
        return matchName || matchPhone;
      })
      .slice(0, 3);
  }, [customers, name, phoneDigits, matchedPreviousCustomer]);

  // GSAP modal entrance animation
  useLayoutEffect(() => {
    if (!isAddCustomerOpen || !modalCardRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        modalCardRef.current,
        { opacity: 0, y: 20, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.34,
          ease: 'back.out(1.4)',
          clearProps: 'transform,opacity',
        }
      );
    }, modalCardRef);
    return () => ctx.revert();
  }, [isAddCustomerOpen]);

  // GSAP step transition animation
  useLayoutEffect(() => {
    if (!isAddCustomerOpen || !stepBodyRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        stepBodyRef.current,
        { opacity: 0, x: step === 2 ? 18 : -18 },
        { opacity: 1, x: 0, duration: 0.28, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }, stepBodyRef);
    return () => ctx.revert();
  }, [step, isAddCustomerOpen]);

  const applyPreviousCustomer = (cust: Customer) => {
    setSelectedExistingId(cust.id);
    setName(cust.name);
    setPhoneDigits(getLast10Digits(cust.phone));
    setEmail(cust.email ?? '');
    setTier(cust.tier);
    setBranchId(cust.preferredBranch);
    setSegments(cust.segments ?? []);
    setReferredByCode(cust.referredByCode ?? '');
    setCustomMcqAnswers(cust.customMcqAnswers ?? {});
    setStep1Error('');
  };

  const resetForm = () => {
    setStep(1);
    setName('');
    setPhoneDigits('');
    setEmail('');
    setTier('New');
    setBranchId(defaultBranchId);
    setSegments([]);
    setReferredByCode('');
    setSelectedExistingId(null);
    setStep1Error('');
    setPurchased(null);
    setSelectedClothingTypes([]);
    setQuantities({});
    setPaymentMethod('UPI');
    setNoPurchaseReasons([]);
    setCustomMcqAnswers({});
    setNotes('');
    setStep2Error('');
    setIsSubmitting(false);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    setIsAddCustomerOpen(false);
  };

  const handlePhoneChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 10);
    setPhoneDigits(digitsOnly);
    if (selectedExistingId) {
      const prevCust = customers.find((c) => c.id === selectedExistingId);
      if (prevCust && getLast10Digits(prevCust.phone) !== digitsOnly) {
        setSelectedExistingId(null);
      }
    }
    const exactMatch =
      digitsOnly.length === 10
        ? customers.find((c) => getLast10Digits(c.phone) === digitsOnly)
        : undefined;
    if (exactMatch) {
      setSelectedExistingId(exactMatch.id);
      if (!name.trim()) setName(exactMatch.name);
      if (!email.trim() && exactMatch.email) setEmail(exactMatch.email);
      setTier(exactMatch.tier);
      setBranchId(exactMatch.preferredBranch);
      setSegments(exactMatch.segments ?? []);
      setCustomMcqAnswers(exactMatch.customMcqAnswers ?? {});
    }
    if (step1Error) setStep1Error('');
  };

  const toggleSegment = (tag: string) => {
    setSegments((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const toggleCustomMcqOption = (questionId: string, option: string, allowMultiple: boolean) => {
    setCustomMcqAnswers((prev) => {
      const existing = prev[questionId] ?? [];
      if (allowMultiple) {
        const next = existing.includes(option)
          ? existing.filter((o) => o !== option)
          : [...existing, option];
        return { ...prev, [questionId]: next };
      }
      return { ...prev, [questionId]: existing.includes(option) ? [] : [option] };
    });
    setStep2Error('');
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setStep1Error('Please enter the customer full name.');
      return;
    }
    if (!/^\d{10}$/.test(phoneDigits)) {
      setStep1Error('Phone number must be exactly 10 digits after +91.');
      return;
    }
    setStep1Error('');
    setStep(2);
  };

  const toggleClothingType = (cat: Product['category']) => {
    setSelectedClothingTypes((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
    setStep2Error('');
  };

  const toggleNoPurchaseReason = (reason: string) => {
    setNoPurchaseReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
    setStep2Error('');
  };

  const updateProductQty = (productId: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, (prev[productId] ?? 0) + delta);
      return { ...prev, [productId]: next };
    });
    setStep2Error('');
  };

  const availableProducts = useMemo(() => {
    const active = products.filter((p) => p.status === 'Active');
    if (selectedClothingTypes.length === 0) return active;
    return active.filter((p) => selectedClothingTypes.includes(p.category));
  }, [products, selectedClothingTypes]);

  const selectedLineItems: OrderLineItem[] = useMemo(() => {
    return products
      .filter((p) => (quantities[p.id] ?? 0) > 0)
      .map((p) => ({
        productId: p.id,
        productName: p.name,
        sku: `${p.skuPrefix}-STD`,
        quantity: quantities[p.id],
        unitPrice: p.price,
      }));
  }, [products, quantities]);

  const subtotal = useMemo(
    () => selectedLineItems.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
    [selectedLineItems]
  );
  const taxAmount = Math.round(subtotal * (settings.taxRate / 100));
  const totalAmount = subtotal + taxAmount;

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (purchased === null) {
      setStep2Error('Please choose whether the customer made a purchase today.');
      return;
    }

    if (purchased) {
      if (selectedClothingTypes.length === 0) {
        setStep2Error('Select at least one clothing category purchased.');
        return;
      }
      if (selectedLineItems.length === 0) {
        setStep2Error('Add at least one purchased item using the + button.');
        return;
      }
    } else {
      if (noPurchaseReasons.length === 0) {
        setStep2Error('Please select at least one reason why they did not purchase.');
        return;
      }
    }

    for (const q of mcqQuestions) {
      if (q.required && (customMcqAnswers[q.id]?.length ?? 0) === 0) {
        setStep2Error(`Please answer required preference question: "${q.question}"`);
        return;
      }
    }

    const visitFeedback = {
      purchased,
      clothingTypes: purchased ? selectedClothingTypes : undefined,
      noPurchaseReasons: !purchased ? noPurchaseReasons : undefined,
      notes: notes.trim() || undefined,
      recordedAt: new Date().toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };

    const formattedPhone = `+91 ${phoneDigits}`;
    const cleanedRefCode = referredByCode.trim().toUpperCase() || undefined;

    setIsSubmitting(true);
    setStep2Error('');
    try {
      const targetCustomer = matchedPreviousCustomer
        ? (await recordCustomerVisit(matchedPreviousCustomer.id, {
            name: name.trim(),
            email: email.trim() || undefined,
            tier,
            preferredBranch: branchId,
            segments,
            customMcqAnswers,
            visitFeedback,
          })) ?? matchedPreviousCustomer
        : await addCustomer({
            name: name.trim(),
            email: email.trim() || undefined,
            phone: formattedPhone,
            tier,
            preferredBranch: branchId,
            segments,
            referredByCode: cleanedRefCode,
            customMcqAnswers,
            visitFeedback,
          });

      if (purchased) {
        const createdOrder = await createOrder({
          branchId,
          customerId: targetCustomer.id,
          customerSnapshot: targetCustomer,
          paymentMethod,
          items: selectedLineItems,
          discountAmount: 0,
          referralCodeUsed: cleanedRefCode,
          taxAmount,
          totalAmount,
        });
        handleClose();
        setReceiptOrderId(createdOrder.id);
      } else {
        showToast(
          `Saved ${targetCustomer.name} with visit feedback (${noPurchaseReasons[0]}).`,
          'info'
        );
        handleClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to save customer record.';
      setStep2Error(msg);
      setIsSubmitting(false);
    }
  };

  if (!isAddCustomerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        ref={modalCardRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] bg-light-surface border border-light-outline-variant rounded-lg shadow-[0_20px_50px_rgba(15,23,42,0.28)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <p className="font-label text-label-sm text-accent">
                Step {step} of 2 · {step === 1 ? 'Customer Details' : 'Purchase & Visit MCQ'}
              </p>
              {matchedPreviousCustomer && (
                <span className="inline-flex items-center gap-1 text-accent font-label text-label-sm font-semibold">
                  ·
                  <MaterialIcon name="history" className="text-[14px]" />
                  Previous Customer
                </span>
              )}
            </div>
            <h2 className="font-headline text-headline-md text-light-on-surface mt-0.5">
              {step === 1
                ? matchedPreviousCustomer
                  ? `Returning visit · ${matchedPreviousCustomer.name}`
                  : 'Add customer details'
                : `Visit outcome for ${name}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="w-9 h-9 glass-btn inline-flex items-center justify-center text-light-on-surface-variant cursor-pointer"
          >
            <MaterialIcon name="close" className="text-[18px]" />
          </button>
        </header>

        {/* Step 1: Details */}
        {step === 1 ? (
          <form
            ref={stepBodyRef}
            onSubmit={handleNextStep}
            className="p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto"
          >
            {step1Error && (
              <div className="px-4 py-2.5 rounded-md bg-danger-container text-on-danger-container text-body-sm font-label">
                {step1Error}
              </div>
            )}

            {/* Previous Customer Detection Banner */}
            {matchedPreviousCustomer && (
              <div className="p-4 rounded-md bg-accent-container/70 border border-accent/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-accent text-white inline-flex items-center justify-center shrink-0">
                    <MaterialIcon name="verified_user" className="text-[18px]" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-label text-label-lg text-light-on-surface">
                        Previous Customer Detected
                      </span>
                      <span aria-hidden="true" className="text-light-on-surface-variant">·</span>
                      <span className="font-label text-label-sm font-semibold text-on-accent-container">
                        {matchedPreviousCustomer.tier}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 tabular-nums">
                      {matchedPreviousCustomer.totalOrders} past{' '}
                      {matchedPreviousCustomer.totalOrders === 1 ? 'order' : 'orders'} ·{' '}
                      {formatINR(matchedPreviousCustomer.lifetimeSpend)} lifetime spend · Last
                      visit {matchedPreviousCustomer.lastVisit}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedExistingId(null);
                    setPhoneDigits('');
                    setName('');
                    setEmail('');
                    setTier('New');
                  }}
                  className="px-3 py-1 glass-btn text-label-sm font-label text-light-on-surface self-start sm:self-center cursor-pointer shrink-0"
                >
                  Clear match
                </button>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-light-on-surface">
                  Mobile number (India) <span className="text-danger">*</span>
                </span>
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    phoneDigits.length === 10
                      ? 'text-on-success-container'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  {phoneDigits.length}/10 digits
                </span>
              </div>
              <div className="flex items-stretch rounded-sm border border-light-outline-variant bg-light-surface-container-low focus-within:border-accent overflow-hidden">
                <span className="px-3.5 py-2.5 bg-light-surface-container border-r border-light-outline-variant font-mono text-body-md font-semibold text-light-on-surface select-none flex items-center">
                  +91
                </span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="\d{10}"
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="9820144112"
                  className="flex-1 px-3.5 py-2.5 bg-transparent font-mono text-body-md text-light-on-surface tabular-nums focus:outline-none"
                />
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Enter exactly 10 digits. Previous customers are automatically recognized.
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">
                Full name <span className="text-danger">*</span>
              </span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (step1Error) setStep1Error('');
                }}
                placeholder="e.g. Aarav Mehta"
                className="px-3.5 py-2.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-accent focus:outline-none"
              />
            </label>

            {/* Quick lookup suggestions for returning / previous customers */}
            {quickMatches.length > 0 && (
              <div className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Matching previous customers (tap to load profile):
                </span>
                <div className="flex flex-wrap gap-2">
                  {quickMatches.map((cust) => (
                    <button
                      key={cust.id}
                      type="button"
                      onClick={() => applyPreviousCustomer(cust)}
                      className="px-3.5 py-1.5 glass-btn text-left inline-flex items-center gap-2 cursor-pointer"
                    >
                      <MaterialIcon name="history" className="text-[16px] text-accent" />
                      <span className="font-label text-label-sm text-light-on-surface">
                        {cust.name}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        +91 {getLast10Digits(cust.phone)}
                      </span>
                      <span className="font-label text-label-sm text-on-accent-container">
                        Previous Customer
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">
                Email{' '}
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  (Optional)
                </span>
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.in"
                className="px-3.5 py-2.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-accent focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Loyalty tier</span>
                <AnimatedSelect<CustomerTier>
                  ariaLabel="Loyalty tier"
                  value={tier}
                  onChange={setTier}
                  buttonClassName="py-2.5"
                  options={[
                    { value: 'New', label: 'New' },
                    { value: 'Repeat', label: 'Repeat' },
                    { value: 'VIP Member', label: 'VIP Member' },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">Studio branch</span>
                <AnimatedSelect<ConcreteBranchId>
                  ariaLabel="Studio branch"
                  value={branchId}
                  onChange={setBranchId}
                  buttonClassName="py-2.5"
                  options={branches.map((b) => ({ value: b.id, label: b.name }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Referral code{' '}
                  <span className="font-body text-body-sm text-light-on-surface-variant">(Optional)</span>
                </span>
                <input
                  type="text"
                  value={referredByCode}
                  onChange={(e) => setReferredByCode(e.target.value.toUpperCase())}
                  placeholder="e.g. AARA412"
                  className="px-3.5 py-2.5 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono uppercase text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Customer segments
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SEGMENT_TAGS.map((tag) => {
                    const active = segments.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleSegment(tag)}
                        className={`px-2.5 py-1 text-[11px] font-label cursor-pointer ${
                          active ? 'glass-btn-primary' : 'glass-btn text-light-on-surface'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2 glass-btn text-label-lg font-label text-light-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2 glass-btn-primary text-label-lg font-label inline-flex items-center gap-1.5 cursor-pointer"
              >
                Next: Purchase MCQ
                <MaterialIcon name="arrow_forward" className="text-[18px]" />
              </button>
            </div>
          </form>
        ) : (
          /* Step 2: Purchase & Walk-out MCQ */
          <form
            ref={stepBodyRef}
            onSubmit={handleFinalSubmit}
            className="p-gutter-lg flex flex-col gap-gutter-lg overflow-y-auto"
          >
            {step2Error && (
              <div className="px-4 py-2.5 rounded-md bg-danger-container text-on-danger-container text-body-sm font-label">
                {step2Error}
              </div>
            )}

            {/* MCQ 1: Did customer purchase? */}
            <div className="flex flex-col gap-2">
              <p className="font-title text-title-md text-light-on-surface">
                1. Did {name} purchase anything today?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPurchased(true);
                    setStep2Error('');
                  }}
                  className={`p-3.5 rounded-md border text-left transition-all duration-200 cursor-pointer flex items-center gap-3 ${
                    purchased === true
                      ? 'border-accent bg-accent-container/60 text-light-on-surface ring-1 ring-accent'
                      : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-accent/50'
                  }`}
                >
                  <MaterialIcon
                    name={purchased === true ? 'radio_button_checked' : 'radio_button_unchecked'}
                    className={`text-[20px] ${
                      purchased === true ? 'text-accent' : 'text-light-on-surface-variant'
                    }`}
                  />
                  <div>
                    <p className="font-label text-label-lg">Yes, purchased items</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Select clothes & generate receipt
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPurchased(false);
                    setStep2Error('');
                  }}
                  className={`p-3.5 rounded-md border text-left transition-all duration-200 cursor-pointer flex items-center gap-3 ${
                    purchased === false
                      ? 'border-warning bg-warning-container/60 text-light-on-surface ring-1 ring-warning'
                      : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-warning/50'
                  }`}
                >
                  <MaterialIcon
                    name={purchased === false ? 'radio_button_checked' : 'radio_button_unchecked'}
                    className={`text-[20px] ${
                      purchased === false ? 'text-warning' : 'text-light-on-surface-variant'
                    }`}
                  />
                  <div>
                    <p className="font-label text-label-lg">No, did not purchase</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Record reason (size, color, fit)
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Branch A: YES — What type of clothes + Items */}
            {purchased === true && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-2">
                  <p className="font-title text-title-md text-light-on-surface">
                    2. What type of clothes did they purchase?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CLOTHING_TYPE_OPTIONS.map((opt) => {
                      const active = selectedClothingTypes.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleClothingType(opt.id)}
                          className={`px-4 py-1.5 text-label-sm font-label cursor-pointer inline-flex items-center gap-1.5 ${
                            active ? 'glass-btn-primary' : 'glass-btn text-light-on-surface'
                          }`}
                        >
                          <MaterialIcon
                            name={active ? 'check_box' : 'check_box_outline_blank'}
                            className="text-[16px]"
                          />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <p className="font-title text-title-md text-light-on-surface">
                      3. Select purchased items
                    </p>
                    {selectedLineItems.length > 0 && (
                      <span className="font-mono text-mono-sm text-on-accent-container tabular-nums">
                        Total incl. {settings.taxRate}% GST: {formatINR(totalAmount)}
                      </span>
                    )}
                  </div>

                  <ul className="divide-y divide-light-outline-variant border border-light-outline-variant rounded-md max-h-52 overflow-y-auto">
                    {availableProducts.map((prod) => {
                      const qty = quantities[prod.id] ?? 0;
                      return (
                        <li
                          key={prod.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-light-surface-container-low/50"
                        >
                          <div className="min-w-0">
                            <p className="font-label text-label-lg text-light-on-surface truncate">
                              {prod.name}
                            </p>
                            <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                              {prod.category} · {formatINR(prod.price)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => updateProductQty(prod.id, -1)}
                              aria-label={`Remove ${prod.name}`}
                              className="w-7 h-7 glass-btn inline-flex items-center justify-center cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-6 text-center font-mono text-mono-sm tabular-nums text-light-on-surface">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateProductQty(prod.id, 1)}
                              aria-label={`Add ${prod.name}`}
                              className="w-7 h-7 glass-btn-primary inline-flex items-center justify-center cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="flex flex-col gap-2">
                  <p className="font-label text-label-sm text-light-on-surface">Payment Method</p>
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
                </div>
              </div>
            )}

            {/* Branch B: NO — Why did they not purchase? */}
            {purchased === false && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-2">
                  <p className="font-title text-title-md text-light-on-surface">
                    2. Why did {name} not purchase today?
                  </p>
                  <div className="flex flex-col gap-2">
                    {NO_PURCHASE_REASONS.map((reason) => {
                      const active = noPurchaseReasons.includes(reason);
                      return (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => toggleNoPurchaseReason(reason)}
                          className={`px-4 py-2.5 rounded-md border text-left flex items-center gap-3 transition-all cursor-pointer ${
                            active
                              ? 'border-accent bg-accent-container/60 text-light-on-surface'
                              : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-accent/50'
                          }`}
                        >
                          <MaterialIcon
                            name={active ? 'check_box' : 'check_box_outline_blank'}
                            className={`text-[18px] ${
                              active ? 'text-accent' : 'text-light-on-surface-variant'
                            }`}
                          />
                          <span className="font-body text-body-md">{reason}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-light-on-surface">
                    Additional notes (Optional)
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Requested Merino Crewneck in Olive XL"
                    className="px-3.5 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
            )}

            {/* Configurable Store MCQ Preferences */}
            {purchased !== null && mcqQuestions.length > 0 && (
              <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-4">
                <p className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Store Preference MCQs
                </p>
                {mcqQuestions.map((q, qIdx) => {
                  const chosen = customMcqAnswers[q.id] ?? [];
                  return (
                    <div key={q.id} className="flex flex-col gap-2">
                      <p className="font-title text-title-md text-light-on-surface">
                        {qIdx + 3}. {q.question}
                        {q.required && <span className="text-danger ml-1">*</span>}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt) => {
                          const isSelected = chosen.includes(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => toggleCustomMcqOption(q.id, opt, q.allowMultiple)}
                              className={`px-3.5 py-1.5 text-label-sm font-label cursor-pointer inline-flex items-center gap-1.5 ${
                                isSelected ? 'glass-btn-primary' : 'glass-btn text-light-on-surface'
                              }`}
                            >
                              <MaterialIcon
                                name={
                                  q.allowMultiple
                                    ? isSelected
                                      ? 'check_box'
                                      : 'check_box_outline_blank'
                                    : isSelected
                                    ? 'radio_button_checked'
                                    : 'radio_button_unchecked'
                                }
                                className="text-[15px]"
                              />
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={isSubmitting}
                className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <MaterialIcon name="arrow_back" className="text-[18px]" />
                Back
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 glass-btn-primary text-label-lg font-label inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <MaterialIcon name="check" className="text-[18px]" />
                  {isSubmitting
                    ? 'Saving...'
                    : purchased
                    ? 'Add & Preview Receipt'
                    : 'Save Customer'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
