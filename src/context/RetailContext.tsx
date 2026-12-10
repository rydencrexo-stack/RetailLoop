import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  AttendanceLog,
  AuditLog,
  BranchId,
  BranchInfo,
  BusinessMember,
  Campaign,
  ConcreteBranchId,
  Coupon,
  CouponRedemption,
  Customer,
  CustomerChecklistDecision,
  CustomerChecklistItem,
  CustomerTier,
  CustomerVisitFeedback,
  DailyClosing,
  InventoryItem,
  InviteCodeRecord,
  LoyaltyReward,
  LoyaltyTransaction,
  NavSectionId,
  Order,
  OrderLineItem,
  OrderStatus,
  Product,
  PurchaseRecord,
  Referral,
  RestockLog,
  StaffMember,
  StockTransfer,
  StoreSettings,
  Supplier,
  ThemeMode,
  ToastNotification,
  UserRole,
} from '../types/retail';
import {
  DEFAULT_MCQ_CONFIG,
  INITIAL_BRANCHES,
  INITIAL_SETTINGS,
} from '../data/seedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR } from '../utils/format';

const THEME_KEY = 'urban_threads_theme_v1';

function formatCurrentRetailDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  activeBusinessId?: string;
  theme: ThemeMode;
}

export interface RegisterBusinessInput {
  storeName: string;
  legalName?: string;
  gstin?: string;
  phone?: string;
  address?: string;
  city?: string;
  logoDataUrl?: string;
  branchName: string;
  branchShortName: string;
  branchCity: string;
  branchAddress: string;
  branchPhone?: string;
  dailyTarget: number;
}

export interface NewSaleInput {
  branchId: ConcreteBranchId;
  customerId: string | null;
  customerSnapshot?: Customer;
  paymentMethod: 'UPI' | 'Card' | 'Cash';
  items: OrderLineItem[];
  discountCode?: string;
  discountAmount: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  referralCodeUsed?: string;
  taxAmount: number;
  totalAmount: number;
}

interface RetailContextValue {
  // Auth & Tenant
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfileRecord | null;
  activeBusinessId: string | null;
  membership: BusinessMember | null;
  members: BusinessMember[];
  inviteCodes: InviteCodeRecord[];
  tenantLoading: boolean;
  showWorkspaceSwitcher: boolean;
  setShowWorkspaceSwitcher: (open: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  registerBusiness: (input: RegisterBusinessInput) => Promise<void>;
  joinBusinessByInviteCode: (rawCode: string) => Promise<void>;
  createInviteCode: (input: {
    role: Exclude<UserRole, 'Owner'>;
    allowedBranchIds: string[];
    maxUses: number;
    expiresAt?: string;
  }) => Promise<InviteCodeRecord | null>;
  toggleInviteCode: (code: string, active: boolean) => Promise<void>;
  updateMemberPermissions: (
    memberUid: string,
    updates: { role?: UserRole; allowedBranchIds?: string[]; active?: boolean }
  ) => Promise<void>;
  isManagerOrOwner: boolean;
  isOwner: boolean;

  // Navigation & UI state
  theme: ThemeMode;
  toggleTheme: () => void;
  activeNav: NavSectionId;
  setActiveNav: (nav: NavSectionId) => void;
  selectedBranch: BranchId;
  setSelectedBranch: (branch: BranchId) => void;

  // Live collections
  branches: BranchInfo[];
  products: Product[];
  inventory: InventoryItem[];
  orders: Order[];
  customers: Customer[];
  coupons: Coupon[];
  couponRedemptions: CouponRedemption[];
  campaigns: Campaign[];
  rewards: LoyaltyReward[];
  loyaltyTransactions: LoyaltyTransaction[];
  referrals: Referral[];
  staff: StaffMember[];
  attendance: AttendanceLog[];
  suppliers: Supplier[];
  purchases: PurchaseRecord[];
  stockTransfers: StockTransfer[];
  dailyClosings: DailyClosing[];
  restockLogs: RestockLog[];
  auditLogs: AuditLog[];
  settings: StoreSettings;

  // Notifications & Modals
  toasts: ToastNotification[];
  showToast: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  dismissToast: (id: string) => void;
  metrics: {
    revenue: number;
    sales: number;
    orders: number;
    customers: number;
    repeatRate: number;
    avgOrderValue: number;
  };
  lowStockItems: InventoryItem[];
  isAddProductOpen: boolean;
  setIsAddProductOpen: (open: boolean) => void;
  isAddCustomerOpen: boolean;
  setIsAddCustomerOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  selectedOrderId: string | null;
  setSelectedOrderId: (id: string | null) => void;
  receiptOrderId: string | null;
  setReceiptOrderId: (id: string | null) => void;
  preselectedPosCustomerId: string | null;
  setPreselectedPosCustomerId: (id: string | null) => void;
  openPosForCustomer: (customerId?: string) => void;

  // Actions
  addProduct: (
    input: Omit<Product, 'id' | 'unitsSold' | 'status'> & {
      initialStock: number;
      branchId: ConcreteBranchId;
      variantLabel: string;
    }
  ) => Promise<void>;
  updateProductStatus: (id: string, status: Product['status']) => Promise<void>;
  addCustomer: (
    input: Omit<Customer, 'id' | 'totalOrders' | 'lifetimeSpend' | 'loyaltyPoints' | 'lastVisit'>
  ) => Promise<Customer>;
  recordCustomerVisit: (
    customerId: string,
    updates: {
      name?: string;
      email?: string;
      tier?: CustomerTier;
      preferredBranch?: ConcreteBranchId;
      segments?: string[];
      customMcqAnswers?: Record<string, string[]>;
      visitFeedback?: CustomerVisitFeedback;
    }
  ) => Promise<Customer | null>;
  addChecklistItem: (
    customerId: string,
    input: {
      itemToBring: string;
      forWhom: string;
      dueDate?: string;
      aiDecision?: CustomerChecklistDecision;
    }
  ) => Promise<CustomerChecklistItem>;
  toggleChecklistItem: (customerId: string, itemId: string) => Promise<void>;
  deleteChecklistItem: (customerId: string, itemId: string) => Promise<void>;
  updateChecklistDecision: (
    customerId: string,
    itemId: string,
    aiDecision: CustomerChecklistDecision
  ) => Promise<void>;
  restockInventoryItem: (inventoryId: string, quantity: number) => Promise<void>;
  adjustInventoryStock: (inventoryId: string, delta: number) => Promise<void>;
  createOrder: (input: NewSaleInput) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus, reason?: string, refundedAmount?: number) => Promise<void>;
  addCoupon: (input: Omit<Coupon, 'id' | 'usageCount' | 'active'>) => Promise<void>;
  toggleCoupon: (couponId: string) => Promise<void>;
  addCampaign: (
    input: Omit<Campaign, 'id' | 'sentCount' | 'conversionRate' | 'revenueAttributed'>
  ) => Promise<void>;
  toggleCampaignStatus: (campaignId: string) => Promise<void>;
  setCampaignStatus: (campaignId: string, status: Campaign['status']) => Promise<void>;
  addReward: (input: Omit<LoyaltyReward, 'id' | 'redemptionCount' | 'active'>) => Promise<void>;
  toggleReward: (rewardId: string) => Promise<void>;
  redeemRewardForCustomer: (customerId: string, rewardId: string) => Promise<boolean>;
  adjustCustomerPoints: (customerId: string, delta: number, note: string) => Promise<void>;
  createReferral: (input: {
    referrerCustomerId: string;
    refereeName: string;
    refereePhone?: string;
    rewardPoints: number;
  }) => Promise<void>;
  markReferralStatus: (referralId: string, status: Referral['status']) => Promise<void>;
  createDailyClosing: (input: {
    branchId: ConcreteBranchId;
    dateKey: string;
    openingCash: number;
    countedCash: number;
    expectedCash: number;
    cashSales: number;
    upiSales: number;
    cardSales: number;
    grossSales: number;
    discountsTotal: number;
    refundsTotal: number;
    gstTotal: number;
    netSales: number;
    orderCount: number;
    notes?: string;
  }) => Promise<DailyClosing | null>;
  addStaffMember: (input: Omit<StaffMember, 'id' | 'salesThisMonth'>) => Promise<void>;
  toggleStaffShift: (staffId: string) => Promise<void>;
  updateStaffShiftTime: (staffId: string, entryTime: string, exitTime: string) => Promise<void>;
  clockInStaff: (staffId: string, note?: string) => Promise<void>;
  clockOutStaff: (attendanceId: string, note?: string) => Promise<void>;
  addBranch: (input: Omit<BranchInfo, 'id' | 'baselineRevenue' | 'baselineSales' | 'baselineOrders' | 'baselineCustomers' | 'repeatRate'>) => Promise<void>;
  updateBranch: (branchId: string, updates: Partial<BranchInfo>) => Promise<void>;
  addSupplier: (input: Omit<Supplier, 'id'>) => Promise<void>;
  createPurchaseRecord: (input: {
    supplierId: string;
    inventoryId: string;
    quantity: number;
    unitCost: number;
    invoiceRef?: string;
  }) => Promise<void>;
  receivePurchaseRecord: (purchaseId: string) => Promise<void>;
  createStockTransfer: (input: {
    sourceInventoryId: string;
    toBranchId: ConcreteBranchId;
    quantity: number;
    note?: string;
  }) => Promise<void>;
  completeStockTransfer: (transferId: string) => Promise<void>;
  revenueAdjustments: Record<
    ConcreteBranchId,
    { revenue: number; sales: number; orders: number; customers: number }
  >;
  updateSettings: (next: Partial<StoreSettings>) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const RetailContext = createContext<RetailContextValue | null>(null);

export const RetailProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [membership, setMembership] = useState<BusinessMember | null>(null);
  const [tenantLoading, setTenantLoading] = useState(false);
  const [showWorkspaceSwitcher, setShowWorkspaceSwitcher] = useState(false);

  const [activeNav, setActiveNav] = useState<NavSectionId>('overview');
  const [selectedBranch, setSelectedBranch] = useState<BranchId>('all');

  const [branches, setBranches] = useState<BranchInfo[]>(INITIAL_BRANCHES);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponRedemptions, setCouponRedemptions] = useState<CouponRedemption[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTransaction[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [attendance, setAttendance] = useState<AttendanceLog[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>([]);
  const [dailyClosings, setDailyClosings] = useState<DailyClosing[]>([]);
  const [restockLogs, setRestockLogs] = useState<RestockLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [inviteCodes, setInviteCodes] = useState<InviteCodeRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(INITIAL_SETTINGS);

  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);
  const [preselectedPosCustomerId, setPreselectedPosCustomerId] = useState<string | null>(null);

  const isManagerOrOwner =
    membership?.role === 'Owner' || membership?.role === 'Store Manager';
  const isOwner = membership?.role === 'Owner';

  const openPosForCustomer = (customerId?: string) => {
    setPreselectedPosCustomerId(customerId ?? null);
    setActiveNav('billing');
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'warning' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const clearTenantState = useCallback(() => {
    setMembership(null);
    setBranches([]);
    setProducts([]);
    setInventory([]);
    setOrders([]);
    setCustomers([]);
    setCoupons([]);
    setCouponRedemptions([]);
    setCampaigns([]);
    setRewards([]);
    setLoyaltyTransactions([]);
    setReferrals([]);
    setStaff([]);
    setAttendance([]);
    setSuppliers([]);
    setPurchases([]);
    setStockTransfers([]);
    setDailyClosings([]);
    setRestockLogs([]);
    setAuditLogs([]);
    setMembers([]);
    setInviteCodes([]);
    setSettings(INITIAL_SETTINGS);
  }, []);

  // 1. Auth & User Profile sync
  useEffect(() => {
    let unsubUser: Unsubscribe | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubUser) {
        unsubUser();
        unsubUser = null;
      }

      setFirebaseUser(user);

      if (!user) {
        setUserProfile(null);
        setActiveBusinessId(null);
        clearTenantState();
        setAuthReady(true);
        return;
      }

      const userRef = doc(db, 'users', user.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const initialUserDoc = stripUndefined({
            uid: user.uid,
            email: user.email || `${user.uid}@retailloop.in`,
            displayName: user.displayName || user.email?.split('@')[0] || 'RetailLoop User',
            photoUrl: user.photoURL || undefined,
            theme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(userRef, initialUserDoc);
        }
      } catch (err) {
        console.error('User profile bootstrap warning:', err);
      }

      unsubUser = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const d = docSnap.data() as UserProfileRecord;
            setUserProfile(d);
            setActiveBusinessId(d.activeBusinessId || null);
          }
          setAuthReady(true);
        },
        (err) => {
          console.error('User profile snapshot error:', err);
          setAuthReady(true);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUser) unsubUser();
    };
  }, [clearTenantState]);

  // 2. Active Membership Gate Listener
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeBusinessId) {
      setMembership(null);
      return;
    }

    setTenantLoading(true);
    const memberRef = doc(db, 'businesses', activeBusinessId, 'members', firebaseUser.uid);
    const unsub = onSnapshot(
      memberRef,
      (snap) => {
        if (snap.exists()) {
          const m = snap.data() as BusinessMember;
          setMembership(m.active ? m : null);
        } else {
          setMembership(null);
        }
        setTenantLoading(false);
      },
      (err) => {
        console.error('Membership listener error:', err);
        setMembership(null);
        setTenantLoading(false);
      }
    );

    return () => unsub();
  }, [authReady, firebaseUser, activeBusinessId]);

  // 3. Multi-Tenant Business Collections (Strictly Gated on authReady + user + membership)
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeBusinessId || !membership?.active) {
      clearTenantState();
      return;
    }

    const bizId = activeBusinessId;
    const unsubs: Unsubscribe[] = [];

    // Business root document (StoreSettings)
    const bizRef = doc(db, 'businesses', bizId);
    unsubs.push(
      onSnapshot(
        bizRef,
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data() as Partial<StoreSettings> & Record<string, unknown>;
          setSettings({
            ...INITIAL_SETTINGS,
            storeName: String(d.storeName || INITIAL_SETTINGS.storeName),
            legalName: typeof d.legalName === 'string' ? d.legalName : '',
            gstin: typeof d.gstin === 'string' ? d.gstin : '',
            currency: String(d.currency || 'INR (₹)'),
            phone: typeof d.phone === 'string' ? d.phone : '',
            email: typeof d.email === 'string' ? d.email : '',
            address: typeof d.address === 'string' ? d.address : '',
            city: typeof d.city === 'string' ? d.city : '',
            logoDataUrl: typeof d.logoDataUrl === 'string' ? d.logoDataUrl : '',
            taxRate: typeof d.taxRate === 'number' ? d.taxRate : INITIAL_SETTINGS.taxRate,
            lowStockThreshold:
              typeof d.lowStockThreshold === 'number'
                ? d.lowStockThreshold
                : INITIAL_SETTINGS.lowStockThreshold,
            receiptFooter:
              typeof d.receiptFooter === 'string'
                ? d.receiptFooter
                : INITIAL_SETTINGS.receiptFooter,
            invoicePrefix:
              typeof d.invoicePrefix === 'string' ? d.invoicePrefix : 'INV',
            invoiceTerms:
              typeof d.invoiceTerms === 'string'
                ? d.invoiceTerms
                : INITIAL_SETTINGS.invoiceTerms,
            invoiceFormat:
              d.invoiceFormat === 'a4gst' ? 'a4gst' : 'thermal80',
            showLogoOnReceipt:
              typeof d.showLogoOnReceipt === 'boolean' ? d.showLogoOnReceipt : true,
            loyaltyPointsPerHundred:
              typeof d.loyaltyPointsPerHundred === 'number'
                ? d.loyaltyPointsPerHundred
                : 1,
            loyaltyPointValueINR:
              typeof d.loyaltyPointValueINR === 'number'
                ? d.loyaltyPointValueINR
                : 5,
            emailAlerts: typeof d.emailAlerts === 'boolean' ? d.emailAlerts : true,
            whatsappAlerts:
              typeof d.whatsappAlerts === 'boolean' ? d.whatsappAlerts : true,
            lowStockAlerts:
              typeof d.lowStockAlerts === 'boolean' ? d.lowStockAlerts : true,
            dailyClosingReminder:
              typeof d.dailyClosingReminder === 'boolean'
                ? d.dailyClosingReminder
                : true,
            posSoundEffects:
              typeof d.posSoundEffects === 'boolean' ? d.posSoundEffects : false,
            mcqConfig: Array.isArray(d.mcqConfig)
              ? d.mcqConfig
              : DEFAULT_MCQ_CONFIG,
          });
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `businesses/${bizId}`);
        }
      )
    );

    const bindCollection = <T,>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxDocs = 200
    ) => {
      const colPath = `businesses/${bizId}/${subName}`;
      const q = query(
        collection(db, 'businesses', bizId, subName),
        where('businessId', '==', bizId),
        limit(maxDocs)
      );
      const u = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((docItem) => {
            const raw = docItem.data() as Record<string, unknown>;
            const createdVal =
              typeof raw.createdAt === 'string'
                ? raw.createdAt
                : typeof raw.displayDate === 'string'
                ? raw.displayDate
                : '';
            return {
              ...raw,
              id: docItem.id,
              ...(createdVal ? { createdAt: createdVal } : {}),
            } as unknown as T;
          });
          setter(rows);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, colPath);
        }
      );
      unsubs.push(u);
    };

    bindCollection<BranchInfo>('branches', setBranches, 50);
    bindCollection<Product>('products', setProducts, 200);
    bindCollection<InventoryItem>('inventory', setInventory, 250);
    bindCollection<Order>('orders', setOrders, 250);
    bindCollection<Customer>('customers', setCustomers, 250);
    bindCollection<Coupon>('coupons', setCoupons, 150);
    bindCollection<CouponRedemption>('couponRedemptions', setCouponRedemptions, 200);
    bindCollection<Campaign>('campaigns', setCampaigns, 150);
    bindCollection<LoyaltyReward>('rewards', setRewards, 100);
    bindCollection<LoyaltyTransaction>('loyaltyTransactions', setLoyaltyTransactions, 200);
    bindCollection<Referral>('referrals', setReferrals, 200);
    bindCollection<StaffMember>('staff', setStaff, 100);
    bindCollection<AttendanceLog>('attendance', setAttendance, 200);
    bindCollection<Supplier>('suppliers', setSuppliers, 150);
    bindCollection<PurchaseRecord>('purchases', setPurchases, 200);
    bindCollection<StockTransfer>('stockTransfers', setStockTransfers, 200);
    bindCollection<DailyClosing>('dailyClosings', setDailyClosings, 150);
    bindCollection<RestockLog>('restockLogs', setRestockLogs, 150);
    bindCollection<BusinessMember>('members', setMembers, 100);

    // Manager / Owner only collections
    if (membership.role === 'Owner' || membership.role === 'Store Manager') {
      bindCollection<AuditLog>('auditLogs', setAuditLogs, 200);

      const invQ = query(
        collection(db, 'inviteCodes'),
        where('businessId', '==', bizId),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          invQ,
          (snap) => {
            setInviteCodes(snap.docs.map((d) => d.data() as InviteCodeRecord));
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'inviteCodes');
          }
        )
      );
    } else {
      setAuditLogs([]);
      setInviteCodes([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, activeBusinessId, membership?.active, membership?.role, clearTenantState]);

  const writeAuditLog = useCallback(
    async (action: string, entityType: string, entityId: string, summary: string) => {
      if (!activeBusinessId || !firebaseUser || !membership) return;
      const logId = makeId('aud');
      const payload = stripUndefined({
        id: logId,
        businessId: activeBusinessId,
        actorUid: firebaseUser.uid,
        actorEmail: firebaseUser.email || membership.email || 'staff@retailloop.in',
        actorRole: membership.role,
        action: action.slice(0, 80),
        entityType: entityType.slice(0, 60),
        entityId: entityId.slice(0, 128),
        summary: summary.slice(0, 240),
        createdAt: serverTimestamp(),
      });
      try {
        await setDoc(doc(db, 'businesses', activeBusinessId, 'auditLogs', logId), payload);
      } catch (err) {
        console.warn('Audit log write warning:', err);
      }
    },
    [activeBusinessId, firebaseUser, membership]
  );

  // Enforce branch scope if non-owner member has limited branch assignments
  const scopedBranches = useMemo(() => {
    if (!membership || membership.role === 'Owner' || membership.allowedBranchIds.length === 0) {
      return branches;
    }
    return branches.filter((b) => membership.allowedBranchIds.includes(b.id));
  }, [branches, membership]);

  useEffect(() => {
    if (
      selectedBranch !== 'all' &&
      scopedBranches.length > 0 &&
      !scopedBranches.some((b) => b.id === selectedBranch)
    ) {
      setSelectedBranch(scopedBranches[0].id);
    }
  }, [selectedBranch, scopedBranches]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} mode.`, 'success');
      if (firebaseUser) {
        updateDoc(doc(db, 'users', firebaseUser.uid), {
          theme: next,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      return next;
    });
  };

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      showToast(msg, 'warning');
      throw err;
    }
  };

  const signOutUser = async () => {
    try {
      await signOut(auth);
      setShowWorkspaceSwitcher(false);
      showToast('Signed out.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-out failed.';
      showToast(msg, 'warning');
    }
  };

  const registerBusiness: RetailContextValue['registerBusiness'] = async (input) => {
    if (!firebaseUser) throw new Error('Please sign in first.');
    if (!firebaseUser.emailVerified) {
      throw new Error('Verified Google email is required to register a business.');
    }

    const bizId = makeId('biz');
    const branchId = makeId('br');
    const storeName = input.storeName.trim();

    await setDoc(
      doc(db, 'businesses', bizId),
      stripUndefined({
        id: bizId,
        ownerUid: firebaseUser.uid,
        storeName,
        legalName: input.legalName?.trim() || undefined,
        gstin: input.gstin?.trim().toUpperCase() || undefined,
        currency: 'INR (₹)',
        phone: input.phone?.trim() || undefined,
        email: firebaseUser.email || undefined,
        address: input.address?.trim() || undefined,
        city: input.city?.trim() || undefined,
        logoDataUrl: input.logoDataUrl || undefined,
        taxRate: 12,
        lowStockThreshold: 5,
        receiptFooter: `Thank you for shopping at ${storeName}. Exchanges accepted within 30 days with tags.`,
        invoicePrefix: 'INV',
        invoiceTerms:
          'Goods once sold can be exchanged within 14 days in unworn condition with original tags.',
        invoiceFormat: 'thermal80',
        showLogoOnReceipt: true,
        loyaltyPointsPerHundred: 1,
        loyaltyPointValueINR: 5,
        emailAlerts: true,
        whatsappAlerts: true,
        lowStockAlerts: true,
        dailyClosingReminder: true,
        posSoundEffects: false,
        mcqConfig: DEFAULT_MCQ_CONFIG,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await setDoc(
      doc(db, 'businesses', bizId, 'members', firebaseUser.uid),
      stripUndefined({
        uid: firebaseUser.uid,
        businessId: bizId,
        email: firebaseUser.email || `${firebaseUser.uid}@retailloop.in`,
        displayName: firebaseUser.displayName || storeName,
        role: 'Owner',
        allowedBranchIds: [branchId],
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await Promise.all([
      setDoc(
        doc(db, 'businesses', bizId, 'branches', branchId),
        stripUndefined({
          id: branchId,
          businessId: bizId,
          name: input.branchName.trim(),
          shortName: input.branchShortName.trim() || 'Main',
          address: input.branchAddress.trim(),
          city: input.branchCity.trim(),
          manager: firebaseUser.displayName || 'Store Owner',
          phone: input.branchPhone?.trim() || input.phone?.trim() || '',
          hours: '10:30 AM – 9:30 PM',
          registersActive: 1,
          registersTotal: 2,
          dailyTarget: Math.max(0, Number(input.dailyTarget) || 100000),
          active: true,
          baselineRevenue: 0,
          baselineSales: 0,
          baselineOrders: 0,
          baselineCustomers: 0,
          repeatRate: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
      updateDoc(doc(db, 'users', firebaseUser.uid), {
        activeBusinessId: bizId,
        updatedAt: serverTimestamp(),
      }),
      setDoc(
        doc(db, 'businesses', bizId, 'auditLogs', makeId('aud')),
        stripUndefined({
          id: makeId('aud'),
          businessId: bizId,
          actorUid: firebaseUser.uid,
          actorEmail: firebaseUser.email || 'owner@retailloop.in',
          actorRole: 'Owner',
          action: 'BUSINESS_REGISTERED',
          entityType: 'business',
          entityId: bizId,
          summary: `Registered ${storeName} with initial branch ${input.branchName.trim()}.`,
          createdAt: serverTimestamp(),
        })
      ),
    ]);

    setShowWorkspaceSwitcher(false);
    setSelectedBranch('all');
    setActiveNav('overview');
    showToast(`Business "${storeName}" registered and ready.`, 'success');
  };

  const joinBusinessByInviteCode: RetailContextValue['joinBusinessByInviteCode'] = async (
    rawCode
  ) => {
    if (!firebaseUser) throw new Error('Please sign in first.');
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) throw new Error('Enter a valid invite code.');

    const inviteRef = doc(db, 'inviteCodes', code);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) {
      throw new Error('Invite code not found. Verify the code with your store owner.');
    }

    const invite = inviteSnap.data() as InviteCodeRecord;
    if (!invite.active || invite.usedCount >= invite.maxUses) {
      throw new Error('This invite code has reached its usage limit or is inactive.');
    }

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'businesses', invite.businessId, 'members', firebaseUser.uid),
      stripUndefined({
        uid: firebaseUser.uid,
        businessId: invite.businessId,
        email: firebaseUser.email || `${firebaseUser.uid}@retailloop.in`,
        displayName:
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Team Member',
        role: invite.role,
        allowedBranchIds: invite.allowedBranchIds,
        active: true,
        inviteCode: code,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    batch.update(inviteRef, {
      usedCount: invite.usedCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await updateDoc(doc(db, 'users', firebaseUser.uid), {
      activeBusinessId: invite.businessId,
      updatedAt: serverTimestamp(),
    });

    setShowWorkspaceSwitcher(false);
    setActiveNav('overview');
    showToast(`Joined ${invite.businessName} as ${invite.role}.`, 'success');
  };

  const createInviteCode: RetailContextValue['createInviteCode'] = async (input) => {
    if (!activeBusinessId || !firebaseUser) return null;
    const code = `RL${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const record: InviteCodeRecord = {
      code,
      businessId: activeBusinessId,
      businessName: settings.storeName,
      role: input.role,
      allowedBranchIds: input.allowedBranchIds,
      createdByUid: firebaseUser.uid,
      active: true,
      maxUses: Math.max(1, Math.min(500, input.maxUses)),
      usedCount: 0,
      expiresAt: input.expiresAt,
    };
    await setDoc(
      doc(db, 'inviteCodes', code),
      stripUndefined({
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog(
      'INVITE_CREATED',
      'inviteCode',
      code,
      `Created ${input.role} invite code ${code} (${record.maxUses} max uses).`
    );
    showToast(`Invite code ${code} created.`, 'success');
    return record;
  };

  const toggleInviteCode: RetailContextValue['toggleInviteCode'] = async (code, active) => {
    await updateDoc(doc(db, 'inviteCodes', code), {
      active,
      updatedAt: serverTimestamp(),
    });
    showToast(`Invite code ${code} ${active ? 'activated' : 'disabled'}.`, 'success');
  };

  const updateMemberPermissions: RetailContextValue['updateMemberPermissions'] = async (
    memberUid,
    updates
  ) => {
    if (!activeBusinessId) return;
    await updateDoc(
      doc(db, 'businesses', activeBusinessId, 'members', memberUid),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog(
      'MEMBER_PERMISSIONS_UPDATED',
      'member',
      memberUid,
      `Updated access permissions for team member ${memberUid}.`
    );
    showToast('Team member permissions updated.', 'success');
  };

  // Live metrics computed from real orders & customers
  const revenueAdjustments = useMemo(() => {
    const map: Record<
      ConcreteBranchId,
      { revenue: number; sales: number; orders: number; customers: number }
    > = {};
    branches.forEach((b) => {
      map[b.id] = { revenue: 0, sales: 0, orders: 0, customers: 0 };
    });
    orders.forEach((o) => {
      if (!map[o.branchId]) {
        map[o.branchId] = { revenue: 0, sales: 0, orders: 0, customers: 0 };
      }
      if (o.status === 'Paid' || o.status === 'Pending') {
        map[o.branchId].revenue += o.totalAmount;
        map[o.branchId].sales += o.itemCount;
        map[o.branchId].orders += 1;
      } else if (o.status === 'Returned' || o.status === 'Refunded') {
        const net = Math.max(0, o.totalAmount - (o.refundedAmount ?? o.totalAmount));
        map[o.branchId].revenue += net;
      }
    });
    customers.forEach((c) => {
      if (!map[c.preferredBranch]) {
        map[c.preferredBranch] = { revenue: 0, sales: 0, orders: 0, customers: 0 };
      }
      map[c.preferredBranch].customers += 1;
    });
    return map;
  }, [branches, orders, customers]);

  const metrics = useMemo(() => {
    const activeOrders = orders.filter((o) => {
      const inBranch = selectedBranch === 'all' || o.branchId === selectedBranch;
      return inBranch && o.status !== 'Cancelled';
    });
    const revenue = activeOrders.reduce((sum, o) => {
      if (o.status === 'Refunded' || o.status === 'Returned') {
        return sum + Math.max(0, o.totalAmount - (o.refundedAmount ?? o.totalAmount));
      }
      return sum + o.totalAmount;
    }, 0);
    const sales = activeOrders
      .filter((o) => o.status === 'Paid' || o.status === 'Pending')
      .reduce((sum, o) => sum + o.itemCount, 0);
    const completedOrdersCount = activeOrders.filter(
      (o) => o.status === 'Paid' || o.status === 'Pending'
    ).length;

    const scopedCusts =
      selectedBranch === 'all'
        ? customers
        : customers.filter((c) => c.preferredBranch === selectedBranch);

    const repeatRate =
      scopedCusts.length > 0
        ? Math.round(
            (scopedCusts.filter((c) => c.totalOrders > 1).length / scopedCusts.length) * 1000
          ) / 10
        : 0;

    const avgOrderValue = completedOrdersCount > 0 ? revenue / completedOrdersCount : 0;

    return {
      revenue,
      sales,
      orders: completedOrdersCount,
      customers: scopedCusts.length,
      repeatRate,
      avgOrderValue,
    };
  }, [orders, customers, selectedBranch]);

  const lowStockItems = useMemo(() => {
    return inventory.filter((item) => {
      const matchesBranch = selectedBranch === 'all' || item.branchId === selectedBranch;
      return matchesBranch && item.stock <= settings.lowStockThreshold;
    });
  }, [inventory, selectedBranch, settings.lowStockThreshold]);

  // Catalog & Inventory Actions
  const addProduct: RetailContextValue['addProduct'] = async (input) => {
    if (!activeBusinessId) return;
    const productId = makeId('prod');
    const skuPrefix = input.skuPrefix.toUpperCase().trim();
    const newProduct: Product = {
      id: productId,
      businessId: activeBusinessId,
      name: input.name.trim(),
      category: input.category,
      skuPrefix,
      price: input.price,
      cost: input.cost,
      unitsSold: 0,
      imageUrl: input.imageUrl,
      description: input.description.trim(),
      status: 'Active',
    };

    const skuSuffix =
      input.variantLabel
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'STD';

    const invId = makeId('inv');
    const newInventory: InventoryItem = {
      id: invId,
      businessId: activeBusinessId,
      productId,
      productName: newProduct.name,
      variantLabel: input.variantLabel || 'Standard',
      sku: `${skuPrefix}-${skuSuffix}`,
      branchId: input.branchId,
      stock: input.initialStock,
      reorderPoint: settings.lowStockThreshold,
      lastRestocked: formatCurrentRetailDate(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'businesses', activeBusinessId, 'products', productId),
        stripUndefined({ ...newProduct, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      );
      batch.set(
        doc(db, 'businesses', activeBusinessId, 'inventory', invId),
        stripUndefined({ ...newInventory, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      );
      await batch.commit();
      await writeAuditLog('PRODUCT_ADDED', 'product', productId, `Added SKU ${newInventory.sku} (${newProduct.name}).`);
      showToast(`Added "${newProduct.name}" to catalog and inventory.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `businesses/${activeBusinessId}/products`);
    }
  };

  const updateProductStatus = async (id: string, status: Product['status']) => {
    if (!activeBusinessId) return;
    try {
      await updateDoc(doc(db, 'businesses', activeBusinessId, 'products', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('PRODUCT_STATUS', 'product', id, `Updated product status to ${status}.`);
      showToast(`Product status updated to ${status}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${activeBusinessId}/products/${id}`);
    }
  };

  const restockInventoryItem = async (inventoryId: string, quantity: number) => {
    if (!activeBusinessId || quantity <= 0) return;
    const target = inventory.find((i) => i.id === inventoryId);
    if (!target) return;

    const logId = makeId('rst');
    const dateStr = formatCurrentRetailDate();
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', activeBusinessId, 'inventory', inventoryId), {
      stock: target.stock + quantity,
      lastRestocked: dateStr,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'businesses', activeBusinessId, 'restockLogs', logId),
      stripUndefined({
        id: logId,
        businessId: activeBusinessId,
        sku: target.sku,
        productLabel: `${target.productName} · ${target.variantLabel}`,
        branchId: target.branchId,
        quantityAdded: quantity,
        displayDate: dateStr,
        createdAt: serverTimestamp(),
      })
    );
    await batch.commit();
    await writeAuditLog('INVENTORY_RESTOCK', 'inventory', inventoryId, `Restocked +${quantity} units for ${target.sku}.`);
    showToast(`Restocked +${quantity} units for ${target.sku}.`, 'success');
  };

  const adjustInventoryStock = async (inventoryId: string, delta: number) => {
    if (!activeBusinessId) return;
    const target = inventory.find((i) => i.id === inventoryId);
    if (!target) return;
    const nextStock = Math.max(0, target.stock + delta);
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'inventory', inventoryId), {
      stock: nextStock,
      updatedAt: serverTimestamp(),
    });
    showToast(`Stock updated for ${target.sku}: ${nextStock} units.`, 'success');
  };

  // Customers & MCQs
  const addCustomer: RetailContextValue['addCustomer'] = async (input) => {
    if (!activeBusinessId) {
      throw new Error('No active business selected.');
    }
    const custId = makeId('cust');
    const codePrefix = (input.name.replace(/[^a-zA-Z]/g, '').slice(0, 4) || 'VIP').toUpperCase();
    const referralCode = `${codePrefix}${Math.floor(100 + Math.random() * 900)}`;
    const newCustomer: Customer = {
      id: custId,
      businessId: activeBusinessId,
      ...input,
      referralCode,
      totalOrders: 0,
      lifetimeSpend: 0,
      loyaltyPoints: input.tier === 'VIP Member' ? 500 : 100,
      lastVisit: formatCurrentRetailDate(),
    };

    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'customers', custId),
      stripUndefined({
        ...newCustomer,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('CUSTOMER_CREATED', 'customer', custId, `Added customer ${newCustomer.name}.`);
    showToast(`Customer "${input.name}" saved.`, 'success');
    return newCustomer;
  };

  const recordCustomerVisit: RetailContextValue['recordCustomerVisit'] = async (
    customerId,
    updates
  ) => {
    if (!activeBusinessId) return null;
    const existing = customers.find((c) => c.id === customerId);
    if (!existing) return null;

    const updatedCustomer: Customer = {
      ...existing,
      name: updates.name?.trim() || existing.name,
      email: updates.email !== undefined ? updates.email : existing.email,
      tier: updates.tier ?? existing.tier,
      preferredBranch: updates.preferredBranch ?? existing.preferredBranch,
      segments: updates.segments ?? existing.segments,
      customMcqAnswers: updates.customMcqAnswers ?? existing.customMcqAnswers,
      lastVisit: formatCurrentRetailDate(),
      visitFeedback: updates.visitFeedback ?? existing.visitFeedback,
    };

    await updateDoc(
      doc(db, 'businesses', activeBusinessId, 'customers', customerId),
      stripUndefined({
        name: updatedCustomer.name,
        email: updatedCustomer.email,
        tier: updatedCustomer.tier,
        preferredBranch: updatedCustomer.preferredBranch,
        segments: updatedCustomer.segments,
        customMcqAnswers: updatedCustomer.customMcqAnswers,
        lastVisit: updatedCustomer.lastVisit,
        visitFeedback: updatedCustomer.visitFeedback,
        updatedAt: serverTimestamp(),
      })
    );
    showToast(`Updated visit record for "${updatedCustomer.name}".`, 'success');
    return updatedCustomer;
  };

  const addChecklistItem: RetailContextValue['addChecklistItem'] = async (customerId, input) => {
    if (!activeBusinessId) throw new Error('No active business selected.');
    const cust = customers.find((c) => c.id === customerId);
    const newItem: CustomerChecklistItem = {
      id: makeId('chk'),
      itemToBring: input.itemToBring.trim(),
      forWhom: input.forWhom.trim(),
      dueDate: input.dueDate?.trim() || undefined,
      completed: false,
      createdAt: formatCurrentRetailDate(),
      aiDecision: input.aiDecision,
    };
    const nextChecklist = stripUndefined([newItem, ...(cust?.checklist ?? [])]);
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'customers', customerId), {
      checklist: nextChecklist,
      updatedAt: serverTimestamp(),
    });
    showToast(`Added "${newItem.itemToBring}" for ${newItem.forWhom} to checklist.`, 'success');
    return newItem;
  };

  const toggleChecklistItem: RetailContextValue['toggleChecklistItem'] = async (
    customerId,
    itemId
  ) => {
    if (!activeBusinessId) return;
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    const target = cust.checklist?.find((i) => i.id === itemId);
    const nextList = (cust.checklist ?? []).map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'customers', customerId), {
      checklist: stripUndefined(nextList),
      updatedAt: serverTimestamp(),
    });
    if (target) {
      showToast(
        target.completed
          ? `Marked "${target.itemToBring}" as pending.`
          : `Marked "${target.itemToBring}" as brought.`,
        'success'
      );
    }
  };

  const deleteChecklistItem: RetailContextValue['deleteChecklistItem'] = async (
    customerId,
    itemId
  ) => {
    if (!activeBusinessId) return;
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    const nextList = (cust.checklist ?? []).filter((item) => item.id !== itemId);
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'customers', customerId), {
      checklist: stripUndefined(nextList),
      updatedAt: serverTimestamp(),
    });
    showToast('Checklist item removed.', 'success');
  };

  const updateChecklistDecision: RetailContextValue['updateChecklistDecision'] = async (
    customerId,
    itemId,
    aiDecision
  ) => {
    if (!activeBusinessId) return;
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    const nextList = (cust.checklist ?? []).map((item) =>
      item.id === itemId ? { ...item, aiDecision } : item
    );
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'customers', customerId), {
      checklist: stripUndefined(nextList),
      updatedAt: serverTimestamp(),
    });
    showToast(
      `Priority scored: ${aiDecision.priorityLabel} (${aiDecision.priorityScore}/3).`,
      'success'
    );
  };

  // Orders & Lifecycle (POS checkout, Coupons, Loyalty, Referrals, Cancellations, Returns, Refunds)
  const createOrder: RetailContextValue['createOrder'] = async (input) => {
    if (!activeBusinessId) throw new Error('No active business selected.');
    const nextNum = 8493 + orders.length;
    const prefix = (settings.invoicePrefix || 'INV').toUpperCase();
    const customer =
      input.customerSnapshot ??
      (input.customerId ? customers.find((c) => c.id === input.customerId) ?? null : null);

    const itemCount = input.items.reduce((sum, item) => sum + item.quantity, 0);
    const orderId = makeId('ord');
    const displayDate = formatCurrentRetailDate();
    const dateKey = getTodayDateKey();

    const newOrder: Order = {
      id: orderId,
      businessId: activeBusinessId,
      orderNumber: `#${prefix}-${nextNum}`,
      customerId: customer?.id ?? 'walk-in',
      customerName: customer?.name ?? 'Walk-in Guest',
      customerTier: customer?.tier ?? 'New',
      branchId: input.branchId,
      channel: 'POS',
      paymentMethod: input.paymentMethod,
      items: input.items,
      itemCount,
      discountCode: input.discountCode,
      discountAmount: input.discountAmount,
      loyaltyPointsRedeemed: input.loyaltyPointsRedeemed ?? 0,
      loyaltyDiscountAmount: input.loyaltyDiscountAmount ?? 0,
      referralCodeUsed: input.referralCodeUsed,
      taxAmount: input.taxAmount,
      totalAmount: input.totalAmount,
      status: 'Paid',
      createdAt: `${displayDate} · Just now`,
      displayDate,
      dateKey,
      staffId: firebaseUser?.uid,
    };

    const batch = writeBatch(db);

    // 1. Order doc
    batch.set(
      doc(db, 'businesses', activeBusinessId, 'orders', orderId),
      stripUndefined({
        ...newOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 2. Decrement branch inventory & increment product unitsSold
    const prodQtyMap = new Map<string, number>();
    input.items.forEach((line) => {
      prodQtyMap.set(line.productId, (prodQtyMap.get(line.productId) ?? 0) + line.quantity);
    });
    prodQtyMap.forEach((qty, prodId) => {
      const prod = products.find((p) => p.id === prodId);
      if (prod) {
        batch.update(doc(db, 'businesses', activeBusinessId, 'products', prodId), {
          unitsSold: prod.unitsSold + qty,
          updatedAt: serverTimestamp(),
        });
      }
      const inv = inventory.find((i) => i.branchId === input.branchId && i.productId === prodId);
      if (inv) {
        batch.update(doc(db, 'businesses', activeBusinessId, 'inventory', inv.id), {
          stock: Math.max(0, inv.stock - qty),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 3. Loyalty earn & redeem
    const earnedPoints = Math.round((input.totalAmount / 100) * settings.loyaltyPointsPerHundred);
    const redeemedPoints = input.loyaltyPointsRedeemed ?? 0;

    if (customer) {
      const nextPoints = Math.max(0, customer.loyaltyPoints - redeemedPoints + earnedPoints);
      const nextSpend = customer.lifetimeSpend + input.totalAmount;
      const nextTier: CustomerTier =
        nextSpend >= 25000 ? 'VIP Member' : customer.totalOrders + 1 >= 2 ? 'Repeat' : customer.tier;
      batch.update(doc(db, 'businesses', activeBusinessId, 'customers', customer.id), {
        totalOrders: customer.totalOrders + 1,
        lifetimeSpend: nextSpend,
        loyaltyPoints: nextPoints,
        tier: nextTier,
        lastVisit: displayDate,
        updatedAt: serverTimestamp(),
      });

      if (earnedPoints > 0) {
        const txId = makeId('ltx');
        batch.set(doc(db, 'businesses', activeBusinessId, 'loyaltyTransactions', txId), {
          id: txId,
          businessId: activeBusinessId,
          customerId: customer.id,
          customerName: customer.name,
          type: 'Earn',
          points: earnedPoints,
          note: `Order ${newOrder.orderNumber}`,
          displayDate,
          createdAt: serverTimestamp(),
        });
      }
      if (redeemedPoints > 0) {
        const rtxId = makeId('ltx');
        batch.set(doc(db, 'businesses', activeBusinessId, 'loyaltyTransactions', rtxId), {
          id: rtxId,
          businessId: activeBusinessId,
          customerId: customer.id,
          customerName: customer.name,
          type: 'Redeem',
          points: -redeemedPoints,
          note: `Redeemed at checkout (${newOrder.orderNumber})`,
          displayDate,
          createdAt: serverTimestamp(),
        });
      }
    }

    // 4. Coupon usage + redemption log
    if (input.discountCode) {
      const cpn = coupons.find((c) => c.code === input.discountCode);
      if (cpn) {
        batch.update(doc(db, 'businesses', activeBusinessId, 'coupons', cpn.id), {
          usageCount: cpn.usageCount + 1,
          updatedAt: serverTimestamp(),
        });
        const redId = makeId('red');
        batch.set(
          doc(db, 'businesses', activeBusinessId, 'couponRedemptions', redId),
          stripUndefined({
            id: redId,
            businessId: activeBusinessId,
            couponId: cpn.id,
            code: cpn.code,
            orderId,
            orderNumber: newOrder.orderNumber,
            customerName: newOrder.customerName,
            branchId: input.branchId,
            discountSaved: input.discountAmount,
            redeemedDate: displayDate,
            createdAt: serverTimestamp(),
          })
        );
      }
    }

    // 5. Referral conversion
    if (input.referralCodeUsed) {
      const refCode = input.referralCodeUsed.trim().toUpperCase();
      const pendingRef = referrals.find(
        (r) => r.referralCode === refCode && r.status === 'Pending'
      );
      if (pendingRef) {
        batch.update(doc(db, 'businesses', activeBusinessId, 'referrals', pendingRef.id), {
          status: 'Rewarded',
          convertedOrderId: orderId,
          revenueGenerated: input.totalAmount,
          updatedAt: serverTimestamp(),
        });
        const referrerCust = customers.find((c) => c.id === pendingRef.referrerCustomerId);
        if (referrerCust) {
          batch.update(doc(db, 'businesses', activeBusinessId, 'customers', referrerCust.id), {
            loyaltyPoints: referrerCust.loyaltyPoints + pendingRef.rewardPoints,
            updatedAt: serverTimestamp(),
          });
          const ltxId = makeId('ltx');
          batch.set(doc(db, 'businesses', activeBusinessId, 'loyaltyTransactions', ltxId), {
            id: ltxId,
            businessId: activeBusinessId,
            customerId: referrerCust.id,
            customerName: referrerCust.name,
            type: 'Referral',
            points: pendingRef.rewardPoints,
            note: `Referral reward from ${newOrder.orderNumber}`,
            displayDate,
            createdAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
    await writeAuditLog(
      'ORDER_COMPLETED',
      'order',
      orderId,
      `Created order ${newOrder.orderNumber} for ${newOrder.customerName} (${formatINR(newOrder.totalAmount)}).`
    );
    showToast(
      `Completed POS order ${newOrder.orderNumber} (${formatINR(newOrder.totalAmount)})`,
      'success'
    );
    return newOrder;
  };

  const updateOrderStatus: RetailContextValue['updateOrderStatus'] = async (
    orderId,
    status,
    reason,
    refundedAmount
  ) => {
    if (!activeBusinessId) return;
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.status === status) return;

    const batch = writeBatch(db);
    const isReversal =
      (target.status === 'Paid' || target.status === 'Pending') &&
      (status === 'Cancelled' || status === 'Returned' || status === 'Refunded');

    const computedRefund =
      refundedAmount !== undefined
        ? Math.max(0, Math.min(target.totalAmount, refundedAmount))
        : isReversal
        ? target.totalAmount
        : 0;

    batch.update(
      doc(db, 'businesses', activeBusinessId, 'orders', orderId),
      stripUndefined({
        status,
        statusReason: reason?.trim() || undefined,
        refundedAmount: computedRefund,
        updatedAt: serverTimestamp(),
      })
    );

    if (isReversal) {
      // Restore stock for returned/cancelled/refunded items
      target.items.forEach((line) => {
        const inv = inventory.find(
          (i) => i.branchId === target.branchId && i.productId === line.productId
        );
        if (inv) {
          batch.update(doc(db, 'businesses', activeBusinessId, 'inventory', inv.id), {
            stock: inv.stock + line.quantity,
            updatedAt: serverTimestamp(),
          });
        }
      });

      const cust = customers.find((c) => c.id === target.customerId);
      if (cust) {
        const pointsEarnedToReverse = Math.round(
          (target.totalAmount / 100) * settings.loyaltyPointsPerHundred
        );
        batch.update(doc(db, 'businesses', activeBusinessId, 'customers', cust.id), {
          lifetimeSpend: Math.max(0, cust.lifetimeSpend - computedRefund),
          loyaltyPoints: Math.max(0, cust.loyaltyPoints - pointsEarnedToReverse),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    await writeAuditLog(
      'ORDER_STATUS_UPDATED',
      'order',
      orderId,
      `Order ${target.orderNumber} changed from ${target.status} to ${status}${reason ? ` (${reason})` : ''}.`
    );
    showToast(`Order ${target.orderNumber} updated to ${status}.`, 'success');
  };

  // Coupons & Campaigns
  const addCoupon: RetailContextValue['addCoupon'] = async (input) => {
    if (!activeBusinessId) return;
    const id = makeId('cpn');
    const newCoupon: Coupon = {
      id,
      businessId: activeBusinessId,
      ...input,
      code: input.code.toUpperCase().trim(),
      usageCount: 0,
      active: true,
    };
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'coupons', id),
      stripUndefined({
        ...newCoupon,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('COUPON_CREATED', 'coupon', id, `Created coupon ${newCoupon.code}.`);
    showToast(`Coupon "${newCoupon.code}" created.`, 'success');
  };

  const toggleCoupon = async (couponId: string) => {
    if (!activeBusinessId) return;
    const c = coupons.find((x) => x.id === couponId);
    if (!c) return;
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'coupons', couponId), {
      active: !c.active,
      updatedAt: serverTimestamp(),
    });
    showToast(`Coupon ${c.code} ${!c.active ? 'activated' : 'paused'}.`, 'success');
  };

  const addCampaign: RetailContextValue['addCampaign'] = async (input) => {
    if (!activeBusinessId) return;
    const id = makeId('cmp');
    const matchedAudienceCount = customers.length;
    const newCampaign: Campaign = {
      id,
      businessId: activeBusinessId,
      ...input,
      sentCount: input.status === 'Active' ? matchedAudienceCount : 0,
      conversionRate: 0,
      revenueAttributed: 0,
    };
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'campaigns', id),
      stripUndefined({
        ...newCampaign,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('CAMPAIGN_SAVED', 'campaign', id, `Created ${input.channel} campaign "${input.name}".`);
    showToast(`Campaign "${input.name}" saved.`, 'success');
  };

  const setCampaignStatus = async (campaignId: string, status: Campaign['status']) => {
    if (!activeBusinessId) return;
    const target = campaigns.find((c) => c.id === campaignId);
    if (!target) return;
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'campaigns', campaignId), {
      status,
      sentCount:
        status === 'Active' && target.sentCount === 0 ? customers.length : target.sentCount,
      updatedAt: serverTimestamp(),
    });
    showToast(`Campaign "${target.name}" marked ${status}.`, 'success');
  };

  const toggleCampaignStatus = async (campaignId: string) => {
    const target = campaigns.find((c) => c.id === campaignId);
    if (!target) return;
    await setCampaignStatus(campaignId, target.status === 'Active' ? 'Paused' : 'Active');
  };

  // Loyalty & Referrals
  const addReward: RetailContextValue['addReward'] = async (input) => {
    if (!activeBusinessId) return;
    const id = makeId('rew');
    const newReward: LoyaltyReward = {
      id,
      businessId: activeBusinessId,
      ...input,
      active: true,
      redemptionCount: 0,
    };
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'rewards', id),
      stripUndefined({
        ...newReward,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('REWARD_CREATED', 'reward', id, `Added loyalty reward "${input.title}" (${input.pointsCost} pts).`);
    showToast(`Reward "${input.title}" added to catalogue.`, 'success');
  };

  const toggleReward = async (rewardId: string) => {
    if (!activeBusinessId) return;
    const rew = rewards.find((r) => r.id === rewardId);
    if (!rew) return;
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'rewards', rewardId), {
      active: !rew.active,
      updatedAt: serverTimestamp(),
    });
  };

  const redeemRewardForCustomer = async (customerId: string, rewardId: string): Promise<boolean> => {
    if (!activeBusinessId) return false;
    const cust = customers.find((c) => c.id === customerId);
    const rew = rewards.find((r) => r.id === rewardId);
    if (!cust || !rew || !rew.active) return false;
    if (cust.loyaltyPoints < rew.pointsCost) {
      showToast(`${cust.name} needs ${rew.pointsCost} pts (currently ${cust.loyaltyPoints} pts).`, 'warning');
      return false;
    }

    const txId = makeId('ltx');
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', activeBusinessId, 'customers', customerId), {
      loyaltyPoints: cust.loyaltyPoints - rew.pointsCost,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', activeBusinessId, 'rewards', rewardId), {
      redemptionCount: rew.redemptionCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', activeBusinessId, 'loyaltyTransactions', txId), {
      id: txId,
      businessId: activeBusinessId,
      customerId: cust.id,
      customerName: cust.name,
      type: 'Redeem',
      points: -rew.pointsCost,
      note: `Redeemed reward: ${rew.title} (${formatINR(rew.discountValueINR)} value)`,
      displayDate: formatCurrentRetailDate(),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    showToast(`Redeemed "${rew.title}" for ${cust.name}.`, 'success');
    return true;
  };

  const adjustCustomerPoints = async (customerId: string, delta: number, note: string) => {
    if (!activeBusinessId || delta === 0) return;
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    const txId = makeId('ltx');
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', activeBusinessId, 'customers', customerId), {
      loyaltyPoints: Math.max(0, cust.loyaltyPoints + delta),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', activeBusinessId, 'loyaltyTransactions', txId), {
      id: txId,
      businessId: activeBusinessId,
      customerId: cust.id,
      customerName: cust.name,
      type: 'Adjustment',
      points: delta,
      note: note.trim() || 'Manual points adjustment',
      displayDate: formatCurrentRetailDate(),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    showToast(`Updated ${cust.name}'s points by ${delta > 0 ? `+${delta}` : delta}.`, 'success');
  };

  const createReferral: RetailContextValue['createReferral'] = async (input) => {
    if (!activeBusinessId) return;
    const referrer = customers.find((c) => c.id === input.referrerCustomerId);
    if (!referrer) return;
    const code = referrer.referralCode || `REF${Math.floor(1000 + Math.random() * 9000)}`;
    const id = makeId('ref');
    const batch = writeBatch(db);
    if (!referrer.referralCode) {
      batch.update(doc(db, 'businesses', activeBusinessId, 'customers', referrer.id), {
        referralCode: code,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(
      doc(db, 'businesses', activeBusinessId, 'referrals', id),
      stripUndefined({
        id,
        businessId: activeBusinessId,
        referrerCustomerId: referrer.id,
        referrerName: referrer.name,
        referralCode: code,
        refereeName: input.refereeName.trim(),
        refereePhone: input.refereePhone?.trim() || undefined,
        rewardPoints: Math.max(0, input.rewardPoints),
        status: 'Pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await batch.commit();
    showToast(`Referral invite ${code} logged for ${input.refereeName}.`, 'success');
  };

  const markReferralStatus = async (referralId: string, status: Referral['status']) => {
    if (!activeBusinessId) return;
    const ref = referrals.find((r) => r.id === referralId);
    if (!ref) return;
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', activeBusinessId, 'referrals', referralId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'Rewarded' && ref.status !== 'Rewarded') {
      const cust = customers.find((c) => c.id === ref.referrerCustomerId);
      if (cust) {
        batch.update(doc(db, 'businesses', activeBusinessId, 'customers', cust.id), {
          loyaltyPoints: cust.loyaltyPoints + ref.rewardPoints,
          updatedAt: serverTimestamp(),
        });
        const txId = makeId('ltx');
        batch.set(doc(db, 'businesses', activeBusinessId, 'loyaltyTransactions', txId), {
          id: txId,
          businessId: activeBusinessId,
          customerId: cust.id,
          customerName: cust.name,
          type: 'Referral',
          points: ref.rewardPoints,
          note: `Referral reward credited for ${ref.refereeName}`,
          displayDate: formatCurrentRetailDate(),
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    showToast(`Referral status updated to ${status}.`, 'success');
  };

  // Daily Closing (Z-Report)
  const createDailyClosing: RetailContextValue['createDailyClosing'] = async (input) => {
    if (!activeBusinessId || !firebaseUser) return null;
    const id = makeId('cls');
    const closing: DailyClosing = {
      id,
      businessId: activeBusinessId,
      branchId: input.branchId,
      dateKey: input.dateKey,
      openingCash: input.openingCash,
      countedCash: input.countedCash,
      expectedCash: input.expectedCash,
      cashSales: input.cashSales,
      upiSales: input.upiSales,
      cardSales: input.cardSales,
      grossSales: input.grossSales,
      discountsTotal: input.discountsTotal,
      refundsTotal: input.refundsTotal,
      gstTotal: input.gstTotal,
      netSales: input.netSales,
      orderCount: input.orderCount,
      closedByName: userProfile?.displayName || firebaseUser.displayName || 'Staff',
      closedByUid: firebaseUser.uid,
      notes: input.notes?.trim() || undefined,
    };

    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'dailyClosings', id),
      stripUndefined({
        ...closing,
        createdAt: serverTimestamp(),
      })
    );
    await writeAuditLog(
      'DAILY_CLOSING_SAVED',
      'dailyClosing',
      id,
      `Closed register for ${input.dateKey} · Net Sales ${formatINR(input.netSales)}.`
    );
    showToast(`Daily closing saved for ${input.dateKey}.`, 'success');
    return closing;
  };

  // Staff & Attendance
  const addStaffMember: RetailContextValue['addStaffMember'] = async (input) => {
    if (!activeBusinessId) return;
    const id = makeId('stf');
    const newMember: StaffMember = {
      id,
      businessId: activeBusinessId,
      ...input,
      salesThisMonth: 0,
      ordersHandled: 0,
    };
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'staff', id),
      stripUndefined({
        ...newMember,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('STAFF_ADDED', 'staff', id, `Added staff member ${input.name} (${input.role}).`);
    showToast(`Added ${input.name} to team roster.`, 'success');
  };

  const toggleStaffShift = async (staffId: string) => {
    if (!activeBusinessId) return;
    const member = staff.find((s) => s.id === staffId);
    if (!member) return;
    const nextStatus = member.shiftStatus === 'On Shift' ? 'Off Shift' : 'On Shift';
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'staff', staffId), {
      shiftStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
    showToast(`${member.name} marked ${nextStatus}.`, 'success');
  };

  const updateStaffShiftTime = async (staffId: string, entryTime: string, exitTime: string) => {
    if (!activeBusinessId) return;
    await updateDoc(doc(db, 'businesses', activeBusinessId, 'staff', staffId), {
      entryTime,
      exitTime,
      updatedAt: serverTimestamp(),
    });
    showToast('Shift timings updated.', 'success');
  };

  const clockInStaff = async (staffId: string, note?: string) => {
    if (!activeBusinessId) return;
    const member = staff.find((s) => s.id === staffId);
    if (!member) return;
    const id = makeId('att');
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'businesses', activeBusinessId, 'attendance', id),
      stripUndefined({
        id,
        businessId: activeBusinessId,
        staffId: member.id,
        staffName: member.name,
        branchId: member.branchId,
        dateKey: getTodayDateKey(),
        checkInTime: nowTime,
        status: 'Checked In',
        note: note?.trim() || undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    batch.update(doc(db, 'businesses', activeBusinessId, 'staff', staffId), {
      shiftStatus: 'On Shift',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    showToast(`${member.name} checked in at ${nowTime}.`, 'success');
  };

  const clockOutStaff = async (attendanceId: string, note?: string) => {
    if (!activeBusinessId) return;
    const log = attendance.find((a) => a.id === attendanceId);
    if (!log || log.status !== 'Checked In') return;

    const now = new Date();
    const outTime = now.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const [inH, inM] = log.checkInTime.split(':').map(Number);
    const [outH, outM] = outTime.split(':').map(Number);
    let hoursWorked = 0.25;
    if (Number.isFinite(inH) && Number.isFinite(inM) && Number.isFinite(outH) && Number.isFinite(outM)) {
      const diffMins = Math.max(5, outH * 60 + outM - (inH * 60 + inM));
      hoursWorked = Math.round((diffMins / 60) * 100) / 100;
    }

    const batch = writeBatch(db);
    batch.update(
      doc(db, 'businesses', activeBusinessId, 'attendance', attendanceId),
      stripUndefined({
        checkOutTime: outTime,
        hoursWorked,
        status: 'Completed',
        note: note?.trim() || log.note || undefined,
        updatedAt: serverTimestamp(),
      })
    );
    batch.update(doc(db, 'businesses', activeBusinessId, 'staff', log.staffId), {
      shiftStatus: 'Off Shift',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    showToast(`${log.staffName} checked out (${hoursWorked} hrs).`, 'success');
  };

  // Branches
  const addBranch: RetailContextValue['addBranch'] = async (input) => {
    if (!activeBusinessId) return;
    const id = makeId('br');
    const newBranch: BranchInfo = {
      id,
      businessId: activeBusinessId,
      ...input,
      active: input.active ?? true,
      baselineRevenue: 0,
      baselineSales: 0,
      baselineOrders: 0,
      baselineCustomers: 0,
      repeatRate: 0,
    };
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'branches', id),
      stripUndefined({
        ...newBranch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('BRANCH_CREATED', 'branch', id, `Created branch "${input.name}" in ${input.city}.`);
    showToast(`Branch "${input.name}" created.`, 'success');
  };

  const updateBranch: RetailContextValue['updateBranch'] = async (branchId, updates) => {
    if (!activeBusinessId) return;
    const allowedPayload = stripUndefined({
      name: updates.name,
      shortName: updates.shortName,
      address: updates.address,
      city: updates.city,
      manager: updates.manager,
      phone: updates.phone,
      hours: updates.hours,
      registersActive: updates.registersActive,
      registersTotal: updates.registersTotal,
      dailyTarget: updates.dailyTarget,
      active: updates.active,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(
      doc(db, 'businesses', activeBusinessId, 'branches', branchId),
      allowedPayload
    );
    await writeAuditLog('BRANCH_UPDATED', 'branch', branchId, `Updated branch ${updates.name ?? branchId}.`);
    showToast('Branch details updated.', 'success');
  };

  // Suppliers, Purchases & Stock Transfers
  const addSupplier: RetailContextValue['addSupplier'] = async (input) => {
    if (!activeBusinessId) return;
    const id = makeId('sup');
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'suppliers', id),
      stripUndefined({
        id,
        businessId: activeBusinessId,
        ...input,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('SUPPLIER_ADDED', 'supplier', id, `Added supplier ${input.name}.`);
    showToast(`Supplier "${input.name}" saved.`, 'success');
  };

  const createPurchaseRecord: RetailContextValue['createPurchaseRecord'] = async (input) => {
    if (!activeBusinessId) return;
    const supplier = suppliers.find((s) => s.id === input.supplierId);
    const inv = inventory.find((i) => i.id === input.inventoryId);
    if (!supplier || !inv) return;

    const id = makeId('pur');
    const totalCost = Math.round(input.quantity * input.unitCost);
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'purchases', id),
      stripUndefined({
        id,
        businessId: activeBusinessId,
        supplierId: supplier.id,
        supplierName: supplier.name,
        inventoryId: inv.id,
        sku: inv.sku,
        productLabel: `${inv.productName} · ${inv.variantLabel}`,
        branchId: inv.branchId,
        quantity: input.quantity,
        unitCost: input.unitCost,
        totalCost,
        invoiceRef: input.invoiceRef?.trim() || undefined,
        status: 'Ordered',
        displayDate: formatCurrentRetailDate(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await writeAuditLog('PURCHASE_ORDERED', 'purchase', id, `Ordered ${input.quantity} x ${inv.sku} from ${supplier.name}.`);
    showToast(`Purchase order saved (${inv.sku} x${input.quantity}).`, 'success');
  };

  const receivePurchaseRecord = async (purchaseId: string) => {
    if (!activeBusinessId) return;
    const pur = purchases.find((p) => p.id === purchaseId);
    if (!pur || pur.status !== 'Ordered') return;
    const inv = inventory.find((i) => i.id === pur.inventoryId);

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', activeBusinessId, 'purchases', purchaseId), {
      status: 'Received',
      updatedAt: serverTimestamp(),
    });
    if (inv) {
      batch.update(doc(db, 'businesses', activeBusinessId, 'inventory', inv.id), {
        stock: inv.stock + pur.quantity,
        lastRestocked: formatCurrentRetailDate(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog('PURCHASE_RECEIVED', 'purchase', purchaseId, `Received ${pur.quantity} units of ${pur.sku} into stock.`);
    showToast(`Received +${pur.quantity} units for ${pur.sku}.`, 'success');
  };

  const createStockTransfer: RetailContextValue['createStockTransfer'] = async (input) => {
    if (!activeBusinessId) return;
    const srcInv = inventory.find((i) => i.id === input.sourceInventoryId);
    if (!srcInv || srcInv.branchId === input.toBranchId) return;
    if (input.quantity > srcInv.stock) {
      showToast(`Only ${srcInv.stock} units available in source branch.`, 'warning');
      return;
    }

    const id = makeId('trf');
    await setDoc(
      doc(db, 'businesses', activeBusinessId, 'stockTransfers', id),
      stripUndefined({
        id,
        businessId: activeBusinessId,
        sourceInventoryId: srcInv.id,
        productId: srcInv.productId,
        productName: srcInv.productName,
        variantLabel: srcInv.variantLabel,
        sku: srcInv.sku,
        fromBranchId: srcInv.branchId,
        toBranchId: input.toBranchId,
        quantity: input.quantity,
        status: 'Pending',
        note: input.note?.trim() || undefined,
        displayDate: formatCurrentRetailDate(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    showToast(`Stock transfer queued (${srcInv.sku} x${input.quantity}).`, 'success');
  };

  const completeStockTransfer = async (transferId: string) => {
    if (!activeBusinessId) return;
    const trf = stockTransfers.find((t) => t.id === transferId);
    if (!trf || trf.status !== 'Pending') return;

    const srcInv = inventory.find((i) => i.id === trf.sourceInventoryId);
    if (!srcInv || srcInv.stock < trf.quantity) {
      showToast('Insufficient stock in source branch to complete transfer.', 'warning');
      return;
    }

    const destInv = inventory.find(
      (i) => i.branchId === trf.toBranchId && i.sku === trf.sku
    );

    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', activeBusinessId, 'stockTransfers', transferId), {
      status: 'Completed',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', activeBusinessId, 'inventory', srcInv.id), {
      stock: srcInv.stock - trf.quantity,
      updatedAt: serverTimestamp(),
    });

    if (destInv) {
      batch.update(doc(db, 'businesses', activeBusinessId, 'inventory', destInv.id), {
        stock: destInv.stock + trf.quantity,
        lastRestocked: formatCurrentRetailDate(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const newInvId = makeId('inv');
      batch.set(
        doc(db, 'businesses', activeBusinessId, 'inventory', newInvId),
        stripUndefined({
          id: newInvId,
          businessId: activeBusinessId,
          productId: srcInv.productId,
          productName: srcInv.productName,
          variantLabel: srcInv.variantLabel,
          sku: srcInv.sku,
          branchId: trf.toBranchId,
          stock: trf.quantity,
          reorderPoint: srcInv.reorderPoint,
          lastRestocked: formatCurrentRetailDate(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    await batch.commit();
    await writeAuditLog(
      'STOCK_TRANSFER_COMPLETED',
      'stockTransfer',
      transferId,
      `Transferred ${trf.quantity} x ${trf.sku} to ${trf.toBranchId}.`
    );
    showToast(`Completed transfer of ${trf.quantity} x ${trf.sku}.`, 'success');
  };

  // Store Profile & Settings
  const updateSettings = async (next: Partial<StoreSettings>) => {
    if (!activeBusinessId) return;
    const payload = stripUndefined({
      ...next,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'businesses', activeBusinessId), payload);
    await writeAuditLog('SETTINGS_UPDATED', 'business', activeBusinessId, 'Updated store profile, invoice, or notification settings.');
    showToast('Store profile & settings saved.', 'success');
  };

  // Owner utility to clear tenant test products/orders if desired (safe single-tenant batch cleanup)
  const resetDemoData = async () => {
    if (!activeBusinessId || !isOwner) {
      showToast('Only the business owner can clear workspace records.', 'warning');
      return;
    }
    const clearCollections = [
      { name: 'products', rows: products },
      { name: 'inventory', rows: inventory },
      { name: 'customers', rows: customers },
      { name: 'coupons', rows: coupons },
      { name: 'campaigns', rows: campaigns },
    ];
    const batch = writeBatch(db);
    let count = 0;
    for (const col of clearCollections) {
      for (const r of col.rows) {
        if (count < 450) {
          batch.delete(doc(db, 'businesses', activeBusinessId, col.name, r.id));
          count++;
        }
      }
    }
    if (count > 0) {
      await batch.commit();
    }
    showToast('Editable catalog & customer entries cleared.', 'success');
  };

  return (
    <RetailContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        activeBusinessId,
        membership,
        members,
        inviteCodes,
        tenantLoading,
        showWorkspaceSwitcher,
        setShowWorkspaceSwitcher,
        signInWithGoogle,
        signOutUser,
        registerBusiness,
        joinBusinessByInviteCode,
        createInviteCode,
        toggleInviteCode,
        updateMemberPermissions,
        isManagerOrOwner,
        isOwner,
        theme,
        toggleTheme,
        activeNav,
        setActiveNav,
        selectedBranch,
        setSelectedBranch,
        branches: scopedBranches,
        products,
        inventory,
        orders,
        customers,
        coupons,
        couponRedemptions,
        campaigns,
        rewards,
        loyaltyTransactions,
        referrals,
        staff,
        attendance,
        suppliers,
        purchases,
        stockTransfers,
        dailyClosings,
        restockLogs,
        auditLogs,
        settings,
        toasts,
        showToast,
        dismissToast,
        metrics,
        lowStockItems,
        isAddProductOpen,
        setIsAddProductOpen,
        isAddCustomerOpen,
        setIsAddCustomerOpen,
        isSearchOpen,
        setIsSearchOpen,
        selectedOrderId,
        setSelectedOrderId,
        receiptOrderId,
        setReceiptOrderId,
        preselectedPosCustomerId,
        setPreselectedPosCustomerId,
        openPosForCustomer,
        addProduct,
        updateProductStatus,
        addCustomer,
        recordCustomerVisit,
        addChecklistItem,
        toggleChecklistItem,
        deleteChecklistItem,
        updateChecklistDecision,
        restockInventoryItem,
        adjustInventoryStock,
        createOrder,
        updateOrderStatus,
        addCoupon,
        toggleCoupon,
        addCampaign,
        toggleCampaignStatus,
        setCampaignStatus,
        addReward,
        toggleReward,
        redeemRewardForCustomer,
        adjustCustomerPoints,
        createReferral,
        markReferralStatus,
        createDailyClosing,
        addStaffMember,
        toggleStaffShift,
        updateStaffShiftTime,
        clockInStaff,
        clockOutStaff,
        addBranch,
        updateBranch,
        addSupplier,
        createPurchaseRecord,
        receivePurchaseRecord,
        createStockTransfer,
        completeStockTransfer,
        revenueAdjustments,
        updateSettings,
        resetDemoData,
      }}
    >
      {children}
    </RetailContext.Provider>
  );
};

export function useRetail() {
  const ctx = useContext(RetailContext);
  if (!ctx) throw new Error('useRetail must be used within RetailProvider');
  return ctx;
}
