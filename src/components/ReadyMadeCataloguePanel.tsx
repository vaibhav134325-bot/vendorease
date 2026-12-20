import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckSquare,
  EyeOff,
  Flame,
  Image as ImageIcon,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatINR, useVendorEase } from '../context/VendorEaseContext';
import {
  FoodItemActivationInput,
  checkItemDeletionSafety,
  computeFoodImageAssetStats,
  filterMasterFoodProducts,
  isConfirmedDeletionNameMatch,
  slugifyFoodMenuItemId,
} from '../lib/foodCatalogEngine';
import { DietaryType, MasterFoodProduct } from '../types/vendorease';
import { SmartDrinksCataloguePanel } from './SmartDrinksCataloguePanel';

interface ReadyMadeCataloguePanelProps {
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

interface ConfigDraft {
  sellingPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  variants: Array<{
    masterVariantId: string;
    label: string;
    sellingPrice: string;
    stockQty: string;
    lowStockThreshold: string;
  }>;
}

export function ReadyMadeCataloguePanel({ onToast }: ReadyMadeCataloguePanelProps) {
  const {
    masterFoodCategories,
    masterFoodProducts,
    masterFoodVariants,
    menuItems,
    restaurantFoodItems,
    archivedMenuItems,
    itemDeletionAuditLogs,
    beverageBrands,
    orders,
    isOwner,
    bulkActivateMasterFoodItems,
    replaceMenuItemImage,
    toggleRestaurantFoodItemActive,
    archiveMenuItem,
    restoreArchivedMenuItem,
    permanentlyDeleteMenuItem,
  } = useVendorEase();

  const [activeTab, setActiveTab] = useState<'master' | 'active' | 'archive'>('master');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<'all' | DietaryType>('all');
  const [popularOnly, setPopularOnly] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configDrafts, setConfigDrafts] = useState<Record<string, ConfigDraft>>({});
  const [submittingBulk, setSubmittingBulk] = useState(false);

  const [imageEditTarget, setImageEditTarget] = useState<{
    menuItemId: string;
    name: string;
    currentUrl: string;
  } | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newImageAlt, setNewImageAlt] = useState('');
  const [savingImage, setSavingImage] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    menuItemId: string;
    name: string;
    fromArchive?: boolean;
  } | null>(null);
  const [typedDeleteName, setTypedDeleteName] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<{
    menuItemId: string;
    name: string;
  } | null>(null);
  const [archiveReason, setArchiveReason] = useState('Temporarily removed from active menu');
  const [archiving, setArchiving] = useState(false);

  const isBeverageCategorySelected = selectedCategoryId === 'cat-food-beverages';

  const existingMasterProductIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of restaurantFoodItems) {
      if (r.masterProductId) set.add(r.masterProductId);
    }
    for (const m of menuItems) {
      set.add(m.id.replace(/^food-/, ''));
    }
    return set;
  }, [restaurantFoodItems, menuItems]);

  const filteredProducts = useMemo(
    () =>
      filterMasterFoodProducts({
        products: masterFoodProducts,
        searchQuery,
        categoryId: selectedCategoryId,
        dietaryFilter,
        popularOnly,
      }),
    [masterFoodProducts, searchQuery, selectedCategoryId, dietaryFilter, popularOnly]
  );

  const assetAudit = useMemo(
    () => computeFoodImageAssetStats(masterFoodProducts),
    [masterFoodProducts]
  );

  const beverageLogoStats = useMemo(() => {
    const totalBrands = beverageBrands.length;
    const customUploaded = beverageBrands.filter((b) => b.logoStatus === 'custom_uploaded').length;
    const requiresOfficialAsset = totalBrands - customUploaded;
    return { totalBrands, customUploaded, requiresOfficialAsset };
  }, [beverageBrands]);

  const toggleProductSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = filteredProducts.length > 0 && filteredProducts.every((p) => next.has(p.id));
      if (allSelected) {
        filteredProducts.forEach((p) => next.delete(p.id));
      } else {
        filteredProducts.forEach((p) => next.add(p.id));
      }
      return next;
    });
  };

  const openBulkConfigureModal = () => {
    const drafts: Record<string, ConfigDraft> = {};
    for (const p of masterFoodProducts) {
      if (!selectedIds.has(p.id)) continue;
      const pVars = masterFoodVariants.filter((v) => v.productId === p.id);
      drafts[p.id] = {
        sellingPrice: String(p.suggestedPrice),
        stockQty: '20',
        lowStockThreshold: '5',
        variants: pVars.map((v) => ({
          masterVariantId: v.id,
          label: v.label,
          sellingPrice: String(v.suggestedPrice),
          stockQty: '15',
          lowStockThreshold: '4',
        })),
      };
    }
    setConfigDrafts(drafts);
    setShowConfigModal(true);
  };

  const commitBulkActivation = async () => {
    const chosenProducts = masterFoodProducts.filter((p) => selectedIds.has(p.id));
    if (chosenProducts.length === 0) return;

    setSubmittingBulk(true);
    try {
      const inputs: FoodItemActivationInput[] = chosenProducts.map((p: MasterFoodProduct) => {
        const d = configDrafts[p.id];
        return {
          masterProduct: p,
          menuItemId: slugifyFoodMenuItemId(p.id),
          sellingPrice: Number(d?.sellingPrice || p.suggestedPrice),
          stockQty: Number(d?.stockQty || 20),
          lowStockThreshold: Number(d?.lowStockThreshold || 5),
          isActive: true,
          variants: (d?.variants || []).map((v) => ({
            masterVariantId: v.masterVariantId,
            label: v.label,
            sellingPrice: Number(v.sellingPrice || p.suggestedPrice),
            stockQty: Number(v.stockQty || 10),
            lowStockThreshold: Number(v.lowStockThreshold || 4),
            isAvailable: Number(v.stockQty || 0) > 0,
          })),
        };
      });
      const res = await bulkActivateMasterFoodItems(inputs);
      onToast(`Added ${res.activatedCount} item(s) to your live restaurant menu!`, 'success');
      setSelectedIds(new Set());
      setShowConfigModal(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to activate selected items.', 'error');
    } finally {
      setSubmittingBulk(false);
    }
  };

  const handleSaveImageOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageEditTarget) return;
    setSavingImage(true);
    try {
      await replaceMenuItemImage(imageEditTarget.menuItemId, newImageUrl, newImageAlt);
      onToast(`Updated image for ${imageEditTarget.name}.`, 'success');
      setImageEditTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update image.', 'error');
    } finally {
      setSavingImage(false);
    }
  };

  const handleConfirmArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await archiveMenuItem(archiveTarget.menuItemId, archiveReason);
      onToast(`Archived "${archiveTarget.name}". Historical bills remain intact.`, 'success');
      setArchiveTarget(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to archive item.', 'error');
    } finally {
      setArchiving(false);
    }
  };

  const deleteSafety = useMemo(() => {
    if (!deleteTarget) return null;
    return checkItemDeletionSafety(deleteTarget.menuItemId, orders);
  }, [deleteTarget, orders]);

  const handleConfirmPermanentDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await permanentlyDeleteMenuItem(
        deleteTarget.menuItemId,
        typedDeleteName,
        deleteReason || 'Deleted permanently by owner'
      );
      onToast(
        `"${deleteTarget.name}" permanently removed. Historical bills & audit logs preserved.`,
        'success'
      );
      setDeleteTarget(null);
      setTypedDeleteName('');
      setDeleteReason('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Permanent deletion blocked.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E3E8F0] pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0E9F8A]">
            Master Food & Beverage Library
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#101B2D]">
            Ready-Made Catalogue & Item Lifecycle
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5B677B]">
            Browse 12 Indian categories ({masterFoodProducts.length} dishes, {masterFoodVariants.length} portion variants) plus packaged drinks. Customers only see items you activate.
          </p>
        </div>

        <div className="flex items-center gap-2 border border-[#DCE3EC] bg-white p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('master')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'master'
                ? 'bg-[#101B2D] text-white'
                : 'text-[#5B677B] hover:bg-[#F5F7FA]'
            }`}
          >
            Master Catalogue
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'active'
                ? 'bg-[#101B2D] text-white'
                : 'text-[#5B677B] hover:bg-[#F5F7FA]'
            }`}
          >
            My Restaurant Items ({menuItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'archive'
                ? 'bg-[#101B2D] text-white'
                : 'text-[#5B677B] hover:bg-[#F5F7FA]'
            }`}
          >
            Archive & Audit ({archivedMenuItems.length})
          </button>
        </div>
      </div>

      {/* TAB 1: MASTER READY-MADE CATALOGUE */}
      {activeTab === 'master' && (
        <div className="space-y-5">
          {/* Category A–L Selector */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('All')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategoryId === 'All'
                  ? 'border-[#0E9F8A] bg-[#0E9F8A] text-white'
                  : 'border-[#DCE3EC] bg-white text-[#182435] hover:border-[#0E9F8A]'
              }`}
            >
              All Categories ({masterFoodProducts.length})
            </button>
            {masterFoodCategories.map((cat) => {
              const count =
                cat.id === 'cat-food-beverages'
                  ? beverageBrands.length
                  : masterFoodProducts.filter((p) => p.categoryId === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    selectedCategoryId === cat.id
                      ? 'border-[#101B2D] bg-[#101B2D] text-white'
                      : 'border-[#DCE3EC] bg-white text-[#182435] hover:border-[#101B2D]'
                  }`}
                >
                  {cat.code}. {cat.name} ({count})
                </button>
              );
            })}
          </div>

          {isBeverageCategorySelected ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D9AD63]/40 bg-[#FBF5E8] p-3.5 text-xs text-[#6B4B12]">
                <strong>Brand Asset Disclosure:</strong> Packaged drink brand logos use clean typographic monogram emblems unless you upload an authorized official logo URL. No unverified external hotlinks are used.
              </div>
              <SmartDrinksCataloguePanel
                onToast={(tone, message) =>
                  onToast(message, tone === 'error' ? 'error' : 'success')
                }
              />
            </div>
          ) : (
            <>
              {/* Filter Bar */}
              <div className="flex flex-col gap-3 rounded-xl border border-[#DCE3EC] bg-white p-4 md:flex-row md:items-center md:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738094]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dishes, ingredients, or category..."
                    className="w-full rounded-lg border border-[#DCE3EC] bg-[#F5F7FA] py-2 pl-9 pr-3 text-sm text-[#182435] focus:border-[#0E9F8A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'veg', 'non_veg'] as const).map((diet) => (
                    <button
                      key={diet}
                      type="button"
                      onClick={() => setDietaryFilter(diet)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        dietaryFilter === diet
                          ? 'border-[#0E9F8A] bg-[#DDF5EF] text-[#086E5F]'
                          : 'border-[#DCE3EC] bg-white text-[#5B677B]'
                      }`}
                    >
                      {diet === 'all' ? 'All Diet' : diet === 'veg' ? 'Veg' : 'Non-Veg'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPopularOnly((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      popularOnly
                        ? 'border-[#D9AD63] bg-[#FBF5E8] text-[#8A6118]'
                        : 'border-[#DCE3EC] bg-white text-[#5B677B]'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Popular
                  </button>
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#101B2D] px-3 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-[#101B2D] hover:text-white transition"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    {filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.has(p.id))
                      ? 'Unselect Filtered'
                      : `Select All (${filteredProducts.length})`}
                  </button>
                </div>
              </div>

              {/* Sticky Selection Bar */}
              {selectedIds.size > 0 && isOwner && (
                <div className="sticky top-20 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0E9F8A] bg-[#101B2D] px-5 py-3 text-white shadow-lg">
                  <div className="text-sm font-medium">
                    <span className="font-mono font-bold text-[#0E9F8A]">{selectedIds.size}</span>{' '}
                    dish(es) selected from Master Catalogue
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={openBulkConfigureModal}
                      className="rounded-lg bg-[#0E9F8A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0B8573]"
                    >
                      Configure & Add Selected Items
                    </button>
                  </div>
                </div>
              )}

              {/* Dish Grid */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((prod) => {
                  const isSelected = selectedIds.has(prod.id);
                  const alreadyAdded = existingMasterProductIds.has(prod.id);
                  const pVars = masterFoodVariants.filter((v) => v.productId === prod.id);
                  const isUniqueImg = prod.imageVerificationStatus === 'verified_unique';

                  return (
                    <div
                      key={prod.id}
                      onClick={() => toggleProductSelect(prod.id)}
                      className={`group flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-white transition ${
                        isSelected
                          ? 'border-[#0E9F8A] ring-2 ring-[#0E9F8A]/25'
                          : 'border-[#DCE3EC] hover:border-[#101B2D]/40'
                      }`}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#EEF2F6]">
                        <img
                          src={prod.imageUrl}
                          alt={prod.imageAltText || prod.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#101B2D]/85 text-white">
                            {isSelected ? (
                              <CheckSquare className="h-4 w-4 text-[#0E9F8A]" />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              prod.dietary === 'veg'
                                ? 'bg-[#DDF5EF] text-[#086E5F]'
                                : 'bg-[#FEE2E2] text-[#991B1B]'
                            }`}
                          >
                            {prod.dietary === 'veg' ? 'Veg' : 'Non-Veg'}
                          </span>
                        </div>
                        <div className="absolute bottom-2 right-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              isUniqueImg
                                ? 'bg-[#101B2D]/85 text-[#D9AD63]'
                                : 'bg-white/90 text-[#5B677B]'
                            }`}
                          >
                            {isUniqueImg ? 'Unique Photo' : 'Category Preview'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-medium text-[#738094]">
                              {prod.categoryName}
                            </p>
                            <h3 className="mt-0.5 font-display text-sm font-bold text-[#101B2D]">
                              {prod.name}
                            </h3>
                          </div>
                          <span className="font-mono text-sm font-bold tabular-nums text-[#0E9F8A]">
                            {formatINR(prod.suggestedPrice)}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs text-[#5B677B]">
                          {prod.description}
                        </p>
                        <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-[#738094]">
                          <span className="font-mono">
                            {pVars.length > 0 ? `${pVars.length} sizes` : `${prod.prepTimeMinutes}m prep`}
                          </span>
                          {alreadyAdded && (
                            <span className="font-semibold text-[#0E9F8A]">On Menu</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: MY RESTAURANT FOOD & IMAGES */}
      {activeTab === 'active' && (
        <div className="overflow-hidden rounded-xl border border-[#DCE3EC] bg-white">
          {menuItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center">
              <UtensilsCrossed className="h-8 w-8 text-[#738094]" />
              <p className="mt-3 text-sm font-semibold text-[#101B2D]">No items on your menu yet</p>
              <p className="mt-1 text-xs text-[#5B677B]">
                Select dishes from the Master Catalogue tab and bulk-add them in seconds.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E3E8F0] bg-[#F5F7FA] text-xs font-semibold uppercase tracking-wide text-[#5B677B]">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Image Status</th>
                    <th className="px-4 py-3">Menu Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {menuItems.map((item) => {
                    const isHidden = item.isAvailable === false;
                    const imgStatus = item.imageVerificationStatus || 'category_preview';
                    return (
                      <tr key={item.id} className="hover:bg-[#F9FAFB]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={item.imageUrl || '/src/assets/images/dish_artisan_pizza_1797485323437.jpg'}
                              alt={item.imageAltText || item.name}
                              className="h-11 w-11 rounded-lg object-cover border border-[#DCE3EC]"
                            />
                            <div>
                              <p className="font-semibold text-[#101B2D]">{item.name}</p>
                              <p className="text-xs text-[#738094]">{item.category}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold tabular-nums text-[#101B2D]">
                          {formatINR(item.price)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          <span
                            className={`font-semibold ${
                              item.stockQty <= 0
                                ? 'text-[#B91C1C]'
                                : item.stockQty <= item.lowStockThreshold
                                ? 'text-[#A16207]'
                                : 'text-[#0E9F8A]'
                            }`}
                          >
                            {item.stockQty} units
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                              imgStatus === 'verified_unique'
                                ? 'bg-[#DDF5EF] text-[#086E5F]'
                                : 'bg-[#F5F7FA] text-[#5B677B]'
                            }`}
                          >
                            {imgStatus === 'verified_unique' ? 'Unique / Owned' : 'Category Preview'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          {isHidden ? (
                            <span className="text-[#991B1B]">Hidden / Unavailable</span>
                          ) : (
                            <span className="text-[#0E9F8A]">Active</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isOwner && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setImageEditTarget({
                                    menuItemId: item.id,
                                    name: item.name,
                                    currentUrl: item.imageUrl || '',
                                  });
                                  setNewImageUrl(item.imageUrl || '');
                                  setNewImageAlt(item.imageAltText || item.name);
                                }}
                                title="Replace image"
                                className="rounded-lg border border-[#DCE3EC] p-1.5 text-[#182435] hover:border-[#0E9F8A] hover:text-[#0E9F8A]"
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await toggleRestaurantFoodItemActive(item.id, isHidden);
                                    onToast(
                                      isHidden
                                        ? `${item.name} reactivated.`
                                        : `${item.name} deactivated from customer menu.`,
                                      'success'
                                    );
                                  } catch (err) {
                                    onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
                                  }
                                }}
                                title={isHidden ? 'Reactivate' : 'Deactivate'}
                                className="rounded-lg border border-[#DCE3EC] p-1.5 text-[#182435] hover:border-[#D9AD63]"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setArchiveTarget({ menuItemId: item.id, name: item.name });
                                  setArchiveReason('Temporarily removed from active menu');
                                }}
                                title="Archive item"
                                className="rounded-lg border border-[#DCE3EC] p-1.5 text-[#182435] hover:border-[#101B2D]"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTarget({ menuItemId: item.id, name: item.name });
                                  setTypedDeleteName('');
                                  setDeleteReason('');
                                }}
                                title="Delete permanently"
                                className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ARCHIVED ITEMS, ASSET AUDIT & DELETION LOG */}
      {activeTab === 'archive' && (
        <div className="space-y-6">
          {/* Honest Asset Verification Audit */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs font-medium text-[#738094]">Total Food Dishes</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D]">{assetAudit.total}</p>
              <p className="mt-1 text-xs text-[#5B677B]">{assetAudit.distinctUrls} distinct image files</p>
            </div>
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs font-medium text-[#738094]">Unique Studio Photos</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#0E9F8A]">{assetAudit.verifiedUnique}</p>
              <p className="mt-1 text-xs text-[#5B677B]">Dedicated local dish images</p>
            </div>
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs font-medium text-[#738094]">Category Reference Previews</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#D9AD63]">{assetAudit.categoryPreview}</p>
              <p className="mt-1 text-xs text-[#5B677B]">Replaceable with own photos</p>
            </div>
            <div className="rounded-xl border border-[#DCE3EC] bg-white p-4">
              <p className="text-xs font-medium text-[#738094]">Beverage Logos Status</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D]">
                {beverageLogoStats.customUploaded}/{beverageLogoStats.totalBrands}
              </p>
              <p className="mt-1 text-xs text-[#5B677B]">
                {beverageLogoStats.requiresOfficialAsset} use safe fallback monogram
              </p>
            </div>
          </div>

          {/* Archived Items */}
          <div className="rounded-xl border border-[#DCE3EC] bg-white p-5">
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Archived Menu Items ({archivedMenuItems.length})
            </h3>
            {archivedMenuItems.length === 0 ? (
              <p className="mt-3 text-sm text-[#738094]">
                No archived items. Archiving removes a dish from customer view while keeping a recoverable snapshot.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#EEF2F6]">
                {archivedMenuItems.map((arch) => (
                  <div key={arch.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold text-[#101B2D]">{arch.name}</p>
                      <p className="text-xs text-[#5B677B]">
                        {arch.category} · {formatINR(arch.sellingPrice)} · Reason: {arch.archiveReason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await restoreArchivedMenuItem(arch.id);
                            onToast(`Restored "${arch.name}" to active menu.`, 'success');
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B8573]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget({
                            menuItemId: arch.menuItemId,
                            name: arch.name,
                            fromArchive: true,
                          });
                          setTypedDeleteName('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Permanently
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Deletion Audit Log */}
          <div className="rounded-xl border border-[#DCE3EC] bg-white p-5">
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Immutable Lifecycle & Deletion Audit Log
            </h3>
            {itemDeletionAuditLogs.length === 0 ? (
              <p className="mt-3 text-sm text-[#738094]">No item lifecycle actions logged yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E3E8F0] text-[#5B677B]">
                    <tr>
                      <th className="py-2 pr-3">When</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2">Bills Preserved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {itemDeletionAuditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-3 font-mono text-[#738094]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 pr-3 font-semibold uppercase text-[#101B2D]">
                          {log.action.replace('_', ' ')}
                        </td>
                        <td className="py-2 pr-3 font-medium text-[#182435]">{log.itemName}</td>
                        <td className="py-2 pr-3 text-[#5B677B]">{log.actorName}</td>
                        <td className="py-2 pr-3 text-[#5B677B]">{log.reason}</td>
                        <td className="py-2 text-[#0E9F8A] font-semibold">Yes</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Configure Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E3E8F0] px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#101B2D]">
                  Configure & Add {selectedIds.size} Selected Item(s)
                </h3>
                <p className="text-xs text-[#5B677B]">
                  Set selling price, starting stock, and low-stock threshold for each dish and variant.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="rounded-lg p-1.5 text-[#5B677B] hover:bg-[#F5F7FA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {masterFoodProducts
                .filter((p) => selectedIds.has(p.id))
                .map((p) => {
                  const d = configDrafts[p.id];
                  if (!d) return null;
                  return (
                    <div key={p.id} className="rounded-xl border border-[#DCE3EC] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#738094]">{p.categoryName}</p>
                          <p className="font-display font-bold text-[#101B2D]">{p.name}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleProductSelect(p.id)}
                          className="text-xs font-semibold text-[#B91C1C]"
                        >
                          Remove
                        </button>
                      </div>

                      {d.variants.length > 0 ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {d.variants.map((v, idx) => (
                            <div key={v.masterVariantId} className="rounded-lg bg-[#F5F7FA] p-2.5">
                              <p className="text-xs font-semibold text-[#182435]">{v.label}</p>
                              <div className="mt-1.5 grid grid-cols-2 gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  value={v.sellingPrice}
                                  onChange={(e) =>
                                    setConfigDrafts((prev) => ({
                                      ...prev,
                                      [p.id]: {
                                        ...prev[p.id],
                                        variants: prev[p.id].variants.map((row, i) =>
                                          i === idx ? { ...row, sellingPrice: e.target.value } : row
                                        ),
                                      },
                                    }))
                                  }
                                  placeholder="Price ₹"
                                  className="rounded border border-[#DCE3EC] bg-white px-2 py-1 text-xs font-mono"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  value={v.stockQty}
                                  onChange={(e) =>
                                    setConfigDrafts((prev) => ({
                                      ...prev,
                                      [p.id]: {
                                        ...prev[p.id],
                                        variants: prev[p.id].variants.map((row, i) =>
                                          i === idx ? { ...row, stockQty: e.target.value } : row
                                        ),
                                      },
                                    }))
                                  }
                                  placeholder="Stock"
                                  className="rounded border border-[#DCE3EC] bg-white px-2 py-1 text-xs font-mono"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-3">
                          <label className="text-xs">
                            <span className="text-[#5B677B]">Selling Price (₹)</span>
                            <input
                              type="number"
                              min={1}
                              value={d.sellingPrice}
                              onChange={(e) =>
                                setConfigDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...prev[p.id], sellingPrice: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded border border-[#DCE3EC] px-2.5 py-1.5 font-mono text-xs"
                            />
                          </label>
                          <label className="text-xs">
                            <span className="text-[#5B677B]">Initial Stock</span>
                            <input
                              type="number"
                              min={0}
                              value={d.stockQty}
                              onChange={(e) =>
                                setConfigDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...prev[p.id], stockQty: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded border border-[#DCE3EC] px-2.5 py-1.5 font-mono text-xs"
                            />
                          </label>
                          <label className="text-xs">
                            <span className="text-[#5B677B]">Low Alert Qty</span>
                            <input
                              type="number"
                              min={0}
                              value={d.lowStockThreshold}
                              onChange={(e) =>
                                setConfigDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: { ...prev[p.id], lowStockThreshold: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded border border-[#DCE3EC] px-2.5 py-1.5 font-mono text-xs"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E3E8F0] px-6 py-4">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold text-[#5B677B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingBulk}
                onClick={commitBulkActivation}
                className="rounded-lg bg-[#0E9F8A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B8573] disabled:opacity-60"
              >
                {submittingBulk ? 'Activating...' : `Activate ${selectedIds.size} Item(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Override Modal */}
      {imageEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveImageOverride}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#101B2D]">
                Replace Image · {imageEditTarget.name}
              </h3>
              <button type="button" onClick={() => setImageEditTarget(null)}>
                <X className="h-5 w-5 text-[#5B677B]" />
              </button>
            </div>
            <label className="block text-xs">
              <span className="font-semibold text-[#182435]">Restaurant Photo URL (https:// or /src/...)</span>
              <input
                type="text"
                required
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-[#182435]">Alt Text</span>
              <input
                type="text"
                value={newImageAlt}
                onChange={(e) => setNewImageAlt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImageEditTarget(null)}
                className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingImage}
                className="rounded-lg bg-[#0E9F8A] px-4 py-2 text-xs font-semibold text-white"
              >
                {savingImage ? 'Saving...' : 'Save Image'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Archive Modal */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmArchive}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-base font-bold text-[#101B2D]">
              Archive “{archiveTarget.name}”?
            </h3>
            <p className="text-xs text-[#5B677B]">
              Archiving removes this item from the active customer menu while keeping a recoverable snapshot. All historical bills and orders stay untouched.
            </p>
            <label className="block text-xs">
              <span className="font-semibold text-[#182435]">Reason</span>
              <input
                type="text"
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={archiving}
                className="rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white"
              >
                {archiving ? 'Archiving...' : 'Archive Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmPermanentDelete}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-[#FEE2E2] p-2.5 text-[#B91C1C]">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#101B2D]">
                  Delete Permanently
                </h3>
                <p className="mt-0.5 text-xs text-[#5B677B]">
                  {deleteTarget.name}
                </p>
              </div>
            </div>

            {deleteSafety && !deleteSafety.canPermanentlyDelete ? (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]">
                {deleteSafety.blockingReason}
              </div>
            ) : (
              <>
                <div className="flex items-start gap-2 rounded-xl border border-[#DDF5EF] bg-[#F2FBF9] p-3 text-xs text-[#086E5F]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Historical bills, invoices, payment records, stock movements, and audit logs referencing this item remain 100% intact.
                  </span>
                </div>
                <label className="block text-xs">
                  <span className="font-semibold text-[#182435]">
                    Type <span className="font-mono text-[#B91C1C]">{deleteTarget.name}</span> to confirm:
                  </span>
                  <input
                    type="text"
                    required
                    value={typedDeleteName}
                    onChange={(e) => setTypedDeleteName(e.target.value)}
                    placeholder={deleteTarget.name}
                    className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#182435]">Reason (logged immutably)</span>
                  <input
                    type="text"
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                    placeholder="e.g., Discontinued seasonal item"
                    className="mt-1 w-full rounded-lg border border-[#DCE3EC] px-3 py-2 text-sm"
                  />
                </label>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#DCE3EC] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              {deleteSafety?.canPermanentlyDelete && (
                <button
                  type="submit"
                  disabled={
                    deleting || !isConfirmedDeletionNameMatch(deleteTarget.name, typedDeleteName)
                  }
                  className="rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {deleting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
