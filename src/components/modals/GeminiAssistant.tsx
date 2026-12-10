import React, { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { authFetch } from '../../lib/firebase';
import { formatINR } from '../../utils/format';
import { MaterialIcon } from '../ui/MaterialIcon';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  error?: boolean;
}

const STARTER_PROMPTS = [
  'Give me a quick store & stock summary',
  'Which items are currently low on stock?',
  'Summarize our customers and recent orders',
  'Who is scheduled on shift right now?',
];

export const GeminiAssistant: React.FC = () => {
  const {
    settings,
    metrics,
    branches,
    products,
    inventory,
    customers,
    orders,
    staff,
  } = useRetail();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const drawerRef = useRef<HTMLDivElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isOpen || !drawerRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        drawerRef.current,
        { opacity: 0, y: 18, scale: 0.95 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.28,
          ease: 'back.out(1.4)',
          clearProps: 'transform,opacity',
        }
      );
    }, drawerRef);
    return () => ctx.revert();
  }, [isOpen]);

  useLayoutEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, isOpen]);

  const buildStoreContext = () => ({
    storeName: settings.storeName,
    currency: settings.currency,
    taxRatePct: settings.taxRate,
    lowStockThreshold: settings.lowStockThreshold,
    summaryMetrics: {
      totalRevenueINR: Math.round(metrics.revenue),
      totalUnitsSold: metrics.sales,
      totalOrders: metrics.orders,
      totalCustomers: metrics.customers,
      avgOrderValueINR: Math.round(metrics.avgOrderValue),
      repeatRatePct: metrics.repeatRate,
    },
    branches: branches.map((b) => ({
      id: b.id,
      name: b.name,
      city: b.city,
      hours: b.hours,
      phone: b.phone,
    })),
    products: products.map((p) => ({
      name: p.name,
      category: p.category,
      skuPrefix: p.skuPrefix,
      priceINR: p.price,
      costINR: p.cost,
      unitsSold: p.unitsSold,
      status: p.status,
    })),
    inventory: inventory.map((i) => ({
      productName: i.productName,
      variant: i.variantLabel,
      sku: i.sku,
      branch: branches.find((b) => b.id === i.branchId)?.name ?? i.branchId,
      stock: i.stock,
      lastRestocked: i.lastRestocked,
    })),
    customers: customers.map((c) => ({
      name: c.name,
      phone: c.phone,
      tier: c.tier,
      branch: branches.find((b) => b.id === c.preferredBranch)?.name ?? c.preferredBranch,
      totalOrders: c.totalOrders,
      lifetimeSpendINR: c.lifetimeSpend,
      loyaltyPoints: c.loyaltyPoints,
      lastVisit: c.lastVisit,
      visitFeedback: c.visitFeedback,
      checklistToBring: (c.checklist ?? []).map((item) => ({
        itemToBring: item.itemToBring,
        forWhom: item.forWhom,
        dueDate: item.dueDate,
        completed: item.completed,
        priority: item.aiDecision?.priorityLabel,
      })),
    })),
    orders: orders.slice(0, 30).map((o) => ({
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      branch: branches.find((b) => b.id === o.branchId)?.name ?? o.branchId,
      paymentMethod: o.paymentMethod,
      totalINR: o.totalAmount,
      status: o.status,
      createdAt: o.createdAt,
      items: o.items.map((it) => `${it.productName} x${it.quantity} (${formatINR(it.unitPrice)})`),
    })),
    staff: staff.map((s) => ({
      name: s.name,
      phone: s.phone,
      role: s.role,
      branch: branches.find((b) => b.id === s.branchId)?.name ?? s.branchId,
      entryTime: s.entryTime,
      exitTime: s.exitTime,
      shiftStatus: s.shiftStatus,
      salesThisMonthINR: s.salesThisMonth,
    })),
  });

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = messages
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const res = await authFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory,
          storeContext: buildStoreContext(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Unable to get a response from Store Assistant.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply as string,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Connection error.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'model',
          text: msg,
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          ref={drawerRef}
          aria-label="Store Assistant Chat"
          className="w-[calc(100vw-2rem)] sm:w-[400px] h-[520px] max-h-[80vh] bg-light-surface/95 backdrop-blur-xl border border-light-outline-variant rounded-3xl shadow-[0_24px_60px_rgba(15,23,42,0.28)] flex flex-col overflow-hidden"
        >
          {/* Chat Header */}
          <header className="px-4 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low/80 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full glass-btn-primary inline-flex items-center justify-center shrink-0">
                <MaterialIcon name="voice_chat" className="text-[19px]" />
              </span>
              <div className="min-w-0">
                <h2 className="font-title text-title-md text-light-on-surface truncate">
                  Store Assistant
                </h2>
                <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                  Customers · Stock · Orders · Shifts
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Clear conversation"
                  className="px-2.5 py-1 glass-btn text-label-sm font-label text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Store Assistant"
                className="w-8 h-8 glass-btn inline-flex items-center justify-center text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            </div>
          </header>

          {/* Scrollable Conversation Thread */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {messages.length === 0 ? (
              <div className="my-auto flex flex-col items-center text-center gap-3 py-4">
                <div className="w-12 h-12 rounded-2xl bg-accent-container text-on-accent-container inline-flex items-center justify-center">
                  <MaterialIcon name="voice_chat" className="text-[26px]" />
                </div>
                <div>
                  <p className="font-label text-label-lg text-light-on-surface">
                    Ask about {settings.storeName}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-1 max-w-xs">
                    Chat about customer visits, live stock levels, orders, revenue, or staff shifts.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="px-3 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-body-sm whitespace-pre-wrap leading-relaxed ${
                      msg.role === 'user'
                        ? 'glass-btn-primary rounded-br-sm'
                        : msg.error
                        ? 'bg-danger-container text-on-danger-container border border-danger/25 rounded-bl-sm'
                        : 'bg-light-surface-container text-light-on-surface border border-light-outline-variant rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-light-surface-container border border-light-outline-variant text-body-sm text-light-on-surface-variant inline-flex items-center gap-2">
                  <MaterialIcon name="progress_activity" className="text-[16px] animate-spin text-accent" />
                  Thinking...
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 border-t border-light-outline-variant bg-light-surface-container-low/70 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about customers, stock, orders..."
              disabled={loading}
              className="flex-1 px-3.5 py-2 rounded-full bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-accent focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="w-9 h-9 glass-btn-primary inline-flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <MaterialIcon name="send" className="text-[18px]" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close Store Assistant' : 'Open Store Assistant'}
        className="px-4 py-2.5 glass-btn-primary inline-flex items-center gap-2 shadow-[0_12px_30px_rgba(15,23,42,0.26)] cursor-pointer"
      >
        <MaterialIcon name={isOpen ? 'close' : 'voice_chat'} className="text-[20px]" />
        <span className="font-label text-label-lg whitespace-nowrap">
          {isOpen ? 'Close AI' : 'Store AI'}
        </span>
      </button>
    </div>
  );
};
