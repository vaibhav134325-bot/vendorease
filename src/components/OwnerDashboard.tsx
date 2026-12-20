import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Armchair,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  IndianRupee,
  Info,
  LayoutDashboard,
  LayoutGrid,
  Package,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Plug,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Truck,
  UserCog,
  Users,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  deriveTableStatus,
  formatINR,
  isValidUpiId,
  useVendorEase,
} from '../context/VendorEaseContext';
import {
  CATALOG_IMAGE_GALLERY,
  CATEGORY_ICON_OPTIONS,
  DEFAULT_LOGO_PATH,
  VENDOREASE_APP_ICON_PATH,
} from '../data/demoData';
import { PUNCHLINE_CATEGORY_LABELS } from '../data/hindiPunchlines';
import {
  downloadSessionBillPdf,
  resolveOrderBillNumber,
  resolveSessionBillNumber,
} from '../lib/billEngine';
import {
  canApproveOrderForKitchen,
  getDefaultSessionTotals,
  isOrderKitchenVisible,
  KITCHEN_STATUS_META,
  PAYMENT_STATUS_META,
  SESSION_BILL_STATUS_META,
} from '../lib/orderPaymentEngine';
import {
  CategoryGroup,
  CategoryIconName,
  DerivedTableStatus,
  DietaryType,
  MenuCategory,
  MenuItem,
  MenuTopping,
  MenuVariant,
  Order,
  PunchlineCategory,
  RestaurantTable,
  SeatStatus,
  SplitMode,
  StockStatus,
  TableSeat,
  WifiEncryption,
} from '../types/vendorease';
import {
  OrderBillReceiptCard,
  SessionBillReceiptModal,
} from './BillReceiptView';
import { CategoryIcon } from './CategoryIcon';
import { DishVisual } from './DishVisual';
import {
  ConfirmDialog,
  ToastBanner,
  ToastNotice,
} from './FeedbackPrimitives';
import { MerchantQrDisplay } from './MerchantQrDisplay';
import { OwnerAnalyticsCharts } from './OwnerAnalyticsCharts';
import { RoleAuthGate } from './RoleAuthGate';
import { DeliveryManagementPanel } from './DeliveryManagementPanel';
import { ReadyMadeCataloguePanel } from './ReadyMadeCataloguePanel';
import { SmartDrinksCataloguePanel } from './SmartDrinksCataloguePanel';
import { PlatformIntegrationsHub } from './PlatformIntegrationsHub';
import { IntegrationsSettingsPanel } from './IntegrationsSettingsPanel';
import { OwnerSplitBillPanel } from './OwnerSplitBillPanel';
import { OwnerPrivateSettingsCard } from './OwnerPrivateSettingsCard';
import { StaffAccessControlPanel } from './StaffAccessControlPanel';
import { VendorEaseLogo } from './VendorEaseBrandMark';

export type OwnerTab =
  | 'overview'
  | 'tables'
  | 'orders'
  | 'delivery'
  | 'platforms'
  | 'integrations_settings'
  | 'menu'
  | 'catalogue'
  | 'smart_drinks'
  | 'qr_brand'
  | 'staff'
  | 'customers';
type OrderFilter =
  | 'pending'
  | 'awaiting_approval'
  | 'kitchen'
  | 'completed'
  | 'rejected'
  | 'split_bills'
  | 'audit'
  | 'all';
type DateRangeFilter = 'all' | 'today' | '7days';

const NAV_ITEMS: {
  id: OwnerTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tables', label: 'Floor & Seats', icon: LayoutGrid },
  { id: 'orders', label: 'Orders & UPI', icon: CreditCard },
  { id: 'delivery', label: 'Delivery', icon: Truck },
  { id: 'platforms', label: 'Platform Integrations', icon: Plug },
  { id: 'integrations_settings', label: 'Integrations Settings', icon: SlidersHorizontal },
  { id: 'menu', label: 'Menu & Stock', icon: Package },
  { id: 'catalogue', label: 'Ready-Made Catalogue', icon: BookOpen },
  { id: 'smart_drinks', label: 'Smart Drinks', icon: Sparkles },
  { id: 'qr_brand', label: 'QR, Brand & Wi-Fi', icon: QrCode },
  { id: 'staff', label: 'Staff & Roles', icon: UserCog },
  { id: 'customers', label: 'Customers', icon: Users },
];


function formatTimeAgo(ts: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h ${diffMin % 60}m ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatClockTime(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPrepDuration(order: Order): string | null {
  const start = order.prepStartedAt ?? order.acceptedAt ?? order.paymentVerifiedAt;
  if (!start) return null;
  const end = order.completedAt ?? order.readyAt ?? Date.now();
  const mins = Math.max(0, Math.round((end - start) / 60000));
  return `${mins}m`;
}

function getDerivedTableBadge(status: DerivedTableStatus): { label: string; tone: string } {
  switch (status) {
    case 'free':
      return {
        label: 'Free',
        tone: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    case 'partially_occupied':
      return {
        label: 'Partially Occupied',
        tone: 'border-blue-200 bg-blue-50 text-blue-800',
      };
    case 'fully_occupied':
      return {
        label: 'Fully Occupied',
        tone: 'border-orange-200 bg-orange-50 text-orange-800',
      };
    case 'reserved':
      return {
        label: 'Reserved',
        tone: 'border-purple-200 bg-purple-50 text-purple-800',
      };
    case 'cleaning':
      return {
        label: 'Cleaning',
        tone: 'border-slate-300 bg-slate-100 text-slate-700',
      };
  }
}

function buildWifiQrValue(
  ssid: string,
  password: string,
  encryption: WifiEncryption,
  hidden: boolean
): string {
  const escapeField = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');
  const t = encryption === 'nopass' ? 'nopass' : encryption;
  const p = encryption === 'nopass' ? '' : escapeField(password);
  return `WIFI:T:${t};S:${escapeField(ssid)};P:${p};H:${hidden ? 'true' : 'false'};;`;
}

function formatAuditActionLabel(action: string): string {
  switch (action) {
    case 'order_created':
      return 'Order Placed';
    case 'customer_payment_submitted':
      return 'Payment Claim Submitted';
    case 'owner_partial_payment_verified':
      return 'Partial Receipt Verified';
    case 'owner_full_payment_verified':
      return '100% Payment Verified';
    case 'owner_payment_rejected':
      return 'Payment Rejected';
    case 'owner_approved_for_kitchen':
      return 'Approved · Sent to Kitchen';
    case 'kitchen_preparing':
      return 'Kitchen Preparing';
    case 'kitchen_ready':
      return 'Kitchen Ready';
    case 'kitchen_served':
      return 'Kitchen Served';
    case 'seat_occupied':
      return 'Seat Occupied';
    case 'seat_vacated_cleaning':
      return 'Seat Vacated · Cleaning';
    case 'seat_cleaned_free':
      return 'Seat Cleaned · Free';
    default:
      return action;
  }
}

function StockStatusBadge({ status }: { status: StockStatus }) {
  if (status === 'in_stock') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        Available
      </span>
    );
  }
  if (status === 'low_stock') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap">
        Low Stock
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 whitespace-nowrap">
      Out of Stock
    </span>
  );
}

interface MenuFormState {
  id?: string;
  name: string;
  category: string;
  categoryId: string;
  description: string;
  regularPrice: string;
  discountPrice: string;
  prepTimeMinutes: string;
  dietary: DietaryType;
  isAvailable: boolean;
  isPopular: boolean;
  isBestseller: boolean;
  stockQty: string;
  lowStockThreshold: string;
  imageUrl: string;
  hasVariants: boolean;
  variants: MenuVariant[];
  toppings: MenuTopping[];
}

const EMPTY_MENU_FORM: MenuFormState = {
  name: '',
  category: 'Pizza',
  categoryId: 'cat-pizza',
  description: '',
  regularPrice: '250',
  discountPrice: '',
  prepTimeMinutes: '12',
  dietary: 'veg',
  isAvailable: true,
  isPopular: false,
  isBestseller: false,
  stockQty: '15',
  lowStockThreshold: '5',
  imageUrl: '/src/assets/images/dish_artisan_pizza_1797485323437.jpg',
  hasVariants: false,
  variants: [],
  toppings: [],
};

interface CategoryFormState {
  id?: string;
  name: string;
  group: CategoryGroup;
  iconName: CategoryIconName;
  imageUrl: string;
  isActive: boolean;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: '',
  group: 'food',
  iconName: 'utensils',
  imageUrl: '/src/assets/images/dish_artisan_pizza_1797485323437.jpg',
  isActive: true,
};

export function OwnerDashboard({
  initialTab = 'overview',
  staffMode = 'all',
}: {
  initialTab?: OwnerTab;
  staffMode?: 'all' | 'permissions';
} = {}) {
  const {
    isOwner,
    staffRoleLoaded,
    currentUser,
    restaurants,
    selectedRestaurantId,
    setSelectedRestaurantId,
    restaurant,
    categories: menuCategories,
    menuItems,
    beverageInventory,
    stockMovements,
    tables,
    seats,
    diningSessions,
    wifiSettings,
    orders,
    auditLogs,
    punchlines,
    replenishPunchlines,
    addCustomPunchline,
    customers,
    customerProfiles,
    updateCustomerOwnerNotes,
    deleteCustomerRecordAsOwner,
    createRestaurant,
    seedDefaultCategories,
    seedSampleTablesAndWifi,
    updateRestaurantProfile,
    updateMerchantUpiSettings,
    saveWifiSettings,
    createCategory,
    updateCategory,
    reorderCategories,
    deleteCategory,
    createTable,
    updateTableDetails,
    deleteTable,
    regenerateTableQr,
    updateSeatStatus,
    vacateSeatToCleaning,
    completeSeatCleaning,
    markTableCleaning,
    markTableFree,
    markTableReserved,
    updateSessionSplit,
    simulateTableQrScan,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    updateItemStock,
    updateItemAvailability,
    verifyOrderPaymentAmount,
    approveOrderForKitchen,
    rejectOrderPayment,
  } = useVendorEase();

  const [activeTab, setActiveTab] = useState<OwnerTab>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [menuSubTab, setMenuSubTab] = useState<'dishes' | 'categories' | 'stock_history'>('dishes');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('pending');
  const [orderTableFilter, setOrderTableFilter] = useState<string>('all');
  const [orderDateFilter, setOrderDateFilter] = useState<DateRangeFilter>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderActionError, setOrderActionError] = useState<string | null>(null);
  const [orderActionSuccess, setOrderActionSuccess] = useState<string | null>(null);
  const [bankCreditInputs, setBankCreditInputs] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [inspectedBillOrder, setInspectedBillOrder] = useState<Order | null>(null);
  const [inspectedBillSessionId, setInspectedBillSessionId] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('All');
  const [customerSearch, setCustomerSearch] = useState('');
  const [editingCustomerNotesUid, setEditingCustomerNotesUid] = useState<string | null>(null);
  const [customerNotesDraft, setCustomerNotesDraft] = useState('');
  const [customerBusyUid, setCustomerBusyUid] = useState<string | null>(null);
  const [customerDeleteTarget, setCustomerDeleteTarget] = useState<{
    uid: string;
    name: string;
  } | null>(null);
  const [inspectedCustomer, setInspectedCustomer] = useState<{
    key: string;
    name: string;
    email?: string;
    phone?: string;
    address?: string;
  } | null>(null);
  const [customerFeedback, setCustomerFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Floor Plan & Seat Management state
  const [tableSectionFilter, setTableSectionFilter] = useState<string>('All');
  const [tableStatusFilter, setTableStatusFilter] = useState<'all' | DerivedTableStatus>('all');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [isAddTableModalOpen, setIsAddTableModalOpen] = useState(false);
  const [newTableNumber, setNewTableNumber] = useState('');
  const [newTableSection, setNewTableSection] = useState('Indoor');
  const [newTableCapacity, setNewTableCapacity] = useState('4');
  const [editTableNumber, setEditTableNumber] = useState('');
  const [editTableSection, setEditTableSection] = useState('Indoor');
  const [editTableCapacity, setEditTableCapacity] = useState('4');
  const [isEditingTable, setIsEditingTable] = useState(false);
  const [tableActionError, setTableActionError] = useState<string | null>(null);
  const [seedingTables, setSeedingTables] = useState(false);

  // Menu item & Category modals
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [menuForm, setMenuForm] = useState<MenuFormState>(EMPTY_MENU_FORM);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [seedingCategories, setSeedingCategories] = useState(false);

  // New restaurant modal
  const [isNewRestModalOpen, setIsNewRestModalOpen] = useState(false);
  const [newRestName, setNewRestName] = useState('');
  const [newRestTagline, setNewRestTagline] = useState('');
  const [newRestAddress, setNewRestAddress] = useState('');
  const [newRestPhone, setNewRestPhone] = useState('');
  const [newRestUpiId, setNewRestUpiId] = useState('');
  const [newRestPayee, setNewRestPayee] = useState('');
  const [newRestError, setNewRestError] = useState<string | null>(null);

  // Brand & QR local draft state
  const [brandName, setBrandName] = useState(restaurant?.name ?? '');
  const [brandTagline, setBrandTagline] = useState(restaurant?.tagline ?? '');
  const [brandAddress, setBrandAddress] = useState(restaurant?.address ?? '');
  const [brandPhone, setBrandPhone] = useState(restaurant?.phone ?? '');
  const [brandLogoUrl, setBrandLogoUrl] = useState(restaurant?.logoUrl ?? DEFAULT_LOGO_PATH);
  const [brandGst, setBrandGst] = useState(String(restaurant?.gstPercent ?? 5));
  const [upiId, setUpiId] = useState(restaurant?.merchantUpiId ?? '');
  const [upiAccountName, setUpiAccountName] = useState(restaurant?.merchantAccountName ?? '');
  const [brandSavedMsg, setBrandSavedMsg] = useState<string | null>(null);
  const [qrSavedMsg, setQrSavedMsg] = useState<string | null>(null);
  const [qrErrorMsg, setQrErrorMsg] = useState<string | null>(null);
  const [savingBrand, setSavingBrand] = useState(false);
  const [savingQr, setSavingQr] = useState(false);

  // Wi-Fi settings state
  const [wifiSsid, setWifiSsid] = useState(wifiSettings?.ssid ?? '');
  const [wifiPassword, setWifiPassword] = useState(wifiSettings?.password ?? '');
  const [wifiEncryption, setWifiEncryption] = useState<WifiEncryption>(
    wifiSettings?.encryption ?? 'WPA'
  );
  const [wifiHidden, setWifiHidden] = useState(Boolean(wifiSettings?.hidden));
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [savingWifi, setSavingWifi] = useState(false);
  const [wifiSavedMsg, setWifiSavedMsg] = useState<string | null>(null);
  const [wifiErrorMsg, setWifiErrorMsg] = useState<string | null>(null);


  // Hindi Punchline Engine Manager state
  const [punchlineFilter, setPunchlineFilter] = useState<'unused' | 'used' | 'all'>('unused');
  const [customPunchlineText, setCustomPunchlineText] = useState('');
  const [customPunchlineCat, setCustomPunchlineCat] = useState<PunchlineCategory>('food_humor');
  const [punchlineBusy, setPunchlineBusy] = useState(false);

  // Toast & Confirm Dialog UI state
  const [toastNotice, setToastNotice] = useState<ToastNotice | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);

  const pushToast = (tone: ToastNotice['tone'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToastNotice({ id, tone, message });
    window.setTimeout(() => {
      setToastNotice((cur) => (cur?.id === id ? null : cur));
    }, 4500);
  };

  React.useEffect(() => {
    if (!restaurant) return;
    setBrandName(restaurant.name);
    setBrandTagline(restaurant.tagline);
    setBrandAddress(restaurant.address);
    setBrandPhone(restaurant.phone);
    setBrandLogoUrl(restaurant.logoUrl || DEFAULT_LOGO_PATH);
    setBrandGst(String(restaurant.gstPercent));
    setUpiId(restaurant.merchantUpiId);
    setUpiAccountName(restaurant.merchantAccountName);
  }, [restaurant]);

  React.useEffect(() => {
    if (!wifiSettings) {
      setWifiSsid('');
      setWifiPassword('');
      setWifiEncryption('WPA');
      setWifiHidden(false);
      return;
    }
    setWifiSsid(wifiSettings.ssid);
    setWifiPassword(wifiSettings.password);
    setWifiEncryption(wifiSettings.encryption);
    setWifiHidden(wifiSettings.hidden);
  }, [wifiSettings]);

  const seatsByTable = useMemo(() => {
    const map = new Map<string, TableSeat[]>();
    for (const s of seats) {
      const arr = map.get(s.tableId) ?? [];
      arr.push(s);
      map.set(s.tableId, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.seatNumber - b.seatNumber);
    }
    return map;
  }, [seats]);

  const tableSummaries = useMemo(() => {
    return tables.map((table) => {
      const tableSeats = seatsByTable.get(table.id) ?? [];
      const derivedStatus = deriveTableStatus(table, tableSeats);
      const occupiedSeats = tableSeats.filter((s) => s.status === 'occupied').length;
      const reservedSeats = tableSeats.filter((s) => s.status === 'reserved').length;
      const freeSeats = tableSeats.filter((s) => s.status === 'free').length;
      const activeSession = table.activeSessionId
        ? diningSessions.find((ds) => ds.id === table.activeSessionId) ?? null
        : null;
      return {
        table,
        tableSeats,
        derivedStatus,
        occupiedSeats,
        reservedSeats,
        freeSeats,
        activeSession,
      };
    });
  }, [tables, seatsByTable, diningSessions]);

  const floorMetrics = useMemo(() => {
    const totalTables = tableSummaries.length;
    const freeTables = tableSummaries.filter((t) => t.derivedStatus === 'free').length;
    const occupiedTables = tableSummaries.filter(
      (t) => t.derivedStatus === 'partially_occupied' || t.derivedStatus === 'fully_occupied'
    ).length;
    const reservedTables = tableSummaries.filter((t) => t.derivedStatus === 'reserved').length;
    const cleaningTables = tableSummaries.filter((t) => t.derivedStatus === 'cleaning').length;
    const totalSeats = seats.length;
    const occupiedSeats = seats.filter((s) => s.status === 'occupied').length;
    const freeSeats = seats.filter((s) => s.status === 'free').length;
    const reservedSeats = seats.filter((s) => s.status === 'reserved').length;
    return {
      totalTables,
      freeTables,
      occupiedTables,
      reservedTables,
      cleaningTables,
      totalSeats,
      occupiedSeats,
      freeSeats,
      reservedSeats,
    };
  }, [tableSummaries, seats]);

  const tableSections = useMemo(() => {
    const set = new Set(tables.map((t) => t.section || 'Indoor'));
    return ['All', ...Array.from(set)];
  }, [tables]);

  const filteredTables = useMemo(() => {
    return tableSummaries.filter((entry) => {
      if (tableSectionFilter !== 'All' && entry.table.section !== tableSectionFilter) {
        return false;
      }
      if (tableStatusFilter !== 'all' && entry.derivedStatus !== tableStatusFilter) {
        return false;
      }
      return true;
    });
  }, [tableSummaries, tableSectionFilter, tableStatusFilter]);

  const selectedTableSummary = useMemo(() => {
    if (!selectedTableId) return null;
    return tableSummaries.find((t) => t.table.id === selectedTableId) ?? null;
  }, [tableSummaries, selectedTableId]);

  const inspectedBillSession = useMemo(() => {
    if (!inspectedBillSessionId) return null;
    return diningSessions.find((ds) => ds.id === inspectedBillSessionId) ?? null;
  }, [diningSessions, inspectedBillSessionId]);

  const metrics = useMemo(() => {
    const verifiedOrders = orders.filter(
      (o) => o.paymentStatus === 'verified' || o.paymentStatus === 'paid_awaiting_approval'
    );
    const verifiedRevenue = orders.reduce(
      (sum, o) => sum + (o.paymentStatus !== 'rejected' ? o.verifiedPaidAmount : 0),
      0
    );
    const pendingVerificationOrders = orders.filter(
      (o) =>
        o.paymentStatus === 'unpaid' ||
        o.paymentStatus === 'payment_submitted' ||
        o.paymentStatus === 'partially_paid'
    );
    const awaitingApprovalOrders = orders.filter(
      (o) => o.paymentStatus === 'paid_awaiting_approval' && !o.kitchenTicketIssued
    );
    const pendingOrders = orders.filter(
      (o) => !o.kitchenTicketIssued && o.paymentStatus !== 'rejected'
    );
    const pendingValue = pendingOrders.reduce((sum, o) => sum + o.outstandingAmount, 0);
    const kitchenActive = orders.filter(
      (o) => isOrderKitchenVisible(o) && o.kitchenStatus !== 'served'
    );
    const lowOrOutStock = menuItems.filter((m) => m.stockStatus !== 'in_stock');

    return {
      verifiedRevenue,
      verifiedCount: verifiedOrders.length,
      pendingVerificationOrders,
      awaitingApprovalOrders,
      pendingOrders,
      pendingValue,
      kitchenActiveCount: kitchenActive.length,
      lowOrOutStock,
    };
  }, [orders, menuItems]);

  const categories = useMemo(() => {
    const set = new Set([
      ...menuCategories.map((c) => c.name),
      ...menuItems.map((m) => m.category),
    ]);
    return ['All', ...Array.from(set)];
  }, [menuCategories, menuItems]);

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const sevenDaysMs = now - 7 * 24 * 60 * 60 * 1000;

    return orders.filter((o) => {
      if (
        orderFilter === 'pending' &&
        o.paymentStatus !== 'unpaid' &&
        o.paymentStatus !== 'payment_submitted' &&
        o.paymentStatus !== 'partially_paid'
      ) {
        return false;
      }
      if (
        orderFilter === 'awaiting_approval' &&
        !(o.paymentStatus === 'paid_awaiting_approval' && !o.kitchenTicketIssued)
      ) {
        return false;
      }
      if (
        orderFilter === 'kitchen' &&
        (!isOrderKitchenVisible(o) ||
          (o.kitchenStatus !== 'approved_sent_to_kitchen' &&
            o.kitchenStatus !== 'preparing'))
      ) {
        return false;
      }
      if (
        orderFilter === 'completed' &&
        (!isOrderKitchenVisible(o) ||
          (o.kitchenStatus !== 'ready' && o.kitchenStatus !== 'served'))
      ) {
        return false;
      }
      if (orderFilter === 'rejected' && o.paymentStatus !== 'rejected') return false;

      if (orderTableFilter === 'takeaway' && o.orderType !== 'takeaway') return false;
      if (
        orderTableFilter !== 'all' &&
        orderTableFilter !== 'takeaway' &&
        o.tableId !== orderTableFilter &&
        o.tableNumber !== orderTableFilter
      ) {
        return false;
      }

      if (orderDateFilter === 'today' && o.createdAt < todayMs) return false;
      if (orderDateFilter === '7days' && o.createdAt < sevenDaysMs) return false;

      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          (o.billNumber && o.billNumber.toLowerCase().includes(q)) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.tableNumber && o.tableNumber.toLowerCase().includes(q)) ||
          (o.upiReferenceInput && o.upiReferenceInput.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [orders, orderFilter, orderTableFilter, orderDateFilter, orderSearch]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((m) => {
      if (menuCategoryFilter !== 'All' && m.category !== menuCategoryFilter) return false;
      if (menuSearch.trim()) {
        const q = menuSearch.toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, menuCategoryFilter, menuSearch]);

  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customers;
    const q = customerSearch.toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.favoriteItem.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredCustomerProfiles = useMemo(() => {
    if (!customerSearch.trim()) return customerProfiles;
    const q = customerSearch.toLowerCase();
    return customerProfiles.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.customerUid.toLowerCase().includes(q) ||
        (p.defaultAddress ?? '').toLowerCase().includes(q) ||
        (p.ownerNotes ?? '').toLowerCase().includes(q)
    );
  }, [customerProfiles, customerSearch]);

  const deletionRequestCount = useMemo(
    () => customerProfiles.filter((p) => p.privacyDeletionRequested).length,
    [customerProfiles]
  );

  if (!staffRoleLoaded || !isOwner || !restaurant) {
    return <RoleAuthGate requiredRole="owner" />;
  }

  const handleOpenAddMenu = () => {
    const firstCat = menuCategories[0];
    setMenuForm({
      ...EMPTY_MENU_FORM,
      category: firstCat ? firstCat.name : 'Pizza',
      categoryId: firstCat ? firstCat.id : '',
      imageUrl: firstCat?.imageUrl || EMPTY_MENU_FORM.imageUrl,
    });
    setIsMenuModalOpen(true);
  };

  const handleOpenEditMenu = (item: MenuItem) => {
    const matchedCat = menuCategories.find(
      (c) => c.id === item.categoryId || c.name.toLowerCase() === item.category.toLowerCase()
    );
    setMenuForm({
      id: item.id,
      name: item.name,
      category: item.category,
      categoryId: item.categoryId || matchedCat?.id || '',
      description: item.description,
      regularPrice: String(item.regularPrice ?? item.price),
      discountPrice: item.discountPrice ? String(item.discountPrice) : '',
      prepTimeMinutes: String(item.prepTimeMinutes),
      dietary: item.dietary,
      isAvailable: item.isAvailable !== false,
      isPopular: Boolean(item.isPopular),
      isBestseller: Boolean(item.isBestseller),
      stockQty: String(item.stockQty),
      lowStockThreshold: String(item.lowStockThreshold),
      imageUrl: item.imageUrl ?? '',
      hasVariants: Boolean(item.hasVariants && item.variants && item.variants.length > 0),
      variants: item.variants ? item.variants.map((v) => ({ ...v })) : [],
      toppings: item.toppings ? item.toppings.map((t) => ({ ...t })) : [],
    });
    setIsMenuModalOpen(true);
  };

  const handleSaveMenuForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const regularPrice = Math.max(1, Number.parseInt(menuForm.regularPrice, 10) || 100);
    const rawDiscount = Number.parseInt(menuForm.discountPrice, 10);
    const discountPrice =
      Number.isFinite(rawDiscount) && rawDiscount > 0 && rawDiscount < regularPrice
        ? rawDiscount
        : undefined;
    const price = discountPrice ?? regularPrice;
    const prepTimeMinutes = Math.max(1, Number.parseInt(menuForm.prepTimeMinutes, 10) || 5);
    const stockQty = Math.max(0, Number.parseInt(menuForm.stockQty, 10) || 0);
    const lowStockThreshold = Math.max(1, Number.parseInt(menuForm.lowStockThreshold, 10) || 4);

    if (!menuForm.name.trim()) return;

    const cleanVariants =
      menuForm.hasVariants && menuForm.variants.length > 0
        ? menuForm.variants
            .filter((v) => v.label.trim().length > 0)
            .map((v, idx) => ({
              id: v.id || `var-${idx + 1}`,
              label: v.label.trim(),
              price: Math.max(1, Number(v.price) || regularPrice),
              stockQty: Math.max(0, Math.round(Number(v.stockQty) || 0)),
            }))
        : undefined;

    const cleanToppings =
      menuForm.toppings.length > 0
        ? menuForm.toppings
            .filter((t) => t.name.trim().length > 0)
            .map((t, idx) => ({
              id: t.id || `top-${idx + 1}`,
              name: t.name.trim(),
              price: Math.max(0, Number(t.price) || 0),
              isVeg: Boolean(t.isVeg),
            }))
        : [];

    if (menuForm.id) {
      await updateMenuItem(menuForm.id, {
        name: menuForm.name.trim(),
        category: menuForm.category.trim() || 'Pizza',
        categoryId: menuForm.categoryId || undefined,
        description: menuForm.description.trim(),
        price,
        regularPrice,
        discountPrice,
        prepTimeMinutes,
        dietary: menuForm.dietary,
        isAvailable: menuForm.isAvailable,
        isPopular: menuForm.isPopular,
        isBestseller: menuForm.isBestseller,
        stockQty,
        lowStockThreshold,
        imageUrl: menuForm.imageUrl.trim() || undefined,
        hasVariants: Boolean(cleanVariants && cleanVariants.length > 0),
        variants: cleanVariants,
        toppings: cleanToppings,
      });
      pushToast('success', `"${menuForm.name.trim()}" updated in catalog.`);
    } else {
      await addMenuItem({
        name: menuForm.name.trim(),
        category: menuForm.category.trim() || 'Pizza',
        categoryId: menuForm.categoryId || undefined,
        description: menuForm.description.trim() || 'Freshly prepared to order.',
        price,
        regularPrice,
        discountPrice,
        prepTimeMinutes,
        dietary: menuForm.dietary,
        isAvailable: menuForm.isAvailable,
        isPopular: menuForm.isPopular,
        isBestseller: menuForm.isBestseller,
        stockQty,
        lowStockThreshold,
        imageUrl: menuForm.imageUrl.trim() || undefined,
        hasVariants: Boolean(cleanVariants && cleanVariants.length > 0),
        variants: cleanVariants,
        toppings: cleanToppings,
      });
      pushToast('success', `"${menuForm.name.trim()}" added to live menu.`);
    }
    setIsMenuModalOpen(false);
  };

  const handleOpenAddCategory = () => {
    setCategoryError(null);
    setCategoryForm(EMPTY_CATEGORY_FORM);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: MenuCategory) => {
    setCategoryError(null);
    setCategoryForm({
      id: cat.id,
      name: cat.name,
      group: cat.group,
      iconName: cat.iconName,
      imageUrl: cat.imageUrl,
      isActive: cat.isActive,
    });
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategoryForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryError(null);
    try {
      if (categoryForm.id) {
        await updateCategory(categoryForm.id, {
          name: categoryForm.name,
          group: categoryForm.group,
          iconName: categoryForm.iconName,
          imageUrl: categoryForm.imageUrl,
          isActive: categoryForm.isActive,
        });
        pushToast('success', `Category "${categoryForm.name.trim()}" updated.`);
      } else {
        await createCategory({
          name: categoryForm.name,
          group: categoryForm.group,
          iconName: categoryForm.iconName,
          imageUrl: categoryForm.imageUrl,
          isActive: categoryForm.isActive,
        });
        pushToast('success', `Category "${categoryForm.name.trim()}" created.`);
      }
      setIsCategoryModalOpen(false);
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : 'Unable to save category.');
    }
  };

  const handleDeleteCategorySafe = async (cat: MenuCategory) => {
    setCategoryError(null);
    try {
      await deleteCategory(cat.id);
      pushToast('info', `Category "${cat.name}" deleted.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cannot delete category.';
      setCategoryError(msg);
      pushToast('error', msg);
    }
  };

  const handleSeedCategoriesSafe = async () => {
    setSeedingCategories(true);
    setCategoryError(null);
    try {
      await seedDefaultCategories();
      pushToast('success', 'Seeded 18 separated Food & Beverage categories.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to seed categories.';
      setCategoryError(msg);
      pushToast('error', msg);
    } finally {
      setSeedingCategories(false);
    }
  };

  const handleSaveBrandProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    setBrandSavedMsg(null);
    const gst = Math.min(28, Math.max(0, Number.parseFloat(brandGst) || 0));
    try {
      await updateRestaurantProfile({
        name: brandName.trim() || restaurant.name,
        tagline: brandTagline.trim(),
        address: brandAddress.trim(),
        phone: brandPhone.trim(),
        logoUrl: brandLogoUrl.trim() || DEFAULT_LOGO_PATH,
        gstPercent: gst,
      });
      const msg = 'Saved to Firestore. Updated across all devices and portals.';
      setBrandSavedMsg(msg);
      pushToast('success', msg);
      window.setTimeout(() => setBrandSavedMsg(null), 4000);
    } finally {
      setSavingBrand(false);
    }
  };

  const handleSaveUpiDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrErrorMsg(null);
    setQrSavedMsg(null);
    if (!isValidUpiId(upiId)) {
      setQrErrorMsg('Enter a valid Merchant UPI ID (e.g. merchant@hdfcbank).');
      return;
    }
    setSavingQr(true);
    try {
      await updateMerchantUpiSettings(
        upiId.trim(),
        upiAccountName.trim() || restaurant.merchantAccountName
      );
      const msg = 'Merchant UPI ID & Payee Name saved to Firestore. Customer checkout QR updated.';
      setQrSavedMsg(msg);
      pushToast('success', msg);
      window.setTimeout(() => setQrSavedMsg(null), 4000);
    } catch (err) {
      setQrErrorMsg(err instanceof Error ? err.message : 'Failed to update UPI settings.');
    } finally {
      setSavingQr(false);
    }
  };


  const handleCreateNewRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewRestError(null);
    if (!newRestName.trim()) {
      setNewRestError('Restaurant name is required.');
      return;
    }
    if (!isValidUpiId(newRestUpiId)) {
      setNewRestError('Valid Merchant UPI ID is required (e.g. outlet@bank).');
      return;
    }
    try {
      await createRestaurant({
        id: newRestName,
        name: newRestName,
        tagline: newRestTagline || 'Fresh Kitchen & Cafe',
        address: newRestAddress || 'City Center',
        phone: newRestPhone || '+91 80000 00000',
        logoUrl: DEFAULT_LOGO_PATH,
        gstPercent: 5,
        merchantUpiId: newRestUpiId,
        merchantAccountName: newRestPayee || newRestName.toUpperCase(),
      });
      setIsNewRestModalOpen(false);
      setNewRestName('');
      setNewRestTagline('');
      setNewRestAddress('');
      setNewRestPhone('');
      setNewRestUpiId('');
      setNewRestPayee('');
      pushToast('success', 'New restaurant outlet created in Firestore.');
    } catch (err) {
      setNewRestError(err instanceof Error ? err.message : 'Failed to create restaurant.');
    }
  };

  const handleVerifyPaymentAmountSafe = async (order: Order) => {
    setOrderActionError(null);
    setOrderActionSuccess(null);
    const rawInput = bankCreditInputs[order.id];
    const amount =
      rawInput !== undefined && rawInput.trim() !== ''
        ? Number.parseFloat(rawInput)
        : order.outstandingAmount;

    if (!Number.isFinite(amount) || amount <= 0) {
      setOrderActionError('Enter a valid bank credit amount greater than ₹0.');
      return;
    }

    setBusyOrderId(order.id);
    try {
      await verifyOrderPaymentAmount(order.id, amount);
      setBankCreditInputs((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      if (amount >= order.outstandingAmount) {
        const msg = `${order.orderNumber}: 100% payment verified. Click "Approve Order" to dispatch to Kitchen.`;
        setOrderActionSuccess(msg);
        pushToast('success', msg);
      } else {
        const msg = `${order.orderNumber}: Partial receipt of ${formatINR(amount)} recorded. Kitchen stays blocked until 100% paid.`;
        setOrderActionSuccess(msg);
        pushToast('warning', msg);
      }
      window.setTimeout(() => setOrderActionSuccess(null), 5000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to verify bank receipt.';
      setOrderActionError(msg);
      pushToast('error', msg);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleApproveOrderSafe = async (order: Order) => {
    setOrderActionError(null);
    setOrderActionSuccess(null);
    setBusyOrderId(order.id);
    try {
      await approveOrderForKitchen(order.id);
      const msg = `${order.orderNumber}: Approved and dispatched complete ticket to Kitchen.`;
      setOrderActionSuccess(msg);
      pushToast('success', msg);
      window.setTimeout(() => setOrderActionSuccess(null), 5000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to approve order for kitchen.';
      setOrderActionError(msg);
      pushToast('error', msg);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRejectPaymentSafe = async (orderId: string) => {
    setOrderActionError(null);
    setOrderActionSuccess(null);
    setBusyOrderId(orderId);
    try {
      await rejectOrderPayment(orderId);
      pushToast('info', 'Payment marked as Not Received and logged in audit trail.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reject payment.';
      setOrderActionError(msg);
      pushToast('error', msg);
    } finally {
      setBusyOrderId(null);
    }
  };

  const requestRejectPayment = (order: Order) => {
    setPendingConfirm({
      title: `Mark ${order.orderNumber} Payment Not Received?`,
      description: `This marks ${order.customerName}'s claim (${formatINR(order.totalAmount)}) as rejected and records the action in the audit log. The kitchen will not receive this order.`,
      confirmLabel: 'Reject Payment Claim',
      tone: 'danger',
      onConfirm: async () => {
        await handleRejectPaymentSafe(order.id);
      },
    });
  };

  const handleSaveWifi = async (e: React.FormEvent) => {
    e.preventDefault();
    setWifiErrorMsg(null);
    setWifiSavedMsg(null);
    if (!wifiSsid.trim()) {
      setWifiErrorMsg('Wi-Fi Network Name (SSID) is required.');
      return;
    }
    if (wifiEncryption !== 'nopass' && !wifiPassword.trim()) {
      setWifiErrorMsg('Enter a Wi-Fi password or switch encryption to Open (No Password).');
      return;
    }
    setSavingWifi(true);
    try {
      await saveWifiSettings(wifiSsid, wifiPassword, wifiEncryption, wifiHidden);
      const msg = 'Wi-Fi credentials saved privately to Firestore. Only verified paying guests can view this QR.';
      setWifiSavedMsg(msg);
      pushToast('success', msg);
      window.setTimeout(() => setWifiSavedMsg(null), 4000);
    } catch (err) {
      setWifiErrorMsg(err instanceof Error ? err.message : 'Failed to save Wi-Fi settings.');
    } finally {
      setSavingWifi(false);
    }
  };

  const handleOpenTableDetail = (table: RestaurantTable) => {
    setSelectedTableId(table.id);
    setSelectedSeatId(null);
    setIsEditingTable(false);
    setEditTableNumber(table.tableNumber);
    setEditTableSection(table.section);
    setEditTableCapacity(String(table.capacity));
    setTableActionError(null);
  };

  const handleCreateTableSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTableActionError(null);
    if (!newTableNumber.trim()) return;
    try {
      await createTable(
        newTableNumber.trim(),
        newTableSection.trim() || 'Indoor',
        Number.parseInt(newTableCapacity, 10) || 4
      );
      setIsAddTableModalOpen(false);
      setNewTableNumber('');
      setNewTableSection('Indoor');
      setNewTableCapacity('4');
    } catch (err) {
      setTableActionError(err instanceof Error ? err.message : 'Failed to create table.');
    }
  };

  const handleSeedDemoFloor = async () => {
    setTableActionError(null);
    setSeedingTables(true);
    try {
      await seedSampleTablesAndWifi();
    } catch (err) {
      setTableActionError(
        err instanceof Error ? err.message : 'Failed to initialize sample tables.'
      );
    } finally {
      setSeedingTables(false);
    }
  };

  const buildTableQrUrl = (table: RestaurantTable) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?r=${encodeURIComponent(restaurant.id)}&t=${encodeURIComponent(
      table.id
    )}&k=${encodeURIComponent(table.qrToken)}`;
  };

  const renderOrderCard = (order: Order) => {
    const payBadge = PAYMENT_STATUS_META[order.paymentStatus];
    const kitchenBadge = KITCHEN_STATUS_META[order.kitchenStatus];
    const approvalGate = canApproveOrderForKitchen(order);
    const needsPaymentVerification =
      order.paymentStatus === 'unpaid' ||
      order.paymentStatus === 'payment_submitted' ||
      order.paymentStatus === 'partially_paid';
    const awaitingApproval =
      order.paymentStatus === 'paid_awaiting_approval' && !order.kitchenTicketIssued;
    const isBusy = busyOrderId === order.id;
    const prepDur = formatPrepDuration(order);
    const creditInputValue =
      bankCreditInputs[order.id] ?? String(order.outstandingAmount);

    return (
      <div
        key={order.id}
        className="ve-card rounded-2xl p-4 sm:p-5 transition-colors hover:border-[#C7D2E2]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F3F7] pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#101B2D] px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                {order.orderNumber}
              </span>
              <span className="rounded border border-[#E3E8F0] bg-[#F5F7FA] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#17263D]">
                {resolveOrderBillNumber(order)}
              </span>
              <span className="text-sm font-semibold text-[#182435]">{order.customerName}</span>
              {order.isJointOrder && (
                <span className="rounded border border-[#D9AD63]/40 bg-[#FDF6E9] px-1.5 py-0.5 text-[11px] font-semibold text-[#8A611C]">
                  Joint Order
                </span>
              )}
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs font-medium text-[#182435]">
                {order.orderType === 'dine_in'
                  ? `Table ${order.tableNumber ?? '—'}${
                      order.seatLabels && order.seatLabels.length > 0
                        ? ` (${order.seatLabels.join(', ')})`
                        : ''
                    }${order.partySize ? ` · Party of ${order.partySize}` : ''}`
                  : 'Takeaway'}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#738094]">
              <span>{order.customerPhone}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Placed {formatClockTime(order.createdAt)} ({formatTimeAgo(order.createdAt)})
              </span>
              {order.upiReferenceInput && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-medium text-[#182435]">
                    UTR: {order.upiReferenceInput}
                  </span>
                </>
              )}
              {order.isJointOrder &&
                order.jointParticipants &&
                order.jointParticipants.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>With: {order.jointParticipants.join(', ')}</span>
                  </>
                )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.sessionId && diningSessions.some((ds) => ds.id === order.sessionId) && (
              <button
                type="button"
                onClick={() => setInspectedBillSessionId(order.sessionId ?? null)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#0E9F8A]/40 bg-[#DDF5EF] px-2.5 py-1 text-xs font-semibold text-[#0A6E60] hover:bg-[#c7eee4]"
              >
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                Table Bill
              </button>
            )}
            <button
              type="button"
              onClick={() => setInspectedBillOrder(order)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
            >
              <Receipt className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
              Bill / PDF
            </button>
            <span
              className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${payBadge.tone}`}
            >
              {payBadge.label}
            </span>
            <span
              className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${kitchenBadge.tone}`}
            >
              {kitchenBadge.label}
            </span>
            <span className="font-mono text-base font-bold text-[#182435] tabular-nums pl-1">
              {formatINR(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Verified vs Outstanding Breakdown */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-[#EEF2F6] bg-[#F5F7FA] px-3.5 py-2.5 text-xs font-mono tabular-nums">
          <span className="text-[#738094]">
            Total: <strong className="text-[#182435]">{formatINR(order.totalAmount)}</strong>
          </span>
          <span className="text-[#0E9F8A]">
            Verified Paid: <strong>{formatINR(order.verifiedPaidAmount)}</strong>
          </span>
          <span className={order.outstandingAmount > 0 ? 'text-amber-700' : 'text-[#738094]'}>
            Outstanding: <strong>{formatINR(order.outstandingAmount)}</strong>
          </span>
          {order.submittedAmount > 0 && order.outstandingAmount > 0 && (
            <span className="text-[#182435]">
              Guest Claimed: <strong>{formatINR(order.submittedAmount)}</strong>
            </span>
          )}
        </div>

        {/* Timestamp timeline */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#738094] font-mono tabular-nums">
          <span>Created: {formatClockTime(order.createdAt)}</span>
          {order.paymentVerifiedAt && (
            <span>100% Verified: {formatClockTime(order.paymentVerifiedAt)}</span>
          )}
          {order.kitchenApprovedAt && (
            <span>Approved: {formatClockTime(order.kitchenApprovedAt)}</span>
          )}
          {order.acceptedAt && <span>Kitchen Accepted: {formatClockTime(order.acceptedAt)}</span>}
          {order.prepStartedAt && (
            <span>Prep Started: {formatClockTime(order.prepStartedAt)}</span>
          )}
          {order.readyAt && <span>Ready: {formatClockTime(order.readyAt)}</span>}
          {order.completedAt && <span>Served: {formatClockTime(order.completedAt)}</span>}
          {prepDur && <span className="font-semibold text-[#0E9F8A]">Elapsed Prep: {prepDur}</span>}
        </div>

        <div className="mt-3.5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5 text-sm text-[#182435]">
            {order.items.map((item, idx) => (
              <div key={`${order.id}-${item.menuItemId}-${idx}`} className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-5 min-w-[24px] items-center justify-center rounded bg-[#F5F7FA] px-1.5 font-mono text-xs font-bold text-[#101B2D] tabular-nums">
                  {item.quantity}x
                </span>
                <span className="font-medium">
                  {item.name}
                  {item.variantLabel ? ` (${item.variantLabel})` : ''}
                </span>
                {item.toppingNames && item.toppingNames.length > 0 && (
                  <span className="text-xs text-[#0E9F8A]">
                    +{item.toppingNames.join(', ')}
                  </span>
                )}
                <span className="font-mono text-xs text-[#738094] tabular-nums">
                  ({formatINR(item.price * item.quantity)})
                </span>
              </div>
            ))}
            {order.kitchenNotes && (
              <p className="pt-1 text-xs font-medium text-[#738094]">
                Note: {order.kitchenNotes}
              </p>
            )}
            {order.rejectionReason && (
              <p className="pt-1 text-xs font-medium text-red-700">
                Reason: {order.rejectionReason}
              </p>
            )}
          </div>

          {needsPaymentVerification && (
            <div className="flex flex-col items-stretch gap-2 pt-2 lg:items-end lg:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 rounded-lg border border-[#E3E8F0] bg-[#F5F7FA] px-3 py-1.5 text-xs text-[#182435]">
                  <span className="font-semibold whitespace-nowrap">Bank Credit ₹</span>
                  <input
                    type="number"
                    min={1}
                    max={order.outstandingAmount}
                    step="1"
                    aria-label={`Confirmed bank credit for ${order.orderNumber}`}
                    value={creditInputValue}
                    onChange={(e) =>
                      setBankCreditInputs((prev) => ({
                        ...prev,
                        [order.id]: e.target.value,
                      }))
                    }
                    className="ve-focus-ring h-8 w-24 rounded border border-[#E3E8F0] bg-white px-2 font-mono text-xs font-semibold text-[#182435] tabular-nums"
                  />
                </label>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => requestRejectPayment(order)}
                  className="ve-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Payment Not Received
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleVerifyPaymentAmountSafe(order)}
                  className="ve-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                  {isBusy ? 'Verifying...' : 'Verify Bank Receipt'}
                </button>
              </div>
              <p className="text-[11px] font-medium text-amber-700">
                Kitchen approval stays locked until 100% ({formatINR(order.totalAmount)}) is verified.
              </p>
            </div>
          )}

          {awaitingApproval && (
            <div className="flex flex-col items-stretch gap-1.5 pt-2 lg:items-end lg:pt-0">
              <button
                type="button"
                disabled={isBusy || !approvalGate.allowed}
                onClick={() => void handleApproveOrderSafe(order)}
                className="ve-focus-ring inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50 transition-colors whitespace-nowrap shadow-xs"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {isBusy ? 'Sending...' : 'Approve Order · Send to Kitchen'}
              </button>
              <p className="text-[11px] font-medium text-[#0E9F8A]">
                100% bank payment confirmed. Dispatches complete ticket to Kitchen.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
      {/* Desktop Midnight Navy Control Sidebar */}
      <aside className="hidden lg:flex lg:w-[264px] lg:shrink-0 lg:flex-col lg:bg-[#101B2D] lg:text-white lg:min-h-[calc(100vh-58px)] lg:border-r lg:border-[#1E2E4A]">
        <div className="border-b border-white/10 p-5 space-y-3.5">
          <div className="flex items-center gap-3">
            <img
              src={restaurant.logoUrl || DEFAULT_LOGO_PATH}
              alt={`${restaurant.name} logo`}
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-xl border border-white/15 bg-white object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-white">
                {restaurant.name}
              </p>
              <p className="truncate text-[11px] font-medium text-[#D9AD63]">
                Owner Console · Live
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Active restaurant"
              value={selectedRestaurantId ?? ''}
              onChange={(e) => setSelectedRestaurantId(e.target.value)}
              className="ve-focus-ring h-9 flex-1 min-w-0 rounded-lg border border-white/15 bg-[#17263D] px-2.5 text-xs font-medium text-white"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsNewRestModalOpen(true)}
              title="Create another restaurant document"
              aria-label="Create another restaurant"
              className="ve-focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#17263D] text-white/80 hover:bg-[#1E314F] hover:text-white transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <nav aria-label="Owner dashboard navigation" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const lowBeverageAlerts = beverageInventory.filter(
              (b) => b.stockStatus === 'low_stock' || b.stockStatus === 'out_of_stock'
            ).length;
            const badgeCount =
              item.id === 'orders'
                ? metrics.pendingOrders.length
                : item.id === 'menu'
                ? metrics.lowOrOutStock.length
                : item.id === 'smart_drinks'
                ? lowBeverageAlerts
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`ve-focus-ring flex w-full min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#0E9F8A] text-white shadow-xs'
                    : 'text-slate-300 hover:bg-[#17263D] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-[#101B2D]/30 text-white'
                        : 'bg-[#D9AD63]/20 text-[#D9AD63]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <VendorEaseLogo variant="dark" compact />
            <span className="text-[11px] font-medium text-[#0E9F8A]">Firestore Live</span>
          </div>
          <p className="truncate text-xs text-slate-400">{currentUser?.email}</p>
        </div>
      </aside>

      {/* Mobile / Tablet Midnight Navy Section Bar */}
      <div className="border-b border-[#1E2E4A] bg-[#101B2D] px-4 py-3 text-white lg:hidden">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={restaurant.logoUrl || DEFAULT_LOGO_PATH}
              alt={`${restaurant.name} logo`}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-white/15 bg-white object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-white">
                {restaurant.name}
              </p>
              <p className="text-[11px] text-[#D9AD63]">Owner Console · Live</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Switch restaurant"
              value={selectedRestaurantId ?? ''}
              onChange={(e) => setSelectedRestaurantId(e.target.value)}
              className="h-9 max-w-[130px] rounded-lg border border-white/15 bg-[#17263D] px-2 text-xs text-white"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsNewRestModalOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 bg-[#17263D] px-2.5 py-1 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New
            </button>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#0E9F8A] text-white'
                    : 'bg-[#17263D] text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
                {item.id === 'orders' && metrics.pendingOrders.length > 0
                  ? ` (${metrics.pendingOrders.length})`
                  : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-5">
        <ToastBanner notice={toastNotice} onDismiss={() => setToastNotice(null)} />

        {restaurant.isDemoSeed && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E3E8F0] bg-white px-4 py-3 text-xs text-[#738094] shadow-xs">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0E9F8A]" aria-hidden="true" />
            <p>
              This restaurant was initialized with a <strong className="text-[#182435]">sample starter menu</strong> in Firestore. All edits, orders, and payment verifications are live and persisted to Firestore.
            </p>
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0E9F8A]">
                  Owner Console · Live Overview
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#182435]">
                  Operations &amp; Sales Overview
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setOrderFilter(
                      metrics.awaitingApprovalOrders.length > 0
                        ? 'awaiting_approval'
                        : 'pending'
                    );
                  }}
                  className="ve-focus-ring inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#E3E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA] transition-colors"
                >
                  <ClipboardList className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                  Review Queue ({metrics.pendingOrders.length})
                </button>
                <button
                  type="button"
                  onClick={handleOpenAddMenu}
                  className="ve-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] transition-colors shadow-xs"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Dish
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#738094]">Verified Bank Receipts</p>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DDF5EF] text-[#0E9F8A]">
                    <IndianRupee className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-[#182435] tabular-nums">
                  {formatINR(metrics.verifiedRevenue)}
                </p>
                <p className="mt-1 text-xs text-[#738094] tabular-nums">
                  {metrics.verifiedCount} orders 100% settled
                </p>
              </div>

              <div className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#738094]">Payment &amp; Approval Queue</p>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF6E9] text-[#B37D24]">
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-[#182435] tabular-nums">
                  {metrics.pendingOrders.length}
                </p>
                <p className="mt-1 text-xs text-[#738094] tabular-nums">
                  {metrics.pendingVerificationOrders.length} check ·{' '}
                  {metrics.awaitingApprovalOrders.length} ready to approve ·{' '}
                  {formatINR(metrics.pendingValue)} due
                </p>
              </div>

              <div className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#738094]">Floor &amp; Seat Occupancy</p>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#101B2D]/8 text-[#101B2D]">
                    <Armchair className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-[#0E9F8A] tabular-nums">
                  {floorMetrics.occupiedSeats} / {floorMetrics.totalSeats} seats
                </p>
                <p className="mt-1 text-xs text-[#738094] tabular-nums">
                  {floorMetrics.freeSeats} free seats · {floorMetrics.freeTables} free tables
                </p>
              </div>

              <div className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#738094]">Kitchen &amp; Stock</p>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#17263D]">
                    <Package className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-[#182435] tabular-nums">
                  {metrics.kitchenActiveCount} active
                </p>
                <p className="mt-1 text-xs text-[#738094] tabular-nums">
                  {metrics.lowOrOutStock.length} stock alerts (
                  {menuItems.filter((m) => m.stockStatus === 'out_of_stock').length} out)
                </p>
              </div>
            </div>

            {/* Real Firestore Data Analytics Charts */}
            <OwnerAnalyticsCharts orders={orders} />

            {orderActionError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                {orderActionError}
              </div>
            )}
            {orderActionSuccess && (
              <div className="rounded-xl border border-[#0E9F8A]/35 bg-[#DDF5EF] px-4 py-3 text-xs font-medium text-[#101B2D]">
                {orderActionSuccess}
              </div>
            )}

            {/* Live Floor Snapshot */}
            <section className="ve-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F3F7] pb-3.5">
                <div>
                  <h2 className="font-display text-base font-bold text-[#182435]">
                    Live Restaurant Floor Plan
                  </h2>
                  <p className="text-xs text-[#738094]">
                    {floorMetrics.totalTables} tables · {floorMetrics.occupiedTables} occupied ·{' '}
                    {floorMetrics.freeTables} free · {floorMetrics.reservedTables} reserved ·{' '}
                    {floorMetrics.cleaningTables} cleaning
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('tables')}
                  className="text-xs font-semibold text-[#0E9F8A] hover:text-[#0A8270]"
                >
                  Open Floor &amp; Seat Manager
                </button>
              </div>

              {tableSummaries.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                  <p className="text-xs text-[#738094]">
                    No dining tables configured yet for {restaurant.name}.
                  </p>
                  <button
                    type="button"
                    disabled={seedingTables}
                    onClick={() => void handleSeedDemoFloor()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E3E8F0] bg-[#F5F7FA] px-3.5 py-2 text-xs font-semibold text-[#182435] hover:bg-slate-200/70"
                  >
                    {seedingTables
                      ? 'Initializing Demo Floor...'
                      : 'Initialize Sample 4-Table Floor Plan & Wi-Fi (Demo Seed)'}
                  </button>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {tableSummaries.map((entry) => {
                    const badge = getDerivedTableBadge(entry.derivedStatus);
                    const latestOrder = orders.find(
                      (o) =>
                        o.tableId === entry.table.id &&
                        o.paymentStatus !== 'rejected'
                    );
                    return (
                      <button
                        key={entry.table.id}
                        type="button"
                        onClick={() => {
                          setActiveTab('tables');
                          handleOpenTableDetail(entry.table);
                        }}
                        className="ve-focus-ring rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/65 p-3.5 text-left hover:border-[#0E9F8A] hover:bg-white transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-[#182435]">
                            {entry.table.tableNumber}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.tone}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#738094]">
                          {entry.table.section} ·{' '}
                          <span className="font-mono font-semibold text-[#182435] tabular-nums">
                            {entry.occupiedSeats}/{entry.tableSeats.length}
                          </span>{' '}
                          occupied · {entry.freeSeats} free
                        </p>
                        {latestOrder && (
                          <p className="mt-1.5 truncate text-[11px] font-medium text-[#182435]">
                            {latestOrder.orderNumber} · {formatClockTime(latestOrder.createdAt)} ·{' '}
                            {formatINR(latestOrder.totalAmount)}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section aria-labelledby="pending-upi-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="pending-upi-heading"
                    className="font-display text-lg font-bold text-[#182435]"
                  >
                    Payment Verification &amp; Kitchen Approval Queue
                  </h2>
                  <p className="text-xs text-[#738094]">
                    100% full payment is mandatory per order before kitchen approval. Partial receipts stay blocked; independent paid orders proceed without waiting for unpaid tablemates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setOrderFilter('all');
                  }}
                  className="text-xs font-semibold text-[#0E9F8A] hover:text-[#0A8270]"
                >
                  View all orders
                </button>
              </div>

              {metrics.pendingOrders.length === 0 ? (
                <div className="ve-card rounded-2xl p-7 text-center">
                  <p className="text-sm font-semibold text-[#182435]">
                    No orders awaiting payment verification or approval
                  </p>
                  <p className="mt-1 text-xs text-[#738094]">
                    Customer orders placed via the Customer portal appear here for bank verification and explicit kitchen dispatch.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">{metrics.pendingOrders.map(renderOrderCard)}</div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <section className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#F0F3F7] pb-3">
                  <h2 className="font-display text-base font-bold text-[#182435]">
                    Stock Health Snapshot
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('menu')}
                    className="text-xs font-semibold text-[#0E9F8A] hover:text-[#0A8270]"
                  >
                    Manage all stock
                  </button>
                </div>
                <div className="divide-y divide-[#F0F3F7]">
                  {menuItems.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#182435]">{item.name}</p>
                        <p className="text-xs text-[#738094]">
                          {item.category} ·{' '}
                          <span className="font-mono tabular-nums">{item.stockQty}</span> left
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StockStatusBadge status={item.stockStatus} />
                        <div className="flex items-center rounded-lg border border-[#E3E8F0]">
                          <button
                            type="button"
                            aria-label={`Decrease stock for ${item.name}`}
                            onClick={() => void updateItemStock(item.id, item.stockQty - 1)}
                            className="flex h-8 w-8 items-center justify-center text-sm font-semibold text-[#182435] hover:bg-[#F5F7FA]"
                          >
                            -
                          </button>
                          <span className="w-8 text-center font-mono text-xs font-bold tabular-nums">
                            {item.stockQty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase stock for ${item.name}`}
                            onClick={() => void updateItemStock(item.id, item.stockQty + 1)}
                            className="flex h-8 w-8 items-center justify-center text-sm font-semibold text-[#182435] hover:bg-[#F5F7FA]"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Recent Activities from Firestore Audit Log */}
              <section className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#F0F3F7] pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-[#182435]">
                      Recent Activities
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('orders');
                      setOrderFilter('audit');
                    }}
                    className="text-xs font-semibold text-[#0E9F8A] hover:text-[#0A8270]"
                  >
                    Full Audit Log
                  </button>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#738094]">
                    Payment verifications, kitchen approvals, and prep updates appear here live.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0F3F7]">
                    {auditLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#182435]">
                            <span className="font-mono text-[#0E9F8A]">{log.orderNumber}</span> ·{' '}
                            {formatAuditActionLabel(log.action)}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#738094]" title={log.note}>
                            {log.note}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <p className="text-xs font-semibold text-[#182435]">
                            {formatINR(log.amount)}
                          </p>
                          <p className="text-[10px] text-[#738094]">
                            {formatClockTime(log.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="ve-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#F0F3F7] pb-3">
                  <h2 className="font-display text-base font-bold text-[#182435]">
                    Recent Verified Customers
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customers')}
                    className="text-xs font-semibold text-[#0E9F8A] hover:text-[#0A8270]"
                  >
                    Open directory
                  </button>
                </div>
                {customers.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#738094]">
                    Customer history appears here as orders are placed.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0F3F7]">
                    {customers.slice(0, 5).map((c) => (
                      <div key={c.key} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#182435]">{c.name}</p>
                          <p className="truncate text-xs text-[#738094]">
                            {c.verifiedOrders} verified · Fav: {c.favoriteItem}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold text-[#182435] tabular-nums">
                            {formatINR(c.totalSpend)}
                          </p>
                          <p className="text-[11px] text-[#738094]">
                            {formatTimeAgo(c.lastOrderAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'tables' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Real-Time Firestore Floor & Seat Occupancy
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
                  Table & Individual Seat Management
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tables.length === 0 && (
                  <button
                    type="button"
                    disabled={seedingTables}
                    onClick={() => void handleSeedDemoFloor()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    {seedingTables
                      ? 'Seeding...'
                      : 'Initialize Sample 4-Table Floor Plan & Wi-Fi (Demo Seed)'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTableActionError(null);
                    setIsAddTableModalOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Table
                </button>
              </div>
            </div>

            {/* Table & Seat Counts */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Total Tables</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {floorMetrics.totalTables}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {floorMetrics.freeTables} free · {floorMetrics.occupiedTables} occupied
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Occupied Seats</p>
                <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                  {floorMetrics.occupiedSeats}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  Of {floorMetrics.totalSeats} total seats
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Free Seats</p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                  {floorMetrics.freeSeats}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  Available for walk-ins or table-share
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Reserved / Cleaning</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {floorMetrics.reservedTables} / {floorMetrics.cleaningTables}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {floorMetrics.reservedSeats} seats reserved
                </p>
              </div>
            </div>

            {/* Filters & Section 5 Color Legend */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E3E8F0] bg-white px-4 py-2.5 text-xs">
                <span className="font-semibold text-[#738094]">Floor Status Key:</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                  Free
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-blue-800">
                  <span className="h-2.5 w-2.5 rounded-xs bg-blue-500" />
                  Partially Occupied
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-orange-800">
                  <span className="h-2.5 w-2.5 rounded-xs bg-orange-500" />
                  Fully Occupied
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-purple-800">
                  <span className="h-2.5 w-2.5 rounded-xs bg-purple-500" />
                  Reserved
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-xs bg-slate-400" />
                  Cleaning
                </span>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {tableSections.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setTableSectionFilter(sec)}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        tableSectionFilter === sec
                          ? 'bg-[#101B2D] text-white'
                          : 'border border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                      }`}
                    >
                      {sec}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter tables by status"
                  value={tableStatusFilter}
                  onChange={(e) =>
                    setTableStatusFilter(e.target.value as 'all' | DerivedTableStatus)
                  }
                  className="ve-focus-ring h-10 rounded-lg border border-[#E3E8F0] bg-white px-3 text-xs font-semibold text-[#182435]"
                >
                  <option value="all">All Statuses</option>
                  <option value="free">Free (Green)</option>
                  <option value="partially_occupied">Partially Occupied (Blue)</option>
                  <option value="fully_occupied">Fully Occupied (Orange)</option>
                  <option value="reserved">Reserved (Purple)</option>
                  <option value="cleaning">Cleaning (Grey)</option>
                </select>
              </div>
            </div>

            {tableActionError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                {tableActionError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
              {/* Visual Floor Layout Grid */}
              <div
                className={
                  selectedTableSummary ? 'xl:col-span-7' : 'xl:col-span-12'
                }
              >
                {filteredTables.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      {tables.length === 0
                        ? 'No tables added yet'
                        : 'No tables match this section or status filter'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Add a table manually or initialize the sample 4-table floor plan above.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {filteredTables.map((entry) => {
                      const badge = getDerivedTableBadge(entry.derivedStatus);
                      const isSelected = selectedTableId === entry.table.id;
                      return (
                        <button
                          key={entry.table.id}
                          type="button"
                          onClick={() => handleOpenTableDetail(entry.table)}
                          className={`rounded-xl border bg-white p-4 text-left transition-colors ${
                            isSelected
                              ? 'border-teal-700 ring-1 ring-teal-700'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-base font-bold text-slate-900">
                                  {entry.table.tableNumber}
                                </span>
                                <span className="text-xs text-slate-500">
                                  · {entry.table.section}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                                {entry.occupiedSeats} occupied · {entry.freeSeats} free ·{' '}
                                {entry.tableSeats.length} seats
                              </p>
                            </div>
                            <span
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${badge.tone}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          {/* Visual Mini Seats */}
                          <div className="mt-3 grid grid-cols-4 gap-1.5">
                            {entry.tableSeats.map((seat) => (
                              <div
                                key={seat.id}
                                className={`rounded-md border px-2 py-1.5 text-center font-mono text-[11px] font-semibold ${
                                  seat.status === 'occupied'
                                    ? 'border-orange-300 bg-orange-50 text-orange-900'
                                    : seat.status === 'reserved'
                                    ? 'border-purple-300 bg-purple-50 text-purple-900'
                                    : seat.status === 'cleaning'
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                                }`}
                              >
                                S{seat.seatNumber}
                              </div>
                            ))}
                          </div>

                          {entry.activeSession && (() => {
                            const sessionTotals = getDefaultSessionTotals(entry.activeSession);
                            const billBadge = SESSION_BILL_STATUS_META[sessionTotals.billPaymentStatus];
                            const sessBillNo = resolveSessionBillNumber(entry.activeSession);
                            return (
                              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${billBadge.tone}`}
                                  >
                                    {billBadge.label}
                                  </span>
                                  <span className="truncate font-mono text-[11px] text-slate-600">
                                    {sessBillNo} · {sessionTotals.orderCount} order
                                    {sessionTotals.orderCount === 1 ? '' : 's'}
                                  </span>
                                </div>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                                  {formatINR(sessionTotals.verifiedPaidTotal)} /{' '}
                                  {formatINR(sessionTotals.consolidatedTotal)}
                                </span>
                              </div>
                            );
                          })()}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Table Detail & Seat Inspector */}
              {selectedTableSummary && (
                <div className="xl:col-span-5 space-y-4 rounded-xl border border-slate-200 bg-white p-5">
                  {(() => {
                    const { table, tableSeats, derivedStatus, activeSession } =
                      selectedTableSummary;
                    const badge = getDerivedTableBadge(derivedStatus);
                    const inspectedSeat =
                      tableSeats.find((s) => s.id === selectedSeatId) ?? tableSeats[0] ?? null;
                    const seatOrder = inspectedSeat?.currentOrderId
                      ? orders.find((o) => o.id === inspectedSeat.currentOrderId) ?? null
                      : null;
                    const tableOrders = orders.filter(
                      (o) =>
                        o.tableId === table.id ||
                        (o.tableNumber && o.tableNumber === table.tableNumber)
                    );
                    const qrUrl = buildTableQrUrl(table);

                    return (
                      <>
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h2 className="font-display text-lg font-bold text-slate-900">
                                {table.tableNumber}
                              </h2>
                              <span
                                className={`rounded-md border px-2 py-0.5 text-xs font-medium ${badge.tone}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {table.section} · {tableSeats.length} seats · QR Token{' '}
                              <span className="font-mono">{table.qrToken}</span>
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Close table inspector"
                            onClick={() => setSelectedTableId(null)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        {/* Table Edit Inline Form */}
                        {isEditingTable ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              setTableActionError(null);
                              try {
                                await updateTableDetails(
                                  table.id,
                                  editTableNumber,
                                  editTableSection,
                                  Number.parseInt(editTableCapacity, 10) || table.capacity
                                );
                                setIsEditingTable(false);
                              } catch (err) {
                                setTableActionError(
                                  err instanceof Error ? err.message : 'Could not update table.'
                                );
                              }
                            }}
                            className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                          >
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600">
                                  Table No.
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={editTableNumber}
                                  onChange={(e) => setEditTableNumber(e.target.value)}
                                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600">
                                  Section
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={editTableSection}
                                  onChange={(e) => setEditTableSection(e.target.value)}
                                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600">
                                  Seats
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  required
                                  value={editTableCapacity}
                                  onChange={(e) => setEditTableCapacity(e.target.value)}
                                  className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setIsEditingTable(false)}
                                className="h-8 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white"
                              >
                                Save Table
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setIsEditingTable(true)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit / Capacity
                            </button>
                            {derivedStatus !== 'cleaning' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    title: `Mark ${table.tableNumber} for Cleaning?`,
                                    description:
                                      'This frees all seats and clears the active session on this table once guests leave.',
                                    confirmLabel: 'Mark Cleaning',
                                    tone: 'primary',
                                    onConfirm: async () => {
                                      setTableActionError(null);
                                      await markTableCleaning(table.id);
                                      pushToast('info', `${table.tableNumber} marked as Cleaning.`);
                                    },
                                  })
                                }
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                              >
                                Guests Left · Mark Cleaning
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  setTableActionError(null);
                                  try {
                                    await markTableFree(table.id);
                                    pushToast('success', `${table.tableNumber} is now Free.`);
                                  } catch (err) {
                                    setTableActionError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Cannot mark Free yet.'
                                    );
                                  }
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270]"
                              >
                                Cleaning Done · Mark Free
                              </button>
                            )}
                            {derivedStatus === 'free' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setTableActionError(null);
                                  try {
                                    await markTableReserved(table.id);
                                    pushToast('info', `${table.tableNumber} marked as Reserved.`);
                                  } catch (err) {
                                    setTableActionError(
                                      err instanceof Error ? err.message : 'Cannot reserve.'
                                    );
                                  }
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-900 hover:bg-purple-100"
                              >
                                Mark Reserved
                              </button>
                            )}
                            {derivedStatus === 'reserved' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setTableActionError(null);
                                  try {
                                    await markTableFree(table.id);
                                    pushToast('success', `${table.tableNumber} reservation released.`);
                                  } catch (err) {
                                    setTableActionError(
                                      err instanceof Error ? err.message : 'Cannot unreserve.'
                                    );
                                  }
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E3E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
                              >
                                Release Reservation
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  title: `Delete ${table.tableNumber}?`,
                                  description: `Removing ${table.tableNumber} permanently deletes its ${tableSeats.length} seats and invalidates its table QR token.`,
                                  confirmLabel: 'Delete Table',
                                  tone: 'danger',
                                  onConfirm: async () => {
                                    setTableActionError(null);
                                    try {
                                      await deleteTable(table.id);
                                      setSelectedTableId(null);
                                      pushToast('info', `${table.tableNumber} deleted.`);
                                    } catch (err) {
                                      setTableActionError(
                                        err instanceof Error ? err.message : 'Cannot delete table.'
                                      );
                                    }
                                  },
                                })
                              }
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </button>
                          </div>
                        )}

                        {/* Interactive Seat Grid */}
                        <div className="border-t border-[#F0F3F7] pt-4">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#738094]">
                            Individual Seat Layout (Click Seat to Inspect / Toggle)
                          </h3>
                          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {tableSeats.map((seat) => {
                              const isSeatSelected = inspectedSeat?.id === seat.id;
                              return (
                                <button
                                  key={seat.id}
                                  type="button"
                                  onClick={() => setSelectedSeatId(seat.id)}
                                  className={`min-h-[52px] rounded-lg border p-2 text-left transition-colors ${
                                    isSeatSelected
                                      ? 'ring-2 ring-[#101B2D] '
                                      : ''
                                  }${
                                    seat.status === 'occupied'
                                      ? 'border-orange-300 bg-orange-50 text-orange-950'
                                      : seat.status === 'reserved'
                                      ? 'border-purple-300 bg-purple-50 text-purple-950'
                                      : seat.status === 'cleaning'
                                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                                      : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                                  }`}
                                >
                                  <p className="font-mono text-xs font-bold">{seat.label}</p>
                                  <p className="text-[11px] capitalize">{seat.status}</p>
                                </button>
                              );
                            })}
                          </div>

                          {inspectedSeat && (
                            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-semibold text-slate-900">
                                    {inspectedSeat.label} · Status:{' '}
                                    <span className="capitalize">{inspectedSeat.status}</span>
                                  </p>
                                  {inspectedSeat.occupiedAt && (
                                    <p className="text-[11px] text-slate-500">
                                      Occupied since {formatClockTime(inspectedSeat.occupiedAt)}
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {(inspectedSeat.status === 'occupied' ||
                                    inspectedSeat.status === 'reserved') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTableActionError(null);
                                        void vacateSeatToCleaning(inspectedSeat.id)
                                          .then(() =>
                                            pushToast(
                                              'info',
                                              `${inspectedSeat.label} marked Vacated -> Cleaning.`
                                            )
                                          )
                                          .catch((err) =>
                                            setTableActionError(
                                              err instanceof Error
                                                ? err.message
                                                : 'Unable to mark seat vacated.'
                                            )
                                          );
                                      }}
                                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                                    >
                                      Mark Vacated · Start Cleaning
                                    </button>
                                  )}
                                  {inspectedSeat.status === 'cleaning' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTableActionError(null);
                                        void completeSeatCleaning(inspectedSeat.id)
                                          .then(() =>
                                            pushToast(
                                              'success',
                                              `${inspectedSeat.label} cleaned and marked Free.`
                                            )
                                          )
                                          .catch((err) =>
                                            setTableActionError(
                                              err instanceof Error
                                                ? err.message
                                                : 'Unable to complete seat cleaning.'
                                            )
                                          );
                                      }}
                                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270]"
                                    >
                                      Complete Cleaning · Mark Free
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mr-1">
                                  Override:
                                </span>
                                {(['free', 'occupied', 'reserved', 'cleaning'] as SeatStatus[]).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    disabled={inspectedSeat.status === st}
                                    onClick={() => void updateSeatStatus(inspectedSeat.id, st)}
                                    className={`min-h-[30px] rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                                      inspectedSeat.status === st
                                        ? 'border-slate-900 bg-slate-900 text-white'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ))}
                              </div>

                              {seatOrder && (
                                <div className="rounded-md border border-slate-200 bg-white p-2.5 text-xs">
                                  <div className="flex items-center justify-between font-medium text-slate-900">
                                    <span>
                                      {seatOrder.orderNumber} · {seatOrder.customerName}
                                    </span>
                                    <span className="font-mono tabular-nums">
                                      {formatINR(seatOrder.totalAmount)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    {PAYMENT_STATUS_META[seatOrder.paymentStatus].label} ·{' '}
                                    {KITCHEN_STATUS_META[seatOrder.kitchenStatus].label} ·{' '}
                                    {seatOrder.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Consolidated & Split Bill Session */}
                        {activeSession && (() => {
                          const sessTotals = getDefaultSessionTotals(activeSession);
                          const billBadge = SESSION_BILL_STATUS_META[sessTotals.billPaymentStatus];
                          const sessionBillNo = resolveSessionBillNumber(activeSession);
                          return (
                            <div className="border-t border-slate-100 pt-4 space-y-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                      Consolidated Table Bill
                                    </h3>
                                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                                      {sessionBillNo}
                                    </span>
                                    <span
                                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${billBadge.tone}`}
                                    >
                                      {billBadge.label}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-slate-600">
                                    {sessTotals.orderCount} total order
                                    {sessTotals.orderCount === 1 ? '' : 's'} ·{' '}
                                    {sessTotals.verifiedOrderCount} 100% paid
                                  </p>
                                </div>
                                <div className="text-right font-mono tabular-nums">
                                  <p className="text-lg font-bold text-slate-900">
                                    {formatINR(sessTotals.consolidatedTotal)}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    Paid {formatINR(sessTotals.verifiedPaidTotal)} · Due{' '}
                                    {formatINR(sessTotals.outstandingTotal)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInspectedBillSessionId(activeSession.id)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                >
                                  <Receipt className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
                                  View Full Bill
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInspectedBillSessionId(activeSession.id);
                                    window.setTimeout(() => window.print(), 180);
                                  }}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                >
                                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                  Print Bill
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void downloadSessionBillPdf(activeSession, orders, restaurant)
                                  }
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270]"
                                >
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  Download PDF
                                </button>
                              </div>

                              {activeSession.orderSummaries &&
                                activeSession.orderSummaries.length > 0 && (
                                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                      Customer Orders in Session
                                    </p>
                                    {activeSession.orderSummaries.map((sum) => (
                                      <div
                                        key={sum.orderId}
                                        className="flex items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50/60 px-2.5 py-1.5 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="truncate font-medium text-slate-900">
                                            <span className="font-mono font-bold">
                                              {sum.orderNumber}
                                            </span>{' '}
                                            · {sum.payerLabel}
                                          </p>
                                          <p className="text-[11px] text-slate-500">
                                            {PAYMENT_STATUS_META[sum.paymentStatus].label} ·{' '}
                                            {KITCHEN_STATUS_META[sum.kitchenStatus].label}
                                          </p>
                                        </div>
                                        <div className="text-right font-mono tabular-nums shrink-0">
                                          <p className="font-semibold text-slate-900">
                                            {formatINR(sum.totalAmount)}
                                          </p>
                                          <p className="text-[10px] text-slate-500">
                                            Due {formatINR(sum.outstandingAmount)}
                                          </p>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                                <div className="flex gap-1">
                                  {(
                                    [
                                      { mode: 'consolidated', label: '1 Bill' },
                                      { mode: 'equal', label: 'Split Equal' },
                                      { mode: 'by_seat', label: 'By Seat' },
                                    ] as { mode: SplitMode; label: string }[]
                                  ).map((opt) => (
                                    <button
                                      key={opt.mode}
                                      type="button"
                                      onClick={() =>
                                        void updateSessionSplit(
                                          activeSession.id,
                                          opt.mode,
                                          activeSession.splitCount
                                        )
                                      }
                                      className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium ${
                                        activeSession.splitMode === opt.mode
                                          ? 'bg-slate-900 text-white'
                                          : 'bg-white text-slate-700 border border-slate-200'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-slate-600">Split:</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={20}
                                    value={activeSession.splitCount}
                                    onChange={(e) =>
                                      void updateSessionSplit(
                                        activeSession.id,
                                        activeSession.splitMode,
                                        Math.max(1, Number.parseInt(e.target.value, 10) || 1)
                                      )
                                    }
                                    className="h-8 w-14 rounded-md border border-slate-200 bg-white px-2 text-center font-mono text-xs font-semibold tabular-nums"
                                  />
                                  {activeSession.splitCount > 1 && (
                                    <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
                                      {formatINR(
                                        Math.ceil(
                                          sessTotals.consolidatedTotal / activeSession.splitCount
                                        )
                                      )}
                                      /ea
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Unique Table QR Code */}
                        <div className="border-t border-slate-100 pt-4">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Unique Customer Table QR
                          </h3>
                          <div className="mt-2.5 flex flex-col items-center gap-4 rounded-xl bg-slate-50 p-4 sm:flex-row">
                            <div className="rounded-lg border border-slate-200 bg-white p-2.5 shrink-0">
                              <QRCodeSVG value={qrUrl} size={112} level="M" />
                            </div>
                            <div className="flex-1 space-y-2 text-xs text-slate-600">
                              <p className="font-medium text-slate-900">
                                Locks customer session to {table.tableNumber}
                              </p>
                              <p className="leading-relaxed">
                                Guests scanning this QR cannot switch tables or view other tables&apos; bills.
                              </p>
                              <div className="flex flex-wrap gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => simulateTableQrScan(table)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                  Preview Scan in Customer View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void regenerateTableQr(table.id)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Rotate QR Token
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Table Order History */}
                        <div className="border-t border-slate-100 pt-4">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Current & Previous Orders ({tableOrders.length})
                          </h3>
                          {tableOrders.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">
                              No orders linked to {table.tableNumber} yet.
                            </p>
                          ) : (
                            <div className="mt-2 space-y-2 max-h-56 overflow-y-auto">
                              {tableOrders.map((ord) => (
                                <div
                                  key={ord.id}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="font-medium text-slate-900 truncate">
                                      <span className="font-mono font-bold">
                                        {ord.orderNumber}
                                      </span>{' '}
                                      · {ord.customerName}
                                      {ord.seatLabels && ord.seatLabels.length > 0
                                        ? ` · ${ord.seatLabels.join(', ')}`
                                        : ''}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      {formatClockTime(ord.createdAt)} ·{' '}
                                      {PAYMENT_STATUS_META[ord.paymentStatus].label} ·{' '}
                                      {KITCHEN_STATUS_META[ord.kitchenStatus].label}
                                    </p>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <span className="font-semibold text-slate-900">
                                      {formatINR(ord.totalAmount)}
                                    </span>
                                    {ord.outstandingAmount > 0 && (
                                      <p className="text-[10px] text-amber-700">
                                        Due {formatINR(ord.outstandingAmount)}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-medium text-teal-700">Order & Payment Reconciliation</p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
                Orders & Manual UPI Verification
              </h1>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Two-Step 100% Full Payment & Kitchen Approval Policy
                </p>
                <p className="mt-0.5 leading-relaxed text-amber-900">
                  1) Verify actual bank credit first (never rely on UTRs or screenshots alone). Partial payments stay <strong>Partially Paid</strong> and never unlock kitchen items. 2) Once 100% of an order&apos;s bill is verified, click <strong>Approve Order · Send to Kitchen</strong> to issue the complete kitchen ticket, occupy free seats, and unlock Guest Wi-Fi.
                </p>
              </div>
            </div>

            {orderActionError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                {orderActionError}
              </div>
            )}
            {orderActionSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
                {orderActionSuccess}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      {
                        id: 'pending',
                        label: `Payment Check (${metrics.pendingVerificationOrders.length})`,
                      },
                      {
                        id: 'awaiting_approval',
                        label: `Ready to Approve (${metrics.awaitingApprovalOrders.length})`,
                      },
                      { id: 'kitchen', label: 'In Kitchen' },
                      { id: 'completed', label: 'Ready & Served' },
                      { id: 'rejected', label: 'Rejected' },
                      { id: 'split_bills', label: 'Split Bills' },
                      { id: 'audit', label: `Audit Log (${auditLogs.length})` },
                      { id: 'all', label: 'All' },
                    ] as { id: OrderFilter; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setOrderFilter(tab.id)}
                      className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        orderFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {orderFilter !== 'audit' && orderFilter !== 'split_bills' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter orders by table"
                      value={orderTableFilter}
                      onChange={(e) => setOrderTableFilter(e.target.value)}
                      className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-teal-700 focus:outline-none"
                    >
                      <option value="all">All Tables & Takeaway</option>
                      <option value="takeaway">Takeaway Only</option>
                      {tables.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.tableNumber} ({t.section})
                        </option>
                      ))}
                    </select>

                    <div className="relative">
                      <Calendar
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <select
                        aria-label="Filter orders by date"
                        value={orderDateFilter}
                        onChange={(e) => setOrderDateFilter(e.target.value as DateRangeFilter)}
                        className="h-10 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-slate-800 focus:border-teal-700 focus:outline-none"
                      >
                        <option value="all">All Dates</option>
                        <option value="today">Today</option>
                        <option value="7days">Last 7 Days</option>
                      </select>
                    </div>

                    <div className="relative w-full sm:w-56">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Order, guest, UTR..."
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {orderFilter === 'split_bills' ? (
              <OwnerSplitBillPanel
                restaurant={restaurant}
                actorUid={currentUser?.uid ?? null}
                onToast={(message, tone = 'success') => pushToast(tone, message)}
              />
            ) : orderFilter === 'audit' ? (
              auditLogs.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                  <p className="text-sm font-medium text-slate-900">No audit entries yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Immutable payment verifications, rejections, kitchen approvals, and prep updates appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Order</th>
                        <th className="px-4 py-3">Event</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-4 py-3">Payment State</th>
                        <th className="px-4 py-3">Kitchen State</th>
                        <th className="px-4 py-3">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                            {formatClockTime(log.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {log.orderNumber}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                            {formatAuditActionLabel(log.action)}{' '}
                            <span className="text-[11px] text-slate-400 capitalize">
                              ({log.actorRole})
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatINR(log.amount)}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {PAYMENT_STATUS_META[log.newPaymentStatus]?.label ??
                              log.newPaymentStatus}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {KITCHEN_STATUS_META[log.newKitchenStatus]?.label ??
                              log.newKitchenStatus}
                          </td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={log.note}>
                            {log.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No matching orders in this view
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Orders placed by customers appear here in real time.
                </p>
              </div>
            ) : (
              <div className="space-y-3">{filteredOrders.map(renderOrderCard)}</div>
            )}
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Food &amp; Beverage Catalog · Categories · Stock Ledger
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
                  Menu, Categories &amp; Inventory Control
                </h1>
                <p className="mt-1 text-xs text-[#738094]">
                  For bulk activation from 12 ready-made categories, Archive/Restore, or safe Permanent Delete with name confirmation, use{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalogue')}
                    className="font-semibold text-[#0E9F8A] underline hover:text-[#0A8270]"
                  >
                    Ready-Made Catalogue
                  </button>
                  .
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {menuSubTab === 'categories' ? (
                  <>
                    <button
                      type="button"
                      disabled={seedingCategories}
                      onClick={() => void handleSeedCategoriesSafe()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      {seedingCategories ? 'Syncing...' : 'Seed 18 Default Categories'}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenAddCategory}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Category
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenAddMenu}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Dish / Beverage
                  </button>
                )}
              </div>
            </div>

            {/* Menu Sub-navigation */}
            <div className="flex flex-wrap gap-2 border-b border-[#E3E8F0] pb-3">
              {[
                { id: 'dishes' as const, label: `Menu Items (${menuItems.length})` },
                { id: 'categories' as const, label: `Categories (${menuCategories.length})` },
                { id: 'stock_history' as const, label: `Stock History (${stockMovements.length})` },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setMenuSubTab(sub.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    menuSubTab === sub.id
                      ? 'bg-[#101B2D] text-white'
                      : 'border border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                  }`}
                >
                  {sub.id === 'stock_history' && <History className="h-3.5 w-3.5" aria-hidden="true" />}
                  {sub.label}
                </button>
              ))}
            </div>

            {menuSubTab === 'dishes' && (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMenuCategoryFilter(cat)}
                        className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          menuCategoryFilter === cat
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Filter dishes..."
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="divide-y divide-slate-100">
                    {filteredMenu.map((item) => {
                      const catObj = menuCategories.find(
                        (c) =>
                          c.id === item.categoryId ||
                          c.name.toLowerCase() === item.category.toLowerCase()
                      );
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            <DishVisual
                              item={item}
                              className="h-16 w-20 shrink-0 rounded-lg border border-slate-200"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-sm font-semibold text-slate-900">
                                  {item.name}
                                </h3>
                                <span className="rounded bg-[#F5F7FA] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#17263D]">
                                  {catObj?.group === 'beverage' ? 'Beverage' : 'Food'} · {item.category}
                                </span>
                                <span className="text-xs text-slate-500">
                                  {item.dietary === 'veg' ? 'Veg' : 'Non-Veg'}
                                </span>
                                <span className="font-mono text-xs text-slate-500 tabular-nums">
                                  {item.prepTimeMinutes}m prep
                                </span>
                                {item.isBestseller && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#FBF5E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#8A6118]">
                                    <Star className="h-3 w-3" /> Bestseller
                                  </span>
                                )}
                                {item.isPopular && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#DDF5EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#0A6E5F]">
                                    <Sparkles className="h-3 w-3" /> Popular
                                  </span>
                                )}
                                {item.isAvailable === false && (
                                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                    Paused
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                                {item.description}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                                {item.discountPrice && item.regularPrice && item.discountPrice < item.regularPrice ? (
                                  <span className="flex items-center gap-1.5 font-mono text-sm tabular-nums">
                                    <span className="font-bold text-[#0E9F8A]">
                                      {formatINR(item.discountPrice)}
                                    </span>
                                    <span className="text-xs text-slate-400 line-through">
                                      {formatINR(item.regularPrice)}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                    {item.hasVariants ? `From ${formatINR(item.price)}` : formatINR(item.price)}
                                  </span>
                                )}
                                <StockStatusBadge status={item.stockStatus} />
                                {item.hasVariants && item.variants && item.variants.length > 0 && (
                                  <span className="text-[11px] text-[#738094]">
                                    Variants: {item.variants.map((v) => `${v.label} ₹${v.price} (${v.stockQty})`).join(' · ')}
                                  </span>
                                )}
                                {item.toppings && item.toppings.length > 0 && (
                                  <span className="text-[11px] text-[#0E9F8A]">
                                    +{item.toppings.length} toppings
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                void updateItemAvailability(item.id, item.isAvailable === false)
                              }
                              className={`inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                item.isAvailable === false
                                  ? 'border-[#0E9F8A]/40 bg-[#DDF5EF] text-[#0A6E60]'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {item.isAvailable === false ? (
                                <>
                                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  Enable
                                </>
                              ) : (
                                <>
                                  <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  Pause
                                </>
                              )}
                            </button>

                            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
                              <button
                                type="button"
                                aria-label={`Decrease quantity of ${item.name}`}
                                onClick={() => void updateItemStock(item.id, item.stockQty - 1)}
                                className="flex min-h-[40px] min-w-[40px] items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0}
                                aria-label={`Stock quantity for ${item.name}`}
                                value={item.stockQty}
                                onChange={(e) =>
                                  void updateItemStock(
                                    item.id,
                                    Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                                  )
                                }
                                className="w-12 bg-transparent text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label={`Increase quantity of ${item.name}`}
                                onClick={() => void updateItemStock(item.id, item.stockQty + 1)}
                                className="flex min-h-[40px] min-w-[40px] items-center justify-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                +
                              </button>
                            </div>

                            <div className="flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                              {(
                                [
                                  { status: 'in_stock', label: 'Avail' },
                                  { status: 'low_stock', label: 'Low' },
                                  { status: 'out_of_stock', label: 'Out' },
                                ] as { status: StockStatus; label: string }[]
                              ).map((opt) => (
                                <button
                                  key={opt.status}
                                  type="button"
                                  onClick={() =>
                                    void updateItemStock(item.id, item.stockQty, opt.status)
                                  }
                                  className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                    item.stockStatus === opt.status
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOpenEditMenu(item)}
                              aria-label={`Edit ${item.name}`}
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  title: `Delete "${item.name}"?`,
                                  description:
                                    'This removes the dish from your live menu and customer storefront immediately.',
                                  confirmLabel: 'Delete Dish',
                                  tone: 'danger',
                                  onConfirm: async () => {
                                    await deleteMenuItem(item.id);
                                    pushToast('info', `"${item.name}" removed from menu.`);
                                  },
                                })
                              }
                              aria-label={`Delete ${item.name}`}
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E3E8F0] text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {menuSubTab === 'categories' && (
              <div className="space-y-5">
                {categoryError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    {categoryError}
                  </div>
                )}

                {menuCategories.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                    <p className="text-sm font-semibold text-slate-900">
                      No custom or default categories initialized yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Seed the 18 separated Food &amp; Beverage categories or create custom ones.
                    </p>
                    <button
                      type="button"
                      disabled={seedingCategories}
                      onClick={() => void handleSeedCategoriesSafe()}
                      className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270]"
                    >
                      Seed 18 Food &amp; Beverage Categories
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                    {(['food', 'beverage'] as CategoryGroup[]).map((groupKey) => {
                      const groupCats = menuCategories.filter((c) => c.group === groupKey);
                      return (
                        <div
                          key={groupKey}
                          className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                        >
                          <div className="border-b border-slate-200 bg-[#F5F7FA] px-4 py-3 flex items-center justify-between">
                            <div>
                              <h2 className="font-display text-sm font-bold text-[#101B2D] uppercase tracking-wide">
                                {groupKey === 'food' ? 'Food Categories' : 'Beverages Categories'}
                              </h2>
                              <p className="text-[11px] text-[#738094]">
                                {groupKey === 'food'
                                  ? 'Kept strictly separate from Beverages (Pizza, Burgers, Pasta, Momos, etc.)'
                                  : 'Chilled & hot drinks strictly separate from Food (Cold Drinks, Juices, Mocktails, etc.)'}
                              </p>
                            </div>
                            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#101B2D] border border-[#E3E8F0]">
                              {groupCats.length}
                            </span>
                          </div>

                          <div className="divide-y divide-slate-100">
                            {groupCats.map((cat) => {
                              const assignedCount = menuItems.filter(
                                (m) =>
                                  m.categoryId === cat.id ||
                                  m.category.toLowerCase() === cat.name.toLowerCase()
                              ).length;

                              return (
                                <div
                                  key={cat.id}
                                  className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {cat.imageUrl ? (
                                      <img
                                        src={cat.imageUrl}
                                        alt={cat.name}
                                        className="h-11 w-11 rounded-lg border border-slate-200 object-cover shrink-0"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-[#F5F7FA] text-[#17263D] shrink-0">
                                        <CategoryIcon name={cat.iconName} className="h-5 w-5" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <CategoryIcon
                                          name={cat.iconName}
                                          className="h-3.5 w-3.5 text-[#0E9F8A] shrink-0"
                                        />
                                        <p className="truncate text-sm font-semibold text-[#182435]">
                                          {cat.name}
                                        </p>
                                        {!cat.isActive && (
                                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                            Hidden
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-[#738094] font-mono">
                                        Order #{cat.sortOrder} · {assignedCount} dish
                                        {assignedCount === 1 ? '' : 'es'}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      aria-label={`Move ${cat.name} up`}
                                      onClick={() => void reorderCategories(cat.id, 'up')}
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Move ${cat.name} down`}
                                      onClick={() => void reorderCategories(cat.id, 'down')}
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateCategory(cat.id, { isActive: !cat.isActive })
                                      }
                                      className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold ${
                                        cat.isActive
                                          ? 'border-[#0E9F8A]/35 bg-[#DDF5EF] text-[#0A6E5F]'
                                          : 'border-slate-200 bg-white text-slate-600'
                                      }`}
                                    >
                                      {cat.isActive ? 'Active' : 'Inactive'}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Edit ${cat.name}`}
                                      onClick={() => handleOpenEditCategory(cat)}
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Delete ${cat.name}`}
                                      onClick={() => void handleDeleteCategorySafe(cat)}
                                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {menuSubTab === 'stock_history' && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                {stockMovements.length === 0 ? (
                  <p className="p-10 text-center text-xs text-slate-500">
                    Stock deductions on order approval and manual stock edits are logged here automatically.
                  </p>
                ) : (
                  <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Dish</th>
                        <th className="px-4 py-3">Reason</th>
                        <th className="px-4 py-3">Updated By</th>
                        <th className="px-4 py-3 text-right">Prev</th>
                        <th className="px-4 py-3 text-right">Change</th>
                        <th className="px-4 py-3 text-right">New</th>
                        <th className="px-4 py-3">Note / Order</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stockMovements.map((mv) => (
                        <tr key={mv.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                            {formatClockTime(mv.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {mv.menuItemName}
                          </td>
                          <td className="px-4 py-3 capitalize text-slate-700">
                            {mv.reason.replace(/_/g, ' ')}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {mv.actorName}{' '}
                            <span className="text-[10px] uppercase text-slate-400">
                              ({mv.actorRole})
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                            {mv.previousQty}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono font-bold tabular-nums ${
                              mv.changeQty < 0 ? 'text-red-700' : 'text-[#0E9F8A]'
                            }`}
                          >
                            {mv.changeQty > 0 ? `+${mv.changeQty}` : mv.changeQty}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-slate-900">
                            {mv.newQty}
                          </td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={mv.note}>
                            {mv.orderNumber ? `${mv.orderNumber} · ` : ''}
                            {mv.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'catalogue' && (
          <ReadyMadeCataloguePanel
            onToast={(message, tone = 'success') => pushToast(tone, message)}
          />
        )}

        {activeTab === 'delivery' && (
          <DeliveryManagementPanel
            onToast={(message, tone = 'success') => pushToast(tone, message)}
          />
        )}

        {activeTab === 'platforms' && (
          <PlatformIntegrationsHub
            restaurantId={restaurant.id}
            actorUid={currentUser?.uid ?? null}
            actorName={currentUser?.displayName || currentUser?.email || 'Owner'}
            isOwner={isOwner}
            isKitchen={false}
            menuItems={menuItems}
            directOrders={orders}
            onToast={(message, tone = 'success') => pushToast(tone, message)}
          />
        )}

        {activeTab === 'integrations_settings' && (
          <IntegrationsSettingsPanel
            restaurantId={restaurant.id}
            actorUid={currentUser?.uid ?? null}
            actorName={currentUser?.displayName || currentUser?.email || 'Owner'}
            isOwner={isOwner}
            menuItems={menuItems}
            onOpenHub={() => setActiveTab('platforms')}
            onToast={(message, tone = 'success') => pushToast(tone, message)}
          />
        )}

        {activeTab === 'smart_drinks' && (
          <SmartDrinksCataloguePanel onToast={pushToast} />
        )}

        {activeTab === 'qr_brand' && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-medium text-teal-700">
                Persisted to Firestore · /restaurants/{restaurant.id}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
                Restaurant Profile & Merchant UPI QR
              </h1>
            </div>

            <div className="ve-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={VENDOREASE_APP_ICON_PATH}
                  alt="VendorEase square brand icon"
                  className="h-14 w-14 rounded-2xl border border-[#E3E8F0] object-cover shadow-xs"
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#0E9F8A]">
                    VendorEase Brand System
                  </p>
                  <p className="font-display text-sm font-bold text-[#182435]">
                    App Icon, Restaurant Storefront Logo &amp; Merchant QR Identity
                  </p>
                  <p className="text-xs text-[#738094]">
                    Midnight Navy #101B2D · Emerald Teal #0E9F8A · Warm Gold #D9AD63
                  </p>
                </div>
              </div>
              <VendorEaseLogo variant="light" />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <form
                onSubmit={handleSaveBrandProfile}
                className="ve-card space-y-4 rounded-2xl p-5 sm:p-6"
              >
                <h2 className="font-display text-lg font-bold text-[#182435]">
                  Restaurant Identity &amp; Tax
                </h2>

                <div className="flex flex-wrap items-center gap-4 border-b border-[#F0F3F7] pb-4">
                  <img
                    src={brandLogoUrl || DEFAULT_LOGO_PATH}
                    alt="Current restaurant logo"
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-xl border border-[#E3E8F0] object-cover"
                  />
                  <div className="flex-1 min-w-[200px] space-y-2">
                    <label className="block text-xs font-semibold text-[#182435]">
                      Logo Image URL
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={brandLogoUrl}
                        onChange={(e) => setBrandLogoUrl(e.target.value)}
                        placeholder="/src/assets/images/... or https://..."
                        className="ve-focus-ring h-9 flex-1 rounded-lg border border-[#E3E8F0] px-3 text-xs text-[#182435]"
                      />
                      {brandLogoUrl !== DEFAULT_LOGO_PATH && (
                        <button
                          type="button"
                          onClick={() => setBrandLogoUrl(DEFAULT_LOGO_PATH)}
                          className="h-9 rounded-lg border border-[#E3E8F0] px-2.5 text-xs font-medium text-[#738094] hover:bg-[#F5F7FA]"
                        >
                          Default
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#738094]">
                      Local file upload is pending Firebase Storage integration (Blaze plan not enabled).
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#182435]">
                    Restaurant / Cafe Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#182435]">Tagline</label>
                  <input
                    type="text"
                    maxLength={180}
                    value={brandTagline}
                    onChange={(e) => setBrandTagline(e.target.value)}
                    className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#182435]">Address</label>
                    <input
                      type="text"
                      maxLength={200}
                      value={brandAddress}
                      onChange={(e) => setBrandAddress(e.target.value)}
                      className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#182435]">Phone</label>
                    <input
                      type="text"
                      maxLength={30}
                      value={brandPhone}
                      onChange={(e) => setBrandPhone(e.target.value)}
                      className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                    />
                  </div>
                </div>

                <div className="w-40">
                  <label className="block text-xs font-semibold text-[#182435]">
                    GST / Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    step="0.5"
                    value={brandGst}
                    onChange={(e) => setBrandGst(e.target.value)}
                    className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 font-mono text-sm text-[#182435] tabular-nums"
                  />
                </div>

                {brandSavedMsg && (
                  <p className="text-xs font-semibold text-[#0E9F8A]">{brandSavedMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={savingBrand}
                  className="ve-focus-ring inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#101B2D] px-5 py-2 text-sm font-semibold text-white hover:bg-[#17263D] disabled:opacity-50 transition-colors"
                >
                  {savingBrand ? 'Saving to Firestore...' : 'Save Restaurant Profile'}
                </button>
              </form>

              <div className="ve-card space-y-4 rounded-2xl p-5 sm:p-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#182435]">
                    Bank Merchant UPI QR Configuration
                  </h2>
                  <p className="mt-0.5 text-xs text-[#738094]">
                    Last updated {formatTimeAgo(restaurant.qrUpdatedAt)}. Customer checkout generates a scannable UPI QR directly from these Firestore fields.
                  </p>
                </div>

                <div className="flex flex-col items-center gap-5 rounded-xl bg-[#F5F7FA] p-5 sm:flex-row sm:items-start">
                  <MerchantQrDisplay
                    merchantAccountName={upiAccountName || restaurant.merchantAccountName}
                    merchantUpiId={upiId || restaurant.merchantUpiId}
                    size="md"
                  />

                  <div className="flex-1 space-y-2.5 text-xs text-[#738094]">
                    <p className="font-semibold text-[#182435]">
                      UPI ID-Based Dynamic QR Generation
                    </p>
                    <p className="leading-relaxed">
                      Every customer checkout encodes your active Merchant UPI ID, payee name, and exact bill total into a standard <code className="font-mono text-[#182435]">upi://pay</code> QR code.
                    </p>
                    <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-amber-950">
                      <p className="font-semibold">
                        Uploaded QR Image Storage: Pending Integration
                      </p>
                      <p className="mt-0.5 leading-relaxed text-amber-900">
                        Static bank QR image file uploads require Firebase Storage (Blaze plan) and are intentionally deferred. Active checkouts use UPI ID-based QR generation without paid billing.
                      </p>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveUpiDetails} className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-[#182435]">
                      Merchant UPI ID (VPA) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="merchant@hdfcbank"
                      className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 font-mono text-sm text-[#182435]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#182435]">
                      Registered Bank Payee Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={upiAccountName}
                      onChange={(e) => setUpiAccountName(e.target.value)}
                      className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] px-3 text-sm text-[#182435]"
                    />
                  </div>

                  {qrErrorMsg && (
                    <p className="text-xs font-medium text-red-700">{qrErrorMsg}</p>
                  )}
                  {qrSavedMsg && (
                    <p className="text-xs font-semibold text-[#0E9F8A]">{qrSavedMsg}</p>
                  )}

                  <button
                    type="submit"
                    disabled={savingQr}
                    className="ve-focus-ring inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#0E9F8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50 transition-colors"
                  >
                    {savingQr ? 'Saving UPI Config...' : 'Save Merchant UPI Settings'}
                  </button>
                </form>
              </div>
            </div>

            {/* Restaurant Wi-Fi QR Settings (Private Firestore Subcollection) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Wifi className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      Restaurant Guest Wi-Fi QR (Private)
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Stored in private Firestore <code className="font-mono">privateSettings/wifi</code>. Credentials and QR are shown exclusively to customers after manual payment verification.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form onSubmit={handleSaveWifi} className="space-y-4 lg:col-span-7">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Wi-Fi Network Name (SSID) *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={64}
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="e.g. CopperKettle_Guest"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Security / Encryption
                      </label>
                      <select
                        value={wifiEncryption}
                        onChange={(e) => setWifiEncryption(e.target.value as WifiEncryption)}
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                      >
                        <option value="WPA">WPA / WPA2 / WPA3</option>
                        <option value="WEP">WEP</option>
                        <option value="nopass">Open (No Password)</option>
                      </select>
                    </div>
                  </div>

                  {wifiEncryption !== 'nopass' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Wi-Fi Password *
                      </label>
                      <div className="relative mt-1">
                        <input
                          type={showWifiPassword ? 'text' : 'password'}
                          maxLength={100}
                          value={wifiPassword}
                          onChange={(e) => setWifiPassword(e.target.value)}
                          placeholder="Enter guest Wi-Fi password"
                          className="h-10 w-full rounded-lg border border-slate-200 pl-3 pr-10 font-mono text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={showWifiPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowWifiPassword((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                        >
                          {showWifiPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={wifiHidden}
                      onChange={(e) => setWifiHidden(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                    Hidden SSID network
                  </label>

                  {wifiErrorMsg && (
                    <p className="text-xs font-medium text-red-700">{wifiErrorMsg}</p>
                  )}
                  {wifiSavedMsg && (
                    <p className="text-xs font-medium text-emerald-700">{wifiSavedMsg}</p>
                  )}

                  <div>
                    <button
                      type="submit"
                      disabled={savingWifi}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {savingWifi ? 'Saving Wi-Fi QR...' : 'Save Private Wi-Fi Settings'}
                    </button>
                  </div>
                </form>

                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center lg:col-span-5">
                  {wifiSsid.trim() ? (
                    <>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <QRCodeSVG
                          value={buildWifiQrValue(
                            wifiSsid.trim(),
                            wifiPassword,
                            wifiEncryption,
                            wifiHidden
                          )}
                          size={140}
                          level="M"
                        />
                      </div>
                      <p className="mt-3 text-xs font-semibold text-slate-900">
                        Scan to Connect to Restaurant Wi-Fi
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-600">
                        SSID: {wifiSsid}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Enter an SSID to preview the auto-generated Wi-Fi connection QR.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Hindi Bill Punchline Engine (Zero-Repeat Registry) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      Hindi Bill Punchline Engine (Zero-Repeat)
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Every new bill atomically claims one unique Hindi line from the 550+ built-in bank and never repeats it across reloads or devices. Footer remains permanently{' '}
                    <span className="font-semibold text-slate-700">“खुश रहिए, खाते रहिए।”</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={punchlineBusy}
                    onClick={async () => {
                      setPunchlineBusy(true);
                      try {
                        const res = await replenishPunchlines(false);
                        pushToast(
                          'success',
                          res.added > 0
                            ? `Added ${res.added} fresh unused Hindi punchlines (${res.source}).`
                            : 'Punchline pool is already stocked with unused Hindi lines.'
                        );
                      } catch (err) {
                        pushToast(
                          'error',
                          err instanceof Error ? err.message : 'Unable to replenish punchlines.'
                        );
                      } finally {
                        setPunchlineBusy(false);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${punchlineBusy ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Replenish Bank
                  </button>
                  <button
                    type="button"
                    disabled={punchlineBusy}
                    onClick={async () => {
                      setPunchlineBusy(true);
                      try {
                        const res = await replenishPunchlines(true);
                        pushToast(
                          'success',
                          `Added ${res.added} new Hindi punchlines (${res.source}).`
                        );
                      } catch (err) {
                        pushToast(
                          'error',
                          err instanceof Error ? err.message : 'Unable to generate AI punchlines.'
                        );
                      } finally {
                        setPunchlineBusy(false);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B8573] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Generate Fresh AI Lines
                  </button>
                </div>
              </div>

              {(() => {
                const unusedCount = punchlines.filter((p) => p.status === 'unused').length;
                const usedCount = punchlines.filter((p) => p.status === 'used').length;
                const filteredLines = punchlines
                  .filter((p) => (punchlineFilter === 'all' ? true : p.status === punchlineFilter))
                  .slice(0, 60);

                return (
                  <div className="mt-5 space-y-5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                          Ready Unused Lines
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                          {unusedCount}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Auto-replenishes from 550+ bank + AI when below 15
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Used on Bills (Locked)
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                          {usedCount}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Permanently marked used so no customer ever sees a repeat
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Synced Registry Total
                        </p>
                        <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                          {punchlines.length}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Deduplicated across Firestore & claim hashes
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const trimmed = customPunchlineText.trim();
                        if (!trimmed) return;
                        setPunchlineBusy(true);
                        try {
                          await addCustomPunchline(trimmed, customPunchlineCat);
                          setCustomPunchlineText('');
                          pushToast('success', 'Added custom Hindi punchline to unused pool.');
                        } catch (err) {
                          pushToast(
                            'error',
                            err instanceof Error ? err.message : 'Could not add custom punchline.'
                          );
                        } finally {
                          setPunchlineBusy(false);
                        }
                      }}
                      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 lg:grid-cols-12"
                    >
                      <div className="lg:col-span-6">
                        <label className="block text-xs font-medium text-slate-700">
                          Add Custom Hindi Punchline
                        </label>
                        <input
                          type="text"
                          required
                          minLength={5}
                          maxLength={180}
                          value={customPunchlineText}
                          onChange={(e) => setCustomPunchlineText(e.target.value)}
                          placeholder="e.g. पेट की ख़ुशी के सामने आज कोई बहस नहीं चलेगी।"
                          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                        />
                      </div>
                      <div className="lg:col-span-3">
                        <label className="block text-xs font-medium text-slate-700">
                          Category
                        </label>
                        <select
                          value={customPunchlineCat}
                          onChange={(e) =>
                            setCustomPunchlineCat(e.target.value as PunchlineCategory)
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                        >
                          {(
                            Object.entries(PUNCHLINE_CATEGORY_LABELS) as Array<
                              [PunchlineCategory, string]
                            >
                          ).map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end lg:col-span-3">
                        <button
                          type="submit"
                          disabled={punchlineBusy || customPunchlineText.trim().length < 5}
                          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#101B2D] px-4 text-xs font-semibold text-white hover:bg-[#17263D] disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to Unused Pool
                        </button>
                      </div>
                    </form>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                        {(['unused', 'used', 'all'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setPunchlineFilter(tab)}
                            className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                              punchlineFilter === tab
                                ? 'bg-[#101B2D] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab === 'unused'
                              ? `Unused (${unusedCount})`
                              : tab === 'used'
                                ? `Used (${usedCount})`
                                : `All (${punchlines.length})`}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Showing up to 60 lines from active registry
                      </p>
                    </div>

                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {filteredLines.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                          No punchlines match this filter yet. Click “Replenish Bank” to stock unused Hindi lines.
                        </p>
                      ) : (
                        filteredLines.map((line) => (
                          <div
                            key={line.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-900">{line.text}</p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {PUNCHLINE_CATEGORY_LABELS[line.category]} · {line.source}
                                {line.assignedTargetId ? ` · Target: ${line.assignedTargetId}` : ''}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                line.status === 'unused'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {line.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
            <OwnerPrivateSettingsCard />
          </div>
        )}

        {activeTab === 'staff' && (
          <StaffAccessControlPanel mode={staffMode} />
        )}

        {activeTab === 'customers' && (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Owner-Only Customer Database · {restaurant.name}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
                  Customers &amp; Privacy Controls
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  Protected by Firestore rules: only the restaurant owner can view this list. Kitchen staff and other restaurants are blocked.
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search name, phone, email, ID..."
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Summary Metrics */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Registered Profiles</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {customerProfiles.length}
                </p>
              </div>
              <div
                className={`rounded-xl border p-4 ${
                  deletionRequestCount > 0
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <p className="text-xs font-medium text-slate-500">Deletion Requests</p>
                <p
                  className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                    deletionRequestCount > 0 ? 'text-amber-800' : 'text-slate-900'
                  }`}
                >
                  {deletionRequestCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Guests With Orders</p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {customers.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Verified Revenue</p>
                <p className="mt-1 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                  {formatINR(customers.reduce((sum, c) => sum + c.totalSpend, 0))}
                </p>
              </div>
            </div>

            {customerFeedback && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                  customerFeedback.tone === 'success'
                    ? 'border-teal-200 bg-teal-50 text-teal-900'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {customerFeedback.text}
              </div>
            )}

            {/* Persistent Registered Customer Profiles */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Registered Customer Profiles ({filteredCustomerProfiles.length})
                </h2>
              </div>

              {filteredCustomerProfiles.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-7 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No registered customer profiles yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Profiles appear here when customers register and accept privacy consent on the Customer Website.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[820px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="px-4 py-3">Customer / ID</th>
                        <th className="px-4 py-3">Contact &amp; Address</th>
                        <th className="px-4 py-3">Privacy Status</th>
                        <th className="px-4 py-3 text-right">Orders / Spend</th>
                        <th className="px-4 py-3">Owner Notes</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm align-top">
                      {filteredCustomerProfiles.map((profile) => {
                        const orderStats = customers.find(
                          (c) => c.key === profile.customerUid
                        );
                        const verifiedCount =
                          orderStats?.verifiedOrders ?? profile.verifiedOrders;
                        const totalCount =
                          orderStats?.totalOrders ?? profile.totalOrders;
                        const spend = orderStats?.totalSpend ?? profile.totalSpend;
                        const isEditing =
                          editingCustomerNotesUid === profile.customerUid;

                        return (
                          <tr
                            key={profile.customerUid}
                            className={`hover:bg-slate-50/70 ${
                              profile.privacyDeletionRequested ? 'bg-amber-50/40' : ''
                            }`}
                          >
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900">
                                {profile.displayName}
                              </p>
                              <p
                                className="mt-0.5 font-mono text-[11px] text-slate-500"
                                title={profile.customerUid}
                              >
                                ID: {profile.customerUid.slice(0, 10)}...
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700 space-y-0.5">
                              <p>{profile.email || '—'}</p>
                              <p className="font-mono text-slate-600">
                                {profile.phone || 'No phone'}
                              </p>
                              {profile.defaultAddress && (
                                <p className="max-w-[220px] truncate text-slate-500" title={profile.defaultAddress}>
                                  {profile.defaultAddress}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                    profile.consentAccepted
                                      ? 'border-teal-200 bg-teal-50 text-teal-800'
                                      : 'border-slate-200 bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {profile.consentAccepted ? 'Consent Accepted' : 'Consent Pending'}
                                </span>
                                {profile.privacyDeletionRequested && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                    Deletion Requested
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <p className="font-mono text-xs text-slate-700 tabular-nums">
                                {verifiedCount} / {totalCount}
                              </p>
                              <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                {formatINR(spend)}
                              </p>
                            </td>
                            <td className="px-4 py-3 min-w-[200px]">
                              {isEditing ? (
                                <div className="space-y-1.5">
                                  <textarea
                                    rows={2}
                                    maxLength={600}
                                    value={customerNotesDraft}
                                    onChange={(e) => setCustomerNotesDraft(e.target.value)}
                                    placeholder="Private owner notes..."
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={customerBusyUid === profile.customerUid}
                                      onClick={async () => {
                                        setCustomerBusyUid(profile.customerUid);
                                        setCustomerFeedback(null);
                                        try {
                                          await updateCustomerOwnerNotes(
                                            profile.customerUid,
                                            customerNotesDraft
                                          );
                                          setEditingCustomerNotesUid(null);
                                          setCustomerFeedback({
                                            tone: 'success',
                                            text: `Saved private notes for ${profile.displayName}.`,
                                          });
                                        } catch (err) {
                                          setCustomerFeedback({
                                            tone: 'error',
                                            text:
                                              err instanceof Error
                                                ? err.message
                                                : 'Unable to update customer notes.',
                                          });
                                        } finally {
                                          setCustomerBusyUid(null);
                                        }
                                      }}
                                      className="rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCustomerNotesUid(null)}
                                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs text-slate-600 whitespace-pre-wrap break-words max-w-[190px]">
                                    {profile.ownerNotes || '—'}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCustomerNotesUid(profile.customerUid);
                                      setCustomerNotesDraft(profile.ownerNotes ?? '');
                                    }}
                                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    aria-label={`Edit notes for ${profile.displayName}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspectedCustomer({
                                      key: profile.customerUid,
                                      name: profile.displayName,
                                      email: profile.email,
                                      phone: profile.phone,
                                      address: profile.defaultAddress,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                                  History
                                </button>
                                <button
                                  type="button"
                                  disabled={customerBusyUid === profile.customerUid}
                                  onClick={() =>
                                    setCustomerDeleteTarget({
                                      uid: profile.customerUid,
                                      name: profile.displayName,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Order History Guest Directory */}
            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Order History Directory ({filteredCustomers.length})
              </h2>

              {filteredCustomers.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-7 text-center">
                  <p className="text-sm font-medium text-slate-900">No customers yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Customers are listed automatically when orders are placed.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[640px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3 text-right">Orders</th>
                        <th className="px-4 py-3 text-right">Verified Spend</th>
                        <th className="px-4 py-3">Favorite Dish</th>
                        <th className="px-4 py-3 text-right">Last Visit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredCustomers.map((c) => (
                        <tr key={c.key} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.phone}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                            {c.verifiedOrders} / {c.totalOrders}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatINR(c.totalSpend)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{c.favoriteItem}</td>
                          <td className="px-4 py-3 text-right text-xs text-slate-500">
                            <div className="flex items-center justify-end gap-2">
                              <span>{formatTimeAgo(c.lastOrderAt)}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectedCustomer({
                                    key: c.key,
                                    name: c.name,
                                    phone: c.phone,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <History className="h-3 w-3" aria-hidden="true" />
                                Bills
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Customer Order & Bill History Modal */}
            {inspectedCustomer && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
                role="dialog"
                aria-modal="true"
                aria-label={`Order history for ${inspectedCustomer.name}`}
              >
                <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="text-xs font-medium text-teal-700">Customer Purchase History</p>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        {inspectedCustomer.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {[inspectedCustomer.phone, inspectedCustomer.email].filter(Boolean).join(' · ') || 'No contact details provided'}
                      </p>
                      {inspectedCustomer.address && (
                        <p className="mt-0.5 text-xs text-slate-500">{inspectedCustomer.address}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedCustomer(null)}
                      aria-label="Close history modal"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>

                  {(() => {
                    const matchedOrders = orders
                      .filter((o) => {
                        const orderKey =
                          o.customerUid ||
                          `${o.customerName.toLowerCase()}|${o.customerPhone}`;
                        return orderKey === inspectedCustomer.key;
                      })
                      .sort((a, b) => b.createdAt - a.createdAt);

                    if (matchedOrders.length === 0) {
                      return (
                        <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                          No orders placed by this customer yet.
                        </p>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        {matchedOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-slate-900">
                                  {ord.orderNumber}
                                </span>
                                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                                  {resolveOrderBillNumber(ord)}
                                </span>
                                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                                  {ord.orderType.replace('_', ' ')}
                                  {ord.tableNumber ? ` · T${ord.tableNumber}` : ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {formatINR(ord.totalAmount)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInspectedBillOrder(ord);
                                    setInspectedCustomer(null);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800"
                                >
                                  <Receipt className="h-3 w-3" aria-hidden="true" />
                                  Receipt
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600">
                              {ord.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span>
                                Payment: <strong className="text-slate-800">{PAYMENT_STATUS_META[ord.paymentStatus].label}</strong>
                                {' · '}Kitchen: <strong className="text-slate-800">{KITCHEN_STATUS_META[ord.kitchenStatus].label}</strong>
                              </span>
                              <span>{new Date(ord.createdAt).toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            <ConfirmDialog
              open={customerDeleteTarget !== null}
              title="Delete customer profile record?"
              description={`This permanently removes ${customerDeleteTarget?.name ?? 'this customer'}'s profile document from Firestore. Historical order receipts remain preserved for accounting.`}
              confirmLabel="Delete Profile"
              tone="danger"
              busy={
                customerDeleteTarget !== null &&
                customerBusyUid === customerDeleteTarget.uid
              }
              onCancel={() => setCustomerDeleteTarget(null)}
              onConfirm={async () => {
                if (!customerDeleteTarget) return;
                setCustomerBusyUid(customerDeleteTarget.uid);
                setCustomerFeedback(null);
                try {
                  await deleteCustomerRecordAsOwner(customerDeleteTarget.uid);
                  setCustomerFeedback({
                    tone: 'success',
                    text: `Deleted profile record for ${customerDeleteTarget.name}.`,
                  });
                } catch (err) {
                  setCustomerFeedback({
                    tone: 'error',
                    text:
                      err instanceof Error
                        ? err.message
                        : 'Unable to delete customer profile.',
                  });
                } finally {
                  setCustomerBusyUid(null);
                  setCustomerDeleteTarget(null);
                }
              }}
            />
          </div>
        )}
      </main>

      {/* Advanced Add / Edit Menu Item Modal */}
      {isMenuModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="menu-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2
                id="menu-modal-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                {menuForm.id ? 'Edit Dish / Beverage' : 'Add New Dish / Beverage'}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsMenuModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveMenuForm} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Dish / Drink Name *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={menuForm.name}
                  onChange={(e) => setMenuForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Neapolitan Margherita Pizza or Classic Cold Cola"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Food / Beverage Category *
                  </label>
                  {menuCategories.length > 0 ? (
                    <select
                      value={menuForm.categoryId || menuForm.category}
                      onChange={(e) => {
                        const picked = menuCategories.find(
                          (c) => c.id === e.target.value || c.name === e.target.value
                        );
                        if (picked) {
                          setMenuForm((f) => ({
                            ...f,
                            categoryId: picked.id,
                            category: picked.name,
                          }));
                        } else {
                          setMenuForm((f) => ({
                            ...f,
                            categoryId: '',
                            category: e.target.value,
                          }));
                        }
                      }}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                    >
                      <optgroup label="FOOD CATEGORIES">
                        {menuCategories
                          .filter((c) => c.group === 'food')
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </optgroup>
                      <optgroup label="BEVERAGES CATEGORIES">
                        {menuCategories
                          .filter((c) => c.group === 'beverage')
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={menuForm.category}
                      onChange={(e) => setMenuForm((f) => ({ ...f, category: e.target.value }))}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Dietary *</label>
                  <select
                    value={menuForm.dietary}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, dietary: e.target.value as DietaryType }))
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                  >
                    <option value="veg">Vegetarian</option>
                    <option value="non_veg">Non-Vegetarian</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Regular Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={menuForm.regularPrice}
                    onChange={(e) => setMenuForm((f) => ({ ...f, regularPrice: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Discount Price</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Optional"
                    value={menuForm.discountPrice}
                    onChange={(e) => setMenuForm((f) => ({ ...f, discountPrice: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Prep (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    required
                    value={menuForm.prepTimeMinutes}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, prepTimeMinutes: e.target.value }))
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Stock Qty</label>
                  <input
                    type="number"
                    min={0}
                    required
                    disabled={menuForm.hasVariants && menuForm.variants.length > 0}
                    value={
                      menuForm.hasVariants && menuForm.variants.length > 0
                        ? String(
                            menuForm.variants.reduce(
                              (sum, v) => sum + (Number(v.stockQty) || 0),
                              0
                            )
                          )
                        : menuForm.stockQty
                    }
                    onChange={(e) => setMenuForm((f) => ({ ...f, stockQty: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm tabular-nums disabled:bg-slate-100 focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Low Alert</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={menuForm.lowStockThreshold}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, lowStockThreshold: e.target.value }))
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] px-4 py-2.5 text-xs font-medium text-[#182435]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={menuForm.isAvailable}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, isAvailable: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#0E9F8A]"
                  />
                  Available on Customer Menu
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={menuForm.isPopular}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, isPopular: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#0E9F8A]"
                  />
                  Mark Popular
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={menuForm.isBestseller}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, isBestseller: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#0E9F8A]"
                  />
                  Mark Bestseller
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Description</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={menuForm.description}
                  onChange={(e) => setMenuForm((f) => ({ ...f, description: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              {/* Variants Section (e.g. Small / Medium / Large) */}
              <div className="rounded-xl border border-[#E3E8F0] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#182435]">
                    <input
                      type="checkbox"
                      checked={menuForm.hasVariants}
                      onChange={(e) =>
                        setMenuForm((f) => ({
                          ...f,
                          hasVariants: e.target.checked,
                          variants:
                            e.target.checked && f.variants.length === 0
                              ? [
                                  {
                                    id: 'small',
                                    label: 'Small',
                                    price: Number.parseInt(f.regularPrice, 10) || 249,
                                    stockQty: 10,
                                  },
                                  {
                                    id: 'medium',
                                    label: 'Medium',
                                    price: (Number.parseInt(f.regularPrice, 10) || 249) + 120,
                                    stockQty: 10,
                                  },
                                  {
                                    id: 'large',
                                    label: 'Large',
                                    price: (Number.parseInt(f.regularPrice, 10) || 249) + 240,
                                    stockQty: 6,
                                  },
                                ]
                              : f.variants,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#0E9F8A]"
                    />
                    Enable Size Variants (Small / Medium / Large)
                  </label>
                  {menuForm.hasVariants && (
                    <button
                      type="button"
                      onClick={() =>
                        setMenuForm((f) => ({
                          ...f,
                          variants: [
                            ...f.variants,
                            {
                              id: `var-${Date.now()}`,
                              label: 'Regular',
                              price: Number.parseInt(f.regularPrice, 10) || 250,
                              stockQty: 8,
                            },
                          ],
                        }))
                      }
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#0E9F8A] hover:bg-[#F5F7FA]"
                    >
                      + Add Size
                    </button>
                  )}
                </div>

                {menuForm.hasVariants &&
                  menuForm.variants.map((v, idx) => (
                    <div key={`${v.id}-${idx}`} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Size Label"
                        value={v.label}
                        onChange={(e) =>
                          setMenuForm((f) => ({
                            ...f,
                            variants: f.variants.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            ),
                          }))
                        }
                        className="col-span-5 h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Price ₹"
                        value={v.price}
                        onChange={(e) =>
                          setMenuForm((f) => ({
                            ...f,
                            variants: f.variants.map((item, i) =>
                              i === idx
                                ? { ...item, price: Number.parseInt(e.target.value, 10) || 0 }
                                : item
                            ),
                          }))
                        }
                        className="col-span-3 h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Stock"
                        value={v.stockQty}
                        onChange={(e) =>
                          setMenuForm((f) => ({
                            ...f,
                            variants: f.variants.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    stockQty: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                                  }
                                : item
                            ),
                          }))
                        }
                        className="col-span-3 h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        aria-label="Remove variant"
                        onClick={() =>
                          setMenuForm((f) => ({
                            ...f,
                            variants: f.variants.filter((_, i) => i !== idx),
                          }))
                        }
                        className="col-span-1 flex h-9 items-center justify-center rounded-md text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
              </div>

              {/* Extra Toppings / Customizations */}
              <div className="rounded-xl border border-[#E3E8F0] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#182435]">
                    Extra Toppings / Customizations ({menuForm.toppings.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMenuForm((f) => ({
                        ...f,
                        toppings: [
                          ...f.toppings,
                          {
                            id: `top-${Date.now()}`,
                            name: 'Extra Cheese',
                            price: 55,
                            isVeg: true,
                          },
                        ],
                      }))
                    }
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#0E9F8A] hover:bg-[#F5F7FA]"
                  >
                    + Add Topping
                  </button>
                </div>

                {menuForm.toppings.map((tp, idx) => (
                  <div key={`${tp.id}-${idx}`} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Topping name"
                      value={tp.name}
                      onChange={(e) =>
                        setMenuForm((f) => ({
                          ...f,
                          toppings: f.toppings.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          ),
                        }))
                      }
                      className="col-span-6 h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="+₹"
                      value={tp.price}
                      onChange={(e) =>
                        setMenuForm((f) => ({
                          ...f,
                          toppings: f.toppings.map((item, i) =>
                            i === idx
                              ? { ...item, price: Math.max(0, Number.parseInt(e.target.value, 10) || 0) }
                              : item
                          ),
                        }))
                      }
                      className="col-span-3 h-9 rounded-md border border-slate-200 px-2.5 font-mono text-xs"
                    />
                    <label className="col-span-2 flex items-center gap-1 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={tp.isVeg}
                        onChange={(e) =>
                          setMenuForm((f) => ({
                            ...f,
                            toppings: f.toppings.map((item, i) =>
                              i === idx ? { ...item, isVeg: e.target.checked } : item
                            ),
                          }))
                        }
                      />
                      Veg
                    </label>
                    <button
                      type="button"
                      aria-label="Remove topping"
                      onClick={() =>
                        setMenuForm((f) => ({
                          ...f,
                          toppings: f.toppings.filter((_, i) => i !== idx),
                        }))
                      }
                      className="col-span-1 flex h-9 items-center justify-center rounded-md text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Dish Image URL or Gallery Preset (local binary upload pending Firebase Storage)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={menuForm.imageUrl}
                  onChange={(e) => setMenuForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="https://... or select preset below"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CATALOG_IMAGE_GALLERY.map((preset) => (
                    <button
                      key={`${preset.label}-${preset.url}`}
                      type="button"
                      onClick={() => setMenuForm((f) => ({ ...f, imageUrl: preset.url }))}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                        menuForm.imageUrl === preset.url
                          ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#0A6E5F]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsMenuModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  {menuForm.id ? 'Save Changes' : 'Add to Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {categoryForm.id ? 'Edit Category' : 'Create Custom Category'}
              </h2>
              <button
                type="button"
                aria-label="Close category modal"
                onClick={() => setIsCategoryModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveCategoryForm} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Category Name *</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Wood-Fired Pizza, Tandoori Specials, Craft Sodas"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Section Group *</label>
                  <select
                    value={categoryForm.group}
                    onChange={(e) =>
                      setCategoryForm((f) => ({ ...f, group: e.target.value as CategoryGroup }))
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="food">Food</option>
                    <option value="beverage">Beverages</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Category Icon</label>
                  <select
                    value={categoryForm.iconName}
                    onChange={(e) =>
                      setCategoryForm((f) => ({
                        ...f,
                        iconName: e.target.value as CategoryIconName,
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {CATEGORY_ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Category Photo URL or Preset
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={categoryForm.imageUrl}
                  onChange={(e) => setCategoryForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CATALOG_IMAGE_GALLERY.slice(0, 8).map((preset) => (
                    <button
                      key={`cat-${preset.url}`}
                      type="button"
                      onClick={() => setCategoryForm((f) => ({ ...f, imageUrl: preset.url }))}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] hover:bg-slate-100"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={categoryForm.isActive}
                  onChange={(e) =>
                    setCategoryForm((f) => ({ ...f, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#0E9F8A]"
                />
                Active (visible to customers)
              </label>

              {categoryError && (
                <p className="text-xs font-medium text-red-700">{categoryError}</p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-[#101B2D] px-5 py-2 text-sm font-semibold text-white hover:bg-[#17263D]"
                >
                  {categoryForm.id ? 'Save Category' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bill / Receipt Modal */}
      {inspectedBillOrder && (
        <OrderBillReceiptCard
          order={inspectedBillOrder}
          restaurant={restaurant}
          isModal
          onClose={() => setInspectedBillOrder(null)}
        />
      )}

      {/* Unified Consolidated Table Session Bill Modal */}
      {inspectedBillSession && (
        <SessionBillReceiptModal
          session={inspectedBillSession}
          orders={orders}
          restaurant={restaurant}
          onClose={() => setInspectedBillSessionId(null)}
        />
      )}

      {/* New Restaurant Modal */}
      {isNewRestModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-rest-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2
                id="new-rest-modal-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Add New Restaurant Document
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsNewRestModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateNewRestaurant} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Restaurant Name *
                </label>
                <input
                  type="text"
                  required
                  value={newRestName}
                  onChange={(e) => setNewRestName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Tagline</label>
                <input
                  type="text"
                  value={newRestTagline}
                  onChange={(e) => setNewRestTagline(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Merchant UPI ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={newRestUpiId}
                    onChange={(e) => setNewRestUpiId(e.target.value)}
                    placeholder="outlet@bank"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Bank Payee Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newRestPayee}
                    onChange={(e) => setNewRestPayee(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Address</label>
                  <input
                    type="text"
                    value={newRestAddress}
                    onChange={(e) => setNewRestAddress(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={newRestPhone}
                    onChange={(e) => setNewRestPhone(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>
              {newRestError && (
                <p className="text-xs font-medium text-red-700">{newRestError}</p>
              )}
              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsNewRestModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Create Restaurant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Table Modal */}
      {isAddTableModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-table-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2
                id="add-table-modal-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Add Dining Table & Seats
              </h2>
              <button
                type="button"
                aria-label="Close add table modal"
                onClick={() => setIsAddTableModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateTableSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Table Number / Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={newTableNumber}
                  onChange={(e) => setNewTableNumber(e.target.value)}
                  placeholder="e.g. T-05"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Section / Area
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={newTableSection}
                    onChange={(e) => setNewTableSection(e.target.value)}
                    placeholder="Indoor, Outdoor, AC..."
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-teal-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Seat Capacity *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={newTableCapacity}
                    onChange={(e) => setNewTableCapacity(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddTableModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Create Table & Seats
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        tone={pendingConfirm?.tone}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={() => {
          if (!pendingConfirm) return;
          setConfirmBusy(true);
          void pendingConfirm
            .onConfirm()
            .finally(() => {
              setConfirmBusy(false);
              setPendingConfirm(null);
            });
        }}
      />
    </div>
  );
}
