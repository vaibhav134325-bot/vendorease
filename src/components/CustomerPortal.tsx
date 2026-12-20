import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CupSoda,
  Flame,
  LayoutGrid,
  Lock,
  LogIn,
  MapPin,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Split,
  Store,
  Trash2,
  Users,
  UtensilsCrossed,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  deriveTableStatus,
  formatINR,
  useVendorEase,
} from '../context/VendorEaseContext';
import {
  computeOrderTotalsWithDiscounts,
  KITCHEN_STATUS_META,
  PAYMENT_STATUS_META,
  SESSION_BILL_STATUS_META,
} from '../lib/orderPaymentEngine';
import { resolveOrderBillNumber } from '../lib/billEngine';
import { pickNonRepeatingHindiNotification } from '../data/hindiPunchlines';
import {
  CUSTOMER_HERO_PATH,
  DEFAULT_CATEGORIES_SEED,
  DEFAULT_LOGO_PATH,
} from '../data/demoData';
import {
  BeverageCategory,
  CategoryGroup,
  DietaryType,
  HindiNotificationEvent,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderType,
  RestaurantBeverageInventoryItem,
  WifiEncryption,
} from '../types/vendorease';
import { BeverageBrandLogo } from './BeverageBrandLogo';
import {
  OrderBillReceiptCard,
  SessionBillInvoiceCard,
  SessionBillReceiptModal,
} from './BillReceiptView';
import { CategoryIcon } from './CategoryIcon';
import { DishVisual } from './DishVisual';
import {
  ConfirmDialog,
  DashboardLoadingSkeleton,
  ToastBanner,
  ToastNotice,
} from './FeedbackPrimitives';
import { MerchantQrDisplay } from './MerchantQrDisplay';
import { SplitBillModal } from './SplitBillModal';
import { useSplitBill } from '../hooks/useSplitBill';

type CustomerView = 'menu' | 'checkout' | 'tracking';
type CheckoutPayOption = 'pay_full' | 'pay_partial' | 'pay_later';
type CategoryGroupFilter = 'all' | CategoryGroup;

function VegIndicator({ dietary }: { dietary: DietaryType }) {
  const isVeg = dietary === 'veg';
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border ${
        isVeg ? 'border-emerald-700' : 'border-red-700'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${isVeg ? 'bg-emerald-700' : 'bg-red-700'}`}
      />
    </span>
  );
}

function getOrderProgressStepIndex(order: Order): number {
  if (order.kitchenStatus === 'served') return 5;
  if (order.kitchenStatus === 'ready') return 3;
  if (order.kitchenStatus === 'preparing') return 2;
  if (order.kitchenStatus === 'approved_sent_to_kitchen') return 1;
  if (order.paymentStatus === 'paid_awaiting_approval') return 1;
  return 0;
}

function formatElapsedMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildWifiQrString(
  ssid: string,
  password: string,
  encryption: WifiEncryption,
  hidden: boolean
): string {
  const esc = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');
  const t = encryption === 'nopass' ? 'nopass' : encryption;
  const p = encryption === 'nopass' ? '' : esc(password);
  return `WIFI:T:${t};S:${esc(ssid)};P:${p};H:${hidden ? 'true' : 'false'};;`;
}

export function CustomerPortal({
  initialView = 'menu',
}: {
  initialView?: CustomerView;
} = {}) {
  const {
    authReady,
    currentUser,
    isOwner,
    signInWithGoogle,
    restaurants,
    restaurantsLoading,
    selectedRestaurantId,
    setSelectedRestaurantId,
    restaurant,
    categories: storeCategories,
    menuItems,
    menuLoading,
    beverageInventory,
    tables,
    seats,
    activeCustomerTableSession,
    setCustomerLookupTableId,
    wifiSettings,
    qrTableSession,
    isQrLockedTable,
    clearQrSimulation,
    cart,
    orders,
    addToCart,
    addBeverageToCart,
    updateCartQuantity,
    clearCart,
    placeCustomerOrder,
    submitCustomerPayment,
  } = useVendorEase();

  const [view, setView] = useState<CustomerView>(initialView);
  useEffect(() => {
    setView(initialView);
  }, [initialView]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryGroupFilter, setCategoryGroupFilter] = useState<CategoryGroupFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [coldDrinkCategory, setColdDrinkCategory] = useState<BeverageCategory | 'All'>('All');
  const [vegOnly, setVegOnly] = useState(false);

  // Dish customization modal (variants + extra toppings)
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedToppingIds, setSelectedToppingIds] = useState<string[]>([]);
  const [itemCustomNote, setItemCustomNote] = useState('');

  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [partySize, setPartySize] = useState<number>(2);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [isJointOrder, setIsJointOrder] = useState(false);
  const [jointParticipantsInput, setJointParticipantsInput] = useState('');
  const [payOption, setPayOption] = useState<CheckoutPayOption>('pay_full');
  const [partialAmountInput, setPartialAmountInput] = useState('');
  const [upiReferenceInput, setUpiReferenceInput] = useState('');
  const [kitchenNotes, setKitchenNotes] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Follow-up payment submission in tracking view
  const [followUpAmount, setFollowUpAmount] = useState('');
  const [followUpUtr, setFollowUpUtr] = useState('');
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpSuccess, setFollowUpSuccess] = useState<string | null>(null);
  const [submittingFollowUp, setSubmittingFollowUp] = useState(false);

  const [selectedTrackedOrderId, setSelectedTrackedOrderId] = useState<string | null>(null);
  const [justPlacedOrderId, setJustPlacedOrderId] = useState<string | null>(null);
  const [billModalOrderId, setBillModalOrderId] = useState<string | null>(null);
  const [showSessionBillModal, setShowSessionBillModal] = useState(false);
  const [showSplitBillModal, setShowSplitBillModal] = useState(false);
  const [splitCalcPeople, setSplitCalcPeople] = useState<number>(2);

  const {
    sessions: splitBillSessions,
    participants: splitBillParticipants,
    saveSplitAllocation,
    submitParticipantPaymentClaim,
    appendOrderToActiveSplitBill,
  } = useSplitBill({
    restaurantId: restaurant?.id ?? null,
    actorUid: currentUser?.uid ?? null,
    actorRole: 'customer',
    isOwner: Boolean(isOwner),
    isKitchen: false,
  });
  const [now, setNow] = useState(() => Date.now());
  const [confirmClearCart, setConfirmClearCart] = useState(false);
  const [toastNotice, setToastNotice] = useState<ToastNotice | null>(null);
  const [liveHindiBanner, setLiveHindiBanner] = useState<{
    event: HindiNotificationEvent;
    text: string;
    orderNumber?: string;
  } | null>(null);
  const usedHindiNotifIdsRef = useRef<Set<string>>(new Set());
  const prevOrderStatesRef = useRef<
    Map<
      string,
      { paymentStatus: Order['paymentStatus']; kitchenStatus: Order['kitchenStatus'] }
    > | null
  >(null);
  const prevSessionOrderCountRef = useRef<number | null>(null);

  const pushToast = (tone: ToastNotice['tone'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToastNotice({ id, tone, message });
    window.setTimeout(() => {
      setToastNotice((cur) => (cur?.id === id ? null : cur));
    }, 4500);
  };

  const triggerHindiNotification = (
    tone: ToastNotice['tone'],
    event: HindiNotificationEvent,
    orderNumber?: string
  ) => {
    const picked = pickNonRepeatingHindiNotification(event, usedHindiNotifIdsRef.current);
    setLiveHindiBanner({ event, text: picked.text, orderNumber });
    pushToast(tone, orderNumber ? `${orderNumber}: ${picked.text}` : picked.text);
  };

  useEffect(() => {
    if (view !== 'tracking') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [view]);

  useEffect(() => {
    if (currentUser?.displayName && !customerName) {
      setCustomerName(currentUser.displayName);
    }
  }, [currentUser, customerName]);

  const qrLockedTable = useMemo(() => {
    if (!isQrLockedTable || !qrTableSession) return null;
    return tables.find((t) => t.id === qrTableSession.tableId) ?? null;
  }, [isQrLockedTable, qrTableSession, tables]);

  const customerOrders = useMemo(() => {
    if (!currentUser) return [];
    return orders.filter((o) => o.customerUid === currentUser.uid);
  }, [orders, currentUser]);

  // Emit real, non-repeating Hindi status updates ONLY when verified Firestore order states actually transition
  useEffect(() => {
    if (!currentUser) {
      prevOrderStatesRef.current = null;
      return;
    }

    if (prevOrderStatesRef.current === null) {
      const initMap = new Map<
        string,
        { paymentStatus: Order['paymentStatus']; kitchenStatus: Order['kitchenStatus'] }
      >();
      for (const ord of customerOrders) {
        initMap.set(ord.id, {
          paymentStatus: ord.paymentStatus,
          kitchenStatus: ord.kitchenStatus,
        });
      }
      prevOrderStatesRef.current = initMap;
      return;
    }

    const prevMap = prevOrderStatesRef.current;
    const nextMap = new Map<
      string,
      { paymentStatus: Order['paymentStatus']; kitchenStatus: Order['kitchenStatus'] }
    >();

    for (const ord of customerOrders) {
      nextMap.set(ord.id, {
        paymentStatus: ord.paymentStatus,
        kitchenStatus: ord.kitchenStatus,
      });
      const prev = prevMap.get(ord.id);
      if (!prev) continue;

      if (prev.kitchenStatus !== ord.kitchenStatus) {
        if (ord.kitchenStatus === 'approved_sent_to_kitchen') {
          triggerHindiNotification('success', 'order_approved', ord.orderNumber);
        } else if (ord.kitchenStatus === 'preparing') {
          triggerHindiNotification('info', 'food_preparing', ord.orderNumber);
        } else if (ord.kitchenStatus === 'ready') {
          triggerHindiNotification('success', 'food_ready', ord.orderNumber);
        } else if (ord.kitchenStatus === 'served') {
          triggerHindiNotification('success', 'food_served', ord.orderNumber);
        }
      } else if (
        prev.paymentStatus !== ord.paymentStatus &&
        (ord.paymentStatus === 'paid_awaiting_approval' || ord.paymentStatus === 'verified')
      ) {
        triggerHindiNotification('success', 'payment_verified', ord.orderNumber);
      }
    }

    prevOrderStatesRef.current = nextMap;
  }, [customerOrders, currentUser]);

  // Emit final_bill_updated Hindi notice when an active table bill gains another order
  useEffect(() => {
    const count = activeCustomerTableSession?.orderCount ?? null;
    if (count === null) {
      prevSessionOrderCountRef.current = null;
      return;
    }
    if (prevSessionOrderCountRef.current === null) {
      prevSessionOrderCountRef.current = count;
      return;
    }
    if (count > prevSessionOrderCountRef.current) {
      prevSessionOrderCountRef.current = count;
      const picked = pickNonRepeatingHindiNotification(
        'final_bill_updated',
        usedHindiNotifIdsRef.current
      );
      setLiveHindiBanner({
        event: 'final_bill_updated',
        text: picked.text,
      });
    } else {
      prevSessionOrderCountRef.current = count;
    }
  }, [activeCustomerTableSession?.orderCount]);

  const customerOwnedOrderIds = useMemo(
    () =>
      new Set(
        customerOrders
          .filter((o) => o.paymentStatus !== 'rejected')
          .map((o) => o.id)
      ),
    [customerOrders]
  );

  const tableOptions = useMemo(() => {
    return tables.map((table) => {
      const tableSeats = seats
        .filter((s) => s.tableId === table.id)
        .sort((a, b) => a.seatNumber - b.seatNumber);
      const derivedStatus = deriveTableStatus(table, tableSeats);
      const freeSeats = tableSeats.filter((s) => s.status === 'free');
      const ownOccupiedSeats = tableSeats.filter(
        (s) =>
          s.status === 'occupied' &&
          Boolean(s.currentOrderId && customerOwnedOrderIds.has(s.currentOrderId))
      );
      const selectableSeats = [...freeSeats, ...ownOccupiedSeats].sort(
        (a, b) => a.seatNumber - b.seatNumber
      );
      return {
        table,
        tableSeats,
        derivedStatus,
        freeSeats,
        ownOccupiedSeats,
        selectableSeats,
      };
    });
  }, [tables, seats, customerOwnedOrderIds]);

  useEffect(() => {
    if (qrLockedTable) {
      setOrderType('dine_in');
      if (selectedTableId !== qrLockedTable.id) {
        setSelectedTableId(qrLockedTable.id);
      }
      return;
    }
    if (tables.length > 0) {
      const currentValid = tableOptions.some(
        (opt) =>
          opt.table.id === selectedTableId &&
          opt.derivedStatus !== 'cleaning' &&
          opt.derivedStatus !== 'reserved' &&
          opt.selectableSeats.length > 0
      );
      if (!currentValid) {
        const firstAvail = tableOptions.find(
          (opt) =>
            opt.derivedStatus !== 'cleaning' &&
            opt.derivedStatus !== 'reserved' &&
            opt.selectableSeats.length > 0
        );
        if (firstAvail) {
          setSelectedTableId(firstAvail.table.id);
        }
      }
    }
  }, [qrLockedTable, tables, tableOptions, selectedTableId]);

  useEffect(() => {
    if (orderType === 'dine_in' && selectedTableId) {
      setCustomerLookupTableId(selectedTableId);
    } else {
      setCustomerLookupTableId(null);
    }
  }, [orderType, selectedTableId, setCustomerLookupTableId]);

  const activeSelectedTableOpt = useMemo(
    () => tableOptions.find((opt) => opt.table.id === selectedTableId) ?? null,
    [tableOptions, selectedTableId]
  );

  useEffect(() => {
    if (!activeSelectedTableOpt) {
      setSelectedSeatIds([]);
      return;
    }
    const selectableIds = new Set(
      activeSelectedTableOpt.selectableSeats.map((s) => s.id)
    );
    setSelectedSeatIds((prev) => {
      const stillValid = prev.filter((id) => selectableIds.has(id));
      if (stillValid.length > 0) return stillValid;
      if (activeSelectedTableOpt.ownOccupiedSeats.length > 0) {
        return activeSelectedTableOpt.ownOccupiedSeats.map((s) => s.id);
      }
      const autoCount = Math.min(partySize, activeSelectedTableOpt.selectableSeats.length);
      return activeSelectedTableOpt.selectableSeats.slice(0, autoCount).map((s) => s.id);
    });
  }, [activeSelectedTableOpt, partySize]);

  const resolvedCategories = useMemo(() => {
    const activeFromStore = storeCategories.filter((c) => c.isActive);
    const seedByName = new Map(
      DEFAULT_CATEGORIES_SEED.map((c) => [c.name.toLowerCase(), c])
    );

    const mapByName = new Map<
      string,
      Pick<MenuCategory, 'id' | 'name' | 'group' | 'iconName' | 'imageUrl' | 'sortOrder'>
    >();

    for (const c of activeFromStore) {
      mapByName.set(c.name.toLowerCase(), c);
    }

    // Ensure every menuItem's category has a well-typed Food vs Beverage classification
    for (const item of menuItems) {
      const key = item.category.trim().toLowerCase();
      if (!key || mapByName.has(key)) continue;
      const seedMatch = seedByName.get(key);
      if (seedMatch) {
        mapByName.set(key, seedMatch);
      } else {
        const looksLikeBeverage =
          /drink|juice|mocktail|shake|tea|coffee|water|cola|soda|lassi|beverage/i.test(
            item.category
          );
        mapByName.set(key, {
          id: item.categoryId || `fallback-${key}`,
          name: item.category,
          group: looksLikeBeverage ? 'beverage' : 'food',
          iconName: looksLikeBeverage ? 'cold_drinks' : 'utensils',
          imageUrl: item.imageUrl || '',
          sortOrder: 99,
        });
      }
    }

    return Array.from(mapByName.values()).sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
  }, [storeCategories, menuItems]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of menuItems) {
      const key = item.category.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [menuItems]);

  const visibleCategoryCards = useMemo(() => {
    return resolvedCategories.filter((cat) => {
      if (categoryGroupFilter !== 'all' && cat.group !== categoryGroupFilter) {
        return false;
      }
      // Show categories that either have items OR were created by owner in Firestore
      const hasItems = (categoryCounts.get(cat.name.toLowerCase()) ?? 0) > 0;
      const isSavedCat = storeCategories.some(
        (sc) => sc.isActive && sc.name.toLowerCase() === cat.name.toLowerCase()
      );
      return hasItems || isSavedCat;
    });
  }, [resolvedCategories, categoryGroupFilter, categoryCounts, storeCategories]);

  const categoryGroupByName = useMemo(() => {
    const m = new Map<string, CategoryGroup>();
    for (const cat of resolvedCategories) {
      m.set(cat.name.toLowerCase(), cat.group);
    }
    return m;
  }, [resolvedCategories]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const itemGroup = categoryGroupByName.get(item.category.trim().toLowerCase()) ?? 'food';
      if (categoryGroupFilter !== 'all' && itemGroup !== categoryGroupFilter) {
        return false;
      }
      if (
        selectedCategory !== 'All' &&
        item.category.trim().toLowerCase() !== selectedCategory.trim().toLowerCase()
      ) {
        return false;
      }
      if (vegOnly && item.dietary !== 'veg') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, categoryGroupByName, categoryGroupFilter, selectedCategory, vegOnly, searchQuery]);

  const activeColdDrinks = useMemo(
    () => beverageInventory.filter((b) => b.isActive),
    [beverageInventory]
  );

  const availableColdDrinkCategories = useMemo(() => {
    const set = new Set<BeverageCategory>();
    for (const d of activeColdDrinks) set.add(d.category);
    return Array.from(set);
  }, [activeColdDrinks]);

  const filteredColdDrinks = useMemo(() => {
    if (categoryGroupFilter === 'food') return [];
    if (
      selectedCategory !== 'All' &&
      !selectedCategory.toLowerCase().includes('drink') &&
      !selectedCategory.toLowerCase().includes('beverage') &&
      !selectedCategory.toLowerCase().includes('soda') &&
      !selectedCategory.toLowerCase().includes('juice')
    ) {
      const catGroup = categoryGroupByName.get(selectedCategory.trim().toLowerCase());
      if (catGroup !== 'beverage') return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return activeColdDrinks.filter((drink) => {
      if (coldDrinkCategory !== 'All' && drink.category !== coldDrinkCategory) {
        return false;
      }
      if (!q) return true;
      return `${drink.brandName} ${drink.productName} ${drink.packSize} ${drink.category} ${drink.containerType} ${drink.description}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    activeColdDrinks,
    categoryGroupFilter,
    selectedCategory,
    categoryGroupByName,
    coldDrinkCategory,
    searchQuery,
  ]);

  const cartDetails = useMemo(() => {
    const gstRate = restaurant?.gstPercent ?? 5;
    const lines = cart
      .map((entry) => {
        if (entry.sourceType === 'beverage_inventory' || entry.beverageInventoryId) {
          const invId = entry.beverageInventoryId || entry.menuItemId;
          const bev = beverageInventory.find((b) => b.id === invId);
          if (!bev) return null;
          const availableQty = bev.isActive && bev.isAvailable ? bev.stockQty : 0;
          const available =
            bev.isActive &&
            bev.isAvailable &&
            bev.stockStatus !== 'out_of_stock' &&
            availableQty >= entry.quantity;
          return {
            ...entry,
            isBeverage: true,
            bev,
            item: {
              id: bev.id,
              name: `${bev.productName} (${bev.packSize})`,
              category: bev.category,
              description: bev.description,
              price: bev.sellingPrice,
              prepTimeMinutes: 1,
              dietary: 'veg' as DietaryType,
              isAvailable: bev.isAvailable,
              stockQty: bev.stockQty,
              lowStockThreshold: bev.lowStockThreshold,
              stockStatus: bev.stockStatus,
              createdAt: bev.createdAt,
              updatedAt: bev.updatedAt,
            },
            variant: undefined,
            unitPrice: bev.sellingPrice,
            regularUnitPrice: bev.sellingPrice,
            availableQty,
            available,
            lineTotal: bev.sellingPrice * entry.quantity,
            discountSavings: 0,
          };
        }

        const item = menuItems.find((m) => m.id === entry.menuItemId);
        if (!item) return null;
        const variant = entry.variantId
          ? item.variants?.find((v) => v.id === entry.variantId)
          : undefined;
        const toppingsExtra = (entry.toppingIds ?? []).reduce((sum, tId) => {
          const t = item.toppings?.find((tp) => tp.id === tId);
          return sum + (t ? t.price : 0);
        }, 0);
        const unitPrice = entry.unitPrice ?? (variant ? variant.price : item.price) + toppingsExtra;
        const regularUnitPrice =
          entry.regularUnitPrice ??
          (variant ? variant.price : item.regularPrice ?? item.price) + toppingsExtra;
        const availableQty = variant ? variant.stockQty : item.stockQty;
        const available =
          item.isAvailable !== false &&
          item.stockStatus !== 'out_of_stock' &&
          availableQty >= entry.quantity;
        const discountSavings = Math.max(0, (regularUnitPrice - unitPrice) * entry.quantity);

        return {
          ...entry,
          isBeverage: false,
          bev: undefined as RestaurantBeverageInventoryItem | undefined,
          item,
          variant,
          unitPrice,
          regularUnitPrice,
          availableQty,
          available,
          lineTotal: unitPrice * entry.quantity,
          discountSavings,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const syntheticItems: OrderItem[] = lines.map((l) => ({
      menuItemId: l.item.id,
      sourceType: l.isBeverage ? 'beverage_inventory' : 'menu_item',
      beverageInventoryId: l.bev?.id,
      brandName: l.bev?.brandName,
      packSize: l.bev?.packSize,
      logoUrl: l.bev?.logoUrl || undefined,
      name: l.item.name,
      price: l.unitPrice,
      regularPrice: l.regularUnitPrice > l.unitPrice ? l.regularUnitPrice : undefined,
      discountSavings: l.discountSavings > 0 ? l.discountSavings : undefined,
      quantity: l.quantity,
      prepTimeMinutes: l.item.prepTimeMinutes,
      variantId: l.variantId,
      variantLabel: l.variantLabel,
      toppingNames: l.toppingNames,
      notes: l.notes,
    }));

    const totals = computeOrderTotalsWithDiscounts(syntheticItems, gstRate);
    const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
    const hasUnavailable = lines.some((l) => !l.available);

    return {
      lines,
      itemCount,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      hasUnavailable,
    };
  }, [cart, menuItems, beverageInventory, restaurant?.gstPercent]);

  const activeOrderToShow: Order | undefined = useMemo(() => {
    if (selectedTrackedOrderId) {
      const found = customerOrders.find((o) => o.id === selectedTrackedOrderId);
      if (found) return found;
    }
    return customerOrders[0];
  }, [customerOrders, selectedTrackedOrderId]);

  useEffect(() => {
    if (!activeOrderToShow) return;
    setFollowUpAmount(String(activeOrderToShow.outstandingAmount));
    setFollowUpUtr('');
    setFollowUpError(null);
    setFollowUpSuccess(null);
  }, [activeOrderToShow?.id, activeOrderToShow?.outstandingAmount]);

  if (restaurantsLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!restaurant) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="ve-card rounded-2xl p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] text-[#101B2D]">
            <Store className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-[#182435]">
            Restaurant Menu Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#738094]">
            This restaurant storefront is not published yet. Please check back shortly.
          </p>
        </div>
      </div>
    );
  }

  const getCartQtyForMenuItem = (menuItemId: string) =>
    cart
      .filter((c) => c.menuItemId === menuItemId)
      .reduce((sum, c) => sum + c.quantity, 0);

  const openDishModalOrAdd = (item: MenuItem) => {
    const hasVariants = Boolean(item.hasVariants && item.variants && item.variants.length > 0);
    const hasToppings = Boolean(item.toppings && item.toppings.length > 0);
    if (!hasVariants && !hasToppings) {
      addToCart(item.id);
      pushToast('success', `${item.name} added to cart.`);
      return;
    }
    const firstInStockVariant =
      item.variants?.find((v) => v.stockQty > 0) ?? item.variants?.[0];
    setCustomizingItem(item);
    setSelectedVariantId(firstInStockVariant?.id ?? '');
    setSelectedToppingIds([]);
    setItemCustomNote('');
  };

  const handleConfirmDishCustomization = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customizingItem) return;

    const variant = customizingItem.hasVariants
      ? customizingItem.variants?.find((v) => v.id === selectedVariantId)
      : undefined;

    if (customizingItem.hasVariants && (!variant || variant.stockQty <= 0)) {
      pushToast('error', 'Please pick an in-stock size variant.');
      return;
    }

    const chosenToppings = (customizingItem.toppings ?? []).filter((t) =>
      selectedToppingIds.includes(t.id)
    );
    const toppingsExtra = chosenToppings.reduce((s, t) => s + t.price, 0);
    const baseSale = variant ? variant.price : customizingItem.price;
    const baseRegular = variant
      ? variant.price
      : customizingItem.regularPrice ?? customizingItem.price;

    addToCart(customizingItem.id, {
      variantId: variant?.id,
      variantLabel: variant?.label,
      toppingIds: chosenToppings.map((t) => t.id),
      toppingNames: chosenToppings.map((t) => t.name),
      unitPrice: baseSale + toppingsExtra,
      regularUnitPrice: baseRegular + toppingsExtra,
      notes: itemCustomNote.trim() || undefined,
    });

    pushToast(
      'success',
      `Added ${customizingItem.name}${variant ? ` (${variant.label})` : ''} to cart.`
    );
    setCustomizingItem(null);
  };

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(restaurant.merchantUpiId).catch(() => {});
    setCopiedUpi(true);
    pushToast('info', `Copied UPI ID: ${restaurant.merchantUpiId}`);
    window.setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleToggleSeat = (seatId: string) => {
    setSelectedSeatIds((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]
    );
  };

  const resolvedCheckoutPayAmount =
    payOption === 'pay_later'
      ? 0
      : payOption === 'pay_partial'
      ? Math.max(0, Number.parseFloat(partialAmountInput) || 0)
      : cartDetails.totalAmount;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!currentUser || !currentUser.emailVerified) {
      setCheckoutError('Please sign in with Google before placing an order.');
      return;
    }
    if (cartDetails.lines.length === 0) {
      setCheckoutError('Your cart is empty. Add items from the menu first.');
      return;
    }
    if (cartDetails.hasUnavailable) {
      setCheckoutError(
        'One or more items in your cart are out of stock or exceed available quantity.'
      );
      return;
    }
    if (!customerName.trim()) {
      setCheckoutError('Please enter your name so our staff can identify your order.');
      return;
    }

    if (payOption === 'pay_partial') {
      if (
        !Number.isFinite(resolvedCheckoutPayAmount) ||
        resolvedCheckoutPayAmount <= 0 ||
        resolvedCheckoutPayAmount >= cartDetails.totalAmount
      ) {
        setCheckoutError(
          `Enter a partial amount between ₹1 and ₹${cartDetails.totalAmount - 1}, or choose Pay Full 100%.`
        );
        return;
      }
    }

    if (orderType === 'dine_in' && tables.length > 0) {
      if (!activeSelectedTableOpt) {
        setCheckoutError('Please select an available table.');
        return;
      }
      if (
        activeSelectedTableOpt.derivedStatus === 'cleaning' ||
        activeSelectedTableOpt.derivedStatus === 'reserved'
      ) {
        setCheckoutError('Selected table is currently unavailable for dine-in.');
        return;
      }
      if (activeSelectedTableOpt.selectableSeats.length === 0) {
        setCheckoutError('This table has no free seats available for a new guest.');
        return;
      }
      if (selectedSeatIds.length === 0) {
        setCheckoutError('Select at least one available or already-seated seat at your table.');
        return;
      }
    }

    const chosenSeats = activeSelectedTableOpt
      ? activeSelectedTableOpt.tableSeats.filter((s) => selectedSeatIds.includes(s.id))
      : [];

    const participants = isJointOrder
      ? jointParticipantsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    setSubmittingOrder(true);
    const hadActiveSessionBeforeOrder = Boolean(
      orderType === 'dine_in' && activeCustomerTableSession
    );
    try {
      const order = await placeCustomerOrder({
        customerName,
        customerPhone,
        orderType,
        tableId: orderType === 'dine_in' ? activeSelectedTableOpt?.table.id : undefined,
        tableNumber:
          orderType === 'dine_in' ? activeSelectedTableOpt?.table.tableNumber : undefined,
        seatIds: orderType === 'dine_in' ? chosenSeats.map((s) => s.id) : undefined,
        seatLabels: orderType === 'dine_in' ? chosenSeats.map((s) => s.label) : undefined,
        partySize: orderType === 'dine_in' ? partySize : undefined,
        qrToken:
          orderType === 'dine_in' && isQrLockedTable ? qrTableSession?.qrToken : undefined,
        upiReferenceInput: payOption === 'pay_later' ? undefined : upiReferenceInput,
        kitchenNotes,
        isJointOrder,
        jointParticipants: participants,
        submittedAmount: resolvedCheckoutPayAmount,
        payLater: payOption === 'pay_later',
      });

      if (!order) {
        setCheckoutError('Unable to submit order. Please verify item availability.');
        return;
      }

      setUpiReferenceInput('');
      setKitchenNotes('');
      setPartialAmountInput('');
      setJointParticipantsInput('');
      setIsJointOrder(false);
      setPayOption('pay_full');
      setSelectedTrackedOrderId(order.id);
      setJustPlacedOrderId(order.id);
      setView('tracking');

      const billPrompt = pickNonRepeatingHindiNotification(
        hadActiveSessionBeforeOrder ? 'final_bill_updated' : 'bill_generated',
        usedHindiNotifIdsRef.current
      );
      const orderNotif = pickNonRepeatingHindiNotification(
        hadActiveSessionBeforeOrder ? 'additional_order_added' : 'order_placed',
        usedHindiNotifIdsRef.current
      );
      setLiveHindiBanner({
        event: hadActiveSessionBeforeOrder ? 'additional_order_added' : 'order_placed',
        text: `${orderNotif.text} ${billPrompt.text}`,
        orderNumber: order.orderNumber,
      });
      pushToast(
        'success',
        `${order.orderNumber} (${resolveOrderBillNumber(order)}): ${orderNotif.text}`
      );
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Order submission failed.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleFollowUpPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrderToShow) return;
    setFollowUpError(null);
    setFollowUpSuccess(null);

    const amt = Number.parseFloat(followUpAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFollowUpError('Enter a valid payment amount greater than ₹0.');
      return;
    }

    setSubmittingFollowUp(true);
    try {
      await submitCustomerPayment(activeOrderToShow.id, amt, followUpUtr);
      setFollowUpUtr('');
      const msg = 'Payment details submitted. Waiting for owner to confirm bank credit.';
      setFollowUpSuccess(msg);
      triggerHindiNotification('info', 'payment_submitted', activeOrderToShow.orderNumber);
    } catch (err) {
      setFollowUpError(
        err instanceof Error ? err.message : 'Unable to submit payment.'
      );
    } finally {
      setSubmittingFollowUp(false);
    }
  };

  const renderMenuCard = (item: MenuItem) => {
    const qtyInCart = getCartQtyForMenuItem(item.id);
    const hasCustomOptions = Boolean(
      (item.hasVariants && item.variants && item.variants.length > 0) ||
        (item.toppings && item.toppings.length > 0)
    );
    const isPaused = item.isAvailable === false;
    const isOut = isPaused || item.stockStatus === 'out_of_stock' || item.stockQty <= 0;
    const isLow = !isPaused && item.stockStatus === 'low_stock' && item.stockQty > 0;
    const atStockCap = qtyInCart >= item.stockQty;
    const baseCartKey = `${item.id}::base::`;
    const simpleEntry = cart.find((c) => c.cartKey === baseCartKey);

    const hasDiscount =
      !item.hasVariants &&
      typeof item.regularPrice === 'number' &&
      item.regularPrice > item.price;
    const discountPct = hasDiscount
      ? Math.round(((item.regularPrice! - item.price) / item.regularPrice!) * 100)
      : 0;
    const minVariantPrice =
      item.hasVariants && item.variants && item.variants.length > 0
        ? Math.min(...item.variants.map((v) => v.price))
        : item.price;

    return (
      <article
        key={item.id}
        className={`ve-card-interactive group flex flex-col overflow-hidden rounded-2xl ${
          isOut ? 'opacity-75' : ''
        }`}
      >
        <div className="relative overflow-hidden">
          <DishVisual
            item={item}
            className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.03]"
          />

          {/* Top Left Highlights */}
          <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
            {item.isBestseller && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#101B2D]/90 px-2 py-0.5 text-[10px] font-bold text-[#D9AD63] backdrop-blur-xs">
                <Award className="h-3 w-3" aria-hidden="true" />
                Bestseller
              </span>
            )}
            {item.isPopular && !item.isBestseller && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#0E9F8A]/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                <Flame className="h-3 w-3" aria-hidden="true" />
                Popular
              </span>
            )}
            {hasDiscount && discountPct > 0 && (
              <span className="rounded-md bg-emerald-700/95 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                {discountPct}% OFF
              </span>
            )}
          </div>

          {/* Top Right Stock State */}
          {isLow && (
            <span className="absolute right-2.5 top-2.5 rounded-md bg-amber-950/85 px-2 py-0.5 text-[11px] font-semibold text-amber-100 backdrop-blur-xs">
              Only {item.stockQty} left
            </span>
          )}
          {isOut && (
            <span className="absolute right-2.5 top-2.5 rounded-md bg-red-900/90 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
              {isPaused ? 'Unavailable' : 'Sold Out'}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <VegIndicator dietary={item.dietary} />
                <h3 className="truncate font-display text-base font-bold text-[#182435]">
                  {item.name}
                </h3>
              </div>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#738094]">
              <span className="font-medium text-[#17263D]">{item.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">~{item.prepTimeMinutes} min</span>
              {hasCustomOptions && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#0E9F8A]">
                    <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                    Customizable
                  </span>
                </>
              )}
            </div>

            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#738094]">
              {item.description}
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#F0F3F7] pt-3.5">
            <div>
              {item.hasVariants ? (
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#738094]">
                    From
                  </span>
                  <span className="font-mono text-base font-bold text-[#182435] tabular-nums">
                    {formatINR(minVariantPrice)}
                  </span>
                </div>
              ) : (
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-base font-bold text-[#182435] tabular-nums">
                    {formatINR(item.price)}
                  </span>
                  {hasDiscount && (
                    <span className="font-mono text-xs text-[#738094] line-through tabular-nums">
                      {formatINR(item.regularPrice!)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {isOut ? (
              <span className="inline-flex min-h-[40px] items-center rounded-lg border border-[#E3E8F0] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#738094]">
                Unavailable
              </span>
            ) : hasCustomOptions ? (
              <button
                type="button"
                disabled={atStockCap}
                onClick={() => openDishModalOrAdd(item)}
                className="ve-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0E9F8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] active:scale-[0.98] disabled:opacity-45 transition-all shadow-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {qtyInCart > 0 ? `Add (${qtyInCart} in cart)` : 'Choose'}
              </button>
            ) : !simpleEntry ? (
              <button
                type="button"
                onClick={() => openDishModalOrAdd(item)}
                className="ve-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] active:scale-[0.98] transition-all shadow-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            ) : (
              <div className="flex items-center rounded-xl border border-[#0E9F8A] bg-[#DDF5EF]">
                <button
                  type="button"
                  aria-label={`Remove one ${item.name}`}
                  onClick={() =>
                    updateCartQuantity(simpleEntry.cartKey, simpleEntry.quantity - 1)
                  }
                  className="flex min-h-[44px] min-w-[40px] items-center justify-center text-[#0A6E60] hover:bg-[#0E9F8A]/15 rounded-l-xl"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="w-7 text-center font-mono text-xs font-bold text-[#101B2D] tabular-nums">
                  {simpleEntry.quantity}
                </span>
                <button
                  type="button"
                  disabled={atStockCap}
                  aria-label={`Add one more ${item.name}`}
                  onClick={() => addToCart(item.id)}
                  className="flex min-h-[44px] min-w-[40px] items-center justify-center text-[#0A6E60] hover:bg-[#0E9F8A]/15 rounded-r-xl disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  const renderCartSummaryPanel = (compact = false) => (
    <div className="ve-card rounded-2xl p-5 sm:p-6">
      <div className="flex items-center justify-between border-b border-[#F0F3F7] pb-3.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#182435]">
            Your Order Bill ({cartDetails.itemCount})
          </h2>
        </div>
        {cartDetails.lines.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearCart(true)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#738094] hover:text-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      {cartDetails.lines.length === 0 ? (
        <div className="py-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#738094]">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#182435]">Your cart is empty</p>
          <p className="mt-1 text-xs text-[#738094]">
            Select dishes and beverages from the menu to build your dining bill.
          </p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-[#F0F3F7]">
            {cartDetails.lines.map((line) => (
              <li key={line.cartKey} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {line.isBeverage && line.bev ? (
                      <BeverageBrandLogo
                        brandName={line.bev.brandName}
                        logoUrl={line.bev.logoUrl}
                        logoStatus={line.bev.logoStatus}
                        size="xs"
                      />
                    ) : (
                      <VegIndicator dietary={line.item.dietary} />
                    )}
                    <p className="truncate text-sm font-semibold text-[#182435]">
                      {line.item.name}
                    </p>
                  </div>
                  {line.variantLabel && (
                    <span className="mt-1 inline-block rounded bg-[#EEF2F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#17263D]">
                      {line.variantLabel}
                    </span>
                  )}
                  {line.toppingNames && line.toppingNames.length > 0 && (
                    <p className="mt-0.5 text-[11px] text-[#0E9F8A]">
                      + {line.toppingNames.join(', ')}
                    </p>
                  )}
                  {line.notes && (
                    <p className="mt-0.5 text-[11px] italic text-[#738094]">
                      Note: {line.notes}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-xs text-[#738094] tabular-nums">
                    {formatINR(line.unitPrice)} x {line.quantity}
                    {line.regularUnitPrice > line.unitPrice && (
                      <span className="ml-1.5 line-through text-slate-400">
                        {formatINR(line.regularUnitPrice)}
                      </span>
                    )}
                  </p>
                  {!line.available && (
                    <p className="mt-0.5 text-xs font-medium text-red-700">
                      {line.item.isAvailable === false
                        ? 'Currently paused'
                        : line.item.stockStatus === 'out_of_stock'
                        ? 'Currently out of stock'
                        : `Only ${line.availableQty} left`}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center rounded-lg border border-[#E3E8F0] bg-[#F5F7FA]">
                    <button
                      type="button"
                      aria-label={`Decrease ${line.item.name}`}
                      onClick={() => updateCartQuantity(line.cartKey, line.quantity - 1)}
                      className="flex h-8 w-8 items-center justify-center text-[#182435] hover:bg-slate-200/70"
                    >
                      -
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={line.quantity >= line.availableQty}
                      aria-label={`Increase ${line.item.name}`}
                      onClick={() => updateCartQuantity(line.cartKey, line.quantity + 1)}
                      className="flex h-8 w-8 items-center justify-center text-[#182435] hover:bg-slate-200/70 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <span className="w-16 text-right font-mono text-sm font-bold text-[#182435] tabular-nums">
                    {formatINR(line.lineTotal)}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-1.5 border-t border-[#F0F3F7] pt-3 text-sm">
            {cartDetails.discountAmount > 0 && (
              <div className="flex items-center justify-between text-xs font-semibold text-[#0E9F8A]">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Menu Offer Savings
                </span>
                <span className="font-mono tabular-nums">
                  -{formatINR(cartDetails.discountAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[#738094]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatINR(cartDetails.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#738094]">
              <span>GST ({restaurant.gstPercent}%)</span>
              <span className="font-mono tabular-nums">{formatINR(cartDetails.taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-[#E3E8F0] pt-2.5 font-display text-base font-bold text-[#182435]">
              <span>100% Order Total</span>
              <span className="font-mono tabular-nums text-[#0E9F8A]">
                {formatINR(cartDetails.totalAmount)}
              </span>
            </div>
          </div>

          {!compact && (
            <button
              type="button"
              disabled={cartDetails.hasUnavailable}
              onClick={() => setView('checkout')}
              className="ve-focus-ring mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50 transition-colors shadow-xs"
            >
              Proceed to UPI Checkout
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 pb-24 sm:px-6 sm:py-7 lg:pb-10 space-y-5">
      {/* Editorial Restaurant Hero Storefront Header */}
      <section className="relative overflow-hidden rounded-2xl bg-[#101B2D] text-white shadow-sm">
        <img
          src={CUSTOMER_HERO_PATH}
          alt={`${restaurant.name} dining atmosphere`}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#101B2D]/95 via-[#101B2D]/82 to-[#101B2D]/60"
          aria-hidden="true"
        />

        <div className="relative z-10 p-5 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <img
                src={restaurant.logoUrl || DEFAULT_LOGO_PATH}
                alt={`${restaurant.name} logo`}
                referrerPolicy="no-referrer"
                className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-2 border-white/20 bg-white object-cover shrink-0 shadow-md"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#D9AD63]">
                    <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                    Dine-In &amp; Takeaway Ordering
                  </span>
                  {restaurant.isDemoSeed && (
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                      Sample Starter Menu
                    </span>
                  )}
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {restaurant.name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-200">
                  <span>{restaurant.tagline}</span>
                  <span aria-hidden="true" className="text-white/40">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0E9F8A]" aria-hidden="true" />
                    {restaurant.address}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
              {restaurants.length > 1 && !isQrLockedTable && (
                <select
                  aria-label="Select restaurant"
                  value={selectedRestaurantId ?? ''}
                  onChange={(e) => {
                    setSelectedRestaurantId(e.target.value);
                    setView('menu');
                  }}
                  className="ve-focus-ring h-11 rounded-xl border border-white/20 bg-[#17263D]/90 px-3 text-xs font-semibold text-white backdrop-blur-xs"
                >
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#17263D]/90 p-1 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => setView('menu')}
                  className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    view === 'menu'
                      ? 'bg-[#0E9F8A] text-white shadow-xs'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  Menu
                </button>
                <button
                  type="button"
                  onClick={() => setView('checkout')}
                  className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    view === 'checkout'
                      ? 'bg-[#0E9F8A] text-white shadow-xs'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  Cart &amp; Pay ({cartDetails.itemCount})
                </button>
                <button
                  type="button"
                  onClick={() => setView('tracking')}
                  className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    view === 'tracking'
                      ? 'bg-[#0E9F8A] text-white shadow-xs'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  Track Orders ({customerOrders.length})
                </button>
              </div>
            </div>
          </div>

          {/* Locked Table QR Session Banner */}
          {qrLockedTable && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0E9F8A]/40 bg-[#0E9F8A]/20 px-4 py-2.5 text-xs text-white backdrop-blur-xs">
              <div className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-[#DDF5EF] shrink-0" aria-hidden="true" />
                <span>
                  Seated via Table QR: <strong>{qrLockedTable.tableNumber}</strong> ({qrLockedTable.section})
                  <span aria-hidden="true" className="mx-1.5 text-white/40">
                    ·
                  </span>
                  Table identity verified &amp; locked
                </span>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={clearQrSimulation}
                  className="font-semibold text-[#D9AD63] underline hover:text-white"
                >
                  Exit Staff QR Preview
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <ToastBanner notice={toastNotice} onDismiss={() => setToastNotice(null)} />

      {/* VIEW 1: MENU */}
      {view === 'menu' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            {/* Food vs Beverages Section Switcher + Search + Veg Filter */}
            <div className="ve-card rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryGroupFilter('all');
                      setSelectedCategory('All');
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      categoryGroupFilter === 'all'
                        ? 'bg-[#101B2D] text-white shadow-xs'
                        : 'text-[#738094] hover:text-[#182435]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    All Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryGroupFilter('food');
                      setSelectedCategory('All');
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      categoryGroupFilter === 'food'
                        ? 'bg-[#0E9F8A] text-white shadow-xs'
                        : 'text-[#738094] hover:text-[#182435]'
                    }`}
                  >
                    <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                    Food
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryGroupFilter('beverage');
                      setSelectedCategory('All');
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      categoryGroupFilter === 'beverage'
                        ? 'bg-[#0E9F8A] text-white shadow-xs'
                        : 'text-[#738094] hover:text-[#182435]'
                    }`}
                  >
                    <CupSoda className="h-3.5 w-3.5" aria-hidden="true" />
                    Beverages
                  </button>
                </div>

                <div className="flex flex-1 items-center gap-2 sm:justify-end">
                  <div className="relative flex-1 sm:max-w-xs">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738094]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search pizza, dosa, cold drinks..."
                      className="ve-focus-ring h-10 w-full rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] pl-9 pr-3 text-sm text-[#182435] placeholder:text-[#738094]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setVegOnly((v) => !v)}
                    className={`ve-focus-ring inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      vegOnly
                        ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#0A6E60]'
                        : 'border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    <VegIndicator dietary="veg" />
                    Veg Only
                  </button>
                </div>
              </div>

              {/* Horizontal Visual Category Strip */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    selectedCategory === 'All'
                      ? 'border-[#101B2D] bg-[#101B2D] text-white'
                      : 'border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    All{' '}
                    {categoryGroupFilter === 'food'
                      ? 'Food'
                      : categoryGroupFilter === 'beverage'
                      ? 'Beverages'
                      : 'Items'}
                  </span>
                </button>

                {visibleCategoryCards.map((cat) => {
                  const isActive =
                    selectedCategory.toLowerCase() === cat.name.toLowerCase();
                  const count = categoryCounts.get(cat.name.toLowerCase()) ?? 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.name)}
                      className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                        isActive
                          ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#0A6E60] shadow-xs'
                          : 'border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                      }`}
                    >
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="h-6 w-6 rounded-md object-cover"
                        />
                      ) : (
                        <CategoryIcon name={cat.iconName} className="h-3.5 w-3.5" />
                      )}
                      <span>{cat.name}</span>
                      <span className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {menuLoading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-72 animate-pulse rounded-2xl border border-[#E3E8F0] bg-white"
                  />
                ))}
              </div>
            ) : filteredMenu.length === 0 && filteredColdDrinks.length === 0 ? (
              <div className="ve-card rounded-2xl p-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F7FA] text-[#738094]">
                  <Search className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 font-display text-base font-bold text-[#182435]">
                  {menuItems.length === 0 && activeColdDrinks.length === 0
                    ? 'No menu items published yet'
                    : 'No dishes or drinks match your filter'}
                </p>
                <p className="mt-1 text-xs text-[#738094]">
                  {menuItems.length === 0 && activeColdDrinks.length === 0
                    ? 'The restaurant team will publish fresh dishes here shortly.'
                    : 'Try clearing your search or category filter to browse all items.'}
                </p>
                {(menuItems.length > 0 || activeColdDrinks.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryGroupFilter('all');
                      setSelectedCategory('All');
                      setColdDrinkCategory('All');
                      setVegOnly(false);
                      setSearchQuery('');
                    }}
                    className="mt-4 inline-flex min-h-[40px] items-center rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D]"
                  >
                    Reset menu filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-7">
                {categoryGroupFilter === 'all' &&
                selectedCategory === 'All' &&
                !searchQuery.trim() ? (
                  (() => {
                    const foodItems = filteredMenu.filter(
                      (it) =>
                        (categoryGroupByName.get(it.category.trim().toLowerCase()) ?? 'food') ===
                        'food'
                    );
                    const bevItems = filteredMenu.filter(
                      (it) =>
                        (categoryGroupByName.get(it.category.trim().toLowerCase()) ?? 'food') ===
                        'beverage'
                    );
                    return (
                      <>
                        {foodItems.length > 0 && (
                          <section className="space-y-3">
                            <div className="flex items-center justify-between border-b border-[#E3E8F0] pb-2">
                              <div className="flex items-center gap-2">
                                <UtensilsCrossed
                                  className="h-4 w-4 text-[#0E9F8A]"
                                  aria-hidden="true"
                                />
                                <h2 className="font-display text-lg font-bold text-[#182435]">
                                  Food &amp; Kitchen Specials
                                </h2>
                              </div>
                              <span className="font-mono text-xs text-[#738094]">
                                {foodItems.length} items
                              </span>
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                              {foodItems.map(renderMenuCard)}
                            </div>
                          </section>
                        )}

                        {bevItems.length > 0 && (
                          <section className="space-y-3">
                            <div className="flex items-center justify-between border-b border-[#E3E8F0] pb-2">
                              <div className="flex items-center gap-2">
                                <CupSoda
                                  className="h-4 w-4 text-[#0E9F8A]"
                                  aria-hidden="true"
                                />
                                <h2 className="font-display text-lg font-bold text-[#182435]">
                                  Crafted Cafe Beverages
                                </h2>
                              </div>
                              <span className="font-mono text-xs text-[#738094]">
                                {bevItems.length} items
                              </span>
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                              {bevItems.map(renderMenuCard)}
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })()
                ) : filteredMenu.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredMenu.map(renderMenuCard)}
                  </div>
                ) : null}

                {/* Dedicated Cold Drinks & Packaged Beverages Storefront */}
                {filteredColdDrinks.length > 0 && (
                  <section aria-labelledby="cold-drinks-heading" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E8F0] pb-2">
                      <div className="flex items-center gap-2">
                        <CupSoda className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                        <h2
                          id="cold-drinks-heading"
                          className="font-display text-lg font-bold text-[#182435]"
                        >
                          Cold Drinks &amp; Packaged Beverages
                        </h2>
                      </div>
                      <span className="font-mono text-xs text-[#738094]">
                        {filteredColdDrinks.length} chilled drinks
                      </span>
                    </div>

                    {availableColdDrinkCategories.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(['All', ...availableColdDrinkCategories] as const).map((bCat) => (
                          <button
                            key={bCat}
                            type="button"
                            onClick={() => setColdDrinkCategory(bCat)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                              coldDrinkCategory === bCat
                                ? 'bg-[#101B2D] text-white'
                                : 'border border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                            }`}
                          >
                            {bCat}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredColdDrinks.map((drink) => {
                        const cartEntry = cart.find(
                          (c) => c.cartKey === `bev::${drink.id}`
                        );
                        const qtyInCart = cartEntry?.quantity ?? 0;
                        const isOut =
                          !drink.isAvailable ||
                          drink.stockStatus === 'out_of_stock' ||
                          drink.stockQty <= 0;
                        const atStockCap = qtyInCart >= drink.stockQty;

                        return (
                          <article
                            key={drink.id}
                            className={`ve-card group flex flex-col justify-between rounded-2xl p-4 transition-shadow hover:shadow-md ${
                              isOut ? 'opacity-70' : ''
                            }`}
                          >
                            <div>
                              {/* Strict Separation: Brand Logo Emblem (left) + Product Serve Photo (right) */}
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <BeverageBrandLogo
                                    brandName={drink.brandName}
                                    logoUrl={drink.logoUrl}
                                    logoStatus={drink.logoStatus}
                                    size="md"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-[11px] font-bold uppercase tracking-wider text-[#0E9F8A]">
                                      {drink.brandName}
                                    </p>
                                    <p className="truncate text-[11px] text-[#738094]">
                                      {drink.category} · {drink.containerType}
                                    </p>
                                  </div>
                                </div>

                                {drink.productImageUrl && (
                                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]">
                                    <img
                                      src={drink.productImageUrl}
                                      alt={`${drink.productName} ${drink.packSize}`}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                )}
                              </div>

                              <h3 className="mt-3 font-display text-base font-bold text-[#182435] leading-snug">
                                {drink.productName}
                              </h3>
                              <p className="mt-0.5 font-mono text-xs font-semibold text-[#17263D]">
                                Pack Size: {drink.packSize}
                              </p>
                              {drink.description && (
                                <p className="mt-1 line-clamp-2 text-xs text-[#738094]">
                                  {drink.description}
                                </p>
                              )}
                            </div>

                            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0F3F7] pt-3">
                              <div>
                                <p className="font-mono text-base font-bold text-[#182435] tabular-nums">
                                  {formatINR(drink.sellingPrice)}
                                </p>
                                <p
                                  className={`text-[11px] font-semibold ${
                                    isOut
                                      ? 'text-red-700'
                                      : drink.stockStatus === 'low_stock'
                                      ? 'text-amber-700'
                                      : 'text-[#0E9F8A]'
                                  }`}
                                >
                                  {isOut
                                    ? 'Out of Stock'
                                    : drink.stockStatus === 'low_stock'
                                    ? `Only ${drink.stockQty} left`
                                    : 'Available'}
                                </p>
                              </div>

                              {isOut ? (
                                <span className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                                  Unavailable
                                </span>
                              ) : qtyInCart === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    addBeverageToCart(drink);
                                    pushToast(
                                      'success',
                                      `Added ${drink.brandName} (${drink.packSize}) to cart.`
                                    );
                                  }}
                                  className="ve-focus-ring inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-[#0E9F8A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0A8270] transition-colors"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Add
                                </button>
                              ) : (
                                <div className="flex items-center rounded-xl border border-[#0E9F8A]/40 bg-[#DDF5EF]">
                                  <button
                                    type="button"
                                    aria-label={`Decrease ${drink.brandName} ${drink.packSize}`}
                                    onClick={() =>
                                      updateCartQuantity(`bev::${drink.id}`, qtyInCart - 1)
                                    }
                                    className="flex min-h-[42px] min-w-[36px] items-center justify-center text-[#0A6E60] hover:bg-[#0E9F8A]/15 rounded-l-xl"
                                  >
                                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <span className="w-7 text-center font-mono text-xs font-bold text-[#101B2D] tabular-nums">
                                    {qtyInCart}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={atStockCap}
                                    aria-label={`Increase ${drink.brandName} ${drink.packSize}`}
                                    onClick={() => addBeverageToCart(drink)}
                                    className="flex min-h-[42px] min-w-[36px] items-center justify-center text-[#0A6E60] hover:bg-[#0E9F8A]/15 rounded-r-xl disabled:opacity-40"
                                  >
                                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>

          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
            {renderCartSummaryPanel(false)}
          </aside>
        </div>
      )}

      {/* DEDICATED MY BILL / YOUR DINING BILL SECTION BELOW MENU */}
      {view === 'menu' && currentUser && (activeCustomerTableSession || activeOrderToShow) && (
        <section
          id="my-dining-bill"
          aria-label="My Bill"
          className="space-y-3 border-t border-[#E3E8F0] pt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#182435]">
                  My Bill · Your Dining Bill
                </h2>
              </div>
              <p className="text-xs text-[#738094]">
                Live consolidated restaurant bill from Firestore. Additional dishes ordered on this table automatically update this same bill.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('tracking')}
              className="ve-focus-ring inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
            >
              Open Order Tracker
              <ArrowRight className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
            </button>
          </div>

          {liveHindiBanner && (
            <div
              lang="hi"
              className="flex items-start gap-3 rounded-xl border border-[#0E9F8A]/30 bg-[#DDF5EF]/70 px-4 py-3 text-xs sm:text-sm text-[#101B2D]"
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#0E9F8A]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <span className="font-bold text-[#0A6E5F]">
                  लाइव अपडेट{liveHindiBanner.orderNumber ? ` (${liveHindiBanner.orderNumber})` : ''}:{' '}
                </span>
                <span className="font-medium leading-relaxed">{liveHindiBanner.text}</span>
              </div>
            </div>
          )}

          {activeCustomerTableSession ? (
            <SessionBillInvoiceCard
              session={activeCustomerTableSession}
              orders={orders}
              restaurant={restaurant}
              title="Your Dining Bill"
            />
          ) : activeOrderToShow ? (
            <OrderBillReceiptCard order={activeOrderToShow} restaurant={restaurant} />
          ) : null}
        </section>
      )}

      {/* VIEW 2: CHECKOUT & RESTAURANT ACTIVE MERCHANT UPI QR */}
      {view === 'checkout' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-5">{renderCartSummaryPanel(true)}</div>

          <form
            onSubmit={handlePlaceOrder}
            className="ve-card space-y-6 rounded-2xl p-5 sm:p-6 lg:col-span-7"
          >
            {!authReady ? (
              <p className="text-xs text-[#738094]">Checking authentication status...</p>
            ) : !currentUser ? (
              <div className="flex flex-col gap-3 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-bold text-[#182435]">
                    Sign in required to place &amp; track your order
                  </p>
                  <p className="mt-0.5 text-xs text-[#738094]">
                    Your Google account binds your order securely so only you and the restaurant can view it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="ve-focus-ring inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17263D]"
                >
                  <LogIn className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                  Sign in with Google
                </button>
              </div>
            ) : null}

            <div>
              <h2 className="font-display text-lg font-bold text-[#182435]">
                1. Order &amp; Guest Details
              </h2>
              <p className="mt-0.5 text-xs text-[#738094]">
                Each customer at the same table places an independent order tracked in one consolidated table bill.
              </p>
            </div>

            {!isQrLockedTable ? (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F5F7FA] p-1 border border-[#E3E8F0]">
                <button
                  type="button"
                  onClick={() => setOrderType('dine_in')}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                    orderType === 'dine_in'
                      ? 'bg-[#101B2D] text-white shadow-xs'
                      : 'text-[#738094] hover:text-[#182435]'
                  }`}
                >
                  Dine-In (Table &amp; Seat)
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType('takeaway')}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                    orderType === 'takeaway'
                      ? 'bg-[#101B2D] text-white shadow-xs'
                      : 'text-[#738094] hover:text-[#182435]'
                  }`}
                >
                  Takeaway Pickup
                </button>
              </div>
            ) : (
              <div className="rounded-lg border border-teal-200 bg-teal-50/50 px-3.5 py-2.5 text-xs font-medium text-teal-900">
                Dine-In locked to <strong>{qrLockedTable?.tableNumber}</strong> via Table QR scan. Select your available seats below.
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Your Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Mobile Number</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            {orderType === 'dine_in' && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      {isQrLockedTable ? 'Locked Table (via QR)' : 'Select Available Table'}
                    </label>
                    {isQrLockedTable && qrLockedTable ? (
                      <div className="mt-1 flex h-11 items-center justify-between rounded-lg border border-teal-200 bg-white px-3 text-sm font-semibold text-slate-900">
                        <span>
                          {qrLockedTable.tableNumber} · {qrLockedTable.section}
                        </span>
                        <Lock className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      </div>
                    ) : tables.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-500">
                        No tables published yet. Ask staff to initialize floor tables.
                      </p>
                    ) : (
                      <select
                        value={selectedTableId}
                        onChange={(e) => setSelectedTableId(e.target.value)}
                        className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                      >
                        {tableOptions.map((opt) => {
                          const unavailable =
                            opt.derivedStatus === 'cleaning' ||
                            opt.derivedStatus === 'reserved' ||
                            opt.selectableSeats.length === 0;
                          return (
                            <option
                              key={opt.table.id}
                              value={opt.table.id}
                              disabled={unavailable}
                            >
                              {opt.table.tableNumber} ({opt.table.section}) —{' '}
                              {opt.derivedStatus === 'cleaning'
                                ? 'Cleaning'
                                : opt.derivedStatus === 'reserved'
                                ? 'Reserved'
                                : opt.selectableSeats.length === 0
                                ? 'Full (0 free seats)'
                                : opt.ownOccupiedSeats.length > 0
                                ? `Your Active Table · ${opt.freeSeats.length} free seat(s)`
                                : `${opt.freeSeats.length} of ${opt.tableSeats.length} seats free`}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Seats Needed for This Order
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="flex h-11 items-center rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          aria-label="Decrease party size"
                          onClick={() => setPartySize((p) => Math.max(1, p - 1))}
                          className="flex h-full w-10 items-center justify-center text-slate-700 hover:bg-slate-50"
                        >
                          -
                        </button>
                        <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                          {partySize}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase party size"
                          onClick={() =>
                            setPartySize((p) =>
                              Math.min(
                                Math.max(1, activeSelectedTableOpt?.selectableSeats.length ?? 8),
                                p + 1
                              )
                            )
                          }
                          className="flex h-full w-10 items-center justify-center text-slate-700 hover:bg-slate-50"
                        >
                          +
                        </button>
                      </div>
                      {activeSelectedTableOpt && (
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {activeSelectedTableOpt.freeSeats.length} free
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {activeSelectedTableOpt && (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Pick Your Seat(s) at {activeSelectedTableOpt.table.tableNumber}
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Selected: {selectedSeatIds.length} seat
                        {selectedSeatIds.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {activeSelectedTableOpt.tableSeats.map((seat) => {
                        const isFree = seat.status === 'free';
                        const isOwnOccupied =
                          seat.status === 'occupied' &&
                          Boolean(seat.currentOrderId && customerOwnedOrderIds.has(seat.currentOrderId));
                        const canSelect = isFree || isOwnOccupied;
                        const isPicked = selectedSeatIds.includes(seat.id);
                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={!canSelect}
                            onClick={() => handleToggleSeat(seat.id)}
                            className={`min-h-[48px] rounded-xl border px-3 py-2 text-left transition-colors ${
                              !canSelect
                                ? seat.status === 'occupied'
                                  ? 'cursor-not-allowed border-orange-200 bg-orange-50/70 text-orange-700'
                                  : seat.status === 'cleaning'
                                  ? 'cursor-not-allowed border-amber-200 bg-amber-50/70 text-amber-800'
                                  : 'cursor-not-allowed border-purple-200 bg-purple-50/70 text-purple-700'
                                : isPicked
                                ? 'border-[#0E9F8A] bg-[#0E9F8A] text-white shadow-xs'
                                : isOwnOccupied
                                ? 'border-[#0E9F8A]/50 bg-[#DDF5EF]/60 text-[#0A6E60] hover:bg-[#DDF5EF]'
                                : 'border-emerald-300 bg-white text-[#182435] hover:bg-[#DDF5EF]'
                            }`}
                          >
                            <p className="font-mono text-xs font-bold">{seat.label}</p>
                            <p className="text-[11px]">
                              {!canSelect
                                ? seat.status === 'occupied'
                                  ? 'Occupied'
                                  : seat.status === 'cleaning'
                                  ? 'Cleaning'
                                  : 'Reserved'
                                : isPicked
                                ? isOwnOccupied
                                  ? 'Your Seat · Selected'
                                  : 'Selected'
                                : isOwnOccupied
                                ? 'Your Active Seat'
                                : 'Available'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Joint Order Option */}
                <div className="border-t border-slate-200 pt-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isJointOrder}
                      onChange={(e) => setIsJointOrder(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-700"
                    />
                    Joint order shared by multiple customers (100% combined total required)
                  </label>
                  {isJointOrder && (
                    <div className="mt-2">
                      <input
                        type="text"
                        value={jointParticipantsInput}
                        onChange={(e) => setJointParticipantsInput(e.target.value)}
                        placeholder="Co-diners names (comma separated, e.g. Aarav, Priya)"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        All items in a joint order stay pending until 100% of the combined total is verified.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kitchen / Spice Notes (optional)
              </label>
              <input
                type="text"
                value={kitchenNotes}
                onChange={(e) => setKitchenNotes(e.target.value)}
                placeholder="e.g. Less ice, extra napkins"
                className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    2. 100% Full Payment & UPI Verification
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Kitchen preparation begins only after 100% of this order is verified and approved by the owner.
                  </p>
                </div>
                <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatINR(cartDetails.totalAmount)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPayOption('pay_full')}
                  className={`min-h-[40px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    payOption === 'pay_full'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pay Full 100% ({formatINR(cartDetails.totalAmount)})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayOption('pay_partial');
                    if (!partialAmountInput && cartDetails.totalAmount > 1) {
                      setPartialAmountInput(String(Math.floor(cartDetails.totalAmount / 2)));
                    }
                  }}
                  className={`min-h-[40px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    payOption === 'pay_partial'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pay Partial Now
                </button>
                <button
                  type="button"
                  onClick={() => setPayOption('pay_later')}
                  className={`min-h-[40px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    payOption === 'pay_later'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Place Unpaid (Pay Later)
                </button>
              </div>

              {payOption === 'pay_later' ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
                  <p className="font-semibold">Order Placed as Unpaid</p>
                  <p className="mt-1 leading-relaxed">
                    Your order will be added to the table&apos;s Consolidated Bill as{' '}
                    <strong>Unpaid</strong> and will not be sent to the kitchen until 100% payment is submitted and verified by the owner.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-5 rounded-xl bg-slate-50 p-5 sm:flex-row sm:items-start">
                  <MerchantQrDisplay
                    merchantAccountName={restaurant.merchantAccountName}
                    merchantUpiId={restaurant.merchantUpiId}
                    amount={resolvedCheckoutPayAmount || cartDetails.totalAmount}
                    note={`${restaurant.name} Order`}
                    size="md"
                  />

                  <div className="flex-1 space-y-3 w-full">
                    {payOption === 'pay_partial' && (
                      <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-950 space-y-2">
                        <p className="font-semibold">
                          Partial Payment Warning — Kitchen Will Not Start
                        </p>
                        <p>
                          Orders with partial payment remain on hold as{' '}
                          <strong>Partially Paid</strong> until the remaining balance is 100% paid and verified.
                        </p>
                        <div>
                          <label className="block font-medium text-orange-950">
                            Partial Amount Paying Now (₹) *
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, cartDetails.totalAmount - 1)}
                            required
                            value={partialAmountInput}
                            onChange={(e) => setPartialAmountInput(e.target.value)}
                            className="mt-1 h-10 w-full rounded-lg border border-orange-300 bg-white px-3 font-mono text-sm font-semibold tabular-nums focus:border-teal-700 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-medium text-slate-500">Merchant UPI ID</p>
                      <div className="mt-1 flex items-center gap-2">
                        <code className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900">
                          {restaurant.merchantUpiId}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {copiedUpi ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        12-digit UPI UTR / Ref No. (optional)
                      </label>
                      <input
                        type="text"
                        value={upiReferenceInput}
                        onChange={(e) => setUpiReferenceInput(e.target.value)}
                        placeholder="Helps owner match your bank credit faster"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                      <p className="leading-relaxed">
                        <strong>UTR or screenshots never auto-verify.</strong> Your order reaches the kitchen only after the owner checks their bank account and clicks <strong>Approve Order</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {checkoutError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {checkoutError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Back to Menu
              </button>
              <button
                type="submit"
                disabled={
                  submittingOrder ||
                  !currentUser ||
                  cartDetails.lines.length === 0 ||
                  cartDetails.hasUnavailable
                }
                className="ve-focus-ring min-h-[48px] rounded-xl bg-[#0E9F8A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50 transition-colors shadow-xs"
              >
                {submittingOrder
                  ? 'Submitting Order...'
                  : payOption === 'pay_later'
                  ? `Place Unpaid Order (${formatINR(cartDetails.totalAmount)})`
                  : `Submit Payment ${formatINR(resolvedCheckoutPayAmount)} · Place Order`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 3: LIVE ORDER TRACKING & CONSOLIDATED TABLE BILL */}
      {view === 'tracking' && (
        <div>
          {!currentUser ? (
            <div className="ve-card mx-auto max-w-md rounded-2xl p-8 text-center">
              <p className="font-display text-base font-bold text-[#182435]">
                Sign in to View Your Orders
              </p>
              <p className="mt-1 text-xs text-[#738094]">
                Orders are private to your account so only you and restaurant staff can view them.
              </p>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="ve-focus-ring mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#101B2D] px-5 py-2 text-sm font-semibold text-white hover:bg-[#17263D]"
              >
                <LogIn className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                Sign in with Google
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              <div className="space-y-3 lg:col-span-4">
                <h2 className="font-display text-base font-bold text-[#182435]">
                  Your Orders at {restaurant.name}
                </h2>
                {customerOrders.length === 0 ? (
                  <div className="ve-card rounded-2xl p-8 text-center">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#738094]">
                      <Receipt className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-[#182435]">No orders placed yet</p>
                    <p className="mt-1 text-xs text-[#738094]">
                      Place an order from the menu to track live status and kitchen prep.
                    </p>
                    <button
                      type="button"
                      onClick={() => setView('menu')}
                      className="mt-4 inline-flex min-h-[40px] items-center rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270]"
                    >
                      Browse Menu
                    </button>
                  </div>
                ) : (
                  customerOrders.map((ord) => {
                    const isSelected = activeOrderToShow?.id === ord.id;
                    const pMeta = PAYMENT_STATUS_META[ord.paymentStatus];
                    const kMeta = KITCHEN_STATUS_META[ord.kitchenStatus];
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => setSelectedTrackedOrderId(ord.id)}
                        className={`ve-focus-ring w-full rounded-2xl border p-4 text-left transition-colors ${
                          isSelected
                            ? 'border-[#0E9F8A] bg-[#DDF5EF]/45 shadow-xs'
                            : 'border-[#E3E8F0] bg-white hover:bg-[#F5F7FA]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#101B2D] px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                            {ord.orderNumber}
                          </span>
                          <span className="font-mono text-sm font-bold text-[#182435] tabular-nums">
                            {formatINR(ord.totalAmount)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-[#738094]">
                          {ord.customerName} ·{' '}
                          {ord.orderType === 'dine_in'
                            ? `Table ${ord.tableNumber ?? ''}`
                            : 'Takeaway'}
                          {ord.isJointOrder ? ' · Joint Order' : ''}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${pMeta.tone}`}
                          >
                            {pMeta.label}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${kMeta.tone}`}
                          >
                            {kMeta.label}
                          </span>
                        </div>
                        {ord.outstandingAmount > 0 && ord.paymentStatus !== 'rejected' && (
                          <p className="mt-1.5 font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
                            Balance Due: {formatINR(ord.outstandingAmount)}
                          </p>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="lg:col-span-8 space-y-5">
                {activeOrderToShow ? (
                  <>
                    {liveHindiBanner && (
                      <div
                        lang="hi"
                        className="flex items-start gap-3 rounded-2xl border border-[#D9AD63]/50 bg-[#FBF8F1] px-4 py-3.5 text-xs sm:text-sm text-[#101B2D] shadow-xs"
                      >
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6E1C]" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-[#9A6E1C]">
                            ताज़ा स्टेटस{liveHindiBanner.orderNumber ? ` (${liveHindiBanner.orderNumber})` : ''}:{' '}
                          </span>
                          <span className="font-semibold leading-relaxed">
                            {liveHindiBanner.text}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Instant Bill Card shown immediately after order placement (updates live through Stages 1 -> 2 -> 3) */}
                    {justPlacedOrderId === activeOrderToShow.id && (
                      <OrderBillReceiptCard
                        order={activeOrderToShow}
                        restaurant={restaurant}
                      />
                    )}

                    <div className="ve-card rounded-2xl p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0F3F7] pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Receipt className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                            <span className="rounded-md bg-[#101B2D] px-2.5 py-0.5 font-mono text-base font-bold text-white tabular-nums">
                              {activeOrderToShow.orderNumber}
                            </span>
                            <span className="rounded-md border border-[#E3E8F0] bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-semibold text-[#17263D]">
                              {resolveOrderBillNumber(activeOrderToShow)}
                            </span>
                            {activeOrderToShow.orderType === 'dine_in' &&
                              activeOrderToShow.tableNumber && (
                                <span className="text-sm font-bold text-[#182435]">
                                  · Table {activeOrderToShow.tableNumber}
                                  {activeOrderToShow.seatLabels &&
                                  activeOrderToShow.seatLabels.length > 0
                                    ? ` (${activeOrderToShow.seatLabels.join(', ')})`
                                    : ''}
                                </span>
                              )}
                          </div>
                          <p className="mt-1.5 text-xs text-[#738094]">
                            Placed at{' '}
                            {new Date(activeOrderToShow.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            ·{' '}
                            {activeOrderToShow.orderType === 'dine_in'
                              ? `Dine-in${
                                  activeOrderToShow.partySize
                                    ? ` · Party of ${activeOrderToShow.partySize}`
                                    : ''
                                }`
                              : 'Takeaway'}
                            {activeOrderToShow.isJointOrder &&
                              activeOrderToShow.jointParticipants &&
                              activeOrderToShow.jointParticipants.length > 0 && (
                                <> · Joint: {activeOrderToShow.jointParticipants.join(', ')}</>
                              )}
                          </p>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <span
                              className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                                PAYMENT_STATUS_META[activeOrderToShow.paymentStatus].tone
                              }`}
                            >
                              Payment: {PAYMENT_STATUS_META[activeOrderToShow.paymentStatus].label}
                            </span>
                            <span
                              className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                                KITCHEN_STATUS_META[activeOrderToShow.kitchenStatus].tone
                              }`}
                            >
                              Kitchen: {KITCHEN_STATUS_META[activeOrderToShow.kitchenStatus].label}
                            </span>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums space-y-1">
                          <p className="text-xs text-[#738094] font-sans">Order Total</p>
                          <p className="text-xl font-bold text-[#182435]">
                            {formatINR(activeOrderToShow.totalAmount)}
                          </p>
                          <p className="text-xs font-semibold text-[#0E9F8A]">
                            Verified Paid: {formatINR(activeOrderToShow.verifiedPaidAmount)}
                          </p>
                          {activeOrderToShow.outstandingAmount > 0 && (
                            <p className="text-xs font-semibold text-amber-700">
                              Remaining: {formatINR(activeOrderToShow.outstandingAmount)}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => setBillModalOrderId(activeOrderToShow.id)}
                            className="ve-focus-ring mt-1 inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 font-sans text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA]"
                          >
                            <Printer className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
                            View / Print Bill &amp; PDF
                          </button>
                        </div>
                      </div>

                      {/* Estimated & Elapsed Prep Time Strip (only once ticket sent to kitchen) */}
                      {(() => {
                        const inKitchen = activeOrderToShow.kitchenTicketIssued;
                        const estMinutes = Math.max(
                          ...activeOrderToShow.items.map((i) => i.prepTimeMinutes || 8),
                          5
                        );
                        const startTs =
                          activeOrderToShow.prepStartedAt ??
                          activeOrderToShow.kitchenApprovedAt ??
                          activeOrderToShow.paymentVerifiedAt ??
                          activeOrderToShow.createdAt;
                        const endTs =
                          activeOrderToShow.completedAt ?? activeOrderToShow.readyAt ?? now;
                        const elapsed = Math.max(0, endTs - startTs);

                        if (!inKitchen) return null;
                        return (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0E9F8A]/30 bg-[#DDF5EF]/60 px-4 py-2.5 text-xs">
                            <span className="text-[#182435]">
                              Estimated Prep Time:{' '}
                              <strong className="font-mono text-[#101B2D] tabular-nums">
                                ~{estMinutes} min
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#0A6E60] tabular-nums">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              Elapsed: {formatElapsedMs(elapsed)}
                            </span>
                          </div>
                        );
                      })()}

                      {activeOrderToShow.paymentStatus === 'rejected' && (
                        <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                          <XCircle
                            className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-semibold">Submitted Payment Rejected</p>
                            <p className="mt-1 text-xs text-red-800">
                              {activeOrderToShow.rejectionReason ||
                                'Please verify your UPI transfer or submit a valid payment below.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {activeOrderToShow.paymentStatus === 'partially_paid' && (
                        <div className="mt-4 flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-xs text-orange-950">
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-orange-700"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-semibold">
                              Partial Payment Received — Full 100% Payment Required
                            </p>
                            <p className="mt-0.5 leading-relaxed">
                              The owner confirmed{' '}
                              <strong className="font-mono">
                                {formatINR(activeOrderToShow.verifiedPaidAmount)}
                              </strong>{' '}
                              of{' '}
                              <strong className="font-mono">
                                {formatINR(activeOrderToShow.totalAmount)}
                              </strong>
                              . Please pay the remaining{' '}
                              <strong className="font-mono">
                                {formatINR(activeOrderToShow.outstandingAmount)}
                              </strong>{' '}
                              below so your complete order can be approved for the kitchen.
                            </p>
                          </div>
                        </div>
                      )}

                      {activeOrderToShow.paymentStatus === 'paid_awaiting_approval' && (
                        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#D9AD63]/50 bg-[#FDF6E9] p-4 text-xs text-[#6B4A10]">
                          <Clock
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#B37D24]"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-bold">
                              100% Paid — Awaiting Owner Kitchen Approval
                            </p>
                            <p className="mt-0.5 leading-relaxed">
                              Your full payment is confirmed. The owner will click Approve Order to dispatch your ticket to the kitchen.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Pay Remaining Balance Panel */}
                      {(activeOrderToShow.paymentStatus === 'unpaid' ||
                        activeOrderToShow.paymentStatus === 'partially_paid' ||
                        activeOrderToShow.paymentStatus === 'rejected') &&
                        activeOrderToShow.outstandingAmount > 0 && (
                          <form
                            onSubmit={handleFollowUpPaymentSubmit}
                            className="mt-4 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-4 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="font-display text-sm font-bold text-[#182435]">
                                Pay Remaining Balance ({formatINR(activeOrderToShow.outstandingAmount)})
                              </h3>
                              <span className="text-[11px] text-[#738094]">
                                Verified only after owner checks bank account
                              </span>
                            </div>

                            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                              <MerchantQrDisplay
                                merchantAccountName={restaurant.merchantAccountName}
                                merchantUpiId={restaurant.merchantUpiId}
                                amount={
                                  Number.parseFloat(followUpAmount) ||
                                  activeOrderToShow.outstandingAmount
                                }
                                note={`${activeOrderToShow.orderNumber}`}
                                size="sm"
                              />
                              <div className="flex-1 space-y-3 w-full">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <label className="block text-xs font-semibold text-[#182435]">
                                      Amount Paid (₹)
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={activeOrderToShow.outstandingAmount}
                                      required
                                      value={followUpAmount}
                                      onChange={(e) => setFollowUpAmount(e.target.value)}
                                      className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] bg-white px-3 font-mono text-xs font-semibold tabular-nums"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-semibold text-[#182435]">
                                      UPI UTR / Ref No.
                                    </label>
                                    <input
                                      type="text"
                                      value={followUpUtr}
                                      onChange={(e) => setFollowUpUtr(e.target.value)}
                                      placeholder="12-digit UTR"
                                      className="ve-focus-ring mt-1 h-10 w-full rounded-lg border border-[#E3E8F0] bg-white px-3 font-mono text-xs"
                                    />
                                  </div>
                                </div>

                                {followUpError && (
                                  <p className="text-xs font-medium text-red-700">{followUpError}</p>
                                )}
                                {followUpSuccess && (
                                  <p className="text-xs font-semibold text-[#0E9F8A]">
                                    {followUpSuccess}
                                  </p>
                                )}

                                <button
                                  type="submit"
                                  disabled={submittingFollowUp}
                                  className="ve-focus-ring inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270] disabled:opacity-50"
                                >
                                  {submittingFollowUp ? 'Submitting...' : 'Submit Payment Claim'}
                                </button>
                              </div>
                            </div>
                          </form>
                        )}

                      {/* 5-Stage Progress Stepper */}
                      <div className="mt-6">
                        <ol className="space-y-4">
                          {[
                            {
                              label: '100% Payment Verification',
                              sublabel:
                                activeOrderToShow.verifiedPaidAmount >= activeOrderToShow.totalAmount
                                  ? `Full ₹${activeOrderToShow.totalAmount} verified by owner`
                                  : `${formatINR(activeOrderToShow.verifiedPaidAmount)} verified of ${formatINR(activeOrderToShow.totalAmount)}`,
                            },
                            {
                              label: 'Owner Kitchen Approval',
                              sublabel: activeOrderToShow.kitchenTicketIssued
                                ? 'Approved – Sent to Kitchen'
                                : activeOrderToShow.kitchenStatus === 'awaiting_owner_approval'
                                ? 'Awaiting Owner Approval'
                                : 'Locked until 100% payment verified',
                            },
                            {
                              label: 'Preparing',
                              sublabel: 'Kitchen team preparing complete order',
                            },
                            {
                              label: 'Ready',
                              sublabel: 'Ready for table serve or pickup',
                            },
                            {
                              label: 'Served',
                              sublabel: 'Order served at table / counter',
                            },
                          ].map((step, idx) => {
                            const currentIdx = getOrderProgressStepIndex(activeOrderToShow);
                            const isDone =
                              idx < currentIdx || activeOrderToShow.kitchenStatus === 'served';
                            const isCurrent =
                              idx === currentIdx && activeOrderToShow.kitchenStatus !== 'served';

                            return (
                              <li key={step.label} className="flex items-start gap-3.5">
                                <div
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                                    isDone
                                      ? 'border-[#0E9F8A] bg-[#0E9F8A] text-white'
                                      : isCurrent
                                      ? 'border-[#101B2D] bg-[#DDF5EF] text-[#101B2D]'
                                      : 'border-[#E3E8F0] bg-white text-[#738094]'
                                  }`}
                                >
                                  {isDone ? (
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <span className="font-mono text-[11px]">{idx + 1}</span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-sm font-semibold ${
                                      isDone || isCurrent ? 'text-[#182435]' : 'text-[#738094]'
                                    }`}
                                  >
                                    {step.label}
                                  </p>
                                  <p
                                    className={`text-xs ${
                                      isDone || isCurrent ? 'text-[#738094]' : 'text-slate-400'
                                    }`}
                                  >
                                    {step.sublabel}
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      </div>

                      <div className="mt-6 border-t border-[#F0F3F7] pt-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#738094]">
                          Order Items
                        </h3>
                        <ul className="mt-2 divide-y divide-[#F0F3F7] text-sm">
                          {activeOrderToShow.items.map((item, idx) => (
                            <li
                              key={`${activeOrderToShow.id}-${item.menuItemId}-${idx}`}
                              className="flex justify-between gap-3 py-2"
                            >
                              <div className="min-w-0">
                                <span className="text-[#182435]">
                                  <span className="font-mono text-xs font-bold text-[#101B2D] tabular-nums">
                                    {item.quantity}x
                                  </span>{' '}
                                  {item.name}
                                  {item.variantLabel ? (
                                    <span className="ml-1.5 rounded bg-[#EEF2F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#17263D]">
                                      {item.variantLabel}
                                    </span>
                                  ) : null}
                                </span>
                                {item.toppingNames && item.toppingNames.length > 0 && (
                                  <p className="mt-0.5 text-[11px] text-[#0E9F8A]">
                                    + {item.toppingNames.join(', ')}
                                  </p>
                                )}
                                {item.notes && (
                                  <p className="mt-0.5 text-[11px] italic text-[#738094]">
                                    Note: {item.notes}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono font-semibold text-[#182435] tabular-nums shrink-0">
                                {formatINR(item.price * item.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-2 space-y-1 border-t border-[#F0F3F7] pt-2 text-xs text-[#738094]">
                          {activeOrderToShow.discountAmount &&
                          activeOrderToShow.discountAmount > 0 ? (
                            <div className="flex justify-between font-semibold text-[#0E9F8A]">
                              <span>{activeOrderToShow.discountLabel || 'Discount Savings'}</span>
                              <span className="font-mono tabular-nums">
                                -{formatINR(activeOrderToShow.discountAmount)}
                              </span>
                            </div>
                          ) : null}
                          <div className="flex justify-between">
                            <span>Subtotal</span>
                            <span className="font-mono tabular-nums">
                              {formatINR(activeOrderToShow.subtotal)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>GST</span>
                            <span className="font-mono tabular-nums">
                              {formatINR(activeOrderToShow.taxAmount)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-[#E3E8F0] pt-2 text-sm font-bold text-[#182435]">
                            <span>Total Amount</span>
                            <span className="font-mono tabular-nums">
                              {formatINR(activeOrderToShow.totalAmount)}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setShowSplitBillModal(true)}
                            className="ve-focus-ring inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0A8270]"
                          >
                            <Split className="h-4 w-4" aria-hidden="true" />
                            Split Bill
                          </button>
                          {(() => {
                            const activeSessId =
                              activeCustomerTableSession?.id ??
                              activeOrderToShow.sessionId ??
                              activeOrderToShow.id;
                            const existingSplit = splitBillSessions.find(
                              (s) => s.sessionId === activeSessId
                            );
                            if (
                              existingSplit &&
                              !existingSplit.primaryOrderIds.includes(activeOrderToShow.id)
                            ) {
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void appendOrderToActiveSplitBill(
                                      existingSplit.id,
                                      activeOrderToShow,
                                      splitBillParticipants.find(
                                        (p) => p.splitBillId === existingSplit.id
                                      )?.participantId ?? 'p-1'
                                    )
                                      .then(() =>
                                        pushToast(
                                          'success',
                                          'Added new order to active split bill without affecting verified payments.'
                                        )
                                      )
                                      .catch((e) =>
                                        pushToast(
                                          'error',
                                          e instanceof Error ? e.message : 'Unable to append order.'
                                        )
                                      )
                                  }
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#101B2D] bg-white px-3 py-2 text-xs font-semibold text-[#101B2D] hover:bg-[#F5F7FA]"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Add to Active Split
                                </button>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>
                    </div>

                    {/* Consolidated Table Bill (Per-Customer Independent Status + Session Status) */}
                    {activeCustomerTableSession && (
                      <div className="ve-card rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F3F7] pb-3.5">
                          <div className="flex items-start gap-2.5">
                            <Users className="mt-0.5 h-4 w-4 text-[#0E9F8A] shrink-0" aria-hidden="true" />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-base font-bold text-[#182435]">
                                  Table {activeCustomerTableSession.tableNumber} Consolidated Bill
                                </h3>
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                    SESSION_BILL_STATUS_META[
                                      activeCustomerTableSession.billPaymentStatus
                                    ].tone
                                  }`}
                                >
                                  Session Bill:{' '}
                                  {
                                    SESSION_BILL_STATUS_META[
                                      activeCustomerTableSession.billPaymentStatus
                                    ].label
                                  }
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#738094]">
                                {activeCustomerTableSession.orderCount} customer order
                                {activeCustomerTableSession.orderCount === 1 ? '' : 's'} ·{' '}
                                {activeCustomerTableSession.verifiedOrderCount} 100% verified
                              </p>
                            </div>
                          </div>

                          <div className="text-right font-mono tabular-nums">
                            <p className="text-lg font-bold text-[#182435]">
                              {formatINR(activeCustomerTableSession.consolidatedTotal)}
                            </p>
                            <p className="text-[11px] font-semibold text-[#0E9F8A]">
                              Paid: {formatINR(activeCustomerTableSession.verifiedPaidTotal)}
                              {activeCustomerTableSession.outstandingTotal > 0 && (
                                <span className="text-amber-700">
                                  {' '}
                                  · Due: {formatINR(activeCustomerTableSession.outstandingTotal)}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {activeCustomerTableSession.orderSummaries.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-[#738094]">
                              Independent Customer Orders in This Dining Session
                            </p>
                            <div className="divide-y divide-[#F0F3F7] rounded-xl border border-[#E3E8F0]">
                              {activeCustomerTableSession.orderSummaries.map((sumEntry) => {
                                const liveOwn = orders.find((o) => o.id === sumEntry.orderId);
                                const effectivePaymentStatus =
                                  liveOwn?.paymentStatus ?? sumEntry.paymentStatus;
                                const effectiveKitchenStatus =
                                  liveOwn?.kitchenStatus ?? sumEntry.kitchenStatus;
                                const effectivePaid =
                                  liveOwn?.verifiedPaidAmount ?? sumEntry.verifiedPaidAmount;
                                const pMeta = PAYMENT_STATUS_META[effectivePaymentStatus];
                                const kMeta = KITCHEN_STATUS_META[effectiveKitchenStatus];

                                return (
                                  <div
                                    key={sumEntry.orderId}
                                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                                  >
                                    <div>
                                      <p className="font-semibold text-[#182435]">
                                        <span className="font-mono font-bold">
                                          {sumEntry.orderNumber}
                                        </span>{' '}
                                        · {sumEntry.payerLabel}
                                      </p>
                                      <div className="mt-1 flex flex-wrap gap-1.5">
                                        <span
                                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${pMeta.tone}`}
                                        >
                                          {pMeta.label}
                                        </span>
                                        <span
                                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${kMeta.tone}`}
                                        >
                                          {kMeta.label}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="text-right font-mono tabular-nums">
                                      <p className="font-bold text-[#182435]">
                                        {formatINR(sumEntry.totalAmount)}
                                      </p>
                                      <p className="text-[11px] text-[#738094]">
                                        Paid: {formatINR(effectivePaid)}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F7FA] p-3.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#182435]">
                              Split Bill Calculator (Diners):
                            </span>
                            <div className="flex items-center rounded-lg border border-[#E3E8F0] bg-white">
                              <button
                                type="button"
                                aria-label="Decrease split people"
                                onClick={() => setSplitCalcPeople((n) => Math.max(1, n - 1))}
                                className="h-8 w-8 font-bold text-[#182435] hover:bg-[#F5F7FA]"
                              >
                                -
                              </button>
                              <span className="w-8 text-center font-mono font-bold tabular-nums">
                                {splitCalcPeople}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase split people"
                                onClick={() => setSplitCalcPeople((n) => Math.min(20, n + 1))}
                                className="h-8 w-8 font-bold text-[#182435] hover:bg-[#F5F7FA]"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <p className="font-mono text-sm font-bold text-[#0E9F8A] tabular-nums">
                              {formatINR(
                                Math.ceil(
                                  activeCustomerTableSession.consolidatedTotal / splitCalcPeople
                                )
                              )}{' '}
                              per person
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowSplitBillModal(true)}
                              className="ve-focus-ring inline-flex items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0A8270]"
                            >
                              <Split className="h-3.5 w-3.5" aria-hidden="true" />
                              Split Bill
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowSessionBillModal(true)}
                              className="ve-focus-ring inline-flex items-center gap-1.5 rounded-lg bg-[#101B2D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17263D]"
                            >
                              <Printer className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
                              Print / Download Table Bill
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Restaurant Wi-Fi QR (ONLY revealed after 100% payment verification) */}
                    {(activeOrderToShow.paymentStatus === 'paid_awaiting_approval' ||
                      activeOrderToShow.paymentStatus === 'verified') &&
                      wifiSettings &&
                      wifiSettings.ssid && (
                        <div className="ve-card rounded-2xl border-[#0E9F8A]/35 p-5 sm:p-6">
                          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                            <div className="rounded-xl border border-[#E3E8F0] bg-white p-3 shrink-0 shadow-xs">
                              <QRCodeSVG
                                value={buildWifiQrString(
                                  wifiSettings.ssid,
                                  wifiSettings.password,
                                  wifiSettings.encryption,
                                  wifiSettings.hidden
                                )}
                                size={136}
                                level="M"
                                fgColor="#101B2D"
                              />
                            </div>
                            <div className="flex-1 text-center sm:text-left">
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E9F8A]">
                                <Wifi className="h-4 w-4" aria-hidden="true" />
                                <span>Complimentary Guest Access Unlocked</span>
                              </div>
                              <h3 className="mt-1 font-display text-lg font-bold text-[#182435]">
                                Scan to Connect to Restaurant Wi-Fi
                              </h3>
                              <p className="mt-1 text-xs leading-relaxed text-[#738094]">
                                Point your phone camera at this QR code to join automatically while your order is being prepared.
                              </p>

                              <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3 text-xs sm:grid-cols-2">
                                <div>
                                  <span className="text-[#738094]">Network (SSID):</span>{' '}
                                  <span className="font-mono font-bold text-[#182435]">
                                    {wifiSettings.ssid}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[#738094]">Password:</span>{' '}
                                  <span className="font-mono font-bold text-[#182435]">
                                    {wifiSettings.encryption === 'nopass'
                                      ? 'No Password'
                                      : wifiSettings.password}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                  </>
                ) : (
                  <div className="ve-card rounded-2xl p-8 text-center">
                    <p className="text-sm font-semibold text-[#182435]">
                      Select an order to track its live status
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile Bottom Cart CTA Bar */}
      {view === 'menu' && cartDetails.itemCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#1E2E4A] bg-[#101B2D]/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setView('checkout')}
            className="flex h-12 w-full items-center justify-between rounded-xl bg-[#0E9F8A] px-4 text-sm font-semibold text-white active:scale-[0.99] transition-transform shadow-sm"
          >
            <span className="font-mono tabular-nums">
              {cartDetails.itemCount} item{cartDetails.itemCount === 1 ? '' : 's'} ·{' '}
              {formatINR(cartDetails.totalAmount)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              Checkout
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

      {/* Dish Customization Modal (Size Variants & Extra Toppings) */}
      {customizingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmDishCustomization}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E3E8F0] bg-white shadow-xl"
          >
            <div className="relative">
              <DishVisual item={customizingItem} className="aspect-[16/9] w-full" />
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                aria-label="Close customization dialog"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#101B2D]/80 text-white hover:bg-[#101B2D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <VegIndicator dietary={customizingItem.dietary} />
                  <h3 className="font-display text-lg font-bold text-[#182435]">
                    {customizingItem.name}
                  </h3>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#738094]">
                  {customizingItem.description}
                </p>
              </div>

              {customizingItem.hasVariants &&
                customizingItem.variants &&
                customizingItem.variants.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#182435]">
                      Choose Size / Portion *
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {customizingItem.variants.map((variant) => {
                        const isSelected = selectedVariantId === variant.id;
                        const soldOut = variant.stockQty <= 0;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            disabled={soldOut}
                            onClick={() => setSelectedVariantId(variant.id)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                              soldOut
                                ? 'cursor-not-allowed border-[#E3E8F0] bg-[#F5F7FA] opacity-50'
                                : isSelected
                                ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#0A6E60]'
                                : 'border-[#E3E8F0] bg-white hover:bg-[#F5F7FA]'
                            }`}
                          >
                            <div>
                              <p className="text-xs font-bold text-[#182435]">
                                {variant.label}
                              </p>
                              <p className="text-[11px] text-[#738094]">
                                {soldOut ? 'Sold out' : `${variant.stockQty} available`}
                              </p>
                            </div>
                            <span className="font-mono text-xs font-bold text-[#182435] tabular-nums">
                              {formatINR(variant.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {customizingItem.toppings && customizingItem.toppings.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#182435]">
                    Add Extra Toppings (Optional)
                  </p>
                  <div className="divide-y divide-[#F0F3F7] rounded-xl border border-[#E3E8F0]">
                    {customizingItem.toppings.map((topping) => {
                      const checked = selectedToppingIds.includes(topping.id);
                      return (
                        <label
                          key={topping.id}
                          className="flex cursor-pointer items-center justify-between px-3.5 py-2.5 hover:bg-[#F5F7FA]"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedToppingIds((prev) =>
                                  prev.includes(topping.id)
                                    ? prev.filter((id) => id !== topping.id)
                                    : [...prev, topping.id]
                                )
                              }
                              className="h-4 w-4 rounded border-slate-300 text-[#0E9F8A]"
                            />
                            <VegIndicator dietary={topping.isVeg ? 'veg' : 'non_veg'} />
                            <span className="text-xs font-semibold text-[#182435]">
                              {topping.name}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#182435] tabular-nums">
                            +{formatINR(topping.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#182435]">
                  Special Dish Note (optional)
                </label>
                <input
                  type="text"
                  value={itemCustomNote}
                  onChange={(e) => setItemCustomNote(e.target.value)}
                  placeholder="e.g. Extra crisp, light sauce"
                  className="ve-focus-ring mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] px-3 text-xs text-[#182435]"
                />
              </div>

              {(() => {
                const chosenV = customizingItem.hasVariants
                  ? customizingItem.variants?.find((v) => v.id === selectedVariantId)
                  : undefined;
                const toppingsSum = (customizingItem.toppings ?? [])
                  .filter((t) => selectedToppingIds.includes(t.id))
                  .reduce((sum, t) => sum + t.price, 0);
                const totalUnit = (chosenV ? chosenV.price : customizingItem.price) + toppingsSum;
                return (
                  <button
                    type="submit"
                    className="ve-focus-ring flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A8270]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add to Cart · {formatINR(totalUnit)}
                  </button>
                );
              })()}
            </div>
          </form>
        </div>
      )}

      {/* Individual Order Bill Modal */}
      {billModalOrderId &&
        (() => {
          const ord = customerOrders.find((o) => o.id === billModalOrderId);
          if (!ord) return null;
          return (
            <OrderBillReceiptCard
              order={ord}
              restaurant={restaurant}
              isModal
              onClose={() => setBillModalOrderId(null)}
            />
          );
        })()}

      {/* Consolidated Table Session Bill Modal */}
      {showSessionBillModal && activeCustomerTableSession && (
        <SessionBillReceiptModal
          session={activeCustomerTableSession}
          orders={orders}
          restaurant={restaurant}
          onClose={() => setShowSessionBillModal(false)}
        />
      )}

      {/* Advanced Multi-Person Split Bill Modal */}
      {showSplitBillModal &&
        restaurant &&
        (() => {
          const targetSessionId =
            activeCustomerTableSession?.id ??
            activeOrderToShow?.sessionId ??
            activeOrderToShow?.id ??
            '';
          if (!targetSessionId) return null;
          const relatedOrders = activeCustomerTableSession
            ? orders.filter((o) =>
                activeCustomerTableSession.orderSummaries.some((s) => s.orderId === o.id)
              )
            : activeOrderToShow
            ? [activeOrderToShow]
            : [];
          if (relatedOrders.length === 0) return null;
          const existingSplit =
            splitBillSessions.find((s) => s.sessionId === targetSessionId) ?? null;
          const existingParts = existingSplit
            ? splitBillParticipants.filter((p) => p.splitBillId === existingSplit.id)
            : [];
          return (
            <SplitBillModal
              open={showSplitBillModal}
              onClose={() => setShowSplitBillModal(false)}
              orders={relatedOrders}
              sessionId={targetSessionId}
              tableId={activeCustomerTableSession?.tableId ?? activeOrderToShow?.tableId ?? 'direct'}
              tableNumber={activeCustomerTableSession?.tableNumber ?? activeOrderToShow?.tableNumber ?? 'Direct'}
              billNumber={
                activeOrderToShow ? resolveOrderBillNumber(activeOrderToShow) : `VE-${targetSessionId.slice(-6)}`
              }
              restaurant={restaurant}
              splitSession={existingSplit}
              splitParticipants={existingParts}
              onSaveAllocation={saveSplitAllocation}
              onSubmitPaymentClaim={submitParticipantPaymentClaim}
              onToast={(message, tone = 'success') => pushToast(tone, message)}
            />
          );
        })()}

      <ConfirmDialog
        open={confirmClearCart}
        title="Clear all items from your cart?"
        description="This removes all selected dishes from your current order draft."
        confirmLabel="Clear Cart"
        tone="danger"
        onCancel={() => setConfirmClearCart(false)}
        onConfirm={() => {
          clearCart();
          setConfirmClearCart(false);
          pushToast('info', 'Cart cleared.');
        }}
      />
    </div>
  );
}
