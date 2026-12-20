import { useCallback, useEffect, useState } from 'react';

export type PortalType = 'customer' | 'owner' | 'staff';

export type CustomerPage = 'menu' | 'login' | 'register' | 'orders' | 'bill' | 'profile';

export type OwnerPage =
  | 'login'
  | 'dashboard'
  | 'orders'
  | 'menu'
  | 'stock'
  | 'tables'
  | 'payments'
  | 'delivery'
  | 'customers'
  | 'staff'
  | 'permissions'
  | 'settings';

export type StaffPage = 'login' | 'kitchen' | 'delivery';

export type ParsedPortalRoute =
  | { portal: 'customer'; page: CustomerPage; restaurantId?: string; rawPath: string }
  | { portal: 'owner'; page: OwnerPage; isManagementPath?: boolean; rawPath: string }
  | { portal: 'staff'; page: StaffPage; isManagementPath?: boolean; rawPath: string };

const OWNER_PAGE_SET = new Set<OwnerPage>([
  'login',
  'dashboard',
  'orders',
  'menu',
  'stock',
  'tables',
  'payments',
  'delivery',
  'customers',
  'staff',
  'permissions',
  'settings',
]);

export function parsePortalPath(pathname: string): ParsedPortalRoute {
  const cleanPath = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const segments = cleanPath.split('/').filter(Boolean);

  if (segments.length === 0) {
    return { portal: 'customer', page: 'menu', rawPath: '/' };
  }

  const head = segments[0].toLowerCase();

  // Public Customer Portal: /menu/:restaurantId
  if (head === 'menu') {
    const restId = segments[1] ? decodeURIComponent(segments[1]).trim() : undefined;
    return {
      portal: 'customer',
      page: 'menu',
      restaurantId: restId || undefined,
      rawPath: cleanPath,
    };
  }

  // Public Customer Portal: /customer and /customer/*
  if (head === 'customer') {
    const sub = (segments[1] || 'menu').toLowerCase();
    if (sub === 'login') return { portal: 'customer', page: 'login', rawPath: cleanPath };
    if (sub === 'register' || sub === 'signup') return { portal: 'customer', page: 'register', rawPath: cleanPath };
    if (sub === 'bill' || sub === 'bills' || sub === 'my-bill') return { portal: 'customer', page: 'bill', rawPath: cleanPath };
    if (sub === 'orders' || sub === 'order' || sub === 'my-orders') return { portal: 'customer', page: 'orders', rawPath: cleanPath };
    if (sub === 'profile' || sub === 'account') return { portal: 'customer', page: 'profile', rawPath: cleanPath };
    if (sub === 'menu') return { portal: 'customer', page: 'menu', rawPath: cleanPath };
    return { portal: 'customer', page: 'menu', rawPath: cleanPath };
  }

  // Private Management Portal: /management/*
  if (head === 'management') {
    const sub = (segments[1] || 'login').toLowerCase();
    if (sub === 'login') {
      return { portal: 'owner', page: 'login', isManagementPath: true, rawPath: cleanPath };
    }
    if (sub === 'kitchen') {
      return { portal: 'staff', page: 'kitchen', isManagementPath: true, rawPath: cleanPath };
    }
    if (sub === 'delivery') {
      return { portal: 'staff', page: 'delivery', isManagementPath: true, rawPath: cleanPath };
    }
    if (sub === 'owner') {
      const tab = (segments[2] || 'dashboard').toLowerCase() as OwnerPage;
      if (OWNER_PAGE_SET.has(tab) && tab !== 'login') {
        return { portal: 'owner', page: tab, isManagementPath: true, rawPath: cleanPath };
      }
      return { portal: 'owner', page: 'dashboard', isManagementPath: true, rawPath: cleanPath };
    }
    return { portal: 'owner', page: 'login', isManagementPath: true, rawPath: cleanPath };
  }

  // Backwards-compatible aliases for /owner/*
  if (head === 'owner') {
    const sub = (segments[1] || 'dashboard').toLowerCase() as OwnerPage;
    if (OWNER_PAGE_SET.has(sub)) {
      return { portal: 'owner', page: sub, isManagementPath: false, rawPath: cleanPath };
    }
    return { portal: 'owner', page: 'dashboard', isManagementPath: false, rawPath: cleanPath };
  }

  // Backwards-compatible aliases for /staff/*
  if (head === 'staff') {
    const sub = (segments[1] || 'login').toLowerCase();
    if (sub === 'kitchen') return { portal: 'staff', page: 'kitchen', isManagementPath: false, rawPath: cleanPath };
    if (sub === 'delivery') return { portal: 'staff', page: 'delivery', isManagementPath: false, rawPath: cleanPath };
    return { portal: 'staff', page: 'login', isManagementPath: false, rawPath: cleanPath };
  }

  // Unknown paths safely fall back to public customer menu
  return { portal: 'customer', page: 'menu', rawPath: cleanPath };
}

export function usePortalRouter() {
  const [route, setRoute] = useState<ParsedPortalRoute>(() =>
    typeof window !== 'undefined'
      ? parsePortalPath(window.location.pathname)
      : { portal: 'customer', page: 'menu', rawPath: '/' }
  );

  useEffect(() => {
    const handlePop = () => {
      setRoute(parsePortalPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    if (typeof window === 'undefined') return;
    const normalized = to.startsWith('/') ? to : `/${to}`;
    if (window.location.pathname !== normalized) {
      if (opts?.replace) {
        window.history.replaceState({}, '', normalized + window.location.search);
      } else {
        window.history.pushState({}, '', normalized);
      }
    }
    setRoute(parsePortalPath(normalized));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return { route, navigate };
}
