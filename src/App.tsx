import { useEffect, useMemo } from 'react';
import { VendorEaseProvider, useVendorEase } from './context/VendorEaseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar } from './components/TopBar';
import {
  CustomerWebsiteFooter,
  CustomerWebsiteHeader,
} from './components/CustomerWebsiteHeader';
import { OwnerDashboard } from './components/OwnerDashboard';
import type { OwnerTab } from './components/OwnerDashboard';
import { KitchenDashboard } from './components/KitchenDashboard';
import { CustomerPortal } from './components/CustomerPortal';
import { CustomerProfileView } from './components/CustomerProfileView';
import { DeliveryStaffPortal } from './components/DeliveryStaffPortal';
import { PortalLoginView } from './components/PortalLoginView';
import { usePortalRouter } from './lib/portalRouter';
import type { OwnerPage } from './lib/portalRouter';
import { canAccessPortalRoute } from './lib/rbacEngine';
import type { RoleAccessState } from './lib/rbacEngine';

function mapOwnerPageToTab(page: OwnerPage): OwnerTab {
  switch (page) {
    case 'orders':
    case 'payments':
      return 'orders';
    case 'menu':
    case 'stock':
      return 'menu';
    case 'tables':
      return 'tables';
    case 'delivery':
      return 'delivery';
    case 'customers':
      return 'customers';
    case 'staff':
    case 'permissions':
      return 'staff';
    case 'settings':
      return 'qr_brand';
    case 'dashboard':
    default:
      return 'overview';
  }
}

function VendorEaseWorkspace() {
  const {
    authReady,
    currentUser,
    staffRoleLoaded,
    isAdmin,
    isOwner,
    isKitchen,
    isDeliveryStaff,
    isActiveStaff,
    isDeactivatedStaff,
    currentStaffRole,
    staffPermissions,
    restaurants,
    restaurant,
    selectedRestaurantId,
    setSelectedRestaurantId,
    setActiveRole,
  } = useVendorEase();

  const { route, navigate } = usePortalRouter();

  // Sync /menu/:restaurantId into active restaurant selection when available
  useEffect(() => {
    if (route.portal === 'customer' && route.restaurantId) {
      const exists = restaurants.some((r) => r.id === route.restaurantId);
      if (exists && selectedRestaurantId !== route.restaurantId) {
        setSelectedRestaurantId(route.restaurantId);
      }
    }
  }, [route, restaurants, selectedRestaurantId, setSelectedRestaurantId]);

  // Keep context activeRole scoped to the current portal route (for Firestore listener isolation)
  useEffect(() => {
    if (route.portal === 'owner') {
      setActiveRole('owner');
    } else if (route.portal === 'staff' && route.page === 'kitchen') {
      setActiveRole('kitchen');
    } else if (route.portal === 'staff' && route.page === 'delivery') {
      setActiveRole('delivery');
    } else {
      setActiveRole('customer');
    }
  }, [route.portal, route.page, setActiveRole]);

  const roleState: RoleAccessState = useMemo(
    () => ({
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
    }),
    [
      currentUser,
      selectedRestaurantId,
      isAdmin,
      isOwner,
      isKitchen,
      isDeliveryStaff,
      isActiveStaff,
      isDeactivatedStaff,
      currentStaffRole,
      staffPermissions,
    ]
  );

  const access = canAccessPortalRoute(route, roleState, selectedRestaurantId);

  const renderLoadingShell = () => (
    <main className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#DCE3EC] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#0E9F8A] border-t-transparent" />
        <p className="mt-4 text-sm font-medium text-[#5B677B]">Verifying portal access...</p>
      </div>
    </main>
  );

  // ==================== PORTAL 1: PUBLIC CUSTOMER WEBSITE ====================
  if (route.portal === 'customer') {
    const initialCustomerView =
      route.page === 'orders' || route.page === 'bill' ? 'tracking' : 'menu';

    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#182435]">
        <CustomerWebsiteHeader route={route} onNavigate={navigate} />
        <div className="flex-1">
          {route.page === 'login' ? (
            <PortalLoginView portal="customer" onNavigate={navigate} />
          ) : route.page === 'register' || route.page === 'profile' ? (
            <CustomerProfileView mode={route.page} onNavigate={navigate} />
          ) : (
            <CustomerPortal initialView={initialCustomerView} />
          )}
        </div>
        <CustomerWebsiteFooter
          restaurantName={restaurant?.name}
          restaurantAddress={restaurant?.address}
          restaurantPhone={restaurant?.phone}
        />
      </div>
    );
  }

  // ==================== PORTAL 2: PRIVATE MANAGEMENT PORTAL ====================
  const renderManagementContent = () => {
    if (route.page === 'login') {
      return (
        <PortalLoginView
          portal={route.portal}
          isManagementPortal={Boolean(route.isManagementPath)}
          onNavigate={navigate}
        />
      );
    }

    if (route.portal === 'owner') {
      if (!authReady || (currentUser && !staffRoleLoaded)) {
        return renderLoadingShell();
      }
      if (!access.allowed) {
        return (
          <PortalLoginView
            portal="owner"
            isManagementPortal={Boolean(route.isManagementPath)}
            onNavigate={navigate}
            accessDeniedReason={
              access.reason === 'unauthenticated' ? null : (access.reason ?? 'wrong_role')
            }
          />
        );
      }
      return (
        <OwnerDashboard
          initialTab={mapOwnerPageToTab(route.page)}
          staffMode={route.page === 'permissions' ? 'permissions' : 'all'}
        />
      );
    }

    if (!authReady || (currentUser && !staffRoleLoaded)) {
      return renderLoadingShell();
    }
    if (!access.allowed) {
      return (
        <PortalLoginView
          portal="staff"
          isManagementPortal={Boolean(route.isManagementPath)}
          onNavigate={navigate}
          accessDeniedReason={
            access.reason === 'unauthenticated' ? null : (access.reason ?? 'wrong_role')
          }
        />
      );
    }
    if (route.page === 'delivery') {
      return <DeliveryStaffPortal />;
    }
    return <KitchenDashboard />;
  };

  return (
    <div className="min-h-screen bg-[#EEF2F6] text-[#182435]">
      <TopBar route={route} onNavigate={navigate} />
      {renderManagementContent()}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VendorEaseProvider>
        <VendorEaseWorkspace />
      </VendorEaseProvider>
    </ErrorBoundary>
  );
}
