import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChefHat,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  ShieldAlert,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import { useVendorEase } from '../context/VendorEaseContext';
import { getDefaultRedirectForRole } from '../lib/rbacEngine';
import { VendorEaseLogo } from './VendorEaseBrandMark';

interface PortalLoginViewProps {
  portal: 'customer' | 'owner' | 'staff';
  isManagementPortal?: boolean;
  onNavigate: (path: string, opts?: { replace?: boolean }) => void;
  accessDeniedReason?: 'deactivated' | 'wrong_role' | 'wrong_restaurant' | null;
}

export function PortalLoginView({
  portal,
  isManagementPortal = false,
  onNavigate,
  accessDeniedReason = null,
}: PortalLoginViewProps) {
  const {
    authReady,
    currentUser,
    authError,
    signInWithGoogle,
    signOutUser,
    staffRoleLoaded,
    isAdmin,
    isOwner,
    isKitchen,
    isDeliveryStaff,
    isActiveStaff,
    isDeactivatedStaff,
    currentStaffRole,
    staffPermissions,
    restaurant,
    selectedRestaurantId,
    logStaffActivity,
  } = useVendorEase();

  const [loggedVisit, setLoggedVisit] = useState(false);

  const roleState = {
    isAuthenticated: Boolean(currentUser?.emailVerified),
    uid: currentUser?.uid ?? null,
    restaurantId: selectedRestaurantId,
    isAdmin,
    isOwner,
    isKitchen,
    isDeliveryStaff,
    isActiveStaff,
    isDeactivatedStaff,
    staffRole: currentStaffRole,
    permissions: staffPermissions,
  };

  const isMgmt = isManagementPortal || portal === 'owner' || portal === 'staff';

  // Automatically redirect authorized users to their assigned portal workspace after login
  useEffect(() => {
    if (!authReady || !staffRoleLoaded || !currentUser?.emailVerified) return;
    if (accessDeniedReason) return;

    if (portal === 'customer') {
      onNavigate(selectedRestaurantId ? `/menu/${selectedRestaurantId}` : '/customer/my-orders', {
        replace: true,
      });
      return;
    }

    if (isManagementPortal) {
      if (isOwner || isAdmin) {
        if (!loggedVisit) {
          setLoggedVisit(true);
          void logStaffActivity('staff_login', 'Signed into Management Portal (Owner).');
        }
        onNavigate('/management/owner', { replace: true });
        return;
      }
      if (isKitchen && isActiveStaff) {
        if (!loggedVisit) {
          setLoggedVisit(true);
          void logStaffActivity('staff_login', 'Kitchen staff auto-redirected to /management/kitchen.');
        }
        onNavigate('/management/kitchen', { replace: true });
        return;
      }
      if (isDeliveryStaff && isActiveStaff) {
        if (!loggedVisit) {
          setLoggedVisit(true);
          void logStaffActivity('staff_login', 'Delivery staff auto-redirected to /management/delivery.');
        }
        onNavigate('/management/delivery', { replace: true });
        return;
      }
      return;
    }

    if (portal === 'owner' && (isOwner || isAdmin)) {
      if (!loggedVisit) {
        setLoggedVisit(true);
        void logStaffActivity('staff_login', 'Signed into Owner Portal.');
      }
      onNavigate('/management/owner', { replace: true });
      return;
    }

    if (portal === 'staff') {
      if (isOwner || isAdmin) {
        if (!loggedVisit) {
          setLoggedVisit(true);
          void logStaffActivity('staff_login', 'Owner accessed Staff Portal selector.');
        }
        return;
      }
      if (isKitchen && isActiveStaff) {
        if (!loggedVisit) {
          setLoggedVisit(true);
          void logStaffActivity('staff_login', 'Kitchen staff auto-redirected to /management/kitchen.');
        }
        onNavigate('/management/kitchen', { replace: true });
        return;
      }
      if (isDeliveryStaff && isActiveStaff) {
        if (!loggedVisit) {
          setLoggedVisit(true);
          void logStaffActivity('staff_login', 'Delivery staff auto-redirected to /management/delivery.');
        }
        onNavigate('/management/delivery', { replace: true });
      }
    }
  }, [
    authReady,
    staffRoleLoaded,
    currentUser,
    portal,
    isManagementPortal,
    isOwner,
    isAdmin,
    isKitchen,
    isDeliveryStaff,
    isActiveStaff,
    selectedRestaurantId,
    accessDeniedReason,
    loggedVisit,
    logStaffActivity,
    onNavigate,
  ]);

  const meta = isManagementPortal
    ? {
        eyebrow: 'Private Management Portal · Restricted',
        title: 'Owner & Kitchen Sign-In',
        subtitle:
          'Authorized restaurant Owner and Owner-assigned Kitchen Staff only. Public staff registration is disabled. Customers cannot access this portal.',
        icon: KeyRound,
        accent: 'text-[#D9AD63]',
        bg: 'bg-[#101B2D]',
      }
    : portal === 'owner'
    ? {
        eyebrow: 'Private Management Portal',
        title: 'Owner Sign-In',
        subtitle:
          'Protected dashboard for restaurant owners and authorized admins only. Customer database, revenue reports, bank details, and staff permissions are strictly restricted.',
        icon: LayoutDashboard,
        accent: 'text-[#D9AD63]',
        bg: 'bg-[#101B2D]',
      }
    : portal === 'staff'
    ? {
        eyebrow: 'Restricted Operations Portal',
        title: 'Staff Sign-In',
        subtitle:
          'Kitchen and Delivery team members are automatically routed to their assigned workspace. Customer records, financial settings, and owner controls are blocked.',
        icon: ChefHat,
        accent: 'text-[#0E9F8A]',
        bg: 'bg-[#17263D]',
      }
    : {
        eyebrow: 'Customer Website',
        title: 'Customer Sign-In',
        subtitle:
          'Sign in with Google to place orders, split bills, view your own receipts and order history, and unlock guest Wi-Fi after payment verification.',
        icon: UtensilsCrossed,
        accent: 'text-[#0E9F8A]',
        bg: 'bg-[#0E9F8A]/10',
      };

  const PortalIcon = meta.icon;

  // Logged-in owner on /staff/login gets explicit choice of staff dashboards
  if (!isManagementPortal && portal === 'staff' && currentUser?.emailVerified && staffRoleLoaded && (isOwner || isAdmin) && !accessDeniedReason) {
    return (
      <main className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-4 py-12">
        <div className="w-full rounded-2xl border border-[#DCE3EC] bg-white p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <VendorEaseLogo variant="light" />
            <span className="rounded-md bg-[#FDF6E9] border border-[#D9AD63]/40 px-2.5 py-1 text-[11px] font-semibold text-[#8A611C]">
              Owner Session
            </span>
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#101B2D]">Choose Management Workspace</h1>
            <p className="mt-1 text-sm text-[#5B677B]">
              As the authorized owner of <strong>{restaurant?.name || 'this restaurant'}</strong>, choose Kitchen or Delivery operations.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/management/kitchen')}
              className="flex flex-col items-start gap-2 rounded-xl border border-[#DCE3EC] bg-[#F5F7FA] p-4 text-left hover:border-[#0E9F8A] hover:bg-[#DDF5EF]/40 transition-colors"
            >
              <ChefHat className="h-5 w-5 text-[#0E9F8A]" />
              <span className="font-semibold text-sm text-[#101B2D]">Kitchen Display</span>
              <span className="text-xs text-[#5B677B]">Kitchen-safe prep tickets</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/management/delivery')}
              className="flex flex-col items-start gap-2 rounded-xl border border-[#DCE3EC] bg-[#F5F7FA] p-4 text-left hover:border-[#0E9F8A] hover:bg-[#DDF5EF]/40 transition-colors"
            >
              <Truck className="h-5 w-5 text-[#0E9F8A]" />
              <span className="font-semibold text-sm text-[#101B2D]">Delivery Staff App</span>
              <span className="text-xs text-[#5B677B]">Assigned rider dispatches</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/management/owner')}
            className="w-full rounded-xl bg-[#101B2D] py-2.5 text-sm font-semibold text-white hover:bg-[#17263D] transition-colors"
          >
            Back to Owner Dashboard
          </button>
        </div>
      </main>
    );
  }

  // Signed in but unauthorized or deactivated
  const showDenied =
    currentUser &&
    authReady &&
    staffRoleLoaded &&
    (accessDeniedReason !== null ||
      (isManagementPortal && !isOwner && !isAdmin && !(isKitchen && isActiveStaff) && !(isDeliveryStaff && isActiveStaff)) ||
      (portal === 'owner' && !isManagementPortal && !isOwner && !isAdmin) ||
      (portal === 'staff' && !isOwner && !isAdmin && !(isKitchen && isActiveStaff) && !(isDeliveryStaff && isActiveStaff)));

  if (showDenied) {
    const deactivated = accessDeniedReason === 'deactivated' || isDeactivatedStaff;
    return (
      <main className="mx-auto flex min-h-[75vh] max-w-lg flex-col items-center justify-center px-4 py-12">
        <div className="w-full rounded-2xl border border-red-200 bg-white p-7 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            {deactivated ? <AlertTriangle className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#101B2D]">
              {deactivated ? 'Access Revoked / Deactivated' : 'Access Denied'}
            </h1>
            <p className="mt-2 text-sm text-[#5B677B]">
              {deactivated
                ? 'Your management access has been deactivated by the restaurant owner. Contact the owner to restore access.'
                : accessDeniedReason === 'wrong_restaurant'
                ? 'Your account does not belong to this restaurant. Cross-restaurant access is blocked.'
                : portal === 'owner' && !isManagementPortal
                ? 'This account is not authorized for the Owner Dashboard. Kitchen staff and customers are blocked.'
                : 'This private portal is restricted to the restaurant Owner and Owner-authorized Kitchen Staff. Public accounts cannot log in here.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E3E8F0] bg-[#F5F7FA] p-3 text-left text-xs text-[#5B677B] space-y-1">
            <div>
              <span className="font-semibold text-[#182435]">Signed in as:</span>{' '}
              {currentUser.email || currentUser.uid}
            </div>
            <div>
              <span className="font-semibold text-[#182435]">Auth UID:</span>{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px]">{currentUser.uid}</code>
            </div>
            <p className="pt-1 text-[11px] text-[#738094]">
              Only the restaurant Owner can authorize this UID for Kitchen or Co-Owner access.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate(getDefaultRedirectForRole(roleState))}
              className="flex-1 rounded-xl border border-[#DCE3EC] bg-white py-2.5 px-4 text-sm font-semibold text-[#182435] hover:bg-[#F5F7FA] transition-colors"
            >
              Go to My Portal
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOutUser();
                setLoggedVisit(false);
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#101B2D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#17263D] transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Switch Account
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[78vh] max-w-md flex-col items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#DCE3EC] bg-white p-7 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <VendorEaseLogo variant="light" />
          {!isMgmt && (
            <button
              type="button"
              onClick={() => onNavigate(selectedRestaurantId ? `/menu/${selectedRestaurantId}` : '/')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#5B677B] hover:text-[#101B2D]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Menu
            </button>
          )}
        </div>

        <div className="text-center space-y-2.5">
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${meta.bg}`}>
            <PortalIcon className={`h-7 w-7 ${meta.accent}`} />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0E9F8A]">
            {meta.eyebrow}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#101B2D]">
            {meta.title}
          </h1>
          <p className="text-sm leading-relaxed text-[#5B677B]">{meta.subtitle}</p>
        </div>

        {authError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
            {authError}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={!authReady}
            onClick={signInWithGoogle}
            className="ve-focus-ring flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0E9F8A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0A8270] disabled:opacity-60 transition-colors"
          >
            <LogIn className="h-4 w-4" />
            {authReady ? 'Sign in with Google' : 'Connecting...'}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#738094]">
            <Lock className="h-3 w-3" />
            <span>
              {isMgmt
                ? 'No public registration · Enforced by Firestore Security Rules'
                : 'Verified customer authentication via Firebase Auth'}
            </span>
          </div>
        </div>

        {/* Strictly separated links: Customer login links ONLY to customer registration; Management login has NO public signup */}
        {!isMgmt && (
          <div className="border-t border-[#E3E8F0] pt-4 text-center text-xs text-[#5B677B]">
            New customer?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/customer/register')}
              className="font-semibold text-[#0E9F8A] hover:underline"
            >
              Complete Customer Registration
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
