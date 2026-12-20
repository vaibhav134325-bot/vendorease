import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parsePortalPath } from '../src/lib/portalRouter';
import {
  DEFAULT_DENY_PERMISSIONS,
  FULL_OWNER_PERMISSIONS,
  canAccessPortalRoute,
  getDefaultRedirectForRole,
  normalizeStaffPermissions,
  type RoleAccessState,
} from '../src/lib/rbacEngine';

function makeState(overrides: Partial<RoleAccessState>): RoleAccessState {
  return {
    isAuthenticated: false,
    uid: null,
    restaurantId: 'rest-A',
    isAdmin: false,
    isOwner: false,
    isKitchen: false,
    isDeliveryStaff: false,
    isActiveStaff: false,
    isDeactivatedStaff: false,
    staffRole: null,
    permissions: { ...DEFAULT_DENY_PERMISSIONS },
    ...overrides,
  };
}

function run() {
  // 1. Two-Portal Route Parsing
  assert.deepEqual(parsePortalPath('/menu/rest-A'), {
    portal: 'customer',
    page: 'menu',
    restaurantId: 'rest-A',
    rawPath: '/menu/rest-A',
  });
  assert.equal(parsePortalPath('/customer/login').portal, 'customer');
  assert.equal(parsePortalPath('/customer/login').page, 'login');
  assert.equal(parsePortalPath('/customer/register').page, 'register');
  assert.equal(parsePortalPath('/customer/my-orders').page, 'orders');
  assert.equal(parsePortalPath('/customer/my-bill').page, 'bill');
  assert.equal(parsePortalPath('/customer/profile').page, 'profile');

  assert.deepEqual(parsePortalPath('/management/login'), {
    portal: 'owner',
    page: 'login',
    isManagementPath: true,
    rawPath: '/management/login',
  });
  assert.deepEqual(parsePortalPath('/management/owner'), {
    portal: 'owner',
    page: 'dashboard',
    isManagementPath: true,
    rawPath: '/management/owner',
  });
  assert.deepEqual(parsePortalPath('/management/owner/customers'), {
    portal: 'owner',
    page: 'customers',
    isManagementPath: true,
    rawPath: '/management/owner/customers',
  });
  assert.deepEqual(parsePortalPath('/management/owner/staff'), {
    portal: 'owner',
    page: 'staff',
    isManagementPath: true,
    rawPath: '/management/owner/staff',
  });
  assert.deepEqual(parsePortalPath('/management/kitchen'), {
    portal: 'staff',
    page: 'kitchen',
    isManagementPath: true,
    rawPath: '/management/kitchen',
  });

  // 2. Access Control Matrix (Two-Portal Isolation)
  const unauth = makeState({});
  const customer = makeState({
    isAuthenticated: true,
    uid: 'cust-1',
    restaurantId: 'rest-A',
  });
  const kitchen = makeState({
    isAuthenticated: true,
    uid: 'kit-1',
    restaurantId: 'rest-A',
    isKitchen: true,
    isActiveStaff: true,
    staffRole: 'kitchen',
    permissions: normalizeStaffPermissions(
      { canViewOrders: true, canUpdateOrderStatus: true, canViewStock: true },
      'kitchen'
    ),
  });
  const deactivatedKitchen = makeState({
    isAuthenticated: true,
    uid: 'kit-2',
    restaurantId: 'rest-A',
    isKitchen: true,
    isActiveStaff: false,
    isDeactivatedStaff: true,
    staffRole: 'kitchen',
  });
  const ownerA = makeState({
    isAuthenticated: true,
    uid: 'owner-A',
    restaurantId: 'rest-A',
    isOwner: true,
    isActiveStaff: true,
    staffRole: 'owner',
    permissions: { ...FULL_OWNER_PERMISSIONS },
  });

  // Unauthenticated denied from management
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), unauth, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), unauth, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/menu/rest-A'), unauth, 'rest-A').allowed, true);

  // Customer strictly blocked from Owner & Kitchen portals
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), customer, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner/customers'), customer, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), customer, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/customer/profile'), customer, 'rest-A').allowed, true);

  // Kitchen staff allowed on Kitchen only; blocked from Owner, Customers CRM, and Staff management
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), kitchen, 'rest-A').allowed, true);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), kitchen, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner/customers'), kitchen, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner/staff'), kitchen, 'rest-A').allowed, false);

  // Deactivated Kitchen staff completely blocked
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), deactivatedKitchen, 'rest-A').reason, 'deactivated');
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), deactivatedKitchen, 'rest-A').reason, 'deactivated');

  // Cross-restaurant Owner isolation
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), ownerA, 'rest-B').reason, 'wrong_restaurant');
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), ownerA, 'rest-B').reason, 'wrong_restaurant');

  // Authorized Owner allowed
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), ownerA, 'rest-A').allowed, true);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner/customers'), ownerA, 'rest-A').allowed, true);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), ownerA, 'rest-A').allowed, true);

  // Default redirects
  assert.equal(getDefaultRedirectForRole(ownerA), '/management/owner');
  assert.equal(getDefaultRedirectForRole(kitchen), '/management/kitchen');
  assert.equal(getDefaultRedirectForRole(customer), '/menu/rest-A');

  // 3. Default-Deny Permission Normalization
  const normalized = normalizeStaffPermissions({ canViewOrders: true }, 'kitchen');
  assert.equal(normalized.canViewOrders, true);
  assert.equal(normalized.canUpdateStock, false);
  assert.equal(normalized.canCollectCod, false);
  assert.equal(normalized.canManageTables, false);
  assert.equal(normalized.canViewPlatformOrders, false);

  // 4. Static Firestore Rules Isolation Checks
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  const extractBlock = (marker: string): string => {
    const idx = rules.indexOf(marker);
    assert.ok(idx !== -1, `Missing rules block: ${marker}`);
    return rules.slice(idx, idx + 2200);
  };

  // KitchenTicket validator must exclude all financial & PII fields
  const ktFn = extractBlock('function isValidKitchenTicket(');
  const ktEnd = ktFn.indexOf('function isValidCategory');
  const ktBody = ktEnd > 0 ? ktFn.slice(0, ktEnd) : ktFn;
  for (const forbidden of [
    'totalAmount',
    'subtotal',
    'taxAmount',
    'customerPhone',
    'customerEmail',
    'deliveryAddress',
    'upiReferenceInput',
    'paymentStatus',
    'customerName',
  ]) {
    assert.ok(
      !ktBody.includes(`'${forbidden}'`),
      `KitchenTicket schema must NOT contain forbidden field '${forbidden}'`
    );
  }

  // /customers list must be owner-only
  const customersBlock = extractBlock('match /customers/{customerUid}');
  assert.match(customersBlock, /allow list:\s*if\s*isVerifiedUser\(\).*isRestaurantOwner\(restaurantId\)/);
  assert.ok(!customersBlock.slice(0, 600).includes('isKitchenStaff'), 'Kitchen must not access /customers');

  // /orders block must not allow isKitchenStaff read/update
  const ordersStart = rules.indexOf('match /orders/{orderId}');
  const ordersSlice = rules.slice(ordersStart, rules.indexOf('match /customers/{customerUid}'));
  assert.ok(!ordersSlice.includes('isKitchenStaff('), 'Kitchen must NOT have read or write rules on /orders');

  // /privateSettings must not allow isKitchenStaff read
  const privBlock = extractBlock('match /privateSettings/{settingId}');
  assert.ok(!privBlock.slice(0, 500).includes('isKitchenStaff('), 'Kitchen must NOT read /privateSettings');

  // /platformIntegrations get & list must be owner-only
  const platBlock = extractBlock('match /platformIntegrations/{integrationId}');
  assert.match(platBlock, /allow get:[\s\S]{0,200}isRestaurantOwner\(existing\(\)\.restaurantId\)/);
  assert.match(platBlock, /allow list:[\s\S]{0,200}isRestaurantOwner\(resource\.data\.restaurantId\)/);
  assert.ok(!platBlock.slice(0, 1200).includes('isRestaurantStaffOrOwner'), 'platformIntegrations must not allow staff read');

  // /kitchenTickets must be owner, kitchen (with canViewOrders), or customer own
  const ktBlock = extractBlock('match /kitchenTickets/{orderId}');
  assert.ok(ktBlock.includes("hasStaffPermission(restaurantId, 'canViewOrders')"));
  assert.ok(ktBlock.includes("hasStaffPermission(restaurantId, 'canUpdateOrderStatus')"));

  // /ownerPrivate and /staffPrivate must be strictly owner-only
  const ownerPrivBlock = extractBlock('match /ownerPrivate/{docId}');
  assert.ok(ownerPrivBlock.slice(0, 400).includes('isRestaurantOwner(restaurantId)'));
  assert.ok(!ownerPrivBlock.slice(0, 600).includes('isKitchenStaff'));
  const staffPrivBlock = extractBlock('match /staffPrivate/{staffUid}');
  assert.ok(staffPrivBlock.slice(0, 400).includes('isRestaurantOwner(restaurantId)'));
  assert.ok(!staffPrivBlock.slice(0, 600).includes('isKitchenStaff'));

  // /management base route and /management/delivery route
  assert.deepEqual(parsePortalPath('/management'), {
    portal: 'owner',
    page: 'login',
    isManagementPath: true,
    rawPath: '/management',
  });
  assert.deepEqual(parsePortalPath('/management/delivery'), {
    portal: 'staff',
    page: 'delivery',
    isManagementPath: true,
    rawPath: '/management/delivery',
  });
  const delivery = makeState({
    isAuthenticated: true,
    uid: 'del-1',
    restaurantId: 'rest-A',
    isDeliveryStaff: true,
    isActiveStaff: true,
    staffRole: 'delivery',
  });
  assert.equal(getDefaultRedirectForRole(delivery), '/management/delivery');
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/delivery'), customer, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/delivery'), delivery, 'rest-A').allowed, true);

  // 5. Structural Separate-Portal UI Assertions (Zero cross-portal leakage)
  const custHeader = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CustomerWebsiteHeader.tsx'), 'utf8');
  for (const forbidden of ['/management', '/owner', '/staff', 'Owner Portal', 'Kitchen Portal']) {
    assert.ok(!custHeader.includes(forbidden), `CustomerWebsiteHeader must NOT contain '${forbidden}'`);
  }

  const custPortal = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CustomerPortal.tsx'), 'utf8');
  assert.ok(!custPortal.includes("setActiveRole('owner')"), "CustomerPortal must NOT switch activeRole to 'owner'");
  assert.ok(!custPortal.includes('Go to Owner Setup'), "CustomerPortal must NOT link to Owner Setup");
  assert.ok(!custPortal.includes('/management'), "CustomerPortal must NOT link to /management");

  const roleGate = fs.readFileSync(path.resolve(process.cwd(), 'src/components/RoleAuthGate.tsx'), 'utf8');
  assert.ok(!roleGate.includes('Continue as Customer'), 'RoleAuthGate must NOT cross-link to customer portal');
  assert.ok(!roleGate.includes('Return to Customer Ordering'), 'RoleAuthGate must NOT cross-link to customer portal');

  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('CustomerWebsiteHeader'), 'App.tsx must render dedicated CustomerWebsiteHeader');
  assert.ok(appSrc.includes('CustomerWebsiteFooter'), 'App.tsx must render dedicated CustomerWebsiteFooter');
  assert.ok(appSrc.includes('<TopBar route={route}'), 'App.tsx must render TopBar strictly in Management Portal branch');

  // /customer root route opens Customer Website storefront
  assert.deepEqual(parsePortalPath('/customer'), {
    portal: 'customer',
    page: 'menu',
    rawPath: '/customer',
  });

  // /restaurants create must require bootstrap isAdmin() (no public Owner self-claiming)
  const restStart = rules.indexOf('match /restaurants/{restaurantId}');
  const restCreateSlice = rules.slice(restStart, restStart + 450);
  assert.match(restCreateSlice, /allow create:[\s\S]{0,300}\bisAdmin\(\)/);
  assert.ok(!restCreateSlice.includes('incoming().ownerUid == request.auth.uid'), 'Public users must not self-create owner restaurants');

  // Public restaurant validator must NOT contain bank account, IFSC, salary, or owner personal fields
  const restFn = extractBlock('function isValidRestaurant(');
  const restFnEnd = restFn.indexOf('function isValidStaffMember');
  const restFnBody = restFnEnd > 0 ? restFn.slice(0, restFnEnd) : restFn;
  for (const privateField of [
    'bankAccountNumber',
    'bankIfsc',
    'bankName',
    'accountHolderName',
    'ownerPersonalPhone',
    'ownerPersonalEmail',
    'ownerLegalName',
    'salary',
  ]) {
    assert.ok(!restFnBody.includes(`'${privateField}'`), `Public restaurant schema must NOT allow private field '${privateField}'`);
  }
  assert.ok(restFnBody.includes("'merchantUpiId'") && restFnBody.includes("'merchantAccountName'"), 'Public checkout QR requires merchantUpiId and merchantAccountName');

  // /diningSessions must NOT grant Kitchen read/list/create/update (financial totals & bills!)
  const dsBlock = extractBlock('match /diningSessions/{sessionId}');
  const dsEnd = dsBlock.indexOf('match /privateSettings/{settingId}');
  const dsBody = dsEnd > 0 ? dsBlock.slice(0, dsEnd) : dsBlock;
  assert.ok(!dsBody.includes('isRestaurantStaffOrOwner('), 'diningSessions must NOT grant Kitchen access via isRestaurantStaffOrOwner');
  assert.ok(!dsBody.includes('isKitchenStaff('), 'diningSessions must NOT grant Kitchen access');

  // Co-owner isRestaurantOwner & staff create must fail closed on missing isActive or restaurantId
  const ownerFn = extractBlock('function isRestaurantOwner(restaurantId)');
  assert.ok(ownerFn.slice(0, 500).includes("data.isActive == true"), 'isRestaurantOwner must strictly require isActive == true');
  assert.ok(!ownerFn.slice(0, 500).includes("!('isActive' in"), 'isRestaurantOwner must NOT default missing isActive to true');
  const staffCreateBlock = extractBlock('match /staff/{staffUid}');
  assert.ok(staffCreateBlock.includes("'restaurantId' in incoming() && incoming().restaurantId == restaurantId"), 'staff create must require matching restaurantId');
  assert.ok(staffCreateBlock.includes("'isActive' in incoming() && incoming().isActive is bool"), 'staff create must require explicit isActive boolean');

  // Scenario: Unapproved Kitchen Google account (authenticated, NOT in staff) is denied on Kitchen & Owner
  const unapprovedKitchen = makeState({
    isAuthenticated: true,
    uid: 'new-google-user',
    restaurantId: 'rest-A',
    isKitchen: false,
    isActiveStaff: false,
    staffRole: null,
  });
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), unapprovedKitchen, 'rest-A').allowed, false);
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/owner'), unapprovedKitchen, 'rest-A').allowed, false);

  // Scenario: Cross-restaurant Kitchen staff blocked
  assert.equal(canAccessPortalRoute(parsePortalPath('/management/kitchen'), kitchen, 'rest-B').reason, 'wrong_restaurant');

  // 6. Server-side Auth Verification Checks
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('if (!user.emailVerified)'), 'server.ts must enforce emailVerified');
  assert.ok(serverSrc.includes('role === \'owner\' && isActive === true'), 'server.ts must fail closed on missing isActive');
  assert.ok(serverSrc.includes('requireRestaurantOwner(req, res)'), 'server.ts must enforce owner checks on protected endpoints');

  console.log('ALL TWO-PORTAL SECURITY CHECKS PASSED');
}

run();
