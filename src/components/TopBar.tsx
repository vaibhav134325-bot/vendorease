import {
  ChefHat,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Truck,
  Users,
} from 'lucide-react';
import { useVendorEase } from '../context/VendorEaseContext';
import type { ParsedPortalRoute } from '../lib/portalRouter';
import { VendorEaseLogo } from './VendorEaseBrandMark';

interface TopBarProps {
  route: ParsedPortalRoute;
  onNavigate: (path: string) => void;
}

/**
 * Private Management Portal Header (Owner, Kitchen & Delivery ONLY).
 * Never rendered on the public Customer Website.
 */
export function TopBar({ route, onNavigate }: TopBarProps) {
  const {
    authReady,
    currentUser,
    signOutUser,
    isOwner,
    isKitchen,
    isDeliveryStaff,
    isActiveStaff,
    currentStaffRole,
    restaurant,
    logStaffActivity,
  } = useVendorEase();

  const homePath =
    route.portal === 'owner' && isOwner
      ? '/management/owner'
      : route.portal === 'staff' && isKitchen && isActiveStaff
      ? '/management/kitchen'
      : route.portal === 'staff' && isDeliveryStaff && isActiveStaff
      ? '/management/delivery'
      : '/management/login';

  const portalLabel =
    route.portal === 'owner'
      ? route.page === 'login'
        ? 'Private Management Portal'
        : `Owner Portal${restaurant?.name ? ` · ${restaurant.name}` : ''}`
      : route.page === 'delivery'
      ? 'Delivery Operations'
      : 'Kitchen Display Portal';

  const handleSignOut = async () => {
    if (isOwner || isActiveStaff) {
      await logStaffActivity('staff_logout', `Signed out from ${route.portal} portal.`);
    }
    await signOutUser();
    onNavigate('/management/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#1E314E] bg-[#101B2D] text-white">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:gap-6 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href={homePath}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(homePath);
            }}
            className="ve-focus-ring rounded-lg whitespace-nowrap shrink-0"
          >
            <VendorEaseLogo variant="dark" />
          </a>
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-[#243754] bg-[#17263D] px-2.5 py-1 text-[11px] font-semibold text-[#D9AD63] whitespace-nowrap truncate max-w-[260px]">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{portalLabel}</span>
          </span>
        </div>

        {/* Role-scoped Management Navigation (Owner vs. Kitchen vs. Delivery) */}
        <nav
          aria-label="Management portal navigation"
          className="flex items-center gap-1 rounded-lg border border-[#243754] bg-[#17263D] p-1 overflow-x-auto"
        >
          {route.portal === 'owner' && isOwner && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('/management/owner')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  route.page === 'dashboard'
                    ? 'bg-[#0E9F8A] text-white'
                    : 'text-slate-300 hover:bg-[#1F324F] hover:text-white'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dashboard</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/management/owner/customers')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  route.page === 'customers'
                    ? 'bg-[#0E9F8A] text-white'
                    : 'text-slate-300 hover:bg-[#1F324F] hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Customers</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/management/owner/staff')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  route.page === 'staff' || route.page === 'permissions'
                    ? 'bg-[#0E9F8A] text-white'
                    : 'text-slate-300 hover:bg-[#1F324F] hover:text-white'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Staff Access</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/management/kitchen')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#1F324F] hover:text-white whitespace-nowrap"
              >
                <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Kitchen</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/management/delivery')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#1F324F] hover:text-white whitespace-nowrap"
              >
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Delivery</span>
              </button>
            </>
          )}

          {route.portal === 'staff' && (isKitchen || isDeliveryStaff || isOwner) && (
            <>
              {(isOwner || currentStaffRole === 'kitchen') && (
                <button
                  type="button"
                  onClick={() => onNavigate('/management/kitchen')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    route.page === 'kitchen'
                      ? 'bg-[#0E9F8A] text-white'
                      : 'text-slate-300 hover:bg-[#1F324F] hover:text-white'
                  }`}
                >
                  <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Kitchen</span>
                </button>
              )}
              {(isOwner || currentStaffRole === 'delivery') && (
                <button
                  type="button"
                  onClick={() => onNavigate('/management/delivery')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    route.page === 'delivery'
                      ? 'bg-[#0E9F8A] text-white'
                      : 'text-slate-300 hover:bg-[#1F324F] hover:text-white'
                  }`}
                >
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Deliveries</span>
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => onNavigate('/management/owner')}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#D9AD63] hover:bg-[#1F324F] whitespace-nowrap"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Owner</span>
                </button>
              )}
            </>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-400 whitespace-nowrap">Connecting...</span>
          ) : currentUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              title={`Signed in as ${currentUser.email ?? currentUser.uid}`}
              className="ve-focus-ring inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#2A3F5F] bg-[#17263D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#0E9F8A]/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span className="hidden lg:inline max-w-[140px] truncate text-slate-300">
                {currentUser.displayName || currentUser.email}
              </span>
              <LogOut className="h-3.5 w-3.5 text-[#D9AD63]" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/management/login')}
              className="ve-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E9F8A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A8270] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Management Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
