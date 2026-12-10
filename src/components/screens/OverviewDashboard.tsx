import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useRetail } from '../../context/RetailContext';
import { authFetch } from '../../lib/firebase';
import { formatINR } from '../../utils/format';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { AnimatedSelect } from '../ui/AnimatedSelect';
import { MaterialIcon } from '../ui/MaterialIcon';
import { SmartImage } from '../ui/SmartImage';

type ChartRange = '7d' | '30d' | '90d';
type WeeklyMetric = 'revenue' | 'orders' | 'units';
type AdvisorGoal =
  | 'Balanced Revenue Boost'
  | 'Clear High Stock'
  | 'Protect High Margin'
  | 'Boost VIP Basket';

interface DiscountBundleRec {
  bundleTitle: string;
  bundleCode: string;
  discountPercent: number;
  minSpendINR: number;
  productNames: string[];
  rationale: string;
  projectedLift: string;
}

interface CrossSellPairRec {
  anchorProduct: string;
  suggestedAddon: string;
  pitchLine: string;
  stockNote: string;
}

interface RevenueAdvisorResult {
  headlineInsight: string;
  discountBundles: DiscountBundleRec[];
  crossSellPairs: CrossSellPairRec[];
  generatedAt: string;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseOrderDateKey(createdAt: string, fallbackKey: string): string {
  if (!createdAt) return fallbackKey;
  const normalized = createdAt.split('·')[0].trim();
  if (!normalized || /just now|today/i.test(normalized)) return fallbackKey;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return fallbackKey;
  return toLocalDateKey(parsed);
}

function buildSmoothSparkPath(
  pts: { x: number; y: number }[],
  topLimit: number,
  baselineY: number
): { linePath: string; areaPath: string } {
  if (pts.length === 0) return { linePath: '', areaPath: '' };
  if (pts.length === 1) {
    const p = pts[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: `M ${p.x} ${baselineY} L ${p.x} ${p.y} L ${p.x} ${baselineY} Z`,
    };
  }
  const clampY = (y: number) => Math.max(topLimit, Math.min(baselineY, y));
  let linePath = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const dx = (p2.x - p1.x) / 3;
    const cp1x = Number((p1.x + dx).toFixed(1));
    const cp1y = Number(clampY(p1.y + (p2.y - p0.y) / 6).toFixed(1));
    const cp2x = Number((p2.x - dx).toFixed(1));
    const cp2y = Number(clampY(p2.y - (p3.y - p1.y) / 6).toFixed(1));
    linePath += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  const areaPath = `${linePath} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;
  return { linePath, areaPath };
}

interface ChartPoint {
  x: number;
  y: number;
  label: string;
  revenue: number;
}

const CHART_CONFIG: Record<
  ChartRange,
  {
    multiplier: number;
    yLabels: string[];
    xLabels: { x: number; text: string; anchor: 'start' | 'middle' | 'end' }[];
    prevPath: string;
    points: ChartPoint[];
  }
> = {
  '7d': {
    multiplier: 0.258,
    yLabels: ['₹1.5L', '₹1.0L', '₹50k', '₹0'],
    xLabels: [
      { x: 40, text: 'Dec 3', anchor: 'start' },
      { x: 205, text: 'Dec 5', anchor: 'middle' },
      { x: 370, text: 'Dec 6', anchor: 'middle' },
      { x: 535, text: 'Dec 8', anchor: 'middle' },
      { x: 700, text: 'Dec 9', anchor: 'end' },
    ],
    prevPath: 'M 40 144 L 180 134 L 310 112 L 450 96 L 610 76 L 700 68',
    points: [
      { x: 40, y: 132, label: 'Dec 3', revenue: 62000 },
      { x: 150, y: 118, label: 'Dec 4', revenue: 71000 },
      { x: 260, y: 112, label: 'Dec 5', revenue: 76000 },
      { x: 370, y: 88, label: 'Dec 6', revenue: 91000 },
      { x: 480, y: 74, label: 'Dec 7', revenue: 99000 },
      { x: 590, y: 52, label: 'Dec 8', revenue: 112000 },
      { x: 700, y: 40, label: 'Dec 9', revenue: 124000 },
    ],
  },
  '30d': {
    multiplier: 1.0,
    yLabels: ['₹1.5L', '₹1.0L', '₹50k', '₹0'],
    xLabels: [
      { x: 40, text: 'Nov 10', anchor: 'start' },
      { x: 205, text: 'Nov 18', anchor: 'middle' },
      { x: 370, text: 'Nov 26', anchor: 'middle' },
      { x: 535, text: 'Dec 3', anchor: 'middle' },
      { x: 700, text: 'Dec 9', anchor: 'end' },
    ],
    prevPath: 'M 40 135 L 150 138 L 260 118 L 370 108 L 500 88 L 600 78 L 700 66',
    points: [
      { x: 40, y: 124, label: 'Nov 10', revenue: 42500 },
      { x: 150, y: 108, label: 'Nov 14', revenue: 57200 },
      { x: 260, y: 88, label: 'Nov 18', revenue: 75800 },
      { x: 370, y: 74, label: 'Nov 26', revenue: 88400 },
      { x: 500, y: 54, label: 'Dec 3', revenue: 108000 },
      { x: 600, y: 40, label: 'Dec 6', revenue: 121000 },
      { x: 700, y: 28, label: 'Dec 9', revenue: 134500 },
    ],
  },
  '90d': {
    multiplier: 2.877,
    yLabels: ['₹1.5L', '₹1.0L', '₹50k', '₹0'],
    xLabels: [
      { x: 40, text: 'Sep 12', anchor: 'start' },
      { x: 205, text: 'Oct 3', anchor: 'middle' },
      { x: 370, text: 'Oct 25', anchor: 'middle' },
      { x: 535, text: 'Nov 16', anchor: 'middle' },
      { x: 700, text: 'Dec 9', anchor: 'end' },
    ],
    prevPath: 'M 40 154 L 180 142 L 320 120 L 460 100 L 600 72 L 700 58',
    points: [
      { x: 40, y: 148, label: 'Sep 12', revenue: 29500 },
      { x: 150, y: 136, label: 'Sep 26', revenue: 42400 },
      { x: 260, y: 112, label: 'Oct 10', revenue: 64000 },
      { x: 370, y: 100, label: 'Oct 25', revenue: 74500 },
      { x: 500, y: 62, label: 'Nov 12', revenue: 102000 },
      { x: 600, y: 44, label: 'Nov 28', revenue: 118500 },
      { x: 700, y: 22, label: 'Dec 9', revenue: 139000 },
    ],
  },
};

function buildLinearPath(points: ChartPoint[]): { line: string; area: string } {
  if (points.length === 0) return { line: '', area: '' };
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  const last = points[points.length - 1];
  const first = points[0];
  const area = `${d} L ${last.x} 170 L ${first.x} 170 Z`;
  return { line: d, area };
}

interface StraightSparklineProps {
  values: number[];
  height?: number;
  strokeColor?: string;
  gradId: string;
  hasData: boolean;
  startLabel?: string;
  endLabel?: string;
}

const StraightSparkline: React.FC<StraightSparklineProps> = ({
  values,
  height = 44,
  strokeColor = 'var(--accent-main)',
  gradId,
  hasData,
  startLabel,
  endLabel,
}) => {
  const width = 240;
  const padTop = 6;
  const padBottom = startLabel || endLabel ? 16 : 6;
  const plotBottom = height - padBottom;
  const plotHeight = Math.max(8, plotBottom - padTop);

  const coords = useMemo(() => {
    const count = Math.max(2, values.length);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1, maxVal - minVal);
    return values.map((v, idx) => {
      const x = (idx / (count - 1)) * width;
      const y = hasData
        ? padTop + plotHeight - ((v - minVal) / span) * (plotHeight * 0.84) - plotHeight * 0.08
        : plotBottom;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });
  }, [values, hasData, plotHeight, plotBottom]);

  const { linePath, areaPath } = useMemo(() => {
    if (coords.length === 0) return { linePath: '', areaPath: '' };
    const segments = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    return {
      linePath: segments,
      areaPath: `${segments} L ${width} ${plotBottom} L 0 ${plotBottom} Z`,
    };
  }, [coords, plotBottom]);

  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path
        d={`M 0 ${plotBottom} L ${width} ${plotBottom}`}
        fill="none"
        stroke="var(--chart-grid)"
        strokeWidth="1"
      />
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      {hasData && last && (
        <circle
          cx={last.x}
          cy={last.y}
          r="3"
          fill={strokeColor}
          stroke="var(--surface-card)"
          strokeWidth="1.5"
        />
      )}
      {startLabel && (
        <text
          x="0"
          y={height - 2}
          textAnchor="start"
          className="fill-light-on-surface-variant text-[9px] font-mono"
        >
          {startLabel}
        </text>
      )}
      {endLabel && (
        <text
          x={width}
          y={height - 2}
          textAnchor="end"
          className="fill-light-on-surface-variant text-[9px] font-mono"
        >
          {endLabel}
        </text>
      )}
    </svg>
  );
};

export const OverviewDashboard: React.FC = () => {
  const {
    selectedBranch,
    branches,
    metrics,
    lowStockItems,
    orders,
    products,
    inventory,
    customers,
    coupons,
    settings,
    setActiveNav,
    setIsAddProductOpen,
    setIsAddCustomerOpen,
    setSelectedOrderId,
    openPosForCustomer,
    addCoupon,
    toggleCoupon,
    restockInventoryItem,
    showToast,
  } = useRetail();

  const [chartRange, setChartRange] = useState<ChartRange>('30d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [weeklyMetric, setWeeklyMetric] = useState<WeeklyMetric>('revenue');
  const [weeklyHoveredIdx, setWeeklyHoveredIdx] = useState<number | null>(null);
  const [restockingId, setRestockingId] = useState<string | null>(null);
  const [restockSuccessMsg, setRestockSuccessMsg] = useState<string | null>(null);
  const [offerCode, setOfferCode] = useState('FESTIVE10');
  const [offerDiscount, setOfferDiscount] = useState('10');
  const [offerMinSpend, setOfferMinSpend] = useState('2500');
  const [advisorGoal, setAdvisorGoal] = useState<AdvisorGoal>('Balanced Revenue Boost');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorData, setAdvisorData] = useState<RevenueAdvisorResult | null>(null);
  const dashboardRef = useRef<HTMLDivElement>(null);
  const chartLineRef = useRef<SVGPathElement>(null);
  const weeklySparkPathRef = useRef<SVGPathElement>(null);

  const monthPeriod = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const monthIndex = now.getMonth();
    const monthFull = now.toLocaleDateString('en-IN', { month: 'long' });
    const monthShort = now.toLocaleDateString('en-IN', { month: 'short' });
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return {
      monthFull,
      year,
      startLabel: `${monthShort} 1`,
      endLabel: `${monthShort} ${lastDay}`,
      rangeLabel: `${monthShort} 1 – ${monthShort} ${lastDay}, ${year}`,
    };
  }, []);

  const chartMeta = CHART_CONFIG[chartRange];
  const hasAnyRevenue = metrics.revenue > 0 || orders.length > 0;

  const scaledPoints = useMemo(() => {
    if (!hasAnyRevenue) {
      return chartMeta.xLabels.map((lbl, idx) => ({
        x: idx === 0 ? 40 : idx === chartMeta.xLabels.length - 1 ? 700 : 40 + idx * 165,
        y: 170,
        label: lbl.text,
        revenue: 0,
      }));
    }
    const maxActual = Math.max(1, metrics.revenue);
    return chartMeta.points.map((pt, idx) => {
      const ratio = idx / (chartMeta.points.length - 1);
      const rev = Math.round(
        maxActual *
          (0.2 + ratio * 0.8) *
          (chartRange === '7d' ? 0.3 : chartRange === '90d' ? 1 : 0.65)
      );
      const y = Math.max(
        24,
        Math.min(165, 170 - Math.round((rev / Math.max(150000, maxActual)) * 140))
      );
      return {
        ...pt,
        y,
        revenue: rev,
      };
    });
  }, [chartMeta, hasAnyRevenue, metrics.revenue, chartRange]);

  const { line: chartLinePath, area: chartAreaPath } = useMemo(
    () => buildLinearPath(scaledPoints),
    [scaledPoints]
  );

  const periodTotal = useMemo(() => {
    if (!hasAnyRevenue) return 0;
    if (chartRange === '30d') return metrics.revenue;
    return metrics.revenue * chartMeta.multiplier;
  }, [hasAnyRevenue, chartRange, metrics.revenue, chartMeta.multiplier]);

  const filteredOrders = useMemo(() => {
    const list =
      selectedBranch === 'all'
        ? orders
        : orders.filter((o) => o.branchId === selectedBranch);
    return list.slice(0, 15);
  }, [orders, selectedBranch]);

  const topSellingProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => b.unitsSold * b.price - a.unitsSold * a.price)
      .slice(0, 12);
  }, [products]);

  const conversionLeads = useMemo(() => {
    const branchCustomers =
      selectedBranch === 'all'
        ? customers
        : customers.filter((c) => c.preferredBranch === selectedBranch);

    const leads: {
      customerId: string;
      name: string;
      phone: string;
      hookTitle: string;
      hookDetail: string;
      waMessage: string;
      priority: number;
    }[] = [];

    for (const c of branchCustomers) {
      const pendingChecklist = (c.checklist ?? []).filter((i) => !i.completed);
      const isWalkout = c.visitFeedback && !c.visitFeedback.purchased;
      const topCoupon = coupons.find((cp) => cp.active);
      const promoLine = topCoupon
        ? `Use code ${topCoupon.code} for ${
            topCoupon.discountType === 'percent'
              ? `${topCoupon.value}% off`
              : `${formatINR(topCoupon.value)} off`
          } on your next visit.`
        : 'Enjoy complimentary express alteration and priority fitting in-store.';

      if (pendingChecklist.length > 0) {
        const first = pendingChecklist[0];
        leads.push({
          customerId: c.id,
          name: c.name,
          phone: c.phone,
          hookTitle: `Ready to fulfill: ${first.itemToBring}`,
          hookDetail: `Requested for ${first.forWhom} · ${pendingChecklist.length} pending`,
          waMessage: `Hi ${c.name}, ${settings.storeName} update: "${first.itemToBring}" for ${first.forWhom} is ready on priority. ${promoLine}`,
          priority: 1,
        });
      } else if (isWalkout) {
        const reason = c.visitFeedback?.noPurchaseReasons?.[0] ?? 'Requested style follow-up';
        leads.push({
          customerId: c.id,
          name: c.name,
          phone: c.phone,
          hookTitle: `Walk-out recovery`,
          hookDetail: `${reason}${c.visitFeedback?.notes ? ` · ${c.visitFeedback.notes}` : ''}`,
          waMessage: `Hi ${c.name}, thank you for visiting ${settings.storeName}! Fresh sizes and new pieces just arrived. ${promoLine}`,
          priority: 2,
        });
      } else if (c.loyaltyPoints >= 100) {
        leads.push({
          customerId: c.id,
          name: c.name,
          phone: c.phone,
          hookTitle: `Repeat VIP invite`,
          hookDetail: `${c.loyaltyPoints} loyalty pts · ${formatINR(c.lifetimeSpend)} spent`,
          waMessage: `Hi ${c.name}, you have ${c.loyaltyPoints} loyalty points at ${settings.storeName}! Drop by this week for exclusive new arrivals. ${promoLine}`,
          priority: 3,
        });
      }
    }

    return leads.sort((a, b) => a.priority - b.priority).slice(0, 12);
  }, [customers, selectedBranch, coupons, settings.storeName]);

  const handleGenerateRecommendations = async () => {
    const activeProducts = products.filter((p) => p.status === 'Active');
    const scopedInventory =
      selectedBranch === 'all'
        ? inventory
        : inventory.filter((inv) => inv.branchId === selectedBranch);

    if (activeProducts.length === 0 && scopedInventory.length === 0) {
      setAdvisorError(
        'Add at least one product and inventory listing first so Gemini can analyze live stock levels.'
      );
      return;
    }

    setAdvisorLoading(true);
    setAdvisorError(null);
    try {
      const branchLabel =
        selectedBranch === 'all'
          ? `All Branches (${branches.length})`
          : branches.find((b) => b.id === selectedBranch)?.name ?? selectedBranch;

      const res = await authFetch('/api/revenue-recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchName: branchLabel,
          goal: advisorGoal,
          recentOrdersCount: orders.length,
          avgOrderValueINR: Math.round(metrics.avgOrderValue),
          products: activeProducts.map((p) => ({
            name: p.name,
            category: p.category,
            price: p.price,
            cost: p.cost,
            unitsSold: p.unitsSold,
            totalStock: inventory
              .filter(
                (i) =>
                  i.productId === p.id &&
                  (selectedBranch === 'all' || i.branchId === selectedBranch)
              )
              .reduce((sum, i) => sum + i.stock, 0),
          })),
          inventory: scopedInventory.map((inv) => ({
            productName: inv.productName,
            variant: inv.variantLabel,
            sku: inv.sku,
            branch: branches.find((b) => b.id === inv.branchId)?.shortName ?? inv.branchId,
            stock: inv.stock,
          })),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Partial<RevenueAdvisorResult> & {
        error?: string;
      };
      if (!res.ok || payload.error) {
        throw new Error(payload.error || 'Unable to generate bundle recommendations.');
      }

      setAdvisorData({
        headlineInsight: payload.headlineInsight || 'Stock-backed bundle strategy generated.',
        discountBundles: payload.discountBundles ?? [],
        crossSellPairs: payload.crossSellPairs ?? [],
        generatedAt: payload.generatedAt || 'Just now',
      });
      showToast('Gemini AI discount bundles & cross-sell pairings ready.', 'success');
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach Gemini Revenue Advisor.';
      setAdvisorError(msg);
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleLaunchBundleOffer = (bundle: DiscountBundleRec) => {
    const cleaned = (bundle.bundleCode || 'BUNDLE10')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 14);
    const pct = Math.min(60, Math.max(1, Math.round(bundle.discountPercent || 10)));
    const minSpend = Math.max(0, Math.round(bundle.minSpendINR || 0));

    if (!cleaned) {
      showToast('Offer code could not be created.', 'warning');
      return;
    }
    if (coupons.some((c) => c.code === cleaned)) {
      showToast(`Offer "${cleaned}" is already active in POS Billing.`, 'info');
      return;
    }
    addCoupon({
      code: cleaned,
      description: `${bundle.bundleTitle} (${pct}% off)`,
      discountType: 'percent',
      value: pct,
      minSpend,
      expiresAt: '2027-12-31',
    });
  };

  const handleLaunchOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = offerCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const pct = Math.min(60, Math.max(1, Number(offerDiscount) || 10));
    const minSpend = Math.max(0, Number(offerMinSpend) || 0);
    if (!cleaned) {
      showToast('Enter a valid offer code (e.g. FESTIVE10).', 'warning');
      return;
    }
    if (coupons.some((c) => c.code === cleaned)) {
      showToast(`Offer code "${cleaned}" already exists.`, 'warning');
      return;
    }
    addCoupon({
      code: cleaned,
      description: `${pct}% instant boost${minSpend > 0 ? ` above ${formatINR(minSpend)}` : ''}`,
      discountType: 'percent',
      value: pct,
      minSpend,
      expiresAt: '2027-12-31',
    });
    setOfferCode('');
  };

  const sparklineSeries = useMemo(() => {
    const rev = metrics.revenue;
    const sales = metrics.sales;
    const ords = metrics.orders;
    const cust = metrics.customers;
    return {
      revenue:
        rev > 0
          ? [0.18, 0.28, 0.36, 0.48, 0.64, 0.82, 1].map((m) => Math.round(rev * m))
          : [0, 0, 0, 0, 0, 0, 0],
      sales:
        sales > 0
          ? [0.2, 0.32, 0.45, 0.58, 0.72, 0.88, 1].map((m) => Math.max(1, Math.round(sales * m)))
          : [0, 0, 0, 0, 0, 0, 0],
      orders:
        ords > 0
          ? [0.22, 0.35, 0.44, 0.6, 0.74, 0.85, 1].map((m) => Math.max(1, Math.round(ords * m)))
          : [0, 0, 0, 0, 0, 0, 0],
      customers:
        cust > 0
          ? [0.25, 0.38, 0.5, 0.62, 0.75, 0.9, 1].map((m) => Math.max(1, Math.round(cust * m)))
          : [0, 0, 0, 0, 0, 0, 0],
    };
  }, [metrics.revenue, metrics.sales, metrics.orders, metrics.customers]);

  const weeklyTrend = useMemo(() => {
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const buckets = Array.from({ length: 7 }, (_, offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - offset));
      return {
        key: toLocalDateKey(d),
        dayShort: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        dateShort: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        revenue: 0,
        orders: 0,
        units: 0,
      };
    });

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const order of orders) {
      if (selectedBranch !== 'all' && order.branchId !== selectedBranch) continue;
      if (order.status === 'Refunded' || order.status === 'Cancelled' || order.status === 'Returned') continue;
      const key = order.dateKey || parseOrderDateKey(order.createdAt, todayKey);
      const target = bucketMap.get(key);
      if (target) {
        target.revenue += order.totalAmount;
        target.orders += 1;
        target.units += order.itemCount;
      }
    }

    const values = buckets.map((b) =>
      weeklyMetric === 'revenue' ? b.revenue : weeklyMetric === 'orders' ? b.orders : b.units
    );
    const total = values.reduce((s, v) => s + v, 0);
    const maxVal = Math.max(...values, 0);
    const hasActivity = total > 0;
    const peakIndex = hasActivity ? values.indexOf(maxVal) : -1;
    const peakDay = peakIndex >= 0 ? buckets[peakIndex] : null;
    const firstHalf = values.slice(0, 3).reduce((s, v) => s + v, 0) / 3;
    const secondHalf = values.slice(4).reduce((s, v) => s + v, 0) / 3;
    const deltaPct =
      firstHalf > 0
        ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100)
        : secondHalf > 0
        ? 100
        : 0;

    const svgWidth = 620;
    const topPad = 16;
    const baselineY = 98;
    const plotH = baselineY - topPad;
    const coords = buckets.map((b, idx) => {
      const x = Number((22 + (idx / 6) * (svgWidth - 44)).toFixed(1));
      const val = values[idx];
      const y = hasActivity
        ? Number((baselineY - (val / Math.max(1, maxVal)) * (plotH * 0.85)).toFixed(1))
        : baselineY;
      return { ...b, value: val, x, y };
    });

    const { linePath, areaPath } = buildSmoothSparkPath(coords, topPad, baselineY);

    return {
      buckets: coords,
      total,
      average: total / 7,
      peakDay,
      peakValue: maxVal,
      hasActivity,
      deltaPct,
      linePath,
      areaPath,
      svgWidth,
      baselineY,
      rangeLabel: `${buckets[0].dateShort} – ${buckets[6].dateShort}`,
    };
  }, [orders, selectedBranch, weeklyMetric]);

  const activePoint = hoveredIdx !== null ? scaledPoints[hoveredIdx] : null;
  const activeWeeklyPoint =
    weeklyHoveredIdx !== null ? weeklyTrend.buckets[weeklyHoveredIdx] : null;

  useLayoutEffect(() => {
    if (!dashboardRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-kpi-card', {
        y: 16,
        opacity: 0,
        duration: 0.42,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.gsap-panel-card', {
        y: 18,
        opacity: 0,
        duration: 0.45,
        stagger: 0.08,
        delay: 0.12,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, dashboardRef);
    return () => ctx.revert();
  }, [selectedBranch]);

  useLayoutEffect(() => {
    const pathEl = chartLineRef.current;
    if (!pathEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const length = pathEl.getTotalLength();
    gsap.fromTo(
      pathEl,
      { strokeDasharray: length, strokeDashoffset: length },
      {
        strokeDashoffset: 0,
        duration: 0.85,
        ease: 'power2.out',
        clearProps: 'strokeDasharray,strokeDashoffset',
      }
    );
  }, [chartRange, selectedBranch]);

  useLayoutEffect(() => {
    const pathEl = weeklySparkPathRef.current;
    if (!pathEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const length = pathEl.getTotalLength();
    gsap.fromTo(
      pathEl,
      { strokeDasharray: length, strokeDashoffset: length },
      {
        strokeDashoffset: 0,
        duration: 0.75,
        ease: 'power2.out',
        clearProps: 'strokeDasharray,strokeDashoffset',
      }
    );
  }, [weeklyMetric, selectedBranch, orders.length]);

  return (
    <div ref={dashboardRef} className="flex flex-col gap-5">
      {/* Month Revenue Context & Quick Actions Row (Zero Greetings) */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-[24px] leading-[30px] font-bold tracking-tight text-light-on-surface text-balance">
            {monthPeriod.monthFull} {monthPeriod.year} Revenue
          </h2>
          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {monthPeriod.rangeLabel} · {settings.storeName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveNav('billing')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 glass-btn-primary cursor-pointer whitespace-nowrap shrink-0"
          >
            <MaterialIcon name="point_of_sale" className="text-[18px]" />
            <span className="font-label text-[13px] font-semibold">New sale</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddProductOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 glass-btn text-light-on-surface cursor-pointer whitespace-nowrap shrink-0"
          >
            <MaterialIcon name="add" className="text-[18px]" />
            <span className="font-label text-[13px] font-semibold">Add product</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddCustomerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 glass-btn text-light-on-surface cursor-pointer whitespace-nowrap shrink-0"
          >
            <MaterialIcon name="person_add" className="text-[18px]" />
            <span className="font-label text-[13px] font-semibold">Add customer</span>
          </button>
        </div>
      </section>

      {/* Primary Focal KPI (1 Large) + 3 Secondary Small Cards */}
      <section
        aria-label="Business overview metrics"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch"
      >
        {/* PRIMARY CARD: Large Revenue Hero with Straight-Line Graph */}
        <article className="gsap-kpi-card curved-card xl:col-span-5 bg-light-surface border border-light-outline-variant p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-label text-[14px] font-semibold text-light-on-surface">
              {monthPeriod.monthFull} revenue
            </span>
            <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              {monthPeriod.startLabel} – {monthPeriod.endLabel}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <p className="font-headline text-[44px] sm:text-[52px] leading-[1.05] font-bold tracking-tight text-light-on-surface tabular-nums">
              <AnimatedNumber value={Math.round(metrics.revenue)} prefix="₹" />
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              Avg. order {formatINR(Math.round(metrics.avgOrderValue))} · {metrics.repeatRate}% repeat rate
            </p>
          </div>

          <div className="pt-1">
            <StraightSparkline
              values={sparklineSeries.revenue}
              height={54}
              gradId="spark-primary-rev"
              hasData={metrics.revenue > 0}
              startLabel={monthPeriod.startLabel}
              endLabel={monthPeriod.endLabel}
            />
          </div>
        </article>

        {/* 3 SECONDARY SMALL CARDS */}
        <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <article className="gsap-kpi-card curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
            <div>
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant">
                Total sales
              </span>
              <p className="font-headline text-[24px] leading-[30px] font-bold text-light-on-surface tabular-nums mt-1">
                <AnimatedNumber value={metrics.sales} />
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                units sold
              </p>
            </div>
            <StraightSparkline
              values={sparklineSeries.sales}
              height={36}
              gradId="spark-sec-sales"
              hasData={metrics.sales > 0}
            />
          </article>

          <article className="gsap-kpi-card curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
            <div>
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant">
                Total orders
              </span>
              <p className="font-headline text-[24px] leading-[30px] font-bold text-light-on-surface tabular-nums mt-1">
                <AnimatedNumber value={metrics.orders} />
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                completed bills
              </p>
            </div>
            <StraightSparkline
              values={sparklineSeries.orders}
              height={36}
              gradId="spark-sec-orders"
              hasData={metrics.orders > 0}
            />
          </article>

          <article className="gsap-kpi-card curved-card bg-light-surface border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
            <div>
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant">
                Total customers
              </span>
              <p className="font-headline text-[24px] leading-[30px] font-bold text-light-on-surface tabular-nums mt-1">
                <AnimatedNumber value={metrics.customers} />
              </p>
              <p className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                active profiles
              </p>
            </div>
            <StraightSparkline
              values={sparklineSeries.customers}
              height={36}
              gradId="spark-sec-customers"
              hasData={metrics.customers > 0}
            />
          </article>
        </div>
      </section>

      {/* Dynamic Weekly Sales Trend Sparkline Chart (SVG Paths) */}
      <section aria-label="Weekly sales trend sparkline">
        <article className="gsap-panel-card curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                  Weekly sales trend
                </h3>
                <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                  {weeklyTrend.rangeLabel}
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {weeklyTrend.hasActivity && weeklyTrend.peakDay
                  ? `Peak ${weeklyTrend.peakDay.dayShort} (${weeklyTrend.peakDay.dateShort}) · ${
                      weeklyMetric === 'revenue'
                        ? formatINR(Math.round(weeklyTrend.peakValue))
                        : `${weeklyTrend.peakValue} ${weeklyMetric}`
                    }`
                  : 'Place an order in POS Billing to plot live 7-day sales activity.'}
              </p>
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-light-surface-container border border-light-outline-variant self-start sm:self-auto"
              role="tablist"
              aria-label="Weekly sparkline metric"
            >
              {(
                [
                  { id: 'revenue', label: 'Revenue' },
                  { id: 'orders', label: 'Orders' },
                  { id: 'units', label: 'Units' },
                ] as const
              ).map((tab) => {
                const active = weeklyMetric === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setWeeklyMetric(tab.id);
                      setWeeklyHoveredIdx(null);
                    }}
                    className={`px-3 py-1 rounded-md text-label-sm font-label cursor-pointer transition-all duration-150 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-light-primary text-light-on-primary shadow-xs'
                        : 'text-light-on-secondary-container hover:text-light-on-surface hover:bg-light-surface/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Left Summary Column */}
            <div className="lg:col-span-4 flex flex-col gap-2.5 lg:pr-4 lg:border-r lg:border-light-outline-variant">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  7-day {weeklyMetric}
                </span>
                <p className="font-headline text-[32px] leading-[38px] font-bold text-light-on-surface tabular-nums">
                  {weeklyMetric === 'revenue' ? (
                    <AnimatedNumber value={Math.round(weeklyTrend.total)} prefix="₹" />
                  ) : (
                    <AnimatedNumber value={weeklyTrend.total} />
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-light-on-surface-variant tabular-nums">
                <span>
                  Daily avg{' '}
                  <strong className="font-semibold text-light-on-surface">
                    {weeklyMetric === 'revenue'
                      ? formatINR(Math.round(weeklyTrend.average))
                      : weeklyTrend.average.toFixed(1)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    !weeklyTrend.hasActivity
                      ? 'text-light-on-surface-variant'
                      : weeklyTrend.deltaPct >= 0
                      ? 'text-success'
                      : 'text-danger'
                  }`}
                >
                  {!weeklyTrend.hasActivity
                    ? 'Awaiting orders'
                    : `${weeklyTrend.deltaPct >= 0 ? '+' : ''}${weeklyTrend.deltaPct}% late-week pace`}
                </span>
              </div>
            </div>

            {/* Right Interactive SVG Path Sparkline Canvas */}
            <div className="lg:col-span-8 w-full relative">
              <svg
                viewBox={`0 0 ${weeklyTrend.svgWidth} 126`}
                className="w-full h-32 overflow-visible"
                role="img"
                aria-label="Dynamic weekly sales trend SVG path sparkline"
                onMouseLeave={() => setWeeklyHoveredIdx(null)}
              >
                <defs>
                  <linearGradient id="weeklyTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-main)" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="var(--accent-main)" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal SVG path reference lines */}
                <path
                  d={`M 22 28 L ${weeklyTrend.svgWidth - 22} 28`}
                  fill="none"
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 4"
                />
                <path
                  d={`M 22 63 L ${weeklyTrend.svgWidth - 22} 63`}
                  fill="none"
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 4"
                />
                <path
                  d={`M 22 ${weeklyTrend.baselineY} L ${weeklyTrend.svgWidth - 22} ${weeklyTrend.baselineY}`}
                  fill="none"
                  stroke="var(--chart-grid)"
                  strokeWidth="1.25"
                />

                {/* Gradient Fill SVG Path */}
                <path d={weeklyTrend.areaPath} fill="url(#weeklyTrendAreaGrad)" />

                {/* Dynamic Smooth Trend SVG Path */}
                <path
                  ref={weeklySparkPathRef}
                  d={weeklyTrend.linePath}
                  fill="none"
                  stroke="var(--accent-main)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Active Hover Crosshair Path */}
                {activeWeeklyPoint && (
                  <path
                    d={`M ${activeWeeklyPoint.x} 14 L ${activeWeeklyPoint.x} ${weeklyTrend.baselineY}`}
                    fill="none"
                    stroke="var(--text-muted)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}

                {/* Day Nodes & Interactive Hit Columns */}
                {weeklyTrend.buckets.map((pt, idx) => {
                  const isToday = idx === weeklyTrend.buckets.length - 1;
                  const isHovered = weeklyHoveredIdx === idx;
                  return (
                    <g key={pt.key}>
                      {(isHovered || (weeklyTrend.hasActivity && (isToday || pt.value > 0))) && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 5.5 : isToday ? 4 : 3}
                          fill={isHovered || isToday ? 'var(--accent-main)' : 'var(--surface-card)'}
                          stroke={isHovered || isToday ? 'var(--surface-card)' : 'var(--accent-main)'}
                          strokeWidth={2}
                        />
                      )}
                      <rect
                        x={pt.x - 42}
                        y={8}
                        width={84}
                        height={110}
                        fill="transparent"
                        className="cursor-crosshair"
                        onMouseEnter={() => setWeeklyHoveredIdx(idx)}
                      />
                      <text
                        x={pt.x}
                        y="117"
                        textAnchor="middle"
                        className={`text-[11px] font-mono ${
                          isHovered || isToday
                            ? 'fill-light-on-surface font-semibold'
                            : 'fill-light-on-surface-variant'
                        }`}
                      >
                        {pt.dayShort}
                      </text>
                    </g>
                  );
                })}

                {/* Interactive SVG Tooltip */}
                {activeWeeklyPoint && (
                  <g
                    transform={`translate(${Math.min(
                      weeklyTrend.svgWidth - 134,
                      Math.max(12, activeWeeklyPoint.x - 62)
                    )}, ${Math.max(2, activeWeeklyPoint.y - 42)})`}
                    className="pointer-events-none"
                  >
                    <rect
                      width="124"
                      height="36"
                      rx="8"
                      fill="#0B0D13"
                      stroke="var(--border-strong)"
                      strokeWidth="1"
                    />
                    <text
                      x="62"
                      y="14"
                      textAnchor="middle"
                      fill="#CBD5E1"
                      className="text-[10px] font-label"
                    >
                      {activeWeeklyPoint.dayShort}, {activeWeeklyPoint.dateShort}
                    </text>
                    <text
                      x="62"
                      y="28"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      className="text-[11px] font-mono font-semibold"
                    >
                      {weeklyMetric === 'revenue'
                        ? formatINR(activeWeeklyPoint.value)
                        : `${activeWeeklyPoint.value} ${weeklyMetric}`}
                    </text>
                  </g>
                )}
              </svg>
            </div>
          </div>
        </article>
      </section>

      {/* Middle Row: Straight-Line Sales Performance Graph (8 cols) + Low Stock Alerts (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Sales Performance Straight-Line Graph */}
        <article className="gsap-panel-card curved-card lg:col-span-8 bg-light-surface border border-light-outline-variant p-5 flex flex-col justify-between gap-4">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
              Sales performance
            </h3>

            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-light-surface-container border border-light-outline-variant self-start sm:self-auto"
              role="tablist"
              aria-label="Chart timeframe"
            >
              {(['7d', '30d', '90d'] as ChartRange[]).map((range) => {
                const active = chartRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setChartRange(range);
                      setHoveredIdx(null);
                    }}
                    className={`px-3.5 py-1 rounded-md text-label-sm font-label uppercase cursor-pointer transition-all duration-150 ${
                      active
                        ? 'bg-light-primary text-light-on-primary shadow-xs'
                        : 'text-light-on-secondary-container hover:text-light-on-surface hover:bg-light-surface/70'
                    }`}
                  >
                    {range}
                  </button>
                );
              })}
            </div>
          </header>

          {/* Compact Summary Strip */}
          <div className="flex flex-wrap items-center gap-8 pb-3 border-b border-light-outline-variant">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Period revenue
              </span>
              <span className="font-headline text-[20px] font-bold text-light-on-surface tabular-nums">
                <AnimatedNumber value={Math.round(periodTotal)} prefix="₹" />
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Avg. order value
              </span>
              <span className="font-headline text-[20px] font-bold text-light-on-surface tabular-nums">
                <AnimatedNumber value={Math.round(metrics.avgOrderValue)} prefix="₹" />
              </span>
            </div>
          </div>

          {/* Interactive Straight-Line SVG Chart */}
          <div className="w-full relative">
            <svg
              viewBox="0 0 720 206"
              className="w-full h-56 overflow-visible"
              role="img"
              aria-label="Sales performance straight-line chart"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-main)" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="var(--accent-main)" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              <line x1="40" y1="20" x2="700" y2="20" stroke="var(--chart-grid)" strokeDasharray="3 3" />
              <line x1="40" y1="70" x2="700" y2="70" stroke="var(--chart-grid)" strokeDasharray="3 3" />
              <line x1="40" y1="120" x2="700" y2="120" stroke="var(--chart-grid)" strokeDasharray="3 3" />
              <line x1="40" y1="170" x2="700" y2="170" stroke="var(--chart-grid)" />

              <text x="32" y="24" textAnchor="end" className="fill-light-on-surface-variant text-[11px] font-mono">
                {chartMeta.yLabels[0]}
              </text>
              <text x="32" y="74" textAnchor="end" className="fill-light-on-surface-variant text-[11px] font-mono">
                {chartMeta.yLabels[1]}
              </text>
              <text x="32" y="124" textAnchor="end" className="fill-light-on-surface-variant text-[11px] font-mono">
                {chartMeta.yLabels[2]}
              </text>
              <text x="32" y="174" textAnchor="end" className="fill-light-on-surface-variant text-[11px] font-mono">
                {chartMeta.yLabels[3]}
              </text>

              {hasAnyRevenue && (
                <path
                  d={chartMeta.prevPath}
                  fill="none"
                  stroke="var(--chart-prev)"
                  strokeWidth="1.75"
                  strokeDasharray="4 4"
                />
              )}

              <path d={chartAreaPath} fill="url(#salesAreaGrad)" />
              <path
                ref={chartLineRef}
                d={chartLinePath}
                fill="none"
                stroke="var(--accent-main)"
                strokeWidth="2.5"
                strokeLinejoin="miter"
              />

              {activePoint && (
                <line
                  x1={activePoint.x}
                  y1="20"
                  x2={activePoint.x}
                  y2="170"
                  stroke="var(--text-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {scaledPoints.map((pt, idx) => {
                const isLast = idx === scaledPoints.length - 1;
                const isMidHighlight = idx === 4 && hoveredIdx === null;
                const isHovered = hoveredIdx === idx;
                return (
                  <g key={pt.label}>
                    {(isLast || isMidHighlight || isHovered) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 5.5 : 4}
                        fill={isLast || isHovered ? 'var(--accent-main)' : 'var(--surface-card)'}
                        stroke={isLast || isHovered ? 'var(--surface-card)' : 'var(--accent-main)'}
                        strokeWidth={2}
                      />
                    )}
                    <rect
                      x={pt.x - 36}
                      y={10}
                      width={72}
                      height={165}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredIdx(idx)}
                    />
                  </g>
                );
              })}

              {activePoint && (
                <g
                  transform={`translate(${Math.min(570, Math.max(50, activePoint.x - 58))}, ${Math.max(4, activePoint.y - 44)})`}
                  className="pointer-events-none"
                >
                  <rect
                    width="116"
                    height="36"
                    rx="8"
                    fill="#0B0D13"
                    stroke="var(--border-strong)"
                    strokeWidth="1"
                  />
                  <text x="58" y="15" textAnchor="middle" fill="#CBD5E1" className="text-[10px] font-label">
                    {activePoint.label}
                  </text>
                  <text x="58" y="29" textAnchor="middle" fill="#FFFFFF" className="text-[11px] font-mono font-semibold">
                    {formatINR(activePoint.revenue)}
                  </text>
                </g>
              )}

              {chartMeta.xLabels.map((lbl) => (
                <text
                  key={lbl.text}
                  x={lbl.x}
                  y="192"
                  textAnchor={lbl.anchor}
                  className="fill-light-on-surface-variant text-[11px] font-body"
                >
                  {lbl.text}
                </text>
              ))}
            </svg>
          </div>
        </article>

        {/* Low Stock Alerts (No Pill Badges, No Dead Vertical Gaps) */}
        <article className="gsap-panel-card curved-card lg:col-span-4 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                Low stock alerts
              </h3>
              <span
                role="status"
                className={`font-mono text-mono-sm tabular-nums ${
                  lowStockItems.length > 0
                    ? 'text-on-warning-container font-semibold'
                    : 'text-on-success-container font-semibold'
                }`}
              >
                · <AnimatedNumber value={lowStockItems.length} />{' '}
                {lowStockItems.length === 1 ? 'SKU' : 'SKUs'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('inventory')}
              className="px-3 py-1 glass-btn font-label text-label-sm text-on-accent-container shrink-0 cursor-pointer"
            >
              View all
            </button>
          </header>

          {restockSuccessMsg && (
            <div className="px-3 py-2 rounded-lg bg-success-container text-on-success-container border border-success/25 text-body-sm font-label flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <MaterialIcon name="check_circle" className="text-[16px] shrink-0" />
                <span className="truncate">{restockSuccessMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => setRestockSuccessMsg(null)}
                className="text-on-success-container hover:opacity-75 cursor-pointer shrink-0"
              >
                <MaterialIcon name="close" className="text-[14px]" />
              </button>
            </div>
          )}

          {lowStockItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center gap-1.5">
              <MaterialIcon name="check_circle" className="text-[28px] text-success" />
              <p className="font-label text-[14px] text-light-on-surface">All stock healthy</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Every SKU is above reorder threshold.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-light-outline-variant max-h-64 overflow-y-auto card-scroll pr-1">
              {lowStockItems.map((item) => {
                const branchShort =
                  branches.find((b) => b.id === item.branchId)?.shortName ?? item.branchId;
                const isOut = item.stock === 0;
                const isRestocking = restockingId === item.id;

                return (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-[13px] font-semibold text-light-on-surface truncate">
                          {item.productName} · {item.variantLabel}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {item.sku} · {branchShort}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`font-label text-[12px] font-semibold tabular-nums ${
                            isOut ? 'text-danger' : 'text-on-warning-container'
                          }`}
                        >
                          <AnimatedNumber value={item.stock} /> left
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRestockingId(isRestocking ? null : item.id)
                          }
                          className="px-3 py-1 glass-btn text-[12px] font-label text-light-on-surface cursor-pointer"
                        >
                          Restock
                        </button>
                      </div>
                    </div>

                    {isRestocking && (
                      <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          Add units:
                        </span>
                        <div className="flex items-center gap-1.5">
                          {[10, 20, 30].map((qty) => (
                            <button
                              key={qty}
                              type="button"
                              onClick={() => {
                                restockInventoryItem(item.id, qty);
                                setRestockingId(null);
                                setRestockSuccessMsg(`Restocked +${qty} units for ${item.sku}.`);
                              }}
                              className="px-2.5 py-0.5 glass-btn-primary font-label text-label-sm cursor-pointer tabular-nums"
                            >
                              +{qty}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      {/* Bottom Row: Recent Transactions (7 cols) + Top-Selling Products (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Recent Transactions */}
        <article className="gsap-panel-card curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant flex flex-col overflow-hidden">
          <header className="px-5 py-3.5 border-b border-light-outline-variant flex items-center justify-between gap-2">
            <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
              Recent transactions
            </h3>
            <button
              type="button"
              onClick={() => setActiveNav('orders')}
              className="px-3.5 py-1 glass-btn font-label text-label-sm text-on-accent-container shrink-0 cursor-pointer"
            >
              All orders
            </button>
          </header>

          {filteredOrders.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center gap-1.5">
              <MaterialIcon name="receipt_long" className="text-[28px] text-light-on-surface-variant" />
              <p className="font-label text-label-lg text-light-on-surface">No transactions yet</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Complete a sale in POS Billing or Add Customer to see orders here.
              </p>
            </div>
          ) : (
            <div className="w-full overflow-x-auto max-h-72 overflow-y-auto card-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant">
                      <span className="font-label text-label-sm">Order ID</span>
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant">
                      <span className="font-label text-label-sm">Customer</span>
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant">
                      <span className="font-label text-label-sm">Branch</span>
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant text-right">
                      <span className="font-label text-label-sm">Amount</span>
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant text-right">
                      <span className="font-label text-label-sm">Status</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredOrders.map((order) => {
                    const branchName =
                      branches.find((b) => b.id === order.branchId)?.name ?? order.branchId;
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className="hover:bg-light-surface-container-low transition duration-state-change cursor-pointer"
                      >
                        <td className="px-4 py-2.5">
                          <span className="font-mono text-[12px] font-semibold text-light-on-surface tabular-nums">
                            {order.orderNumber}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-col">
                            <span className="font-body text-[14px] font-medium text-light-on-surface">
                              {order.customerName}
                            </span>
                            <span className="font-label text-[12px] text-light-on-surface-variant">
                              {order.customerTier} · {order.itemCount}{' '}
                              {order.itemCount === 1 ? 'item' : 'items'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {branchName}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span className="font-body text-[14px] font-semibold text-light-on-surface tabular-nums">
                            <AnimatedNumber value={order.totalAmount} prefix="₹" />
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`font-label text-[12px] font-semibold ${
                              order.status === 'Paid'
                                ? 'text-on-success-container'
                                : order.status === 'Pending'
                                ? 'text-on-warning-container'
                                : 'text-on-danger-container'
                            }`}
                          >
                            {order.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {/* Top-Selling Products */}
        <article className="gsap-panel-card curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant">
            <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
              Top-selling products
            </h3>
            <button
              type="button"
              onClick={() => setActiveNav('products')}
              className="px-3.5 py-1 glass-btn font-label text-label-sm text-on-accent-container shrink-0 cursor-pointer"
            >
              Catalog
            </button>
          </header>

          {topSellingProducts.length === 0 ? (
            <div className="p-6 text-center flex-1 flex flex-col items-center justify-center gap-1.5">
              <MaterialIcon name="apparel" className="text-[28px] text-light-on-surface-variant" />
              <p className="font-label text-label-lg text-light-on-surface">No products added</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Add your first product to track top-selling items here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-light-outline-variant max-h-72 overflow-y-auto card-scroll pr-1">
              {topSellingProducts.map((product) => {
                const totalRev = product.unitsSold * product.price;
                return (
                  <li
                    key={product.id}
                    onClick={() => setActiveNav('products')}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:bg-light-surface-container-low/60 rounded-lg px-2 -mx-2 cursor-pointer transition-all duration-150"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SmartImage
                        src={product.imageUrl}
                        alt={product.name}
                        fallbackIcon="apparel"
                        className="w-11 h-11 rounded-lg object-cover border border-light-outline-variant shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-[14px] font-semibold text-light-on-surface truncate">
                          {product.name}
                        </span>
                        <span className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                          <AnimatedNumber value={product.unitsSold} /> units · {formatINR(product.price)}
                        </span>
                      </div>
                    </div>
                    <span className="font-title text-[15px] font-bold text-light-on-surface tabular-nums shrink-0">
                      <AnimatedNumber value={Math.round(totalRev)} prefix="₹" />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>

      {/* Sales Growth & Conversion Hub (Walk-out Win-Back + Flash Offer Builder) */}
      <section
        aria-label="Sales boosters and conversion tools"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
      >
        {/* Walk-out Recovery & Checklist Conversion Queue */}
        <article className="gsap-panel-card curved-card lg:col-span-7 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant">
            <div className="min-w-0">
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                Sales recovery & repeat win-back
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                Convert walk-out shoppers, pending checklist pickups, and VIP loyalty balances into paid bills.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPosForCustomer()}
              className="px-3.5 py-1 glass-btn font-label text-label-sm text-on-accent-container shrink-0 cursor-pointer whitespace-nowrap"
            >
              POS upsell counter
            </button>
          </header>

          {conversionLeads.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center gap-2.5">
              <MaterialIcon name="campaign" className="text-[28px] text-accent" />
              <div>
                <p className="font-label text-label-lg text-light-on-surface">
                  No follow-up opportunities queued yet
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant max-w-md mt-0.5">
                  Log walk-out reasons or customer item checklists to trigger 1-click WhatsApp win-backs and POS billing handoffs.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddCustomerOpen(true)}
                  className="px-4 py-1.5 glass-btn-primary text-label-sm font-label cursor-pointer"
                >
                  Log customer visit
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNav('customers')}
                  className="px-4 py-1.5 glass-btn text-label-sm font-label text-light-on-surface cursor-pointer"
                >
                  View customers
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-light-outline-variant max-h-64 overflow-y-auto card-scroll pr-1">
              {conversionLeads.map((lead) => {
                const digits = lead.phone.replace(/\D/g, '').slice(-10);
                const waUrl = digits
                  ? `https://wa.me/91${digits}?text=${encodeURIComponent(lead.waMessage)}`
                  : `https://wa.me/?text=${encodeURIComponent(lead.waMessage)}`;

                return (
                  <li
                    key={lead.customerId}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-[14px] font-semibold text-light-on-surface truncate">
                        {lead.name} · <span className="text-accent">{lead.hookTitle}</span>
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {lead.hookDetail}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          navigator.clipboard?.writeText(lead.waMessage).catch(() => {});
                          showToast(`WhatsApp win-back copied & opened for ${lead.name}.`, 'success');
                        }}
                        className="px-3 py-1 glass-btn text-label-sm font-label text-on-success-container inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <MaterialIcon name="chat" className="text-[15px]" />
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => openPosForCustomer(lead.customerId)}
                        className="px-3 py-1 glass-btn-primary text-label-sm font-label cursor-pointer whitespace-nowrap"
                      >
                        Bill in POS
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>

        {/* Flash Offer Builder & Auto-Tier Basket Booster Summary */}
        <article className="gsap-panel-card curved-card lg:col-span-5 bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant">
            <div className="min-w-0">
              <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                POS flash offers & tier rewards
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                Auto-tier incentives: ₹3k Alteration · ₹5k 5% Off · ₹10k 10% Off
              </p>
            </div>
            <MaterialIcon name="local_offer" className="text-[20px] text-accent shrink-0" />
          </header>

          <form onSubmit={handleLaunchOffer} className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-5 flex flex-col gap-1">
              <label className="font-label text-[11px] text-light-on-surface-variant">
                Promo code
              </label>
              <input
                type="text"
                value={offerCode}
                onChange={(e) => setOfferCode(e.target.value)}
                placeholder="FESTIVE10"
                className="w-full px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono uppercase text-light-on-surface focus:border-accent focus:outline-none"
              />
            </div>
            <div className="col-span-3 flex flex-col gap-1">
              <label className="font-label text-[11px] text-light-on-surface-variant">
                % Off
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={offerDiscount}
                onChange={(e) => setOfferDiscount(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface tabular-nums focus:border-accent focus:outline-none"
              />
            </div>
            <div className="col-span-4 flex flex-col gap-1">
              <label className="font-label text-[11px] text-light-on-surface-variant">
                Min spend (₹)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={offerMinSpend}
                onChange={(e) => setOfferMinSpend(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm font-mono text-light-on-surface tabular-nums focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="col-span-12 py-2 glass-btn-primary text-label-sm font-label cursor-pointer"
            >
              Launch POS offer code
            </button>
          </form>

          {coupons.length > 0 && (
            <ul className="divide-y divide-light-outline-variant pt-1 max-h-44 overflow-y-auto card-scroll pr-1">
              {coupons.map((cp) => (
                <li key={cp.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[12px] font-semibold text-light-on-surface truncate">
                      {cp.code} · {cp.discountType === 'percent' ? `${cp.value}% off` : formatINR(cp.value)}
                    </p>
                    <p className="font-body text-[12px] text-light-on-surface-variant truncate">
                      {cp.description} · {cp.usageCount} used
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCoupon(cp.id)}
                    className={`px-3 py-1 glass-btn text-[11px] font-label cursor-pointer shrink-0 ${
                      cp.active ? 'text-on-success-container' : 'text-light-on-surface-variant'
                    }`}
                  >
                    {cp.active ? 'Active' : 'Paused'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      {/* Gemini AI Revenue & Bundle Advisor Widget */}
      <section aria-label="Gemini AI bundle and cross-sell revenue advisor">
        <article className="gsap-panel-card curved-card bg-light-surface border border-light-outline-variant p-5 flex flex-col gap-4">
          <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-light-outline-variant">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
                <MaterialIcon name="auto_awesome" className="text-[20px]" />
              </div>
              <div className="min-w-0">
                <h3 className="font-title text-[16px] font-semibold text-light-on-surface">
                  Gemini AI Bundle & Cross-Sell Advisor
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Analyze live branch inventory and sales velocity to recommend high-margin discount bundles and counter add-ons.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="w-52">
                <AnimatedSelect<AdvisorGoal>
                  ariaLabel="Revenue optimization goal"
                  icon="tune"
                  align="right"
                  value={advisorGoal}
                  onChange={setAdvisorGoal}
                  options={[
                    { value: 'Balanced Revenue Boost', label: 'Balanced Revenue Boost' },
                    { value: 'Clear High Stock', label: 'Clear High Stock' },
                    { value: 'Protect High Margin', label: 'Protect High Margin' },
                    { value: 'Boost VIP Basket', label: 'Boost VIP Basket' },
                  ]}
                />
              </div>

              <button
                type="button"
                disabled={advisorLoading}
                onClick={handleGenerateRecommendations}
                className="px-4 py-2 glass-btn-primary text-label-sm font-label inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 whitespace-nowrap"
              >
                <MaterialIcon
                  name={advisorLoading ? 'progress_activity' : 'auto_awesome'}
                  className={`text-[17px] ${advisorLoading ? 'animate-spin' : ''}`}
                />
                {advisorLoading
                  ? 'Analyzing stock...'
                  : advisorData
                  ? 'Refresh AI bundles'
                  : 'Generate AI bundles'}
              </button>
            </div>
          </header>

          {advisorError && (
            <div className="px-4 py-2.5 rounded-xl bg-danger-container text-on-danger-container border border-danger/25 text-body-sm font-label flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <MaterialIcon name="error_outline" className="text-[18px] shrink-0" />
                {advisorError}
              </span>
              <button
                type="button"
                onClick={() => setAdvisorError(null)}
                className="hover:opacity-75 cursor-pointer shrink-0"
              >
                <MaterialIcon name="close" className="text-[16px]" />
              </button>
            </div>
          )}

          {!advisorData && !advisorLoading ? (
            <div className="py-5 px-4 rounded-2xl bg-light-surface-container-low/70 border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <MaterialIcon name="inventory_2" className="text-[22px] text-accent mt-0.5 shrink-0" />
                <div>
                  <p className="font-label text-label-lg text-light-on-surface">
                    {products.length === 0
                      ? 'Add products to unlock AI bundle recommendations'
                      : `${products.length} active ${products.length === 1 ? 'SKU' : 'SKUs'} ready for stock-based bundling`}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                    {products.length === 0
                      ? 'Once your catalog has items and stock counts, Gemini will suggest optimal discount codes and cashier pairings.'
                      : 'Choose an optimization goal and click Generate AI bundles to build 1-click POS promos.'}
                  </p>
                </div>
              </div>
              {products.length === 0 && (
                <button
                  type="button"
                  onClick={() => setIsAddProductOpen(true)}
                  className="px-4 py-1.5 glass-btn text-label-sm font-label text-light-on-surface inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <MaterialIcon name="add" className="text-[16px]" />
                  Add product
                </button>
              )}
            </div>
          ) : advisorLoading && !advisorData ? (
            <div className="py-8 flex flex-col items-center justify-center text-center gap-2">
              <MaterialIcon name="progress_activity" className="text-[28px] text-accent animate-spin" />
              <p className="font-label text-label-lg text-light-on-surface">
                Evaluating stock counts, margins, and order history...
              </p>
            </div>
          ) : (
            advisorData && (
              <div className="flex flex-col gap-4">
                <div className="px-4 py-2.5 rounded-xl bg-accent-container/60 border border-accent/20 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-body text-body-md text-light-on-surface">
                    {advisorData.headlineInsight}
                  </p>
                  <span className="font-mono text-[11px] text-on-accent-container tabular-nums">
                    Updated {advisorData.generatedAt}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Optimal Discount Bundles */}
                  <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-low/40 p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                      <span className="font-label text-label-lg text-light-on-surface">
                        Optimal Discount Bundles ({advisorData.discountBundles.length})
                      </span>
                      <MaterialIcon name="sell" className="text-[18px] text-accent" />
                    </div>

                    {advisorData.discountBundles.length === 0 ? (
                      <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
                        No bundle proposals returned for this catalog snapshot.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-2.5 max-h-72 overflow-y-auto card-scroll pr-1">
                        {advisorData.discountBundles.map((bundle, idx) => {
                          const normalizedCode = (bundle.bundleCode || '')
                            .trim()
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, '')
                            .slice(0, 14);
                          const alreadyActive = coupons.some((c) => c.code === normalizedCode);
                          return (
                            <li
                              key={`${normalizedCode}-${idx}`}
                              className="rounded-xl bg-light-surface border border-light-outline-variant p-3.5 flex flex-col gap-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-label text-[14px] font-semibold text-light-on-surface">
                                    {bundle.bundleTitle}
                                  </p>
                                  <p className="font-mono text-[12px] text-accent tabular-nums">
                                    {normalizedCode} · {bundle.discountPercent}% off · Min{' '}
                                    {formatINR(bundle.minSpendINR || 0)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleLaunchBundleOffer(bundle)}
                                  className={`px-3 py-1 text-[12px] font-label cursor-pointer shrink-0 ${
                                    alreadyActive
                                      ? 'glass-btn text-on-success-container'
                                      : 'glass-btn-primary'
                                  }`}
                                >
                                  {alreadyActive ? 'Active in POS' : 'Launch in POS'}
                                </button>
                              </div>

                              {bundle.productNames?.length > 0 && (
                                <p className="font-body text-[12px] text-light-on-surface">
                                  Items: {bundle.productNames.join(' + ')}
                                </p>
                              )}

                              <p className="font-body text-body-sm text-light-on-surface-variant">
                                {bundle.rationale}
                              </p>

                              {bundle.projectedLift && (
                                <p className="font-mono text-[11px] font-semibold text-on-success-container">
                                  Projected lift: {bundle.projectedLift}
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Stock-Backed Cross-Sell Pairs */}
                  <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-low/40 p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                      <span className="font-label text-label-lg text-light-on-surface">
                        Counter Cross-Sell Pairings ({advisorData.crossSellPairs.length})
                      </span>
                      <MaterialIcon name="trending_up" className="text-[18px] text-accent" />
                    </div>

                    {advisorData.crossSellPairs.length === 0 ? (
                      <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
                        No cross-sell pairings returned for this catalog snapshot.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-2.5 max-h-72 overflow-y-auto card-scroll pr-1">
                        {advisorData.crossSellPairs.map((pair, idx) => (
                          <li
                            key={`${pair.anchorProduct}-${idx}`}
                            className="rounded-xl bg-light-surface border border-light-outline-variant p-3.5 flex flex-col gap-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-label text-[14px] font-semibold text-light-on-surface">
                                  {pair.anchorProduct} +{' '}
                                  <span className="text-accent">{pair.suggestedAddon}</span>
                                </p>
                                <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5">
                                  {pair.stockNote}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveNav('billing')}
                                className="px-3 py-1 glass-btn text-[12px] font-label text-light-on-surface cursor-pointer shrink-0"
                              >
                                Open POS
                              </button>
                            </div>

                            <p className="font-body text-body-sm text-light-on-surface-variant italic">
                              “{pair.pitchLine}”
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </article>
      </section>
    </div>
  );
};
