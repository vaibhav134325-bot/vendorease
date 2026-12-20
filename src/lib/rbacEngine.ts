import type { Order, StaffPermissionKey, StaffPermissions, StaffRole, DeliveryOrderRecord } from '../types/vendorease';
import type { ParsedPortalRoute } from './portalRouter';

export const DEFAULT_DENY_PERMISSIONS: StaffPermissions = {
  canViewOrders: false,
  canUpdateOrderStatus: false,
  canViewStock: false,
  canUpdateStock: false,
  canManageTables: false,
  canViewAssignedDeliveries: false,
  canUpdateDeliveryStatus: false,
  canCollectCod: false,
  canViewPlatformOrders: false,
};

export const FULL_OWNER_PERMISSIONS: StaffPermissions = {
  canViewOrders: true,
  canUpdateOrderStatus: true,
  canViewStock: true,
  canUpdateStock: true,
  canManageTables: true,
  canViewAssignedDeliveries: true,
  canUpdateDeliveryStatus: true,
  canCollectCod: true,
  canViewPlatformOrders: true,
};

export const PERMISSION_DEFINITIONS: Array<{
  key: StaffPermissionKey;
  label: string;
  description: string;
  roles: StaffRole[];
  sensitive?: boolean;
}> = [
  {
    key: 'canViewOrders',
    label: 'View Approved Kitchen Orders',
    description: 'Allows viewing only payment-approved kitchen tickets (never unpaid or financial totals).',
    roles: ['kitchen'],
  },
  {
    key: 'canUpdateOrderStatus',
    label: 'Update Order Preparation Status',
    description: 'Allows moving kitchen tickets between Preparing, Ready, and Served.',
    roles: ['kitchen'],
  },
  {
    key: 'canViewStock',
    label: 'View Inventory Stock Levels',
    description: 'Allows seeing current stock status of menu items and drinks.',
    roles: ['kitchen'],
  },
  {
    key: 'canUpdateStock',
    label: 'Modify Inventory & Stock Counts',
    description: 'Default OFF. When enabled, kitchen staff can update item stock quantities and availability.',
    roles: ['kitchen'],
    sensitive: true,
  },
  {
    key: 'canManageTables',
    label: 'Manage Table Cleaning & Status',
    description: 'Default OFF. Allows marking tables cleaned or ready for seating.',
    roles: ['kitchen'],
  },
  {
    key: 'canViewPlatformOrders',
    label: 'View Approved Aggregator KOTs',
    description: 'Default OFF. Shows approved platform orders on the kitchen display without API keys or payouts.',
    roles: ['kitchen'],
  },
  {
    key: 'canViewAssignedDeliveries',
    label: 'View Own Assigned Deliveries',
    description: 'Restricts rider strictly to deliveries assigned to their own account.',
    roles: ['delivery'],
  },
  {
    key: 'canUpdateDeliveryStatus',
    label: 'Update Assigned Delivery Status',
    description: 'Allows updating pickup, out-for-delivery, and completed status on own deliveries.',
    roles: ['delivery'],
  },
  {
    key: 'canCollectCod',
    label: 'Record Cash-on-Delivery Collection',
    description: 'Default OFF. Allows recording cash collected on assigned COD deliveries (owner still verifies).',
    roles: ['delivery'],
    sensitive: true,
  },
];

export function getSuggestedRolePermissions(role: StaffRole): StaffPermissions {
  if (role === 'owner') {
    return { ...FULL_OWNER_PERMISSIONS };
  }
  if (role === 'kitchen') {
    return {
      ...DEFAULT_DENY_PERMISSIONS,
      canViewOrders: true,
      canUpdateOrderStatus: true,
      canViewStock: true,
      canUpdateStock: false, // Owner must explicitly grant stock edits
    };
  }
  if (role === 'delivery') {
    return {
      ...DEFAULT_DENY_PERMISSIONS,
      canViewAssignedDeliveries: true,
      canUpdateDeliveryStatus: true,
      canCollectCod: false, // Owner must explicitly grant COD collection
    };
  }
  return { ...DEFAULT_DENY_PERMISSIONS };
}

/**
 * Default-deny normalization: every missing or non-boolean field strictly becomes false.
 */
export function normalizeStaffPermissions(
  raw: Partial<StaffPermissions> | null | undefined,
  role: StaffRole | null | undefined
): StaffPermissions {
  if (role === 'owner') {
    return { ...FULL_OWNER_PERMISSIONS };
  }
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DENY_PERMISSIONS };
  }
  return {
    canViewOrders: raw.canViewOrders === true,
    canUpdateOrderStatus: raw.canUpdateOrderStatus === true,
    canViewStock: raw.canViewStock === true,
    canUpdateStock: raw.canUpdateStock === true,
    canManageTables: raw.canManageTables === true,
    canViewAssignedDeliveries: raw.canViewAssignedDeliveries === true,
    canUpdateDeliveryStatus: raw.canUpdateDeliveryStatus === true,
    canCollectCod: raw.canCollectCod === true,
    canViewPlatformOrders: raw.canViewPlatformOrders === true,
  };
}

export interface RoleAccessState {
  isAuthenticated: boolean;
  uid: string | null;
  restaurantId: string | null;
  isAdmin: boolean;
  isOwner: boolean;
  isKitchen: boolean;
  isDeliveryStaff: boolean;
  isActiveStaff: boolean;
  isDeactivatedStaff: boolean;
  staffRole: StaffRole | null;
  permissions: StaffPermissions;
}

export function canAccessPortalRoute(
  route: ParsedPortalRoute,
  state: RoleAccessState,
  targetRestaurantId?: string | null
): { allowed: boolean; reason?: 'unauthenticated' | 'deactivated' | 'wrong_role' | 'wrong_restaurant' } {
  // Public routes and login pages are always reachable
  if (
    route.portal === 'customer' &&
    (route.page === 'menu' ||
      route.page === 'login' ||
      route.page === 'register' ||
      route.page === 'bill' ||
      route.page === 'orders' ||
      route.page === 'profile')
  ) {
    return { allowed: true };
  }
  if (route.page === 'login') {
    return { allowed: true };
  }

  // Protected Owner Portal
  if (route.portal === 'owner') {
    if (!state.isAuthenticated) {
      return { allowed: false, reason: 'unauthenticated' };
    }
    if (state.isDeactivatedStaff && !state.isAdmin && !state.isOwner) {
      return { allowed: false, reason: 'deactivated' };
    }
    if (!state.isOwner && !state.isAdmin) {
      return { allowed: false, reason: 'wrong_role' };
    }
    if (
      targetRestaurantId &&
      state.restaurantId &&
      targetRestaurantId !== state.restaurantId &&
      !state.isAdmin
    ) {
      return { allowed: false, reason: 'wrong_restaurant' };
    }
    return { allowed: true };
  }

  // Protected Staff Portal
  if (route.portal === 'staff') {
    if (!state.isAuthenticated) {
      return { allowed: false, reason: 'unauthenticated' };
    }
    if (state.isDeactivatedStaff && !state.isOwner && !state.isAdmin) {
      return { allowed: false, reason: 'deactivated' };
    }
    if (
      targetRestaurantId &&
      state.restaurantId &&
      targetRestaurantId !== state.restaurantId &&
      !state.isAdmin
    ) {
      return { allowed: false, reason: 'wrong_restaurant' };
    }
    if (route.page === 'kitchen') {
      if (state.isOwner || state.isAdmin) return { allowed: true };
      if (state.isKitchen && state.isActiveStaff) return { allowed: true };
      return { allowed: false, reason: 'wrong_role' };
    }
    if (route.page === 'delivery') {
      if (state.isOwner || state.isAdmin) return { allowed: true };
      if (state.isDeliveryStaff && state.isActiveStaff) return { allowed: true };
      return { allowed: false, reason: 'wrong_role' };
    }
  }

  return { allowed: false, reason: 'wrong_role' };
}

export function getDefaultRedirectForRole(state: RoleAccessState): string {
  if (state.isAdmin || state.isOwner) return '/management/owner';
  if (state.isKitchen && state.isActiveStaff) return '/management/kitchen';
  if (state.isDeliveryStaff && state.isActiveStaff) return '/management/delivery';
  return state.restaurantId ? `/menu/${state.restaurantId}` : '/customer/my-orders';
}

export function isKitchenTicketAllowed(
  order: Pick<Order, 'kitchenTicketIssued' | 'restaurantId'>,
  restaurantId: string | null | undefined
): boolean {
  if (!restaurantId || order.restaurantId !== restaurantId) return false;
  return order.kitchenTicketIssued === true;
}

export function isDeliveryAssignedToUser(
  delivery: Pick<DeliveryOrderRecord, 'assignedStaffUid' | 'restaurantId'>,
  uid: string | null | undefined,
  restaurantId: string | null | undefined
): boolean {
  if (!uid || !restaurantId) return false;
  if (delivery.restaurantId !== restaurantId) return false;
  return delivery.assignedStaffUid === uid;
}
