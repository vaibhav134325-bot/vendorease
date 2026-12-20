import {
  LogIn,
  LogOut,
  Receipt,
  ShoppingBag,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { useVendorEase } from '../context/VendorEaseContext';
import type { ParsedPortalRoute } from '../lib/portalRouter';

interface CustomerWebsiteHeaderProps {
  route: ParsedPortalRoute;
  onNavigate: (path: string) => void;
}

export function CustomerWebsiteHeader({
  route,
  onNavigate,
}: CustomerWebsiteHeaderProps) {
  const {
    authReady,
    currentUser,
    signOutUser,
    selectedRestaurantId,
    restaurant,
  } = useVendorEase();

  const homePath = selectedRestaurantId ? `/menu/${selectedRestaurantId}` : '/';

  const handleSignOut = async () => {
    await signOutUser();
    onNavigate(homePath);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E3E8F0] bg-white/95 backdrop-blur-xs text-[#182435]">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:gap-6 sm:px-6">
        <a
          href={homePath}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(homePath);
          }}
          className="ve-focus-ring flex items-center gap-2.5 rounded-lg min-w-0 shrink-0"
        >
          {restaurant?.logoUrl ? (
            <img
              src={restaurant.logoUrl}
              alt={restaurant.name}
              className="h-9 w-9 rounded-xl border border-[#E3E8F0] object-cover shrink-0"
            />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E9F8A] text-white shrink-0">
              <UtensilsCrossed className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 leading-tight">
            <span className="block truncate font-display text-base font-bold tracking-tight text-[#101B2D] max-w-[180px] sm:max-w-[240px]">
              {restaurant?.name || 'VendorEase'}
            </span>
            <span className="hidden sm:block truncate text-[11px] font-medium text-[#5B677B] max-w-[220px]">
              {restaurant?.tagline || 'Online Food & Beverage Ordering'}
            </span>
          </div>
        </a>

        {/* Public Customer Navigation ONLY */}
        <nav
          aria-label="Customer website navigation"
          className="flex items-center gap-1 rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-1 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => onNavigate(homePath)}
            className={`ve-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              route.portal === 'customer' && route.page === 'menu'
                ? 'bg-[#0E9F8A] text-white shadow-xs'
                : 'text-[#475569] hover:bg-white hover:text-[#101B2D]'
            }`}
          >
            <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/customer/my-orders')}
            className={`ve-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              route.portal === 'customer' && route.page === 'orders'
                ? 'bg-[#0E9F8A] text-white shadow-xs'
                : 'text-[#475569] hover:bg-white hover:text-[#101B2D]'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>My Orders</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/customer/my-bill')}
            className={`ve-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              route.portal === 'customer' && route.page === 'bill'
                ? 'bg-[#0E9F8A] text-white shadow-xs'
                : 'text-[#475569] hover:bg-white hover:text-[#101B2D]'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            <span>My Bill</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate(currentUser ? '/customer/profile' : '/customer/register')
            }
            className={`ve-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              route.portal === 'customer' &&
              (route.page === 'profile' || route.page === 'register')
                ? 'bg-[#0E9F8A] text-white shadow-xs'
                : 'text-[#475569] hover:bg-white hover:text-[#101B2D]'
            }`}
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Profile</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {!authReady ? (
            <span className="text-xs text-[#64748B] whitespace-nowrap">Loading...</span>
          ) : currentUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              title={`Signed in as ${currentUser.email ?? currentUser.uid}`}
              className="ve-focus-ring inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#DCE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#182435] hover:bg-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="hidden lg:inline max-w-[140px] truncate text-[#475569]">
                {currentUser.displayName || currentUser.email}
              </span>
              <LogOut className="h-3.5 w-3.5 text-[#0E9F8A]" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/customer/login')}
              className="ve-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export function CustomerWebsiteFooter({
  restaurantName,
  restaurantAddress,
  restaurantPhone,
}: {
  restaurantName?: string;
  restaurantAddress?: string;
  restaurantPhone?: string;
}) {
  return (
    <footer className="mt-10 border-t border-[#E3E8F0] bg-white py-5 text-xs text-[#64748B]">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
        <p className="font-medium text-[#334155]">
          {restaurantName || 'VendorEase Ordering'}
          {restaurantAddress ? ` · ${restaurantAddress}` : ''}
        </p>
        <p>
          {restaurantPhone ? `Orders & support: ${restaurantPhone}` : 'Direct restaurant ordering & digital receipts'}
        </p>
      </div>
    </footer>
  );
}
