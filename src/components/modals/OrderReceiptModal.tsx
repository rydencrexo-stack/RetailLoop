import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { formatINR } from '../../utils/format';
import { downloadOrderInvoicePdf } from '../../utils/pdfReports';
import { MaterialIcon } from '../ui/MaterialIcon';

export const OrderReceiptModal: React.FC = () => {
  const {
    receiptOrderId,
    setReceiptOrderId,
    orders,
    customers,
    branches,
    settings,
    showToast,
  } = useRetail();

  const [whatsappSent, setWhatsappSent] = useState(false);
  const receiptModalRef = useRef<HTMLDivElement>(null);

  const order = useMemo(
    () => orders.find((o) => o.id === receiptOrderId) ?? null,
    [orders, receiptOrderId]
  );

  const customer = useMemo(() => {
    if (!order) return null;
    return customers.find((c) => c.id === order.customerId) ?? null;
  }, [order, customers]);

  const branch = useMemo(() => {
    if (!order) return null;
    return branches.find((b) => b.id === order.branchId) ?? null;
  }, [order, branches]);

  useLayoutEffect(() => {
    if (!order || !receiptModalRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        receiptModalRef.current,
        { opacity: 0, y: 22, scale: 0.95 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.34,
          ease: 'back.out(1.5)',
          clearProps: 'transform,opacity',
        }
      );
    }, receiptModalRef);
    return () => ctx.revert();
  }, [order?.id]);

  if (!order) return null;

  const subtotal = order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const rawDigits = (customer?.phone ?? '').replace(/\D/g, '');
  const tenDigitPhone = rawDigits.length >= 10 ? rawDigits.slice(-10) : '';
  const waPhoneDisplay = tenDigitPhone ? `+91 ${tenDigitPhone}` : 'Customer WhatsApp';
  const orderDateText = order.displayDate || order.createdAt;
  const gstinDisplay = settings.gstin || 'Unregistered';
  const phoneDisplay = branch?.phone || settings.phone || '-';

  const whatsappMessage = [
    `*${settings.storeName}* (${branch?.name ?? 'Studio'})`,
    `Order Receipt: *${order.orderNumber}*`,
    `Date: ${orderDateText}`,
    `Customer: ${order.customerName}${tenDigitPhone ? ` (+91 ${tenDigitPhone})` : ''}`,
    ``,
    `*Items Purchased:*`,
    ...order.items.map(
      (it) => `• ${it.productName} x${it.quantity} — ${formatINR(it.unitPrice * it.quantity)}`
    ),
    ``,
    `Subtotal: ${formatINR(subtotal)}`,
    ...(order.discountAmount > 0 ? [`Discount: -${formatINR(order.discountAmount)}`] : []),
    ...((order.loyaltyDiscountAmount ?? 0) > 0
      ? [`Loyalty Points Redeemed: -${formatINR(order.loyaltyDiscountAmount ?? 0)}`]
      : []),
    `GST (${settings.taxRate}%): ${formatINR(order.taxAmount)}`,
    `*Total (${order.paymentMethod} · ${order.status}): ${formatINR(order.totalAmount)}*`,
    ``,
    settings.receiptFooter,
  ].join('\n');

  const waHref = tenDigitPhone
    ? `https://wa.me/91${tenDigitPhone}?text=${encodeURIComponent(whatsappMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    downloadOrderInvoicePdf(order, settings, branch);
    showToast(`Downloaded PDF invoice for ${order.orderNumber}.`, 'success');
  };

  const handleWhatsAppSend = () => {
    navigator.clipboard?.writeText(whatsappMessage).catch(() => {});
    setWhatsappSent(true);
    showToast(
      `WhatsApp receipt ready & copied for ${waPhoneDisplay}.`,
      'success'
    );
  };

  const handleClose = () => {
    setWhatsappSent(false);
    setReceiptOrderId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        ref={receiptModalRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] bg-light-surface border border-light-outline-variant rounded-lg shadow-[0_24px_60px_rgba(15,23,42,0.3)] flex flex-col overflow-hidden"
      >
        {/* Top Modal Controls (hidden when printing) */}
        <header className="no-print px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <MaterialIcon name="receipt_long" className="text-[20px] text-accent" />
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Order Preview & Receipt
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close receipt preview"
            className="w-9 h-9 glass-btn inline-flex items-center justify-center text-light-on-surface-variant cursor-pointer"
          >
            <MaterialIcon name="close" className="text-[18px]" />
          </button>
        </header>

        {/* Printable Receipt Body */}
        <div className="printable-receipt p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md">
          {/* Store Banner */}
          <div className="text-center pb-gutter-md border-b border-dashed border-light-outline">
            {settings.showLogoOnReceipt !== false && settings.logoDataUrl && (
              <img
                src={settings.logoDataUrl}
                alt={settings.storeName}
                className="w-12 h-12 rounded-xl object-cover mx-auto mb-2 border border-light-outline-variant"
              />
            )}
            <h3 className="font-headline text-headline-lg text-light-on-surface">
              {settings.storeName}
            </h3>
            {settings.legalName && (
              <p className="font-label text-label-sm text-light-on-surface-variant">
                {settings.legalName}
              </p>
            )}
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {branch?.name ?? settings.city ?? 'Main Studio'}
              {branch?.address ? ` · ${branch.address}, ${branch.city}` : ''}
            </p>
            <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5">
              Phone: {phoneDisplay} · GSTIN: {gstinDisplay}
            </p>
          </div>

          {(order.status === 'Cancelled' || order.status === 'Returned' || order.status === 'Refunded') && (
            <div className="px-3.5 py-2.5 rounded-md bg-danger-container border border-danger/25 text-on-danger-container text-body-sm">
              <p className="font-label font-semibold">
                Order {order.status}
                {order.refundedAmount ? ` · Refunded ${formatINR(order.refundedAmount)}` : ''}
              </p>
              {order.statusReason && (
                <p className="opacity-90 mt-0.5">Reason: {order.statusReason}</p>
              )}
            </div>
          )}

          {/* Order & Customer Details Grid */}
          <div className="grid grid-cols-2 gap-gutter-md pb-gutter-md border-b border-light-outline-variant text-body-sm">
            <div>
              <p className="font-label text-label-sm text-light-on-surface-variant">Order & Date</p>
              <p className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                {order.orderNumber}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {orderDateText}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {order.channel} · {order.paymentMethod} · {order.status}
              </p>
            </div>

            <div className="text-right">
              <p className="font-label text-label-sm text-light-on-surface-variant">Customer</p>
              <p className="font-label text-label-lg text-light-on-surface">
                {order.customerName}
              </p>
              {customer?.phone && (
                <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {customer.phone}
                </p>
              )}
              {customer?.email && (
                <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                  {customer.email}
                </p>
              )}
              {customer?.visitFeedback?.clothingTypes &&
                customer.visitFeedback.clothingTypes.length > 0 && (
                  <p className="font-label text-label-sm text-on-accent-container mt-0.5">
                    Categories: {customer.visitFeedback.clothingTypes.join(', ')}
                  </p>
                )}
            </div>
          </div>

          {/* Line Items */}
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant text-light-on-surface-variant">
                <th className="py-2 font-label text-label-sm">Item</th>
                <th className="py-2 font-label text-label-sm text-center">Qty</th>
                <th className="py-2 font-label text-label-sm text-right">Rate</th>
                <th className="py-2 font-label text-label-sm text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {order.items.map((item, idx) => (
                <tr key={`${item.sku}-${idx}`}>
                  <td className="py-2.5 pr-2">
                    <p className="font-label text-label-lg text-light-on-surface">
                      {item.productName}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">
                      {item.sku}
                    </p>
                  </td>
                  <td className="py-2.5 text-center font-mono text-mono-sm tabular-nums">
                    {item.quantity}
                  </td>
                  <td className="py-2.5 text-right font-mono text-mono-sm tabular-nums text-light-on-surface-variant">
                    {formatINR(item.unitPrice)}
                  </td>
                  <td className="py-2.5 text-right font-label text-label-lg tabular-nums text-light-on-surface">
                    {formatINR(item.unitPrice * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals Summary */}
          <div className="bg-light-surface-container-low rounded-md p-gutter-md border border-light-outline-variant flex flex-col gap-1.5 text-body-sm">
            <div className="flex justify-between text-light-on-surface-variant">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatINR(subtotal)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-on-success-container">
                <span>Discount ({order.discountCode || 'PROMO'})</span>
                <span className="tabular-nums">-{formatINR(order.discountAmount)}</span>
              </div>
            )}
            {(order.loyaltyDiscountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-on-success-container">
                <span>Loyalty Redeemed ({order.loyaltyPointsRedeemed ?? 0} pts)</span>
                <span className="tabular-nums">-{formatINR(order.loyaltyDiscountAmount ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between text-light-on-surface-variant">
              <span>GST ({settings.taxRate}%)</span>
              <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
            </div>
            <div className="flex justify-between font-headline text-headline-md text-light-on-surface pt-2 border-t border-light-outline-variant">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
            </div>
          </div>

          <div className="text-center flex flex-col gap-0.5 pt-1">
            {settings.invoiceTerms && (
              <p className="font-body text-[12px] text-light-on-surface-variant">
                {settings.invoiceTerms}
              </p>
            )}
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {settings.receiptFooter}
            </p>
          </div>

          {/* WhatsApp Dispatch Preview Confirmation */}
          {whatsappSent && (
            <div className="no-print p-3.5 rounded-md bg-success-container border border-success/25 text-on-success-container flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg inline-flex items-center gap-1.5">
                  <MaterialIcon name="check_circle" className="text-[18px]" />
                  WhatsApp Receipt Prepared for {waPhoneDisplay}
                </span>
              </div>
              <p className="font-body text-body-sm opacity-90">
                Receipt summary copied to clipboard. If WhatsApp did not launch automatically, tap
                the button again or paste directly into chat.
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions (hidden when printing) */}
        <footer className="no-print px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface cursor-pointer"
          >
            Done
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="picture_as_pdf" className="text-[18px]" />
              PDF Invoice
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 glass-btn text-label-lg font-label text-light-on-surface inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MaterialIcon name="print" className="text-[18px]" />
              Print
            </button>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleWhatsAppSend}
              className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-label-lg font-label inline-flex items-center gap-2 shadow-md transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <MaterialIcon name="chat" className="text-[18px]" />
              Send to WhatsApp
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};
