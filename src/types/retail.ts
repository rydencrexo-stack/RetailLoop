export type BranchId = string;
export type ConcreteBranchId = string;

export type ThemeMode = 'light' | 'dark';

export type UserRole = 'Owner' | 'Store Manager' | 'Senior Stylist' | 'POS Associate';

export type NavSectionId =
  | 'overview'
  | 'billing'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'analytics'
  | 'marketing'
  | 'loyalty'
  | 'closing'
  | 'staff'
  | 'branches'
  | 'suppliers'
  | 'audit'
  | 'settings'
  | 'help'
  | 'account';

export type OrderStatus = 'Paid' | 'Pending' | 'Cancelled' | 'Returned' | 'Refunded';
export type CustomerTier = 'VIP Member' | 'Repeat' | 'New';

export interface McqQuestionConfig {
  id: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
  required: boolean;
}

export interface BranchInfo {
  id: ConcreteBranchId;
  businessId?: string;
  name: string;
  shortName: string;
  address: string;
  city: string;
  manager: string;
  phone: string;
  hours: string;
  registersActive: number;
  registersTotal: number;
  dailyTarget: number;
  active?: boolean;
  baselineRevenue: number;
  baselineSales: number;
  baselineOrders: number;
  baselineCustomers: number;
  repeatRate: number;
}

export interface Product {
  id: string;
  businessId?: string;
  name: string;
  category: 'Knitwear' | 'Denim' | 'Outerwear' | 'Shirts' | 'Accessories';
  skuPrefix: string;
  price: number;
  cost: number;
  unitsSold: number;
  imageUrl?: string;
  description: string;
  status: 'Active' | 'Draft' | 'Archived';
}

export interface InventoryItem {
  id: string;
  businessId?: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  branchId: ConcreteBranchId;
  stock: number;
  reorderPoint: number;
  lastRestocked: string;
}

export interface OrderLineItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  businessId?: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerTier: CustomerTier;
  branchId: ConcreteBranchId;
  channel: 'POS' | 'Online';
  paymentMethod: 'UPI' | 'Card' | 'Cash';
  items: OrderLineItem[];
  itemCount: number;
  discountCode?: string;
  discountAmount: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  referralCodeUsed?: string;
  taxAmount: number;
  totalAmount: number;
  refundedAmount?: number;
  statusReason?: string;
  status: OrderStatus;
  createdAt: string;
  displayDate?: string;
  dateKey?: string;
  staffId?: string;
}

export interface CustomerVisitFeedback {
  purchased: boolean;
  clothingTypes?: string[];
  noPurchaseReasons?: string[];
  notes?: string;
  recordedAt: string;
}

export interface CustomerChecklistDecision {
  priorityChoice: 'urgent_pickup' | 'restock_transfer' | 'tailor_followup' | 'routine_reminder';
  priorityScore: number;
  priorityLabel: string;
  needsStaffAction: boolean;
  actionConfidence: number;
  stockAvailableLikely: boolean;
  evaluatedAt: string;
}

export interface CustomerChecklistItem {
  id: string;
  itemToBring: string;
  forWhom: string;
  dueDate?: string;
  completed: boolean;
  createdAt: string;
  aiDecision?: CustomerChecklistDecision;
}

export interface Customer {
  id: string;
  businessId?: string;
  name: string;
  email?: string;
  phone: string;
  tier: CustomerTier;
  preferredBranch: ConcreteBranchId;
  segments?: string[];
  referralCode?: string;
  referredByCode?: string;
  totalOrders: number;
  lifetimeSpend: number;
  loyaltyPoints: number;
  lastVisit: string;
  visitFeedback?: CustomerVisitFeedback;
  customMcqAnswers?: Record<string, string[]>;
  checklist?: CustomerChecklistItem[];
}

export interface Coupon {
  id: string;
  businessId?: string;
  code: string;
  description: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minSpend: number;
  maxUses?: number;
  usageCount: number;
  branchId?: string;
  active: boolean;
  expiresAt: string;
}

export interface CouponRedemption {
  id: string;
  businessId?: string;
  couponId: string;
  code: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  branchId?: string;
  discountSaved: number;
  redeemedDate?: string;
}

export interface Campaign {
  id: string;
  businessId?: string;
  name: string;
  templateName?: string;
  messageBody?: string;
  channel: 'Email' | 'WhatsApp' | 'In-Store';
  audience: string;
  scheduledFor?: string;
  status: 'Active' | 'Scheduled' | 'Paused' | 'Completed';
  sentCount: number;
  conversionRate: number;
  revenueAttributed: number;
}

export interface LoyaltyReward {
  id: string;
  businessId?: string;
  title: string;
  description?: string;
  pointsCost: number;
  discountValueINR: number;
  active: boolean;
  redemptionCount: number;
}

export interface LoyaltyTransaction {
  id: string;
  businessId?: string;
  customerId: string;
  customerName: string;
  type: 'Earn' | 'Redeem' | 'Referral' | 'Adjustment';
  points: number;
  note: string;
  displayDate?: string;
}

export interface Referral {
  id: string;
  businessId?: string;
  referrerCustomerId: string;
  referrerName: string;
  referralCode: string;
  refereeName: string;
  refereePhone?: string;
  rewardPoints: number;
  status: 'Pending' | 'Converted' | 'Rewarded';
  convertedOrderId?: string;
  revenueGenerated?: number;
}

export interface StaffMember {
  id: string;
  businessId?: string;
  name: string;
  phone: string;
  role: UserRole;
  branchId: ConcreteBranchId;
  email?: string;
  entryTime: string;
  exitTime: string;
  shiftStatus: 'On Shift' | 'Off Shift';
  salesThisMonth: number;
  ordersHandled?: number;
}

export interface AttendanceLog {
  id: string;
  businessId?: string;
  staffId: string;
  staffName: string;
  branchId: ConcreteBranchId;
  dateKey: string;
  checkInTime: string;
  checkOutTime?: string;
  hoursWorked?: number;
  status: 'Checked In' | 'Completed';
  note?: string;
}

export interface Supplier {
  id: string;
  businessId?: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  gstin?: string;
  city?: string;
  category?: string;
  leadTimeDays?: number;
}

export interface PurchaseRecord {
  id: string;
  businessId?: string;
  supplierId: string;
  supplierName: string;
  inventoryId: string;
  sku: string;
  productLabel?: string;
  branchId: ConcreteBranchId;
  quantity: number;
  unitCost: number;
  totalCost: number;
  invoiceRef?: string;
  status: 'Ordered' | 'Received';
  displayDate?: string;
}

export interface StockTransfer {
  id: string;
  businessId?: string;
  sourceInventoryId: string;
  productId: string;
  productName?: string;
  variantLabel?: string;
  sku: string;
  fromBranchId: ConcreteBranchId;
  toBranchId: ConcreteBranchId;
  quantity: number;
  status: 'Pending' | 'Completed' | 'Cancelled';
  note?: string;
  displayDate?: string;
}

export interface DailyClosing {
  id: string;
  businessId?: string;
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
  closedByName: string;
  closedByUid: string;
  notes?: string;
}

export interface RestockLog {
  id: string;
  businessId?: string;
  sku: string;
  productLabel: string;
  branchId: ConcreteBranchId;
  quantityAdded: number;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface BusinessMember {
  uid: string;
  businessId: string;
  email: string;
  displayName: string;
  role: UserRole;
  allowedBranchIds: string[];
  active: boolean;
  inviteCode?: string;
}

export interface InviteCodeRecord {
  code: string;
  businessId: string;
  businessName: string;
  role: Exclude<UserRole, 'Owner'>;
  allowedBranchIds: string[];
  createdByUid: string;
  active: boolean;
  maxUses: number;
  usedCount: number;
  expiresAt?: string;
}

export interface StoreSettings {
  storeName: string;
  legalName?: string;
  gstin?: string;
  currency: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  logoDataUrl?: string;
  taxRate: number;
  lowStockThreshold: number;
  receiptFooter: string;
  invoicePrefix?: string;
  invoiceTerms?: string;
  invoiceFormat?: 'thermal80' | 'a4gst';
  showLogoOnReceipt?: boolean;
  loyaltyPointsPerHundred: number;
  loyaltyPointValueINR?: number;
  emailAlerts: boolean;
  whatsappAlerts?: boolean;
  lowStockAlerts?: boolean;
  dailyClosingReminder?: boolean;
  posSoundEffects: boolean;
  mcqConfig?: McqQuestionConfig[];
}

export interface ToastNotification {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'warning';
}
