import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  History,
  ImagePlus,
  Layers,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { formatINR, useVendorEase } from '../context/VendorEaseContext';
import {
  BEVERAGE_CATEGORIES,
  isSafeApprovedLogoUrl,
} from '../data/indiaBeverageCatalogue';
import { filterSmartCatalogueVariants } from '../lib/beverageEngine';
import {
  BeverageCategory,
  BeverageContainerType,
  BeverageVariant,
  RestaurantBeverageInventoryItem,
  StockStatus,
} from '../types/vendorease';
import { BeverageBrandLogo } from './BeverageBrandLogo';
import { BeveragePackagingShowcase } from './BeveragePackagingShowcase';
import { ToastNotice } from './FeedbackPrimitives';

type CatalogueSubTab = 'browse' | 'my_menu' | 'custom_csv';

interface SmartDrinksCataloguePanelProps {
  onToast: (tone: ToastNotice['tone'], message: string) => void;
}

interface DraftActivationConfig {
  variant: BeverageVariant;
  sellingPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  isAvailable: boolean;
}

const CONTAINER_TYPES: BeverageContainerType[] = [
  'PET Bottle',
  'Can',
  'Glass Bottle',
  'Tetra Pak',
  'Pouch',
];

function BeverageStockBadge({ status }: { status: StockStatus }) {
  if (status === 'in_stock') {
    return (
      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        Available
      </span>
    );
  }
  if (status === 'low_stock') {
    return (
      <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap">
        Low Stock
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 whitespace-nowrap">
      Out of Stock
    </span>
  );
}

function getDefaultSuggestedPrice(packSize: string, category: BeverageCategory): string {
  const lower = packSize.toLowerCase();
  if (category === 'Energy Drinks') {
    if (lower.includes('350') || lower.includes('500')) return '125';
    return lower.includes('250') ? '125' : '60';
  }
  if (category === 'Water & Soda') {
    if (lower.includes('2 l')) return '35';
    if (lower.includes('1 l')) return '25';
    if (lower.includes('750')) return '30';
    return '20';
  }
  if (lower.includes('2 l') || lower.includes('2.25 l')) return '105';
  if (lower.includes('1.25 l')) return '75';
  if (lower.includes('1 l')) return '70';
  if (lower.includes('750')) return '45';
  if (lower.includes('600')) return '40';
  if (lower.includes('500')) return '45';
  if (lower.includes('300') || lower.includes('330') || lower.includes('350')) return '40';
  if (lower.includes('160') || lower.includes('200') || lower.includes('250')) return '25';
  return '40';
}

export function SmartDrinksCataloguePanel({ onToast }: SmartDrinksCataloguePanelProps) {
  const {
    isAdmin,
    restaurant,
    beverageBrands,
    beverageProducts,
    beverageVariants,
    beverageInventory,
    beverageStockHistory,
    activateBeverageVariants,
    updateBeverageInventoryItem,
    adjustBeverageStock,
    bulkAdjustBeverageStock,
    createCustomBeverageEntry,
    approveCustomBeverageEntry,
    importBeverageCatalogCsv,
    exportBeverageCatalogCsv,
  } = useVendorEase();

  const [subTab, setSubTab] = useState<CatalogueSubTab>('browse');

  // Browse Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<BeverageCategory | 'All'>('All');
  const [packSizeFilter, setPackSizeFilter] = useState<string>('All');
  const [brandFilterId, setBrandFilterId] = useState<string>('');
  const [popularOnly, setPopularOnly] = useState(false);

  // Selected variants for quick single or multi-variant add to restaurant menu
  const [selectedDrafts, setSelectedDrafts] = useState<Record<string, DraftActivationConfig>>({});
  const [savingActivation, setSavingActivation] = useState(false);

  // My Restaurant Menu filters & edits
  const [menuSearch, setMenuSearch] = useState('');
  const [menuStatusFilter, setMenuStatusFilter] = useState<'all' | 'low_out' | 'inactive'>('all');
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [qtyEdits, setQtyEdits] = useState<Record<string, string>>({});
  const [busyInvId, setBusyInvId] = useState<string | null>(null);
  const [showStockHistory, setShowStockHistory] = useState(true);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkDeltaValues, setBulkDeltaValues] = useState<Record<string, string>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Custom entry form
  const [customBrand, setCustomBrand] = useState('');
  const [customProduct, setCustomProduct] = useState('');
  const [customCategory, setCustomCategory] = useState<BeverageCategory>('Cold Drinks');
  const [customPackSize, setCustomPackSize] = useState('250 ml');
  const [customContainer, setCustomContainer] = useState<BeverageContainerType>('PET Bottle');
  const [customBarcode, setCustomBarcode] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customLogoUrl, setCustomLogoUrl] = useState('');
  const [customAlsoActivate, setCustomAlsoActivate] = useState(true);
  const [customPrice, setCustomPrice] = useState('35');
  const [customStock, setCustomStock] = useState('24');
  const [customThreshold, setCustomThreshold] = useState('6');
  const [savingCustom, setSavingCustom] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  // CSV Import
  const [csvDraft, setCsvDraft] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvReport, setCsvReport] = useState<string | null>(null);
  const logoUploadRef = useRef<HTMLInputElement | null>(null);
  const cardAssetUploadRef = useRef<HTMLInputElement | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{ kind: 'photo' | 'logo'; key: string; label: string } | null>(null);

  const assetStorageKey = `ve_authorized_drink_assets_${restaurant?.id || 'default'}`;
  const [authorizedAssets, setAuthorizedAssets] = useState<Record<string, { photo?: string; logo?: string }>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(assetStorageKey) : null;
      return raw ? (JSON.parse(raw) as Record<string, { photo?: string; logo?: string }>) : {};
    } catch {
      return {};
    }
  });

  const triggerCardAssetUpload = (kind: 'photo' | 'logo', key: string, label: string) => {
    setUploadTarget({ kind, key, label });
    cardAssetUploadRef.current?.click();
  };

  const handleCardAssetSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadTarget) return;
    if (!file.type.startsWith('image/')) {
      onToast('warning', 'Select a valid PNG, JPG, WEBP, or SVG image file.');
      return;
    }
    if (file.size > 300_000) {
      onToast('warning', 'Keep authorized brand image under 300 KB for smooth loading.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!isSafeApprovedLogoUrl(dataUrl)) {
        onToast('error', 'Unsupported or unsafe image format.');
        return;
      }
      setAuthorizedAssets((prev) => {
        const next = {
          ...prev,
          [uploadTarget.key]: {
            ...prev[uploadTarget.key],
            [uploadTarget.kind]: dataUrl,
          },
        };
        try {
          window.localStorage.setItem(assetStorageKey, JSON.stringify(next));
        } catch {
          // Storage full; keep in-memory state
        }
        return next;
      });
      onToast('success', `Saved authorized ${uploadTarget.kind} for ${uploadTarget.label}.`);
      setUploadTarget(null);
    };
    reader.readAsDataURL(file);
  };

  const brandsById = useMemo(() => {
    const map = new Map<string, (typeof beverageBrands)[number]>();
    for (const b of beverageBrands) map.set(b.id, b);
    return map;
  }, [beverageBrands]);

  const inventoryByVariantId = useMemo(() => {
    const map = new Map<string, RestaurantBeverageInventoryItem>();
    for (const inv of beverageInventory) {
      map.set(inv.variantId, inv);
    }
    return map;
  }, [beverageInventory]);

  const availablePackSizes = useMemo(() => {
    const set = new Set<string>();
    for (const v of beverageVariants) {
      if (v.packSize) set.add(v.packSize);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [beverageVariants]);

  const filteredVariants = useMemo(
    () =>
      filterSmartCatalogueVariants({
        variants: beverageVariants,
        brandsById,
        searchQuery,
        categoryFilter,
        packSizeFilter,
        brandFilterId,
        popularOnly,
      }),
    [
      beverageVariants,
      brandsById,
      searchQuery,
      categoryFilter,
      packSizeFilter,
      brandFilterId,
      popularOnly,
    ]
  );

  // Group filtered variants by productId so each drink card shows Brand Logo + Photo + Selectable Variants cleanly
  const groupedProducts = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string;
        brandId: string;
        brandName: string;
        productName: string;
        category: BeverageCategory;
        description: string;
        logoUrl: string;
        logoStatus: BeverageVariant['logoStatus'];
        productImageUrl: string;
        approvalStatus: BeverageVariant['approvalStatus'];
        accentHex: string;
        isPopular: boolean;
        variants: BeverageVariant[];
      }
    >();

    for (const v of filteredVariants) {
      const existing = map.get(v.productId);
      const brand = brandsById.get(v.brandId);
      if (existing) {
        existing.variants.push(v);
      } else {
        map.set(v.productId, {
          productId: v.productId,
          brandId: v.brandId,
          brandName: v.brandName,
          productName: v.productName,
          category: v.category,
          description: v.description,
          logoUrl: v.logoUrl,
          logoStatus: v.logoStatus,
          productImageUrl: v.productImageUrl,
          approvalStatus: v.approvalStatus,
          accentHex: brand?.brandAccentHex || '#101B2D',
          isPopular: Boolean(brand?.isPopular),
          variants: [v],
        });
      }
    }
    return Array.from(map.values());
  }, [filteredVariants, brandsById]);

  const lowOrOutBeverages = useMemo(
    () =>
      beverageInventory.filter(
        (b) => b.stockStatus === 'low_stock' || b.stockStatus === 'out_of_stock'
      ),
    [beverageInventory]
  );

  const filteredMenuInventory = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return beverageInventory.filter((item) => {
      if (menuStatusFilter === 'low_out' && item.stockStatus === 'in_stock') return false;
      if (menuStatusFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      return `${item.brandName} ${item.productName} ${item.packSize} ${item.category} ${item.barcodeGtin}`
        .toLowerCase()
        .includes(q);
    });
  }, [beverageInventory, menuSearch, menuStatusFilter]);

  const pendingCustomItems = useMemo(
    () => [
      ...beverageBrands
        .filter((b) => b.approvalStatus === 'custom_pending')
        .map((b) => ({
          kind: 'brand' as const,
          id: b.id,
          label: `${b.name} (Brand)`,
          meta: b.primaryCategory,
          restId: b.ownerRestaurantId || '—',
        })),
      ...beverageProducts
        .filter((p) => p.approvalStatus === 'custom_pending')
        .map((p) => ({
          kind: 'product' as const,
          id: p.id,
          label: `${p.brandName} · ${p.name}`,
          meta: p.category,
          restId: p.ownerRestaurantId || '—',
        })),
      ...beverageVariants
        .filter((v) => v.approvalStatus === 'custom_pending')
        .map((v) => ({
          kind: 'variant' as const,
          id: v.id,
          label: `${v.brandName} · ${v.productName} (${v.packSize})`,
          meta: `${v.category} · ${v.containerType}`,
          restId: v.ownerRestaurantId || '—',
        })),
    ],
    [beverageBrands, beverageProducts, beverageVariants]
  );

  const toggleVariantSelection = (variant: BeverageVariant) => {
    setSelectedDrafts((prev) => {
      if (prev[variant.id]) {
        const next = { ...prev };
        delete next[variant.id];
        return next;
      }
      const existingInv = inventoryByVariantId.get(variant.id);
      return {
        ...prev,
        [variant.id]: {
          variant,
          sellingPrice: existingInv
            ? String(existingInv.sellingPrice)
            : getDefaultSuggestedPrice(variant.packSize, variant.category),
          stockQty: existingInv ? String(existingInv.stockQty) : '24',
          lowStockThreshold: existingInv ? String(existingInv.lowStockThreshold) : '6',
          isAvailable: existingInv ? existingInv.isAvailable : true,
        },
      };
    });
  };

  const selectedList = Object.values(selectedDrafts);

  const handleActivateSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedList.length === 0) return;
    setSavingActivation(true);
    try {
      const payload = selectedList.map((d) => ({
        variant: d.variant,
        sellingPrice: Number.parseFloat(d.sellingPrice) || 0,
        stockQty: Number.parseInt(d.stockQty, 10) || 0,
        lowStockThreshold: Number.parseInt(d.lowStockThreshold, 10) || 0,
        isAvailable: d.isAvailable,
      }));
      const res = await activateBeverageVariants(payload);
      setSelectedDrafts({});
      onToast(
        'success',
        `Saved ${res.activatedCount} beverage variant(s) to ${
          restaurant?.name || 'restaurant'
        } menu & stock.`
      );
      setSubTab('my_menu');
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Unable to save selected beverages.'
      );
    } finally {
      setSavingActivation(false);
    }
  };

  const handleSaveMenuRowPrice = async (item: RestaurantBeverageInventoryItem) => {
    const raw = priceEdits[item.id];
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onToast('error', 'Enter a valid selling price above ₹0.');
      return;
    }
    setBusyInvId(item.id);
    try {
      await updateBeverageInventoryItem(item.id, { sellingPrice: parsed });
      setPriceEdits((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      onToast('success', `Updated selling price for ${item.brandName} ${item.packSize} to ${formatINR(parsed)}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update price.');
    } finally {
      setBusyInvId(null);
    }
  };

  const handleApplyExactStock = async (item: RestaurantBeverageInventoryItem) => {
    const raw = qtyEdits[item.id];
    if (raw === undefined || raw.trim() === '') return;
    const nextQty = Math.max(0, Number.parseInt(raw, 10) || 0);
    setBusyInvId(item.id);
    try {
      await adjustBeverageStock(
        item.id,
        nextQty,
        nextQty > item.stockQty ? 'add_stock' : 'manual_adjustment'
      );
      setQtyEdits((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      onToast(
        nextQty === 0 ? 'warning' : 'success',
        nextQty === 0
          ? `${item.brandName} ${item.packSize} set to 0 and marked Out of Stock.`
          : `${item.brandName} ${item.packSize} stock updated to ${nextQty}.`
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update stock.');
    } finally {
      setBusyInvId(null);
    }
  };

  const handleBulkSave = async () => {
    const entries = Object.entries(bulkDeltaValues)
      .filter(([, val]) => val.trim() !== '')
      .map(([invId, val]) => {
        const item = beverageInventory.find((b) => b.id === invId);
        const nextQty = Math.max(0, Number.parseInt(val, 10) || 0);
        return {
          inventoryId: invId,
          nextQty,
          reason: (nextQty > (item?.stockQty ?? 0)
            ? 'add_stock'
            : 'manual_adjustment') as 'add_stock' | 'manual_adjustment',
          note: 'Bulk inventory update by owner',
        };
      });

    if (entries.length === 0) {
      setBulkMode(false);
      return;
    }

    setSavingBulk(true);
    try {
      const count = await bulkAdjustBeverageStock(entries);
      setBulkDeltaValues({});
      setBulkMode(false);
      onToast('success', `Bulk updated ${count} beverage stock record(s).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleLogoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 140 * 1024) {
      setCustomError('Please upload a clean brand logo under 140 KB (SVG/PNG/WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && isSafeApprovedLogoUrl(reader.result)) {
        setCustomLogoUrl(reader.result);
        setCustomError(null);
      } else {
        setCustomError('Invalid or oversized image format.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    setSavingCustom(true);
    try {
      const res = await createCustomBeverageEntry({
        brandName: customBrand,
        productName: customProduct,
        category: customCategory,
        packSize: customPackSize,
        containerType: customContainer,
        barcodeGtin: customBarcode,
        description: customDescription,
        logoUrl: customLogoUrl,
        alsoActivate: customAlsoActivate,
        sellingPrice: Number.parseFloat(customPrice) || 0,
        initialStock: Number.parseInt(customStock, 10) || 0,
        lowStockThreshold: Number.parseInt(customThreshold, 10) || 6,
      });
      setCustomBrand('');
      setCustomProduct('');
      setCustomBarcode('');
      setCustomDescription('');
      setCustomLogoUrl('');
      onToast(
        'success',
        res.activated
          ? `Added "${res.variant.brandName} ${res.variant.packSize}" & activated on your menu.`
          : `Added "${res.variant.brandName} ${res.variant.packSize}" to your restaurant catalogue.`
      );
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Unable to add custom beverage.');
    } finally {
      setSavingCustom(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportBeverageCatalogCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vendorease-india-beverages-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', 'Exported India Smart Drinks Catalogue to CSV.');
  };

  const handleImportCsv = async () => {
    if (!csvDraft.trim()) return;
    setImportingCsv(true);
    setCsvReport(null);
    try {
      const res = await importBeverageCatalogCsv(csvDraft);
      const summary = `Imported ${res.importedCount} row(s), skipped ${res.skippedDuplicates} duplicate(s)${
        res.errors.length > 0 ? `, ${res.errors.length} error(s)` : ''
      }.`;
      setCsvReport(
        res.errors.length > 0 ? `${summary} First error: ${res.errors[0]}` : summary
      );
      if (res.importedCount > 0) {
        onToast('success', summary);
      } else if (res.errors.length > 0) {
        onToast('warning', summary);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CSV import failed.';
      setCsvReport(msg);
      onToast('error', msg);
    } finally {
      setImportingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Overview Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0E9F8A]">
            Master India Beverage Catalogue · Auto-Select &amp; Stock Control
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#182435]">
            Smart Drinks Catalogue
          </h1>
          <p className="mt-1 text-sm text-[#738094]">
            Browse{' '}
            <span className="font-mono font-semibold text-[#182435] tabular-nums">
              {beverageBrands.length}
            </span>{' '}
            brands &amp;{' '}
            <span className="font-mono font-semibold text-[#182435] tabular-nums">
              {beverageVariants.length}
            </span>{' '}
            verified pack sizes, pick variants, and set only selling price &amp; stock for{' '}
            <span className="font-semibold text-[#182435]">{restaurant?.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-[#E3E8F0] bg-white px-3.5 py-2 text-xs shadow-2xs">
            <span className="text-[#738094]">Active on Menu: </span>
            <span className="font-mono font-bold text-[#0E9F8A] tabular-nums">
              {beverageInventory.filter((b) => b.isActive).length}
            </span>
          </div>
          {lowOrOutBeverages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSubTab('my_menu');
                setMenuStatusFilter('low_out');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{lowOrOutBeverages.length}</span>{' '}
              Low / Out of Stock
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E3E8F0] pb-3">
        <button
          type="button"
          onClick={() => setSubTab('browse')}
          className={`ve-focus-ring inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === 'browse'
              ? 'bg-[#101B2D] text-white shadow-xs'
              : 'border border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
          }`}
        >
          <Sparkles className="h-4 w-4 text-[#D9AD63]" aria-hidden="true" />
          Browse India Catalogue ({beverageVariants.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('my_menu')}
          className={`ve-focus-ring inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === 'my_menu'
              ? 'bg-[#0E9F8A] text-white shadow-xs'
              : 'border border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
          }`}
        >
          <PackageCheck className="h-4 w-4" aria-hidden="true" />
          My Restaurant Beverages ({beverageInventory.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('custom_csv')}
          className={`ve-focus-ring inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            subTab === 'custom_csv'
              ? 'bg-[#101B2D] text-white shadow-xs'
              : 'border border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
          }`}
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
          Custom Drinks, Logos &amp; CSV
          {isAdmin && pendingCustomItems.length > 0 && (
            <span className="rounded bg-[#D9AD63] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#101B2D]">
              {pendingCustomItems.length}
            </span>
          )}
        </button>
      </div>

      {/* ================= SUB-TAB 1: BROWSE & AUTO-SELECT ================= */}
      {subTab === 'browse' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left / Main Catalogue Browser */}
          <div className={`${selectedList.length > 0 ? 'xl:col-span-8' : 'xl:col-span-12'} space-y-4`}>
            {/* Search & Filters Card */}
            <div className="ve-card rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="relative md:col-span-6">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738094]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Coca-Cola, Thums Up, Sting, Red Bull, 500 ml..."
                    aria-label="Search India beverage catalogue"
                    className="h-11 w-full rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/70 pl-9 pr-3 text-sm text-[#182435] placeholder:text-[#738094] focus:border-[#0E9F8A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <select
                    aria-label="Filter by pack size"
                    value={packSizeFilter}
                    onChange={(e) => setPackSizeFilter(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#E3E8F0] bg-white px-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                  >
                    <option value="All">All Pack Sizes</option>
                    {availablePackSizes.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPopularOnly((v) => !v)}
                    className={`h-11 flex-1 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      popularOnly
                        ? 'border-[#D9AD63] bg-[#FBF5E8] text-[#8A6118]'
                        : 'border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    {popularOnly ? 'Showing Popular Brands' : 'Popular India Brands'}
                  </button>
                  {(searchQuery || categoryFilter !== 'All' || packSizeFilter !== 'All' || brandFilterId || popularOnly) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('All');
                        setPackSizeFilter('All');
                        setBrandFilterId('');
                        setPopularOnly(false);
                      }}
                      className="h-11 rounded-xl border border-[#E3E8F0] px-3 text-xs font-medium text-[#738094] hover:text-[#182435]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Category Filter Bar */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(['All', ...BEVERAGE_CATEGORIES] as const).map((cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#0E9F8A] text-white'
                          : 'bg-[#F5F7FA] text-[#182435] hover:bg-[#E3E8F0]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hidden file input for owner-uploaded authorized brand packaging photos & logos */}
            <input
              ref={cardAssetUploadRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={handleCardAssetSelected}
            />

            {/* Authentic Image Notice */}
            <div className="flex items-start gap-2.5 rounded-xl border border-[#D9AD63]/50 bg-[#FBF5E8] px-3.5 py-2.5 text-xs text-[#6B4A10]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B47D22]" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong>Authentic Brand Imagery Policy:</strong> Cards use large{' '}
                <code className="rounded bg-white/70 px-1 font-mono text-[11px]">4:3</code> packaging slots matching the Food Catalogue. Missing official brand photos show an honest placeholder instead of fake logos or reused generic pictures — click <strong>Photo</strong> or <strong>Logo</strong> on any card to upload authorized assets.
              </p>
            </div>

            {/* Product Cards Grid (Large 4:3 Cards Matching Ready-Made Food Catalogue) */}
            {groupedProducts.length === 0 ? (
              <div className="ve-card rounded-2xl p-10 text-center">
                <p className="text-base font-semibold text-[#182435]">
                  No beverages matched your filters
                </p>
                <p className="mt-1 text-sm text-[#738094]">
                  Reset filters or add a missing local brand / pack size from Custom Drinks.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab('custom_csv')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A8270]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Custom Beverage / Pack Size
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {groupedProducts.map((group) => {
                  const overridePhoto = authorizedAssets[group.productId]?.photo;
                  const overrideLogo = authorizedAssets[group.brandId]?.logo;
                  const effectivePhoto = overridePhoto || group.productImageUrl;
                  const effectiveLogo = overrideLogo || group.logoUrl;
                  const effectiveLogoStatus = overrideLogo
                    ? 'custom_uploaded'
                    : effectiveLogo
                    ? group.logoStatus
                    : 'brand_fallback';
                  const primaryContainer = group.variants[0]?.containerType || 'PET Bottle';
                  const packRangeLabel =
                    group.variants.length > 1
                      ? `${group.variants[0].packSize} – ${group.variants[group.variants.length - 1].packSize}`
                      : group.variants[0]?.packSize || '';

                  return (
                  <article
                    key={group.productId}
                    className="ve-card flex flex-col justify-between overflow-hidden rounded-2xl transition-shadow hover:shadow-md"
                  >
                    <div>
                      <BeveragePackagingShowcase
                        brandName={group.brandName}
                        productName={group.productName}
                        category={group.category}
                        accentHex={group.accentHex}
                        containerType={primaryContainer}
                        packSizesLabel={packRangeLabel}
                        logoUrl={effectiveLogo}
                        logoStatus={effectiveLogoStatus}
                        productImageUrl={effectivePhoto}
                        onUploadPhoto={() => triggerCardAssetUpload('photo', group.productId, group.productName)}
                        onUploadLogo={() => triggerCardAssetUpload('logo', group.brandId, group.brandName)}
                      />

                      <div className="p-4 pb-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0E9F8A]">
                            {group.brandName}
                          </span>
                          <span className="text-[11px] text-[#738094]">
                            · {group.variants.length} pack{group.variants.length > 1 ? 's' : ''}
                          </span>
                        </div>
                        <h3 className="mt-0.5 font-display text-base font-bold text-[#182435] leading-snug">
                          {group.productName}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs text-[#738094]">
                          {group.description}
                        </p>
                      </div>

                      <div className="px-4 pb-3 pt-1">
                      <div className="space-y-1.5 border-t border-[#F0F3F7] pt-3">
                        {group.variants.map((variant) => {
                          const isSelected = Boolean(selectedDrafts[variant.id]);
                          const activeInv = inventoryByVariantId.get(variant.id);
                          return (
                            <div
                              key={variant.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                                isSelected
                                  ? 'border-[#0E9F8A] bg-[#DDF5EF]/45'
                                  : 'border-[#E3E8F0] bg-[#F5F7FA]/55 hover:bg-white'
                              }`}
                            >
                              <label className="flex flex-1 cursor-pointer items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleVariantSelection(variant)}
                                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0E9F8A] focus:ring-[#0E9F8A]"
                                />
                                <span className="font-mono font-bold text-[#182435] whitespace-nowrap">
                                  {variant.packSize}
                                </span>
                                <span className="truncate text-[#738094]">
                                  {variant.containerType}
                                </span>
                              </label>

                              <div className="flex items-center gap-2 shrink-0">
                                {activeInv ? (
                                  <span className="font-mono text-[11px] font-semibold text-[#0E9F8A] tabular-nums">
                                    On Menu · {formatINR(activeInv.sellingPrice)} (
                                    {activeInv.stockQty})
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => toggleVariantSelection(variant)}
                                    className="rounded-lg border border-[#E3E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#182435] hover:border-[#0E9F8A] hover:text-[#0E9F8A]"
                                  >
                                    {isSelected ? 'Selected' : 'Select'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        </div>
                      </div>
                    </div>
                  </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Panel: Auto-Populated Activation Form (Shows whenever 1+ variants selected) */}
          {selectedList.length > 0 && (
            <aside className="xl:col-span-4">
              <form
                onSubmit={handleActivateSelected}
                className="sticky top-20 rounded-2xl border border-[#0E9F8A]/35 bg-white p-5 shadow-lg space-y-4"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[#F0F3F7] pb-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0E9F8A]">
                      Auto-Populated Metadata
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#182435]">
                      Add {selectedList.length} Drink{selectedList.length > 1 ? 's' : ''} to Menu
                    </h2>
                    <p className="mt-0.5 text-xs text-[#738094]">
                      Enter selling price &amp; initial stock only. Brand, logo &amp; pack details are locked from the master catalogue.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDrafts({})}
                    aria-label="Clear selected variants"
                    className="rounded-lg p-1.5 text-[#738094] hover:bg-[#F5F7FA] hover:text-[#182435]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {selectedList.map((draft) => (
                    <div
                      key={draft.variant.id}
                      className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/75 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BeverageBrandLogo
                            brandName={draft.variant.brandName}
                            logoUrl={draft.variant.logoUrl}
                            logoStatus={draft.variant.logoStatus}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#182435]">
                              {draft.variant.productName}
                            </p>
                            <p className="text-[11px] text-[#738094]">
                              {draft.variant.brandName} · {draft.variant.packSize} ·{' '}
                              {draft.variant.containerType}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleVariantSelection(draft.variant)}
                          className="text-xs text-[#738094] hover:text-red-600"
                          aria-label={`Remove ${draft.variant.packSize}`}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="block">
                          <span className="text-[11px] font-medium text-[#738094]">
                            Price (₹)
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={100000}
                            step="1"
                            required
                            value={draft.sellingPrice}
                            onChange={(e) =>
                              setSelectedDrafts((prev) => ({
                                ...prev,
                                [draft.variant.id]: {
                                  ...draft,
                                  sellingPrice: e.target.value,
                                },
                              }))
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E3E8F0] bg-white px-2.5 font-mono text-xs font-bold text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-[#738094]">
                            Initial Stock
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100000}
                            required
                            value={draft.stockQty}
                            onChange={(e) =>
                              setSelectedDrafts((prev) => ({
                                ...prev,
                                [draft.variant.id]: {
                                  ...draft,
                                  stockQty: e.target.value,
                                },
                              }))
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E3E8F0] bg-white px-2.5 font-mono text-xs font-bold text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-[#738094]">
                            Low Alert At
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            required
                            value={draft.lowStockThreshold}
                            onChange={(e) =>
                              setSelectedDrafts((prev) => ({
                                ...prev,
                                [draft.variant.id]: {
                                  ...draft,
                                  lowStockThreshold: e.target.value,
                                },
                              }))
                            }
                            className="mt-1 h-9 w-full rounded-lg border border-[#E3E8F0] bg-white px-2.5 font-mono text-xs font-bold text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                          />
                        </label>
                      </div>

                      <label className="flex items-center gap-2 text-xs text-[#182435]">
                        <input
                          type="checkbox"
                          checked={draft.isAvailable}
                          onChange={(e) =>
                            setSelectedDrafts((prev) => ({
                              ...prev,
                              [draft.variant.id]: {
                                ...draft,
                                isAvailable: e.target.checked,
                              },
                            }))
                          }
                          className="h-3.5 w-3.5 rounded text-[#0E9F8A]"
                        />
                        Available immediately to customers
                      </label>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={savingActivation}
                  className="ve-focus-ring flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#0A8270] disabled:opacity-60 transition-colors"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {savingActivation
                    ? 'Saving to Restaurant Menu...'
                    : `Save ${selectedList.length} Item${
                        selectedList.length > 1 ? 's' : ''
                      } to My Menu`}
                </button>
              </form>
            </aside>
          )}
        </div>
      )}

      {/* ================= SUB-TAB 2: MY RESTAURANT BEVERAGES & STOCK HISTORY ================= */}
      {subTab === 'my_menu' && (
        <div className="space-y-5">
          {/* Action & Filter Bar */}
          <div className="ve-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="flex flex-wrap flex-1 items-center gap-2.5 min-w-[240px]">
              <div className="relative flex-1 max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738094]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search active restaurant drinks..."
                  className="h-10 w-full rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/70 pl-9 pr-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:bg-white focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter restaurant beverage inventory"
                value={menuStatusFilter}
                onChange={(e) =>
                  setMenuStatusFilter(e.target.value as 'all' | 'low_out' | 'inactive')
                }
                className="h-10 rounded-xl border border-[#E3E8F0] bg-white px-3 text-xs font-semibold text-[#182435]"
              >
                <option value="all">All Activated ({beverageInventory.length})</option>
                <option value="low_out">
                  Low / Out of Stock ({lowOrOutBeverages.length})
                </option>
                <option value="inactive">
                  Disabled SKUs ({beverageInventory.filter((b) => !b.isActive).length})
                </option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkMode((b) => !b)}
                className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  bulkMode
                    ? 'border-[#101B2D] bg-[#101B2D] text-white'
                    : 'border-[#E3E8F0] bg-white text-[#182435] hover:bg-[#F5F7FA]'
                }`}
              >
                {bulkMode ? 'Cancel Bulk Update' : 'Bulk Stock Update'}
              </button>
              {bulkMode && (
                <button
                  type="button"
                  disabled={savingBulk}
                  onClick={() => void handleBulkSave()}
                  className="min-h-[40px] rounded-xl bg-[#0E9F8A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0A8270] disabled:opacity-60"
                >
                  {savingBulk ? 'Saving...' : 'Save Bulk Changes'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubTab('browse')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0E9F8A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0A8270]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Drinks
              </button>
            </div>
          </div>

          {beverageInventory.length === 0 ? (
            <div className="ve-card rounded-2xl p-10 text-center">
              <p className="text-base font-semibold text-[#182435]">
                No packaged beverages activated yet for {restaurant?.name}
              </p>
              <p className="mt-1 text-sm text-[#738094]">
                Browse the India Smart Drinks Catalogue to pick brands, select pack sizes, and set your selling price &amp; stock.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('browse')}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0E9F8A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0A8270]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Browse Smart Drinks Catalogue
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredMenuInventory.map((item) => {
                const draftPrice = priceEdits[item.id] ?? String(item.sellingPrice);
                const draftQty = qtyEdits[item.id] ?? String(item.stockQty);
                const isBusy = busyInvId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`ve-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 ${
                      !item.isActive ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-[230px] flex-1">
                      <BeverageBrandLogo
                        brandName={item.brandName}
                        logoUrl={item.logoUrl}
                        logoStatus={item.logoStatus}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm font-bold text-[#182435]">
                            {item.productName}
                          </h3>
                          <BeverageStockBadge status={item.stockStatus} />
                          {!item.isActive && (
                            <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              Hidden from Menu
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#738094]">
                          {item.brandName} · <strong className="text-[#182435]">{item.packSize}</strong> ·{' '}
                          {item.containerType} · {item.category}
                        </p>
                      </div>
                    </div>

                    {/* Price Control */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-[#738094]">₹</span>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        aria-label={`Selling price for ${item.brandName} ${item.packSize}`}
                        value={draftPrice}
                        onChange={(e) =>
                          setPriceEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="h-9 w-20 rounded-lg border border-[#E3E8F0] bg-[#F5F7FA] px-2 font-mono text-xs font-bold text-[#182435]"
                      />
                      {priceEdits[item.id] !== undefined &&
                        Number.parseFloat(priceEdits[item.id]) !== item.sellingPrice && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveMenuRowPrice(item)}
                            className="rounded-lg bg-[#101B2D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#17263D]"
                          >
                            Save ₹
                          </button>
                        )}
                    </div>

                    {/* Stock Controls */}
                    {bulkMode ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#738094]">New Qty:</span>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          placeholder={String(item.stockQty)}
                          value={bulkDeltaValues[item.id] ?? ''}
                          onChange={(e) =>
                            setBulkDeltaValues((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="h-9 w-20 rounded-lg border border-[#0E9F8A] bg-white px-2.5 font-mono text-xs font-bold text-[#182435]"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center rounded-lg border border-[#E3E8F0] bg-white">
                          <button
                            type="button"
                            disabled={isBusy || item.stockQty <= 0}
                            aria-label={`Decrease stock for ${item.brandName} ${item.packSize}`}
                            onClick={() =>
                              void adjustBeverageStock(
                                item.id,
                                Math.max(0, item.stockQty - 1),
                                'remove_stock'
                              )
                            }
                            className="flex h-9 w-9 items-center justify-center text-sm font-bold text-[#182435] hover:bg-[#F5F7FA] disabled:opacity-40"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={100000}
                            aria-label={`Stock count for ${item.brandName} ${item.packSize}`}
                            value={draftQty}
                            onChange={(e) =>
                              setQtyEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            className="h-9 w-14 border-x border-[#E3E8F0] text-center font-mono text-xs font-bold text-[#182435] tabular-nums focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Increase stock for ${item.brandName} ${item.packSize}`}
                            onClick={() =>
                              void adjustBeverageStock(
                                item.id,
                                item.stockQty + 1,
                                'add_stock'
                              )
                            }
                            className="flex h-9 w-9 items-center justify-center text-sm font-bold text-[#182435] hover:bg-[#F5F7FA] disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>

                        {qtyEdits[item.id] !== undefined &&
                          Number.parseInt(qtyEdits[item.id], 10) !== item.stockQty && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApplyExactStock(item)}
                              className="rounded-lg bg-[#0E9F8A] px-2.5 py-1.5 text-[11px] font-bold text-white"
                            >
                              Set Qty
                            </button>
                          )}

                        <button
                          type="button"
                          disabled={isBusy || item.stockQty === 0}
                          onClick={() =>
                            void adjustBeverageStock(
                              item.id,
                              item.stockQty,
                              item.isAvailable ? 'marked_out_of_stock' : 'marked_available',
                              undefined,
                              !item.isAvailable
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            item.isAvailable
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                          }`}
                        >
                          {item.isAvailable ? 'Available' : 'Out of Stock'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void updateBeverageInventoryItem(item.id, {
                              isActive: !item.isActive,
                            })
                          }
                          className="rounded-lg border border-[#E3E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#738094] hover:text-[#182435]"
                        >
                          {item.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Beverage Stock History Audit Log */}
          <section className="ve-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#F0F3F7] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#182435]">
                  Beverage Stock History Log ({beverageStockHistory.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowStockHistory((v) => !v)}
                className="text-xs font-semibold text-[#0E9F8A] hover:text-[#0A8270]"
              >
                {showStockHistory ? 'Hide History' : 'Show History'}
              </button>
            </div>

            {showStockHistory && (
              <div className="overflow-x-auto">
                {beverageStockHistory.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#738094]">
                    Stock additions, order deductions, price edits, and out-of-stock updates appear here in real time.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F5F7FA] text-[#738094]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Time</th>
                        <th className="px-4 py-2.5 font-semibold">Drink &amp; Pack</th>
                        <th className="px-4 py-2.5 font-semibold">Updated By</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Prev</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Change</th>
                        <th className="px-4 py-2.5 text-right font-semibold">New Qty</th>
                        <th className="px-4 py-2.5 font-semibold">Reason &amp; Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F3F7]">
                      {beverageStockHistory.slice(0, 40).map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#F5F7FA]/60">
                          <td className="px-4 py-2.5 whitespace-nowrap text-[#738094]">
                            {new Date(entry.createdAt).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#182435]">
                            {entry.brandName} · {entry.packSize}
                          </td>
                          <td className="px-4 py-2.5 text-[#738094]">
                            {entry.changedByName} ({entry.changedByRole})
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#738094]">
                            {entry.previousQty}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                              entry.changeQty < 0
                                ? 'text-red-700'
                                : entry.changeQty > 0
                                ? 'text-[#0E9F8A]'
                                : 'text-[#738094]'
                            }`}
                          >
                            {entry.changeQty > 0 ? `+${entry.changeQty}` : entry.changeQty}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#182435]">
                            {entry.newQty}
                          </td>
                          <td className="px-4 py-2.5 text-[#738094]">
                            {entry.orderNumber ? `${entry.orderNumber} · ` : ''}
                            {entry.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= SUB-TAB 3: CUSTOM DRINKS, LOGOS & CSV ================= */}
      {subTab === 'custom_csv' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Custom Brand / Drink / Pack Size Form */}
          <form onSubmit={handleCreateCustomSubmit} className="ve-card rounded-2xl p-5 space-y-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0E9F8A]">
                Custom Entry · Isolated to {restaurant?.name}
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-[#182435]">
                Add Local Brand, Missing Drink, or Pack Size
              </h2>
              <p className="mt-1 text-xs text-[#738094]">
                Automatically checks for duplicates before saving. You can upload an authentic brand logo image or use the crisp typographic monogram fallback.
              </p>
            </div>

            {customError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                {customError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-[#182435]">Brand Name *</span>
                <input
                  type="text"
                  required
                  value={customBrand}
                  onChange={(e) => setCustomBrand(e.target.value)}
                  placeholder="e.g. Lahori Zeera"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] px-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#182435]">Product Name *</span>
                <input
                  type="text"
                  required
                  value={customProduct}
                  onChange={(e) => setCustomProduct(e.target.value)}
                  placeholder="e.g. Lahori Zeera Masala Soda"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] px-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#182435]">Category *</span>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as BeverageCategory)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] bg-white px-3 text-sm text-[#182435]"
                >
                  {BEVERAGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#182435]">Pack Size *</span>
                <input
                  type="text"
                  required
                  value={customPackSize}
                  onChange={(e) => setCustomPackSize(e.target.value)}
                  placeholder="e.g. 200 ml"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] px-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#182435]">Container Type</span>
                <select
                  value={customContainer}
                  onChange={(e) => setCustomContainer(e.target.value as BeverageContainerType)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] bg-white px-3 text-sm text-[#182435]"
                >
                  {CONTAINER_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#182435]">
                  Barcode / GTIN (Optional)
                </span>
                <input
                  type="text"
                  value={customBarcode}
                  onChange={(e) => setCustomBarcode(e.target.value)}
                  placeholder="8–14 digits (optional)"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] px-3 font-mono text-sm text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-[#182435]">Description</span>
              <input
                type="text"
                value={customDescription}
                onChange={(e) => setCustomDescription(e.target.value)}
                placeholder="Short tasting or serve description"
                className="mt-1 h-10 w-full rounded-xl border border-[#E3E8F0] px-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:outline-none"
              />
            </label>

            {/* Brand Logo Upload / Safe URL */}
            <div className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/75 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#182435]">
                  Brand Logo (Optional · Official Asset Only)
                </span>
                <button
                  type="button"
                  onClick={() => logoUploadRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E3E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#182435] hover:border-[#0E9F8A]"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload Logo
                </button>
                <input
                  ref={logoUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoFileSelected}
                  className="hidden"
                />
              </div>
              <div className="flex items-center gap-3">
                <BeverageBrandLogo
                  brandName={customBrand || 'New Brand'}
                  logoUrl={customLogoUrl}
                  logoStatus={customLogoUrl ? 'custom_uploaded' : 'brand_fallback'}
                  size="sm"
                />
                <input
                  type="text"
                  value={customLogoUrl}
                  onChange={(e) => setCustomLogoUrl(e.target.value)}
                  placeholder="https://... or upload official brand logo (leave blank for monogram)"
                  className="h-9 flex-1 rounded-lg border border-[#E3E8F0] bg-white px-2.5 text-xs text-[#182435]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#E3E8F0] p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#182435]">
                <input
                  type="checkbox"
                  checked={customAlsoActivate}
                  onChange={(e) => setCustomAlsoActivate(e.target.checked)}
                  className="h-4 w-4 rounded text-[#0E9F8A]"
                />
                Activate on My Restaurant Menu immediately
              </label>
              {customAlsoActivate && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-[#738094]">Selling Price (₹)</span>
                    <input
                      type="number"
                      min={1}
                      value={customPrice}
                      onChange={(e) => setCustomPrice(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#E3E8F0] px-2 font-mono text-xs font-bold"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-[#738094]">Initial Stock</span>
                    <input
                      type="number"
                      min={0}
                      value={customStock}
                      onChange={(e) => setCustomStock(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#E3E8F0] px-2 font-mono text-xs font-bold"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-[#738094]">Low Alert</span>
                    <input
                      type="number"
                      min={0}
                      value={customThreshold}
                      onChange={(e) => setCustomThreshold(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-[#E3E8F0] px-2 font-mono text-xs font-bold"
                    />
                  </label>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingCustom}
              className="ve-focus-ring flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0A8270] disabled:opacity-60"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
              {savingCustom ? 'Saving Custom Drink...' : 'Save Custom Drink Variant'}
            </button>
          </form>

          {/* Right Column: CSV Import/Export + Admin Approval Queue */}
          <div className="space-y-6">
            <section className="ve-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#182435]">
                    Catalogue CSV Export &amp; Bulk Import
                  </h2>
                  <p className="mt-0.5 text-xs text-[#738094]">
                    Export the master India beverage catalogue or paste CSV rows with columns:{' '}
                    <code className="font-mono text-[11px]">
                      brandName,productName,category,packSize,containerType,barcodeGtin,logoUrl,description
                    </code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E3E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#182435] hover:border-[#0E9F8A]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export CSV
                </button>
              </div>

              <textarea
                rows={5}
                value={csvDraft}
                onChange={(e) => setCsvDraft(e.target.value)}
                placeholder={`brandName,productName,category,packSize,containerType,barcodeGtin,logoUrl,description\nLahori Zeera,Lahori Zeera Jeera Drink,Cold Drinks,160 ml,PET Bottle,,,Tangy cumin sparkling soda`}
                className="w-full rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/75 p-3 font-mono text-xs text-[#182435] focus:border-[#0E9F8A] focus:bg-white focus:outline-none"
              />

              {csvReport && (
                <p className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] px-3 py-2 text-xs text-[#182435]">
                  {csvReport}
                </p>
              )}

              <button
                type="button"
                disabled={importingCsv || !csvDraft.trim()}
                onClick={() => void handleImportCsv()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#101B2D] px-4 py-2 text-xs font-bold text-white hover:bg-[#17263D] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {importingCsv ? 'Importing CSV...' : 'Import Valid Rows'}
              </button>
            </section>

            {isAdmin && (
              <section className="ve-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0E9F8A]" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[#182435]">
                    Admin Catalogue Approval Queue ({pendingCustomItems.length})
                  </h2>
                </div>
                {pendingCustomItems.length === 0 ? (
                  <p className="text-xs text-[#738094]">
                    No pending restaurant custom entries waiting for global promotion.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {pendingCustomItems.map((p) => (
                      <div
                        key={`${p.kind}-${p.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA]/75 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#182435]">{p.label}</p>
                          <p className="text-[11px] text-[#738094]">
                            {p.meta} · Restaurant: {p.restId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void approveCustomBeverageEntry(p.kind, p.id).then(() =>
                              onToast('success', `Promoted ${p.label} to master catalogue.`)
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0E9F8A] px-2.5 py-1.5 font-semibold text-white hover:bg-[#0A8270]"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Verify Globally
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
