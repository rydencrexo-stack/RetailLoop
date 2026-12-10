import React, { useEffect, useMemo, useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { ConcreteBranchId, DailyClosing } from '../../types/retail';
import { formatINR } from '../../utils/format';
import { downloadDailyClosingPdf } from '../../utils/pdfReports';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { CompactSearch } from '../ui/CompactSearch';
import { FilterMenu } from '../ui/FilterMenu';
import { MaterialIcon } from '../ui/MaterialIcon';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveOrderDateKey(createdAt: string, dateKey?: string): string {
  if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  if (!createdAt) return getTodayIso();
  const normalized = createdAt.split('·')[0].trim();
  if (!normalized || /just now|today/i.test(normalized)) return getTodayIso();
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return getTodayIso();
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* ---------------- DAILY CLOSING & PDF REPORTS SCREEN ---------------- */
export const DailyClosingScreen: React.FC = () => {
  const {
    branches,
    orders,
    dailyClosings,
    selectedBranch,
    settings,
    createDailyClosing,
    showToast,
  } = useRetail();

  const defaultBranchId: ConcreteBranchId =
    selectedBranch === 'all' ? branches[0]?.id ?? 'flagship' : selectedBranch;

  const [closingBranchId, setClosingBranchId] = useState<ConcreteBranchId>(defaultBranchId);
  const [dateKey, setDateKey] = useState<string>(getTodayIso);
  const [openingCash, setOpeningCash] = useState<string>('5000');
  const [countedCash, setCountedCash] = useState<string>('');
  const [countedTouched, setCountedTouched] = useState(false);
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyBranchFilter, setHistoryBranchFilter] = useState<'all' | ConcreteBranchId>('all');

  useEffect(() => {
    if (selectedBranch !== 'all') {
      setClosingBranchId(selectedBranch);
    } else if (!branches.some((b) => b.id === closingBranchId) && branches[0]) {
      setClosingBranchId(branches[0].id);
    }
  }, [selectedBranch, branches, closingBranchId]);

  const registerStats = useMemo(() => {
    const dayOrders = orders.filter((o) => {
      if (o.branchId !== closingBranchId) return false;
      return resolveOrderDateKey(o.createdAt, o.dateKey) === dateKey;
    });

    let orderCount = 0;
    let grossSales = 0;
    let discountsTotal = 0;
    let refundsTotal = 0;
    let gstTotal = 0;
    let netSales = 0;
    let upiSales = 0;
    let cardSales = 0;
    let cashSales = 0;

    for (const o of dayOrders) {
      if (o.status === 'Cancelled') {
        refundsTotal += o.refundedAmount ?? 0;
        continue;
      }

      if (o.status === 'Refunded' || o.status === 'Returned') {
        const refAmt = o.refundedAmount ?? o.totalAmount;
        refundsTotal += refAmt;
        const retained = Math.max(0, o.totalAmount - refAmt);
        netSales += retained;
        if (retained > 0) {
          orderCount += 1;
          grossSales += retained + o.discountAmount + (o.loyaltyDiscountAmount ?? 0);
          discountsTotal += o.discountAmount + (o.loyaltyDiscountAmount ?? 0);
          gstTotal += o.taxAmount;
          if (o.paymentMethod === 'UPI') upiSales += retained;
          else if (o.paymentMethod === 'Card') cardSales += retained;
          else cashSales += retained;
        }
        continue;
      }

      orderCount += 1;
      const lineDisc = o.discountAmount + (o.loyaltyDiscountAmount ?? 0);
      discountsTotal += lineDisc;
      gstTotal += o.taxAmount;
      grossSales += o.totalAmount + lineDisc;
      netSales += o.totalAmount;

      if (o.paymentMethod === 'UPI') upiSales += o.totalAmount;
      else if (o.paymentMethod === 'Card') cardSales += o.totalAmount;
      else cashSales += o.totalAmount;
    }

    const openingVal = Math.max(0, Number(openingCash) || 0);
    const expectedCash = Math.round(openingVal + cashSales);

    return {
      orderCount,
      grossSales: Math.round(grossSales),
      discountsTotal: Math.round(discountsTotal),
      refundsTotal: Math.round(refundsTotal),
      gstTotal: Math.round(gstTotal),
      netSales: Math.round(netSales),
      upiSales: Math.round(upiSales),
      cardSales: Math.round(cardSales),
      cashSales: Math.round(cashSales),
      openingCash: Math.round(openingVal),
      expectedCash,
    };
  }, [orders, closingBranchId, dateKey, openingCash]);

  useEffect(() => {
    if (!countedTouched) {
      setCountedCash(String(registerStats.expectedCash));
    }
  }, [registerStats.expectedCash, countedTouched]);

  const numericCountedCash = Math.max(0, Number(countedCash) || 0);
  const cashVariance = numericCountedCash - registerStats.expectedCash;

  const selectedBranchObj = branches.find((b) => b.id === closingBranchId);
  const selectedBranchName = selectedBranchObj?.name ?? closingBranchId;

  const filteredClosings = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return dailyClosings.filter((c) => {
      const scopeMatch = selectedBranch === 'all' || c.branchId === selectedBranch;
      const filterMatch = historyBranchFilter === 'all' || c.branchId === historyBranchFilter;
      const branchLabel = branches.find((b) => b.id === c.branchId)?.name ?? c.branchId;
      const searchMatch =
        !q ||
        c.dateKey.toLowerCase().includes(q) ||
        branchLabel.toLowerCase().includes(q) ||
        c.closedByName.toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q);
      return scopeMatch && filterMatch && searchMatch;
    });
  }, [dailyClosings, selectedBranch, historyBranchFilter, historySearch, branches]);

  const handleExportPdf = (closing: DailyClosing) => {
    const bName = branches.find((b) => b.id === closing.branchId)?.name ?? closing.branchId;
    downloadDailyClosingPdf(closing, settings.storeName, bName, settings.gstin);
    showToast(`Downloaded closing report PDF (${closing.dateKey}).`, 'success');
  };

  const handleCloseRegister = async (e: React.FormEvent, alsoDownloadPdf: boolean) => {
    e.preventDefault();
    if (!closingBranchId) {
      showToast('Select a branch before closing the register.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const saved = await createDailyClosing({
        branchId: closingBranchId,
        dateKey,
        openingCash: registerStats.openingCash,
        countedCash: Math.round(numericCountedCash),
        expectedCash: registerStats.expectedCash,
        cashSales: registerStats.cashSales,
        upiSales: registerStats.upiSales,
        cardSales: registerStats.cardSales,
        grossSales: registerStats.grossSales,
        discountsTotal: registerStats.discountsTotal,
        refundsTotal: registerStats.refundsTotal,
        gstTotal: registerStats.gstTotal,
        netSales: registerStats.netSales,
        orderCount: registerStats.orderCount,
        notes: notes.trim() || undefined,
      });

      if (saved && alsoDownloadPdf) {
        downloadDailyClosingPdf(saved, settings.storeName, selectedBranchName, settings.gstin);
      }
      setNotes('');
      setCountedTouched(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Controls */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Daily Closing & Z-Reports
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Reconcile cash drawer totals, payment tenders, GST collected, and export signed PDF closing sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-48">
            <AnimatedSelect<ConcreteBranchId>
              ariaLabel="Closing branch"
              icon="storefront"
              value={closingBranchId}
              onChange={(val) => {
                setClosingBranchId(val);
                setCountedTouched(false);
              }}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </div>
          <input
            type="date"
            aria-label="Closing date"
            value={dateKey}
            onChange={(e) => {
              setDateKey(e.target.value);
              setCountedTouched(false);
            }}
            className="px-3.5 py-2 rounded-full bg-light-surface border border-light-outline-variant text-label-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
          />
        </div>
      </section>

      {/* Top Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Net sales ({dateKey})
          </span>
          <p className="font-headline text-[26px] font-bold text-light-on-surface tabular-nums">
            <AnimatedNumber value={registerStats.netSales} prefix="₹" />
          </p>
          <span className="font-mono text-[11px] text-light-on-surface-variant">
            {registerStats.orderCount} paid bills
          </span>
        </article>

        <article className="curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Expected drawer cash
          </span>
          <p className="font-headline text-[26px] font-bold text-light-on-surface tabular-nums">
            <AnimatedNumber value={registerStats.expectedCash} prefix="₹" />
          </p>
          <span className="font-mono text-[11px] text-light-on-surface-variant">
            Float ₹{registerStats.openingCash.toLocaleString('en-IN')} + Cash ₹{registerStats.cashSales.toLocaleString('en-IN')}
          </span>
        </article>

        <article className="curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            UPI & Card tenders
          </span>
          <p className="font-headline text-[26px] font-bold text-light-on-surface tabular-nums">
            <AnimatedNumber value={registerStats.upiSales + registerStats.cardSales} prefix="₹" />
          </p>
          <span className="font-mono text-[11px] text-light-on-surface-variant">
            UPI {formatINR(registerStats.upiSales)} · Card {formatINR(registerStats.cardSales)}
          </span>
        </article>

        <article className="curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            GST & Deductions
          </span>
          <p className="font-headline text-[26px] font-bold text-light-on-surface tabular-nums">
            <AnimatedNumber value={registerStats.gstTotal} prefix="₹" />
          </p>
          <span className="font-mono text-[11px] text-light-on-surface-variant">
            Disc {formatINR(registerStats.discountsTotal)} · Ref {formatINR(registerStats.refundsTotal)}
          </span>
        </article>
      </section>

      {/* Main Grid: Register Reconciliation Form (5 cols) + Closing History Ledger (7 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={(e) => handleCloseRegister(e, true)}
          className="curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4"
        >
          <div className="pb-3 border-b border-light-outline-variant flex items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                Close Cash Register
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {selectedBranchName} · {dateKey}
              </p>
            </div>
            <MaterialIcon name="point_of_sale" className="text-[20px] text-accent" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Opening cash float (₹)
              </span>
              <input
                type="number"
                min={0}
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface tabular-nums focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Counted drawer cash (₹)
              </span>
              <input
                type="number"
                min={0}
                value={countedCash}
                onChange={(e) => {
                  setCountedTouched(true);
                  setCountedCash(e.target.value);
                }}
                className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface tabular-nums focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          {/* Tender Summary Breakdown */}
          <div className="rounded-2xl bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-2 text-body-sm">
            <div className="flex justify-between">
              <span className="text-light-on-surface-variant">Gross sales (before promo)</span>
              <span className="font-mono font-semibold tabular-nums">{formatINR(registerStats.grossSales)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-light-on-surface-variant">Discounts & loyalty redeemed</span>
              <span className="font-mono text-on-warning-container tabular-nums">
                -{formatINR(registerStats.discountsTotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-light-on-surface-variant">Returns / refunds</span>
              <span className="font-mono text-on-danger-container tabular-nums">
                -{formatINR(registerStats.refundsTotal)}
              </span>
            </div>
            <div className="pt-2 border-t border-light-outline-variant flex justify-between items-center">
              <span className="font-label text-label-sm text-light-on-surface">Cash variance</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  cashVariance === 0
                    ? 'text-on-success-container'
                    : cashVariance > 0
                    ? 'text-accent'
                    : 'text-danger'
                }`}
              >
                {cashVariance === 0
                  ? 'Balanced (₹0)'
                  : `${cashVariance > 0 ? '+' : '-'}${formatINR(Math.abs(cashVariance))}`}
              </span>
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Shift handover & discrepancy notes
            </span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note on drawer count, petty cash, or POS drops..."
              className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none resize-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-2.5 glass-btn-primary text-label-sm font-label inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <MaterialIcon name="picture_as_pdf" className="text-[18px]" />
              {submitting ? 'Saving Z-Report...' : 'Close & Download PDF'}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={(e) => handleCloseRegister(e, false)}
              className="px-4 py-2.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer disabled:opacity-50"
            >
              Save only
            </button>
          </div>
        </form>

        {/* Closing History & Export Table */}
        <article className="curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant overflow-hidden flex flex-col">
          <header className="px-5 py-4 border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                Submitted Daily Closings ({filteredClosings.length})
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Download printable Z-Report PDFs for accounting & audit archives.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CompactSearch
                value={historySearch}
                onChange={setHistorySearch}
                placeholder="Search date, staff..."
                ariaLabel="Search daily closings"
              />
              {selectedBranch === 'all' && branches.length > 1 && (
                <FilterMenu
                  label="Branch filter"
                  activeCount={historyBranchFilter === 'all' ? 0 : 1}
                  groups={[
                    {
                      id: 'branch',
                      label: 'Branch',
                      value: historyBranchFilter,
                      options: [
                        { value: 'all', label: 'All branches' },
                        ...branches.map((b) => ({ value: b.id, label: b.shortName })),
                      ],
                    },
                  ]}
                  onApply={(vals) => setHistoryBranchFilter(vals.branch || 'all')}
                />
              )}
            </div>
          </header>

          {filteredClosings.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-2">
              <MaterialIcon name="summarize" className="text-[32px] text-light-on-surface-variant" />
              <p className="font-label text-label-lg text-light-on-surface">No closing reports yet</p>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-sm">
                Submit the register closing form on the left to archive a Z-Report and download its PDF summary.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto card-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                      Date & Branch
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                      Closed By
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                      Net Sales
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                      Variance
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                      PDF
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredClosings.map((closing) => {
                    const bName =
                      branches.find((b) => b.id === closing.branchId)?.shortName ?? closing.branchId;
                    const diff = closing.countedCash - closing.expectedCash;
                    return (
                      <tr key={closing.id} className="hover:bg-light-surface-container-low/60">
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                              {closing.dateKey}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {bName} · {closing.orderCount} orders
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-label text-label-sm text-light-on-surface">
                              {closing.closedByName}
                            </span>
                            {closing.notes && (
                              <span className="font-body text-[11px] text-light-on-surface-variant truncate max-w-[180px]">
                                {closing.notes}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                            {formatINR(closing.netSales)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-mono text-[12px] font-semibold tabular-nums ${
                              diff === 0
                                ? 'text-on-success-container'
                                : diff > 0
                                ? 'text-accent'
                                : 'text-danger'
                            }`}
                          >
                            {diff === 0 ? '₹0' : `${diff > 0 ? '+' : '-'}${formatINR(Math.abs(diff))}`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleExportPdf(closing)}
                            className="px-3 py-1 glass-btn text-label-sm font-label text-on-accent-container inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MaterialIcon name="download" className="text-[15px]" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>
    </div>
  );
};

/* ---------------- SUPPLIERS, PURCHASES & STOCK TRANSFERS SCREEN ---------------- */
export const SuppliersScreen: React.FC = () => {
  const {
    suppliers,
    purchases,
    stockTransfers,
    inventory,
    branches,
    selectedBranch,
    addSupplier,
    createPurchaseRecord,
    receivePurchaseRecord,
    createStockTransfer,
    completeStockTransfer,
    showToast,
  } = useRetail();

  const [tab, setTab] = useState<'suppliers' | 'purchases' | 'transfers'>('suppliers');
  const [search, setSearch] = useState('');

  // Add supplier form
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supCity, setSupCity] = useState('');
  const [supCategory, setSupCategory] = useState('Apparel & Textiles');
  const [supLeadDays, setSupLeadDays] = useState('5');

  // New purchase record form
  const [purSupplierId, setPurSupplierId] = useState(suppliers[0]?.id ?? '');
  const [purInventoryId, setPurInventoryId] = useState(inventory[0]?.id ?? '');
  const [purQty, setPurQty] = useState('25');
  const [purUnitCost, setPurUnitCost] = useState('850');
  const [purInvoiceRef, setPurInvoiceRef] = useState('');

  // New stock transfer form
  const [trfSourceInvId, setTrfSourceInvId] = useState(inventory[0]?.id ?? '');
  const [trfDestBranchId, setTrfDestBranchId] = useState<ConcreteBranchId>(
    branches[1]?.id ?? branches[0]?.id ?? ''
  );
  const [trfQty, setTrfQty] = useState('5');
  const [trfNote, setTrfNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!purSupplierId && suppliers[0]) setPurSupplierId(suppliers[0].id);
  }, [suppliers, purSupplierId]);

  useEffect(() => {
    if (!purInventoryId && inventory[0]) setPurInventoryId(inventory[0].id);
    if (!trfSourceInvId && inventory[0]) setTrfSourceInvId(inventory[0].id);
  }, [inventory, purInventoryId, trfSourceInvId]);

  const sourceInvObj = inventory.find((i) => i.id === trfSourceInvId);
  const validDestBranches = useMemo(
    () => branches.filter((b) => b.id !== sourceInvObj?.branchId),
    [branches, sourceInvObj?.branchId]
  );

  useEffect(() => {
    if (
      validDestBranches.length > 0 &&
      !validDestBranches.some((b) => b.id === trfDestBranchId)
    ) {
      setTrfDestBranchId(validDestBranches[0].id);
    }
  }, [validDestBranches, trfDestBranchId]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson || '').toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q) ||
        (s.category || '').toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter((p) => {
      const branchOk = selectedBranch === 'all' || p.branchId === selectedBranch;
      const searchOk =
        !q ||
        p.supplierName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.invoiceRef || '').toLowerCase().includes(q);
      return branchOk && searchOk;
    });
  }, [purchases, selectedBranch, search]);

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockTransfers.filter((t) => {
      const branchOk =
        selectedBranch === 'all' ||
        t.fromBranchId === selectedBranch ||
        t.toBranchId === selectedBranch;
      const searchOk =
        !q ||
        t.sku.toLowerCase().includes(q) ||
        (t.productName || '').toLowerCase().includes(q) ||
        (t.note || '').toLowerCase().includes(q);
      return branchOk && searchOk;
    });
  }, [stockTransfers, selectedBranch, search]);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim() || !supPhone.trim()) {
      showToast('Supplier name and phone number are required.', 'warning');
      return;
    }
    await addSupplier({
      name: supName.trim(),
      contactPerson: supContact.trim() || undefined,
      phone: supPhone.trim(),
      email: supEmail.trim() || undefined,
      gstin: supGstin.trim().toUpperCase() || undefined,
      city: supCity.trim() || undefined,
      category: supCategory.trim() || undefined,
      leadTimeDays: Math.max(1, Number(supLeadDays) || 5),
    });
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupEmail('');
    setSupGstin('');
    setSupCity('');
    setShowAddSupplier(false);
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.round(Number(purQty) || 0));
    const cost = Math.max(1, Number(purUnitCost) || 0);
    if (!purSupplierId || !purInventoryId) {
      showToast('Select both a supplier and an inventory SKU.', 'warning');
      return;
    }
    await createPurchaseRecord({
      supplierId: purSupplierId,
      inventoryId: purInventoryId,
      quantity: qty,
      unitCost: cost,
      invoiceRef: purInvoiceRef.trim() || undefined,
    });
    setPurInvoiceRef('');
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.round(Number(trfQty) || 0));
    if (!trfSourceInvId || !trfDestBranchId) {
      showToast('Choose source inventory SKU and destination branch.', 'warning');
      return;
    }
    await createStockTransfer({
      sourceInventoryId: trfSourceInvId,
      toBranchId: trfDestBranchId,
      quantity: qty,
      note: trfNote.trim() || undefined,
    });
    setTrfNote('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Toolbar */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full bg-light-surface-container border border-light-outline-variant self-start"
          role="tablist"
        >
          {(
            [
              { id: 'suppliers', label: `Suppliers (${suppliers.length})` },
              { id: 'purchases', label: `Purchases (${purchases.length})` },
              { id: 'transfers', label: `Stock Transfers (${stockTransfers.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-1.5 rounded-full text-label-sm font-label cursor-pointer transition-all whitespace-nowrap ${
                tab === item.id
                  ? 'glass-btn-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <CompactSearch
            value={search}
            onChange={setSearch}
            placeholder="Search supplier, SKU, invoice..."
            ariaLabel="Search supply chain records"
          />
          {tab === 'suppliers' && (
            <button
              type="button"
              onClick={() => setShowAddSupplier((v) => !v)}
              className="px-4 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name={showAddSupplier ? 'close' : 'add'} className="text-[17px]" />
              {showAddSupplier ? 'Cancel' : 'Add supplier'}
            </button>
          )}
        </div>
      </section>

      {/* TAB 1: SUPPLIERS DIRECTORY */}
      {tab === 'suppliers' && (
        <div className="flex flex-col gap-4">
          {showAddSupplier && (
            <form
              onSubmit={handleAddSupplier}
              className="curved-card bg-light-surface border border-light-outline-variant p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Supplier / Mill Name *
                </span>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Arvind Loom Mills"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Contact Person
                </span>
                <input
                  type="text"
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                  placeholder="Rajesh Mehta"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Phone *
                </span>
                <input
                  type="tel"
                  required
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="+91 98201 44510"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Email
                </span>
                <input
                  type="email"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="orders@vendor.in"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Vendor GSTIN
                </span>
                <input
                  type="text"
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value)}
                  placeholder="27AAACA1234A1Z5"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono uppercase text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  City
                </span>
                <input
                  type="text"
                  value={supCity}
                  onChange={(e) => setSupCity(e.target.value)}
                  placeholder="Surat"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Category
                </span>
                <input
                  type="text"
                  value={supCategory}
                  onChange={(e) => setSupCategory(e.target.value)}
                  placeholder="Denim & Knitwear"
                  className="px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <div className="flex items-end gap-2">
                <label className="flex-1 flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Lead Days
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={supLeadDays}
                    onChange={(e) => setSupLeadDays(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 glass-btn-primary text-label-sm font-label cursor-pointer shrink-0"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {filteredSuppliers.length === 0 ? (
            <div className="curved-card bg-light-surface border border-light-outline-variant p-10 text-center flex flex-col items-center gap-2">
              <MaterialIcon name="local_shipping" className="text-[32px] text-light-on-surface-variant" />
              <p className="font-label text-label-lg text-light-on-surface">No suppliers added</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Add vendors and apparel mills to create purchase orders and automate restocking.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSuppliers.map((sup) => (
                <article
                  key={sup.id}
                  className="curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-title text-[16px] font-semibold text-light-on-surface truncate">
                        {sup.name}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {sup.category || 'Wholesale Supplier'}
                        {sup.city ? ` · ${sup.city}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-accent shrink-0">
                      {sup.leadTimeDays ?? 5}d lead
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 text-body-sm text-light-on-surface-variant pt-2 border-t border-light-outline-variant">
                    {sup.contactPerson && (
                      <p>
                        Contact:{' '}
                        <span className="text-light-on-surface font-medium">{sup.contactPerson}</span>
                      </p>
                    )}
                    <p className="font-mono text-[12px] text-light-on-surface">{sup.phone}</p>
                    {sup.email && <p className="truncate">{sup.email}</p>}
                    {sup.gstin && (
                      <p className="font-mono text-[11px]">GSTIN: {sup.gstin}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPurSupplierId(sup.id);
                      setTab('purchases');
                    }}
                    className="w-full py-1.5 glass-btn text-label-sm font-label text-on-accent-container cursor-pointer"
                  >
                    Create purchase order
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PURCHASE RECORDS */}
      {tab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <form
            onSubmit={handleCreatePurchase}
            className="curved-card lg:col-span-4 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3.5"
          >
            <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
              Log Purchase Order
            </h3>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">Supplier</span>
              <AnimatedSelect<string>
                ariaLabel="Select supplier"
                icon="local_shipping"
                value={purSupplierId}
                onChange={setPurSupplierId}
                options={
                  suppliers.length > 0
                    ? suppliers.map((s) => ({ value: s.id, label: s.name }))
                    : [{ value: '', label: 'Add a supplier first' }]
                }
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Target Branch Inventory SKU
              </span>
              <AnimatedSelect<string>
                ariaLabel="Select SKU"
                icon="inventory_2"
                value={purInventoryId}
                onChange={setPurInventoryId}
                options={
                  inventory.length > 0
                    ? inventory.map((inv) => {
                        const br = branches.find((b) => b.id === inv.branchId)?.shortName ?? inv.branchId;
                        return {
                          value: inv.id,
                          label: `${inv.sku} · ${br} (${inv.stock} in stock)`,
                        };
                      })
                    : [{ value: '', label: 'No inventory SKUs found' }]
                }
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">Quantity</span>
                <input
                  type="number"
                  min={1}
                  value={purQty}
                  onChange={(e) => setPurQty(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Unit Cost (₹)
                </span>
                <input
                  type="number"
                  min={1}
                  value={purUnitCost}
                  onChange={(e) => setPurUnitCost(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Vendor Invoice Ref
              </span>
              <input
                type="text"
                value={purInvoiceRef}
                onChange={(e) => setPurInvoiceRef(e.target.value)}
                placeholder="PO-2026-884"
                className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant text-body-sm">
              <span className="text-light-on-surface-variant">Estimated PO Total</span>
              <span className="font-mono font-bold text-light-on-surface tabular-nums">
                {formatINR((Number(purQty) || 0) * (Number(purUnitCost) || 0))}
              </span>
            </div>

            <button
              type="submit"
              disabled={!purSupplierId || !purInventoryId}
              className="w-full py-2.5 glass-btn-primary text-label-sm font-label cursor-pointer disabled:opacity-45"
            >
              Create Purchase Record
            </button>
          </form>

          <article className="curved-card lg:col-span-8 bg-light-surface border border-light-outline-variant overflow-hidden">
            <header className="px-5 py-4 border-b border-light-outline-variant">
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                Purchase Ledger ({filteredPurchases.length})
              </h3>
            </header>

            {filteredPurchases.length === 0 ? (
              <div className="p-10 text-center text-body-sm text-light-on-surface-variant">
                No purchase records logged yet.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[500px] overflow-y-auto card-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                        SKU & Supplier
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                        Branch
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Qty / Cost
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredPurchases.map((pur) => {
                      const bName =
                        branches.find((b) => b.id === pur.branchId)?.shortName ?? pur.branchId;
                      return (
                        <tr key={pur.id} className="hover:bg-light-surface-container-low/60">
                          <td className="px-4 py-3">
                            <p className="font-label text-label-sm font-semibold text-light-on-surface">
                              {pur.productLabel || pur.sku}
                            </p>
                            <p className="font-mono text-[11px] text-light-on-surface-variant">
                              {pur.sku} · {pur.supplierName}
                              {pur.invoiceRef ? ` · ${pur.invoiceRef}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                            {bName}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <p className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                              {formatINR(pur.totalCost)}
                            </p>
                            <p className="font-mono text-[11px] text-light-on-surface-variant">
                              {pur.quantity} × {formatINR(pur.unitCost)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {pur.status === 'Ordered' ? (
                              <button
                                type="button"
                                disabled={busyId === pur.id}
                                onClick={async () => {
                                  setBusyId(pur.id);
                                  try {
                                    await receivePurchaseRecord(pur.id);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="px-3 py-1 glass-btn-primary text-label-sm font-label cursor-pointer disabled:opacity-50"
                              >
                                Mark Received
                              </button>
                            ) : (
                              <span className="font-label text-label-sm font-semibold text-on-success-container">
                                Received
                              </span>
                            )}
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
      )}

      {/* TAB 3: INTER-BRANCH STOCK TRANSFERS */}
      {tab === 'transfers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <form
            onSubmit={handleCreateTransfer}
            className="curved-card lg:col-span-4 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3.5"
          >
            <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
              Inter-Branch Stock Transfer
            </h3>

            {branches.length < 2 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Add at least two store branches to initiate stock transfers between locations.
              </p>
            ) : (
              <>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Source Branch SKU
                  </span>
                  <AnimatedSelect<string>
                    ariaLabel="Source inventory SKU"
                    icon="inventory_2"
                    value={trfSourceInvId}
                    onChange={setTrfSourceInvId}
                    options={inventory.map((inv) => {
                      const br =
                        branches.find((b) => b.id === inv.branchId)?.shortName ?? inv.branchId;
                      return {
                        value: inv.id,
                        label: `${inv.sku} · ${br} (${inv.stock} avail)`,
                      };
                    })}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Destination Branch
                  </span>
                  <AnimatedSelect<ConcreteBranchId>
                    ariaLabel="Destination branch"
                    icon="location_on"
                    value={trfDestBranchId}
                    onChange={setTrfDestBranchId}
                    options={validDestBranches.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Units to Transfer
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, sourceInvObj?.stock ?? 999)}
                    value={trfQty}
                    onChange={(e) => setTrfQty(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Dispatch Note
                  </span>
                  <input
                    type="text"
                    value={trfNote}
                    onChange={(e) => setTrfNote(e.target.value)}
                    placeholder="Weekend size balancing"
                    className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 glass-btn-primary text-label-sm font-label cursor-pointer"
                >
                  Queue Transfer
                </button>
              </>
            )}
          </form>

          <article className="curved-card lg:col-span-8 bg-light-surface border border-light-outline-variant overflow-hidden">
            <header className="px-5 py-4 border-b border-light-outline-variant">
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                Transfer Manifest ({filteredTransfers.length})
              </h3>
            </header>

            {filteredTransfers.length === 0 ? (
              <div className="p-10 text-center text-body-sm text-light-on-surface-variant">
                No inter-branch transfers recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[500px] overflow-y-auto card-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                        Item / SKU
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                        Route
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Units
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredTransfers.map((trf) => {
                      const fromName =
                        branches.find((b) => b.id === trf.fromBranchId)?.shortName ??
                        trf.fromBranchId;
                      const toName =
                        branches.find((b) => b.id === trf.toBranchId)?.shortName ?? trf.toBranchId;
                      return (
                        <tr key={trf.id} className="hover:bg-light-surface-container-low/60">
                          <td className="px-4 py-3">
                            <p className="font-label text-label-sm font-semibold text-light-on-surface">
                              {trf.productName || trf.sku}{' '}
                              {trf.variantLabel ? `· ${trf.variantLabel}` : ''}
                            </p>
                            <p className="font-mono text-[11px] text-light-on-surface-variant">
                              {trf.sku}
                              {trf.note ? ` · ${trf.note}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-light-on-surface">
                            {fromName} → {toName}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[13px] font-semibold tabular-nums">
                            {trf.quantity}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {trf.status === 'Pending' ? (
                              <button
                                type="button"
                                disabled={busyId === trf.id}
                                onClick={async () => {
                                  setBusyId(trf.id);
                                  try {
                                    await completeStockTransfer(trf.id);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="px-3 py-1 glass-btn-primary text-label-sm font-label cursor-pointer disabled:opacity-50"
                              >
                                Complete Transfer
                              </button>
                            ) : (
                              <span className="font-label text-label-sm font-semibold text-on-success-container">
                                {trf.status}
                              </span>
                            )}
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
      )}
    </div>
  );
};

/* ---------------- AUDIT LOGS SCREEN ---------------- */
export const AuditLogsScreen: React.FC = () => {
  const { auditLogs, isManagerOrOwner, setActiveNav } = useRetail();
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('All');

  const entityTypes = useMemo(() => {
    const unique = Array.from(new Set(auditLogs.map((a) => a.entityType).filter(Boolean)));
    return ['All', ...unique];
  }, [auditLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const matchEntity = entityFilter === 'All' || log.entityType === entityFilter;
      const matchSearch =
        !q ||
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        log.entityId.toLowerCase().includes(q);
      return matchEntity && matchSearch;
    });
  }, [auditLogs, search, entityFilter]);

  if (!isManagerOrOwner) {
    return (
      <section className="curved-card bg-light-surface border border-light-outline-variant p-10 text-center flex flex-col items-center gap-3">
        <MaterialIcon name="policy" className="text-[36px] text-warning" />
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Restricted to Store Managers & Owners
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
          Immutable security & tenant audit logs can only be inspected by authenticated Owner or Store Manager accounts.
        </p>
        <button
          type="button"
          onClick={() => setActiveNav('overview')}
          className="px-4 py-2 glass-btn-primary text-label-sm font-label cursor-pointer"
        >
          Back to Overview
        </button>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Tenant Security & Activity Audit Log
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Append-only log of orders, refunds, branch edits, staff role changes, and inventory movements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <CompactSearch
            value={search}
            onChange={setSearch}
            placeholder="Search action, actor, summary..."
            ariaLabel="Search audit logs"
          />
          <FilterMenu
            label="Filter by entity"
            activeCount={entityFilter === 'All' ? 0 : 1}
            groups={[
              {
                id: 'entity',
                label: 'Entity Type',
                value: entityFilter,
                options: entityTypes.map((et) => ({ value: et, label: et })),
              },
            ]}
            onApply={(vals) => setEntityFilter(vals.entity || 'All')}
          />
        </div>
      </section>

      <article className="curved-card bg-light-surface border border-light-outline-variant overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-body-sm text-light-on-surface-variant">
            No audit events recorded yet for this workspace.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto card-scroll">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                    Timestamp
                  </th>
                  <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                    Actor & Role
                  </th>
                  <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                    Action
                  </th>
                  <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">
                    Summary
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-light-surface-container-low/60">
                    <td className="px-4 py-3 font-mono text-[12px] text-light-on-surface-variant whitespace-nowrap tabular-nums">
                      {log.createdAt || 'Just now'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-label text-label-sm text-light-on-surface">{log.actorEmail}</p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant">{log.actorRole}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-[12px] font-semibold text-accent">{log.action}</p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant">
                        {log.entityType} · {log.entityId}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface">
                      {log.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
};
