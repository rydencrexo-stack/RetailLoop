import {
  BranchInfo,
  Campaign,
  Coupon,
  Customer,
  InventoryItem,
  McqQuestionConfig,
  Order,
  Product,
  StaffMember,
  StoreSettings,
} from '../types/retail';

export const BRAND_IMAGES = {
  logo: 'https://lh3.googleusercontent.com/aida/ALJJyrDHMFZwnOWICfWAsKWW377TmF8WbvBBUdt951sixx4kU0MOVtcRXvQqMWTjNDp7_BFhVMOKR2Azr1g1xgPhwap61AeWELFARTpKqsqgxAVf3eULZM7fJRMZnKI3nc8p3sqGbpbWrlHO5DZ7gNRceoNIw87GajUrgX3UWho5D19JnU3ri5xSMM9b4fhbe1Nlr0H-YUcqD3UusGMAcIKjKJgLLFWnfePmpUjQvdPlJqOlMsVYx4VEWER89GVdBQ',
  ownerAvatar:
    'https://lh3.googleusercontent.com/aida/ALJJyrDFhvvsNv4FnGXQNp0mUlpiGrf-3hupD_9HN2syebN3RSk_Wu-r0U3roby_fYc0jfz-5KySAr9fz3NiEpv5UfubMPkZ8suHDsFd5FtuKk9iduIJm6clA3GbKSqsce1iOxQKrapC36FWmxK0Rlp9qWm8SBl-3X06KS5CL2XHfvU-HCZ9zgllmW-vk-NDa6KAOrNzWt1P4sUjeA7--JpPAJe9pXsBCUhnWi54JbuHBXGzgePS3BU',
  merinoSweater:
    'https://lh3.googleusercontent.com/aida/ALJJyrDIC-09OLY1xglc2nAYKoVyXHVFLpQqqtW95yRHLb8Ye0PAjfUPMHcWn5sPlOqq-d25j2-pQzBmhbqDIGsvoj-aB2Arp6wdQ0Vyk0V638OO5O6IC0T02smNoDrGW4qcG2KWp3VXo2MCpTneGstwsf32Ezuqmd54dwxC2nA9u-hQlplJ0OqnvbaCIYDMsB5QXeBH5eJkbtsrTLo-S_A6mAmUJzumq07OgTsBjb8AcvFzAq-wdVtIr-sG4YcKHxQ',
  selvedgeDenim:
    'https://lh3.googleusercontent.com/aida/ALJJyrD8R1p0EOfsliM42hm5bdIIRBAxOC6XsF5hiYEQVjJVl2MKeGb1RyBSJGW7dUbfMuuUmRqkr-yGu-r9j3KikyU9p9E9QBrBdcDx46dM_ycI52t_IvgWc7qvmE2ooLcpfbXTtLcUFYEtTPFjfpstBtjizq2o5K7pC8kmqX8VdNqWo3wuiSXIiZaK0GWy2Q0N9FXZDIUfSz8-h3mXYaMhMO-dEru_WindRp6s_0cuGe2UwHLqXIfHRsErml033IY',
  trenchCoat:
    'https://lh3.googleusercontent.com/aida/ALJJyrDbgyMJEDwvDCCt6Q4JQoOAav9_u7Y8A6OxcG9eEHB_ZTn-rK-Hr6M8e6xCOOWeb9pkoMdiu74DB7srKoUfzm0o_tP-Z3deRweDC83y1TKURng4A5_wPTZ9nZhocyClDxuk4-PP6bvUmsIwpDEpIwtJXYrWfaZEJOyHDFuUMFbujOZ1MPzxQlUIAPyLZ5JNe5F5B1waSkmc4hLrhcu09vO8I8c3yotIyvFALvnVOqjAgCDcrJbzB5yPqw',
  linenShirt:
    'https://lh3.googleusercontent.com/aida/ALJJyrCYRrPc2wu48zrnis21BF4eoPrjadkXk4nPSIhkHPn3PMy_eTZufzYVVdhQ2IPS81CpQ5ZvKgSsFTdI_94FygD3j8J0vSRjhdYSZQVDyJBFfn12Zheh3C8Ky9ijL37Z-1Pz7Kz6Rux8J6ZiIEh2jb9cqHxrh9I9o8WuWrQj71RP3GfAWKI8AQ6XhuABiloQarBM4_UN2_nmp5j9-8zF-ZoV7p6oCE-EG6rIv34JwRh-Fkd0lqItxjXvcA',
};

export const DEFAULT_MCQ_CONFIG: McqQuestionConfig[] = [
  {
    id: 'occasion_focus',
    question: 'Primary Shopping Occasion',
    options: ['Daily Casual', 'Workwear / Office', 'Festive / Wedding', 'Gifting'],
    allowMultiple: true,
    required: false,
  },
  {
    id: 'fit_preference',
    question: 'Preferred Silhouette / Fit',
    options: ['Tailored Slim', 'Relaxed Regular', 'Oversized Boxy', 'Bespoke Altered'],
    allowMultiple: false,
    required: false,
  },
  {
    id: 'style_channel',
    question: 'Preferred Styling Alert Channel',
    options: ['WhatsApp Lookbook', 'Email Catalog', 'In-Store Stylist Call', 'No Alerts'],
    allowMultiple: false,
    required: false,
  },
];

export const INITIAL_BRANCHES: BranchInfo[] = [
  {
    id: 'flagship',
    name: 'Flagship Studio',
    shortName: 'Main',
    address: '14th Road',
    city: 'Mumbai, MH',
    manager: 'Store Owner',
    phone: '+91 22 4890 1420',
    hours: '10:30 AM – 9:30 PM',
    registersActive: 1,
    registersTotal: 2,
    dailyTarget: 100000,
    active: true,
    baselineRevenue: 0,
    baselineSales: 0,
    baselineOrders: 0,
    baselineCustomers: 0,
    repeatRate: 0,
  },
];

// Clean zero defaults — all tenant records persist per business in Firestore
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_INVENTORY: InventoryItem[] = [];
export const INITIAL_CUSTOMERS: Customer[] = [];
export const INITIAL_ORDERS: Order[] = [];
export const INITIAL_COUPONS: Coupon[] = [];
export const INITIAL_CAMPAIGNS: Campaign[] = [];
export const INITIAL_STAFF: StaffMember[] = [];

export const INITIAL_SETTINGS: StoreSettings = {
  storeName: 'RetailLoop Store',
  legalName: '',
  gstin: '',
  currency: 'INR (₹)',
  phone: '',
  email: '',
  address: '',
  city: '',
  logoDataUrl: '',
  taxRate: 12,
  lowStockThreshold: 5,
  receiptFooter: 'Thank you for shopping with us. Exchanges accepted within 30 days with tags.',
  invoicePrefix: 'INV',
  invoiceTerms: 'Goods once sold can be exchanged within 14 days in unworn condition with original tags.',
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
};
