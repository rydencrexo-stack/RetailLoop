import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { Campaign } from '../../types/retail';
import { formatINR } from '../../utils/format';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { MaterialIcon } from '../ui/MaterialIcon';

/* ---------------- ANALYTICS SCREEN ---------------- */
export const AnalyticsScreen: React.FC = () => {
  const { branches, products, orders, metrics, revenueAdjustments } = useRetail();
  const [channelFilter, setChannelFilter] = useState<'all' | 'POS' | 'Online'>('all');
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredOrders = useMemo(
    () =>
      channelFilter === 'all'
        ? orders
        : orders.filter((o) => o.channel === channelFilter),
    [orders, channelFilter]
  );

  const branchRevenues = useMemo(() => {
    const list = branches.map((b) => {
      const channelOrderSum =
        channelFilter === 'all'
          ? b.baselineRevenue + (revenueAdjustments[b.id]?.revenue ?? 0)
          : filteredOrders
              .filter((o) => o.branchId === b.id && o.status !== 'Refunded' && o.status !== 'Cancelled')
              .reduce((sum, o) => sum + o.totalAmount, 0);
      return {
        ...b,
        liveRevenue: channelOrderSum,
      };
    });
    const total = list.reduce((sum, b) => sum + b.liveRevenue, 0);
    return { list, total };
  }, [branches, revenueAdjustments, channelFilter, filteredOrders]);

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      map.set(p.category, (map.get(p.category) ?? 0) + p.unitsSold * p.price);
    });
    const list = Array.from(map.entries()).map(([category, rev]) => ({ category, rev }));
    const max = Math.max(1, ...list.map((i) => i.rev));
    return list
      .sort((a, b) => b.rev - a.rev)
      .map((i) => ({ ...i, pct: Math.round((i.rev / max) * 100) }));
  }, [products]);

  const posCount = orders.filter((o) => o.channel === 'POS').length;
  const onlineCount = orders.filter((o) => o.channel === 'Online').length;

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-analytics-card', {
        y: 18,
        opacity: 0,
        duration: 0.45,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.gsap-analytics-bar', {
        scaleX: 0,
        transformOrigin: 'left center',
        duration: 0.7,
        stagger: 0.06,
        ease: 'power3.out',
        delay: 0.15,
        clearProps: 'transform',
      });
    }, containerRef);
    return () => ctx.revert();
  }, [channelFilter]);

  return (
    <div ref={containerRef} className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Retail analytics
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Branch revenue contribution, category mix, and channel split across India.
          </p>
        </div>

        <div className="w-44 self-start sm:self-auto">
          <AnimatedSelect
            ariaLabel="Filter analytics channel"
            icon="filter_list"
            align="right"
            value={channelFilter}
            onChange={(val) => setChannelFilter(val as 'all' | 'POS' | 'Online')}
            buttonClassName="py-1.5"
            options={[
              { value: 'all', label: 'All channels' },
              { value: 'POS', label: 'In-Store POS' },
              { value: 'Online', label: 'Online Pickup' },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <article className="gsap-analytics-card curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3.5">
          <h3 className="font-title text-title-md text-light-on-surface">
            Revenue by branch
          </h3>
          {branchRevenues.list.length === 0 ? (
            <p className="py-6 text-center font-body text-body-sm text-light-on-surface-variant">
              No branch data available.
            </p>
          ) : (
            <div className="flex flex-col gap-3.5 max-h-72 overflow-y-auto card-scroll pr-1">
              {branchRevenues.list.map((b) => {
                const share =
                  branchRevenues.total > 0
                    ? Math.round((b.liveRevenue / branchRevenues.total) * 100)
                    : 0;
                return (
                  <div key={b.id} className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-body-sm">
                      <span className="font-label text-label-lg text-light-on-surface">{b.name}</span>
                      <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        <AnimatedNumber value={b.liveRevenue} prefix="₹" /> (
                        <AnimatedNumber value={share} suffix="%" formatIndian={false} />)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-light-surface-container overflow-hidden">
                      <div
                        className="gsap-analytics-bar h-full bg-accent rounded-full"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="gsap-analytics-card curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3.5">
          <h3 className="font-title text-title-md text-light-on-surface">
            Revenue by apparel category
          </h3>
          {categoryTotals.length === 0 ? (
            <p className="py-6 text-center font-body text-body-sm text-light-on-surface-variant">
              No product sales recorded yet.
            </p>
          ) : (
            <div className="flex flex-col gap-3.5 max-h-72 overflow-y-auto card-scroll pr-1">
              {categoryTotals.map((cat) => (
                <div key={cat.category} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-body-sm">
                    <span className="font-label text-label-lg text-light-on-surface">
                      {cat.category}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                      <AnimatedNumber value={Math.round(cat.rev)} prefix="₹" />
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="gsap-analytics-bar h-full bg-light-primary rounded-full"
                      style={{ width: `${cat.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="gsap-analytics-card curved-card bg-light-surface border border-light-outline-variant p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Avg. Basket Value
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface tabular-nums mt-1">
            <AnimatedNumber value={Math.round(metrics.avgOrderValue)} prefix="₹" />
          </p>
        </article>
        <article className="gsap-analytics-card curved-card bg-light-surface border border-light-outline-variant p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            In-Store POS Orders
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface tabular-nums mt-1">
            <AnimatedNumber value={posCount} />
          </p>
        </article>
        <article className="gsap-analytics-card curved-card bg-light-surface border border-light-outline-variant p-4">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Online Pickup Orders
          </span>
          <p className="font-headline text-headline-lg text-light-on-surface tabular-nums mt-1">
            <AnimatedNumber value={onlineCount} />
          </p>
        </article>
      </div>
    </div>
  );
};

/* ---------------- MARKETING CAMPAIGNS & ADVANCED COUPONS ---------------- */
const CAMPAIGN_TEMPLATES: Array<{
  templateName: string;
  name: string;
  channel: Campaign['channel'];
  audience: string;
  messageBody: string;
}> = [
  {
    templateName: 'Festive VIP Drop',
    name: 'Festive Capsule VIP Preview',
    channel: 'WhatsApp',
    audience: 'VIP Member',
    messageBody: 'Early access to our seasonal handloom & knitwear capsule. Enjoy priority styling in-studio this weekend.',
  },
  {
    templateName: 'Walk-Out Win-Back',
    name: 'Restock & Fit Recovery',
    channel: 'WhatsApp',
    audience: 'Walk-Out Recovery',
    messageBody: 'Your requested size & shade just arrived back in stock! Reply to reserve at the counter for 48 hours.',
  },
  {
    templateName: 'New Arrival Preview',
    name: 'Weekend New Arrivals Dispatch',
    channel: 'Email',
    audience: 'All Customers',
    messageBody: 'Explore fresh linen shirts, tailored jackets, and scarves now live across our flagship studios.',
  },
  {
    templateName: 'Loyalty Points Reminder',
    name: 'Unredeemed Loyalty Balance',
    channel: 'In-Store',
    audience: 'Repeat',
    messageBody: 'You have reward points ready to redeem at checkout on your next visit.',
  },
];

export const MarketingScreen: React.FC = () => {
  const {
    campaigns,
    coupons,
    couponRedemptions,
    branches,
    addCampaign,
    setCampaignStatus,
    addCoupon,
    toggleCoupon,
    showToast,
  } = useRetail();

  const [tab, setTab] = useState<'campaigns' | 'coupons'>('campaigns');

  // Campaign builder state
  const [campName, setCampName] = useState('');
  const [campTemplate, setCampTemplate] = useState('Custom');
  const [campChannel, setCampChannel] = useState<Campaign['channel']>('WhatsApp');
  const [campAudience, setCampAudience] = useState('All Customers');
  const [campSchedule, setCampSchedule] = useState('');
  const [campBody, setCampBody] = useState('');
  const [savingCamp, setSavingCamp] = useState(false);

  // Coupon builder state
  const [cpnCode, setCpnCode] = useState('');
  const [cpnDesc, setCpnDesc] = useState('');
  const [cpnType, setCpnType] = useState<'percent' | 'fixed'>('percent');
  const [cpnValue, setCpnValue] = useState('15');
  const [cpnMinSpend, setCpnMinSpend] = useState('2500');
  const [cpnMaxUses, setCpnMaxUses] = useState('50');
  const [cpnBranchId, setCpnBranchId] = useState('all');
  const [cpnExpiry, setCpnExpiry] = useState('2027-03-31');
  const [savingCpn, setSavingCpn] = useState(false);

  const applyTemplate = (tpl: (typeof CAMPAIGN_TEMPLATES)[number]) => {
    setCampTemplate(tpl.templateName);
    setCampName(tpl.name);
    setCampChannel(tpl.channel);
    setCampAudience(tpl.audience);
    setCampBody(tpl.messageBody);
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campName.trim() || savingCamp) return;
    setSavingCamp(true);
    try {
      const scheduledTrim = campSchedule.trim();
      await addCampaign({
        name: campName.trim(),
        templateName: campTemplate !== 'Custom' ? campTemplate : undefined,
        channel: campChannel,
        audience: campAudience,
        messageBody: campBody.trim() || undefined,
        scheduledFor: scheduledTrim || undefined,
        status: scheduledTrim ? 'Scheduled' : 'Active',
      });
      setCampName('');
      setCampBody('');
      setCampSchedule('');
      setCampTemplate('Custom');
    } finally {
      setSavingCamp(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = cpnCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanedCode || savingCpn) return;
    if (coupons.some((c) => c.code === cleanedCode)) {
      showToast(`Coupon ${cleanedCode} already exists.`, 'warning');
      return;
    }
    setSavingCpn(true);
    try {
      await addCoupon({
        code: cleanedCode,
        description: cpnDesc.trim() || `${cleanedCode} store offer`,
        discountType: cpnType,
        value: Math.max(1, Number(cpnValue) || 10),
        minSpend: Math.max(0, Number(cpnMinSpend) || 0),
        maxUses: Number(cpnMaxUses) > 0 ? Number(cpnMaxUses) : undefined,
        branchId: cpnBranchId,
        expiresAt: cpnExpiry || '2027-12-31',
      });
      setCpnCode('');
      setCpnDesc('');
    } finally {
      setSavingCpn(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Campaigns & Coupons
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Launch WhatsApp & email campaigns from templates, schedule drops, and manage coupon limits & redemptions.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-light-surface-container-low border border-light-outline-variant p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('campaigns')}
            className={`px-4 py-1.5 rounded-lg text-label-sm font-label cursor-pointer ${
              tab === 'campaigns'
                ? 'glass-btn-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Campaigns ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('coupons')}
            className={`px-4 py-1.5 rounded-lg text-label-sm font-label cursor-pointer ${
              tab === 'coupons'
                ? 'glass-btn-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Coupons & History ({coupons.length})
          </button>
        </div>
      </div>

      {tab === 'campaigns' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Templates & Form */}
          <article className="curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
            <div>
              <h3 className="font-title text-title-md text-light-on-surface">
                Quick Campaign Templates
              </h3>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {CAMPAIGN_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.templateName}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={`px-3 py-1.5 text-[12px] font-label cursor-pointer ${
                      campTemplate === tpl.templateName
                        ? 'glass-btn-primary'
                        : 'glass-btn text-light-on-surface'
                    }`}
                  >
                    {tpl.templateName}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateCampaign} className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Campaign Name</span>
                <input
                  required
                  type="text"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  placeholder="e.g. Diwali Silk Preview"
                  className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Channel</span>
                  <AnimatedSelect<Campaign['channel']>
                    ariaLabel="Campaign channel"
                    value={campChannel}
                    onChange={setCampChannel}
                    options={[
                      { value: 'WhatsApp', label: 'WhatsApp' },
                      { value: 'Email', label: 'Email' },
                      { value: 'In-Store', label: 'In-Store POS' },
                    ]}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Audience</span>
                  <AnimatedSelect
                    ariaLabel="Target audience"
                    value={campAudience}
                    onChange={setCampAudience}
                    options={[
                      { value: 'All Customers', label: 'All Customers' },
                      { value: 'VIP Member', label: 'VIP Members' },
                      { value: 'Repeat', label: 'Repeat Buyers' },
                      { value: 'Walk-Out Recovery', label: 'Walk-Out Recovery' },
                      { value: 'Checklist Pending', label: 'Bring-List Pending' },
                    ]}
                  />
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  Schedule Date & Time (Leave blank to launch immediately)
                </span>
                <input
                  type="datetime-local"
                  value={campSchedule}
                  onChange={(e) => setCampSchedule(e.target.value)}
                  className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">Message Copy</span>
                <textarea
                  rows={3}
                  value={campBody}
                  onChange={(e) => setCampBody(e.target.value)}
                  placeholder="Write customer message or select a template above..."
                  className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={savingCamp}
                className="py-2 glass-btn-primary text-label-lg font-label disabled:opacity-50 cursor-pointer"
              >
                {savingCamp
                  ? 'Saving...'
                  : campSchedule
                  ? 'Schedule Campaign'
                  : 'Launch Campaign'}
              </button>
            </form>
          </article>

          {/* Campaign History & Lifecycle */}
          <article className="curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant overflow-hidden">
            <header className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                Campaign History & Schedule
              </h3>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {campaigns.filter((c) => c.status === 'Active').length} active
              </span>
            </header>

            {campaigns.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center gap-2">
                <MaterialIcon name="campaign" className="text-[32px] text-light-on-surface-variant" />
                <p className="font-label text-label-lg text-light-on-surface">
                  No campaigns created yet
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Pick a template on the left to launch or schedule your first customer campaign.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-light-outline-variant max-h-[34rem] overflow-y-auto card-scroll">
                {campaigns.map((camp) => (
                  <li key={camp.id} className="p-4 flex flex-col gap-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-label text-label-lg text-light-on-surface">
                          {camp.name}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {camp.channel} · Audience: {camp.audience}
                          {camp.scheduledFor ? ` · Scheduled: ${camp.scheduledFor.replace('T', ' ')}` : ''}
                        </p>
                      </div>
                      <span
                        className={`font-label text-label-sm font-semibold ${
                          camp.status === 'Active'
                            ? 'text-on-success-container'
                            : camp.status === 'Scheduled'
                            ? 'text-accent'
                            : camp.status === 'Paused'
                            ? 'text-on-warning-container'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {camp.status}
                      </span>
                    </div>

                    {camp.messageBody && (
                      <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low rounded-lg px-3 py-2">
                        {camp.messageBody}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        Sent: {camp.sentCount} · Revenue: {formatINR(camp.revenueAttributed)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {camp.status !== 'Active' && (
                          <button
                            type="button"
                            onClick={() => setCampaignStatus(camp.id, 'Active')}
                            className="px-3 py-1 glass-btn-primary text-[11px] font-label cursor-pointer"
                          >
                            Activate
                          </button>
                        )}
                        {camp.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => setCampaignStatus(camp.id, 'Paused')}
                            className="px-3 py-1 glass-btn text-[11px] font-label cursor-pointer"
                          >
                            Pause
                          </button>
                        )}
                        {camp.status !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => setCampaignStatus(camp.id, 'Completed')}
                            className="px-3 py-1 glass-btn text-[11px] font-label cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Create Coupon Form */}
            <article className="curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant p-5">
              <h3 className="font-title text-title-md text-light-on-surface mb-3">
                Create Promo Coupon
              </h3>
              <form onSubmit={handleCreateCoupon} className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Code</span>
                    <input
                      required
                      type="text"
                      value={cpnCode}
                      onChange={(e) => setCpnCode(e.target.value.toUpperCase())}
                      placeholder="FESTIVE15"
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono uppercase text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Type</span>
                    <AnimatedSelect<'percent' | 'fixed'>
                      ariaLabel="Discount type"
                      value={cpnType}
                      onChange={setCpnType}
                      options={[
                        { value: 'percent', label: '% Percentage' },
                        { value: 'fixed', label: '₹ Fixed Flat' },
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">
                      {cpnType === 'percent' ? 'Discount %' : 'Flat ₹'}
                    </span>
                    <input
                      required
                      type="number"
                      min={1}
                      value={cpnValue}
                      onChange={(e) => setCpnValue(e.target.value)}
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Min Spend ₹</span>
                    <input
                      type="number"
                      min={0}
                      value={cpnMinSpend}
                      onChange={(e) => setCpnMinSpend(e.target.value)}
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Max Uses</span>
                    <input
                      type="number"
                      min={0}
                      value={cpnMaxUses}
                      onChange={(e) => setCpnMaxUses(e.target.value)}
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Branch Scope</span>
                    <AnimatedSelect
                      ariaLabel="Coupon branch scope"
                      value={cpnBranchId}
                      onChange={setCpnBranchId}
                      options={[
                        { value: 'all', label: 'All Branches' },
                        ...branches.map((b) => ({ value: b.id, label: b.name })),
                      ]}
                    />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Expires On</span>
                    <input
                      required
                      type="date"
                      value={cpnExpiry}
                      onChange={(e) => setCpnExpiry(e.target.value)}
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface">Description</span>
                  <input
                    type="text"
                    value={cpnDesc}
                    onChange={(e) => setCpnDesc(e.target.value)}
                    placeholder="e.g. Weekend knitwear fest offer"
                    className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingCpn}
                  className="py-2 glass-btn-primary text-label-lg font-label disabled:opacity-50 cursor-pointer"
                >
                  {savingCpn ? 'Creating...' : 'Create Coupon'}
                </button>
              </form>
            </article>

            {/* Active & Expired Coupons */}
            <article className="curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant overflow-hidden">
              <header className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Coupons Ledger
                </h3>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {coupons.filter((c) => c.active).length} active
                </span>
              </header>

              {coupons.length === 0 ? (
                <p className="p-10 text-center font-body text-body-sm text-light-on-surface-variant">
                  No promo codes configured yet.
                </p>
              ) : (
                <ul className="divide-y divide-light-outline-variant max-h-96 overflow-y-auto card-scroll">
                  {coupons.map((cpn) => {
                    const scopeName =
                      !cpn.branchId || cpn.branchId === 'all'
                        ? 'All branches'
                        : branches.find((b) => b.id === cpn.branchId)?.shortName ?? cpn.branchId;
                    return (
                      <li key={cpn.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-mono-sm font-semibold text-accent">
                              {cpn.code}
                            </span>
                            <span className="font-label text-label-md text-light-on-surface">
                              {cpn.discountType === 'percent' ? `${cpn.value}% off` : `${formatINR(cpn.value)} off`}
                            </span>
                            <span className="text-[11px] font-label text-light-on-surface-variant">
                              · Min {formatINR(cpn.minSpend)} · {scopeName}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                            {cpn.description} · Used {cpn.usageCount}
                            {cpn.maxUses ? ` / ${cpn.maxUses}` : ''} · Expires {cpn.expiresAt}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleCoupon(cpn.id)}
                          className={`px-3 py-1 text-label-sm font-label cursor-pointer ${
                            cpn.active
                              ? 'glass-btn-primary'
                              : 'glass-btn text-light-on-surface-variant'
                          }`}
                        >
                          {cpn.active ? 'Active' : 'Paused'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          </div>

          {/* Coupon Redemption History */}
          <article className="curved-card bg-light-surface border border-light-outline-variant overflow-hidden">
            <header className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                Coupon Redemption History ({couponRedemptions.length})
              </h3>
            </header>
            {couponRedemptions.length === 0 ? (
              <p className="p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                Redemptions appear automatically when coupons are applied at POS checkout.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto card-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Code</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Order</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Customer</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Date</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">Saved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {couponRedemptions.map((red) => (
                      <tr key={red.id}>
                        <td className="px-4 py-2.5 font-mono text-mono-sm text-accent">{red.code}</td>
                        <td className="px-4 py-2.5 font-mono text-mono-sm text-light-on-surface">{red.orderNumber}</td>
                        <td className="px-4 py-2.5 font-body text-body-sm text-light-on-surface">{red.customerName}</td>
                        <td className="px-4 py-2.5 font-body text-body-sm text-light-on-surface-variant">{red.redeemedDate ?? '-'}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-mono-sm text-on-success-container tabular-nums">
                          {formatINR(red.discountSaved)}
                        </td>
                      </tr>
                    ))}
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

/* ---------------- LOYALTY PROGRAMME & REFERRALS ---------------- */
export const LoyaltyReferralsScreen: React.FC = () => {
  const {
    customers,
    rewards,
    loyaltyTransactions,
    referrals,
    settings,
    addReward,
    toggleReward,
    redeemRewardForCustomer,
    adjustCustomerPoints,
    createReferral,
    markReferralStatus,
    setActiveNav,
    showToast,
  } = useRetail();

  const [tab, setTab] = useState<'loyalty' | 'referrals'>('loyalty');

  // Reward creation
  const [rewTitle, setRewTitle] = useState('');
  const [rewPoints, setRewPoints] = useState('200');
  const [rewDiscount, setRewDiscount] = useState('1000');
  const [rewDesc, setRewDesc] = useState('');
  const [redeemCustId, setRedeemCustId] = useState(customers[0]?.id ?? '');

  // Manual points adjustment
  const [adjCustId, setAdjCustId] = useState(customers[0]?.id ?? '');
  const [adjPoints, setAdjPoints] = useState('100');
  const [adjNote, setAdjNote] = useState('Goodwill / Birthday bonus');

  // Referral creation
  const [refCustId, setRefCustId] = useState(customers[0]?.id ?? '');
  const [refereeName, setRefereeName] = useState('');
  const [refereePhone, setRefereePhone] = useState('');
  const [refPoints, setRefPoints] = useState('250');

  React.useEffect(() => {
    if (customers.length > 0) {
      if (!customers.some((c) => c.id === redeemCustId)) setRedeemCustId(customers[0].id);
      if (!customers.some((c) => c.id === adjCustId)) setAdjCustId(customers[0].id);
      if (!customers.some((c) => c.id === refCustId)) setRefCustId(customers[0].id);
    }
  }, [customers, redeemCustId, adjCustId, refCustId]);

  const referralStats = useMemo(() => {
    const converted = referrals.filter((r) => r.status !== 'Pending').length;
    const revenue = referrals.reduce((sum, r) => sum + (r.revenueGenerated ?? 0), 0);
    const pointsIssued = referrals
      .filter((r) => r.status === 'Rewarded')
      .reduce((sum, r) => sum + r.rewardPoints, 0);
    return { total: referrals.length, converted, revenue, pointsIssued };
  }, [referrals]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-lg text-light-on-surface">
            Loyalty & Referral Programme
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Manage reward catalogues, instant point redemptions, and customer referral conversions.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-light-surface-container-low border border-light-outline-variant p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('loyalty')}
            className={`px-4 py-1.5 rounded-lg text-label-sm font-label cursor-pointer ${
              tab === 'loyalty'
                ? 'glass-btn-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Loyalty Catalogue ({rewards.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('referrals')}
            className={`px-4 py-1.5 rounded-lg text-label-sm font-label cursor-pointer ${
              tab === 'referrals'
                ? 'glass-btn-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Referral Tracker ({referrals.length})
          </button>
        </div>
      </div>

      {/* Rules strip */}
      <div className="curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Earn Rate</p>
            <p className="font-title text-title-md text-light-on-surface tabular-nums">
              {settings.loyaltyPointsPerHundred} pts / ₹100 spent
            </p>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Redemption Value</p>
            <p className="font-title text-title-md text-accent tabular-nums">
              1 pt = ₹{settings.loyaltyPointValueINR ?? 5}
            </p>
          </div>
          <div>
            <p className="font-label text-label-sm text-light-on-surface-variant">Active Members</p>
            <p className="font-title text-title-md text-light-on-surface tabular-nums">
              {customers.length}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          className="px-3.5 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
        >
          Configure Point Rules
        </button>
      </div>

      {tab === 'loyalty' ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Add Reward + Manual Adjustment */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <article className="curved-card bg-light-surface border border-light-outline-variant p-5">
                <h3 className="font-title text-title-md text-light-on-surface mb-3">
                  Add Loyalty Reward
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!rewTitle.trim()) return;
                    await addReward({
                      title: rewTitle.trim(),
                      pointsCost: Math.max(10, Number(rewPoints) || 100),
                      discountValueINR: Math.max(50, Number(rewDiscount) || 500),
                      description: rewDesc.trim() || undefined,
                    });
                    setRewTitle('');
                    setRewDesc('');
                  }}
                  className="flex flex-col gap-3"
                >
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Reward Title</span>
                    <input
                      required
                      type="text"
                      value={rewTitle}
                      onChange={(e) => setRewTitle(e.target.value)}
                      placeholder="e.g. ₹1,000 Silk Voucher"
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface">Points Cost</span>
                      <input
                        required
                        type="number"
                        min={10}
                        value={rewPoints}
                        onChange={(e) => setRewPoints(e.target.value)}
                        className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface">Value (₹)</span>
                      <input
                        required
                        type="number"
                        min={10}
                        value={rewDiscount}
                        onChange={(e) => setRewDiscount(e.target.value)}
                        className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Perk Notes</span>
                    <input
                      type="text"
                      value={rewDesc}
                      onChange={(e) => setRewDesc(e.target.value)}
                      placeholder="Complimentary gift wrap & express tailoring"
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                  <button type="submit" className="py-2 glass-btn-primary text-label-md font-label cursor-pointer">
                    Add to Catalogue
                  </button>
                </form>
              </article>

              <article className="curved-card bg-light-surface border border-light-outline-variant p-5">
                <h3 className="font-title text-title-md text-light-on-surface mb-3">
                  Manual Points Adjustment
                </h3>
                {customers.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Add customers first to adjust loyalty balances.
                  </p>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!adjCustId) return;
                      await adjustCustomerPoints(adjCustId, Number(adjPoints) || 0, adjNote);
                    }}
                    className="flex flex-col gap-2.5"
                  >
                    <AnimatedSelect
                      ariaLabel="Select customer to adjust points"
                      value={adjCustId}
                      onChange={setAdjCustId}
                      options={customers.map((c) => ({
                        value: c.id,
                        label: c.name,
                        sublabel: `${c.loyaltyPoints} pts`,
                      }))}
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        value={adjPoints}
                        onChange={(e) => setAdjPoints(e.target.value)}
                        placeholder="+100 or -50"
                        className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={adjNote}
                        onChange={(e) => setAdjNote(e.target.value)}
                        placeholder="Reason"
                        className="col-span-2 px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                      />
                    </div>
                    <button type="submit" className="py-2 glass-btn text-label-md font-label text-light-on-surface cursor-pointer">
                      Update Customer Balance
                    </button>
                  </form>
                )}
              </article>
            </div>

            {/* Reward Catalogue & Instant Redemption */}
            <article className="curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant overflow-hidden">
              <header className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Reward Catalogue & Instant Redemption
                </h3>
                {customers.length > 0 && (
                  <div className="w-52">
                    <AnimatedSelect
                      ariaLabel="Customer redeeming reward"
                      value={redeemCustId}
                      onChange={setRedeemCustId}
                      buttonClassName="py-1.5"
                      options={customers.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.loyaltyPoints} pts)`,
                      }))}
                    />
                  </div>
                )}
              </header>

              {rewards.length === 0 ? (
                <p className="p-8 text-center font-body text-body-sm text-light-on-surface-variant">
                  Create your first reward perk on the left.
                </p>
              ) : (
                <ul className="divide-y divide-light-outline-variant max-h-96 overflow-y-auto card-scroll">
                  {rewards.map((rew) => (
                    <li key={rew.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-label text-label-lg text-light-on-surface">{rew.title}</p>
                        <p className="font-mono text-mono-sm text-accent tabular-nums">
                          {rew.pointsCost} pts · Worth {formatINR(rew.discountValueINR)} · {rew.redemptionCount} redeemed
                        </p>
                        {rew.description && (
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {rew.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleReward(rew.id)}
                          className="px-3 py-1 glass-btn text-label-sm font-label cursor-pointer"
                        >
                          {rew.active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          disabled={!rew.active || !redeemCustId}
                          onClick={() => redeemRewardForCustomer(redeemCustId, rew.id)}
                          className="px-3.5 py-1 glass-btn-primary text-label-sm font-label disabled:opacity-45 cursor-pointer"
                        >
                          Redeem
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </div>

          {/* Loyalty Transaction Ledger */}
          <article className="curved-card bg-light-surface border border-light-outline-variant overflow-hidden">
            <header className="px-5 py-4 border-b border-light-outline-variant">
              <h3 className="font-title text-title-md text-light-on-surface">
                Points Transaction Ledger ({loyaltyTransactions.length})
              </h3>
            </header>
            {loyaltyTransactions.length === 0 ? (
              <p className="p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                Points earned, redeemed, and referral rewards will log here automatically.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto card-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Customer</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Type</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Note</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant">Date</th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface-variant text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {loyaltyTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-2.5 font-label text-label-md text-light-on-surface">{tx.customerName}</td>
                        <td className="px-4 py-2.5 font-body text-body-sm text-light-on-surface-variant">{tx.type}</td>
                        <td className="px-4 py-2.5 font-body text-body-sm text-light-on-surface-variant">{tx.note}</td>
                        <td className="px-4 py-2.5 font-body text-body-sm text-light-on-surface-variant">{tx.displayDate ?? '-'}</td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono text-mono-sm font-semibold tabular-nums ${
                            tx.points >= 0 ? 'text-on-success-container' : 'text-on-danger-container'
                          }`}
                        >
                          {tx.points >= 0 ? `+${tx.points}` : tx.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
              <p className="font-label text-label-sm text-light-on-surface-variant">Total Referrals</p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                {referralStats.total}
              </p>
            </article>
            <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
              <p className="font-label text-label-sm text-light-on-surface-variant">Converted</p>
              <p className="font-headline text-headline-md text-on-success-container tabular-nums mt-1">
                {referralStats.converted}
              </p>
            </article>
            <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
              <p className="font-label text-label-sm text-light-on-surface-variant">Referral Revenue</p>
              <p className="font-headline text-headline-md text-accent tabular-nums mt-1">
                {formatINR(referralStats.revenue)}
              </p>
            </article>
            <article className="curved-card bg-light-surface border border-light-outline-variant p-4">
              <p className="font-label text-label-sm text-light-on-surface-variant">Points Issued</p>
              <p className="font-headline text-headline-md text-light-on-surface tabular-nums mt-1">
                {referralStats.pointsIssued}
              </p>
            </article>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <article className="curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
              <h3 className="font-title text-title-md text-light-on-surface">
                Log New Customer Referral
              </h3>
              {customers.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Add customers first so each member receives a unique referral code.
                </p>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!refCustId || !refereeName.trim()) return;
                    await createReferral({
                      referrerCustomerId: refCustId,
                      refereeName: refereeName.trim(),
                      refereePhone: refereePhone.trim() || undefined,
                      rewardPoints: Math.max(10, Number(refPoints) || 250),
                    });
                    setRefereeName('');
                    setRefereePhone('');
                  }}
                  className="flex flex-col gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Referrer Member</span>
                    <AnimatedSelect
                      ariaLabel="Select referrer"
                      value={refCustId}
                      onChange={setRefCustId}
                      options={customers.map((c) => ({
                        value: c.id,
                        label: c.name,
                        sublabel: c.referralCode ?? 'Auto code',
                      }))}
                    />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface">Friend / Referee Name</span>
                    <input
                      required
                      type="text"
                      value={refereeName}
                      onChange={(e) => setRefereeName(e.target.value)}
                      placeholder="e.g. Rohan Kapoor"
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-accent focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface">Friend Phone</span>
                      <input
                        type="text"
                        value={refereePhone}
                        onChange={(e) => setRefereePhone(e.target.value)}
                        placeholder="+91 98..."
                        className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface focus:border-accent focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface">Reward Points</span>
                      <input
                        type="number"
                        min={10}
                        value={refPoints}
                        onChange={(e) => setRefPoints(e.target.value)}
                        className="px-3 py-2 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono tabular-nums text-light-on-surface focus:border-accent focus:outline-none"
                      />
                    </label>
                  </div>
                  <button type="submit" className="py-2 glass-btn-primary text-label-md font-label cursor-pointer">
                    Create Referral Invite
                  </button>
                </form>
              )}

              {customers.length > 0 && (
                <div className="pt-3 border-t border-light-outline-variant">
                  <p className="font-label text-label-sm text-light-on-surface-variant mb-2">
                    Customer Referral Codes (Tap to Copy)
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto card-scroll">
                    {customers.slice(0, 12).map((c) => {
                      const code = c.referralCode ?? c.name.slice(0, 4).toUpperCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(code).catch(() => {});
                            showToast(`Copied referral code ${code} (${c.name}).`, 'success');
                          }}
                          className="px-2.5 py-1 glass-btn text-[11px] font-mono cursor-pointer"
                        >
                          {c.name.split(' ')[0]} · {code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>

            <article className="curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant overflow-hidden">
              <header className="px-5 py-4 border-b border-light-outline-variant">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Referral Conversion Ledger
                </h3>
              </header>
              {referrals.length === 0 ? (
                <p className="p-10 text-center font-body text-body-sm text-light-on-surface-variant">
                  No referrals tracked yet. Create an invite or apply a referral code at POS checkout.
                </p>
              ) : (
                <ul className="divide-y divide-light-outline-variant max-h-96 overflow-y-auto card-scroll">
                  {referrals.map((ref) => (
                    <li key={ref.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-label text-label-lg text-light-on-surface">
                          {ref.referrerName} → {ref.refereeName}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">
                          Code: {ref.referralCode} · Reward: {ref.rewardPoints} pts
                          {ref.revenueGenerated ? ` · Rev ${formatINR(ref.revenueGenerated)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-label text-label-sm font-semibold ${
                            ref.status === 'Rewarded'
                              ? 'text-on-success-container'
                              : ref.status === 'Converted'
                              ? 'text-accent'
                              : 'text-on-warning-container'
                          }`}
                        >
                          {ref.status}
                        </span>
                        {ref.status !== 'Rewarded' && (
                          <button
                            type="button"
                            onClick={() => markReferralStatus(ref.id, 'Rewarded')}
                            className="px-3 py-1 glass-btn-primary text-[11px] font-label cursor-pointer"
                          >
                            Mark Rewarded
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </div>
        </div>
      )}
    </div>
  );
};
