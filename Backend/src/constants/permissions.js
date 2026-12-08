/**
 * Granular admin-console permissions (Jumia-style marketplace ops).
 * Role presets fill checkboxes; any staff user can then be customized.
 */

export const STAFF_ROLES = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    description: 'Full platform control — all menus and all cases',
  },
  {
    id: 'operations',
    label: 'Operations (OR)',
    description: 'Order fulfillment, hub intake, SLA follow-ups',
  },
  {
    id: 'catalog',
    label: 'Catalog Reviewer (ER)',
    description: 'Product and category approval queues',
  },
  {
    id: 'vendor_ops',
    label: 'Vendor Ops',
    description: 'Seller onboarding, KYC, and account status',
  },
  {
    id: 'finance',
    label: 'Finance',
    description: 'Payouts, revenue, and expense tracking',
  },
  {
    id: 'support',
    label: 'Support',
    description: 'Disputes, customer accounts, order lookups',
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'No preset — only the permissions you check',
  },
];

/** Grouped for the user-detail checkbox UI */
export const PERMISSION_GROUPS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    permissions: [
      { id: 'dashboard.view', label: 'View dashboard' },
      { id: 'dashboard.analytics', label: 'View revenue & analytics' },
    ],
  },
  {
    id: 'orders',
    label: 'Orders',
    permissions: [
      { id: 'orders.view', label: 'View orders' },
      { id: 'orders.manage', label: 'Update order status / payment' },
      { id: 'orders.hub', label: 'Receive at hub' },
      { id: 'orders.assign', label: 'Assign orders to staff' },
      { id: 'orders.view_all', label: 'See all orders (not only assigned)' },
    ],
  },
  {
    id: 'vendors',
    label: 'Vendors',
    permissions: [
      { id: 'vendors.view', label: 'View vendors' },
      { id: 'vendors.approve', label: 'Approve / reject / suspend vendors & KYC' },
      { id: 'vendors.assign', label: 'Assign vendor cases' },
      { id: 'vendors.view_all', label: 'See all vendor cases (not only assigned)' },
    ],
  },
  {
    id: 'products',
    label: 'Products',
    permissions: [
      { id: 'products.view', label: 'View products' },
      { id: 'products.manage', label: 'Create / edit / delete products' },
    ],
  },
  {
    id: 'moderation',
    label: 'Moderation (approvals)',
    permissions: [
      { id: 'moderation.products', label: 'Approve / reject products' },
      { id: 'moderation.categories', label: 'Approve / reject category proposals' },
      { id: 'moderation.assign', label: 'Assign product approval cases' },
      { id: 'moderation.view_all', label: 'See all pending approvals (not only assigned)' },
    ],
  },
  {
    id: 'disputes',
    label: 'Disputes',
    permissions: [
      { id: 'disputes.view', label: 'View disputes' },
      { id: 'disputes.resolve', label: 'Resolve disputes' },
      { id: 'disputes.assign', label: 'Assign disputes' },
      { id: 'disputes.view_all', label: 'See all disputes (not only assigned)' },
    ],
  },
  {
    id: 'boosts',
    label: 'Boosts',
    permissions: [
      { id: 'boosts.view', label: 'View boosts' },
      { id: 'boosts.manage', label: 'Review / manage boosts' },
    ],
  },
  {
    id: 'payouts',
    label: 'Payouts',
    permissions: [
      { id: 'payouts.view', label: 'View payouts' },
      { id: 'payouts.manage', label: 'Process / Paystack transfer payouts' },
    ],
  },
  {
    id: 'promotions',
    label: 'Promotions',
    permissions: [
      { id: 'promotions.view', label: 'View promotions' },
      { id: 'promotions.manage', label: 'Create / edit promotions' },
    ],
  },
  {
    id: 'categories',
    label: 'Categories',
    permissions: [
      { id: 'categories.view', label: 'View categories' },
      { id: 'categories.manage', label: 'Create / edit categories' },
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    permissions: [
      { id: 'customers.view', label: 'View customers' },
      { id: 'customers.manage', label: 'Enable / disable customers' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    permissions: [
      { id: 'finance.view', label: 'View finance reports' },
      { id: 'finance.manage', label: 'Manage expenses' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    permissions: [
      { id: 'settings.view', label: 'View settings' },
      { id: 'settings.manage', label: 'Edit marketplace settings' },
    ],
  },
  {
    id: 'users',
    label: 'Staff users',
    permissions: [
      { id: 'users.view', label: 'View staff users' },
      { id: 'users.manage', label: 'Create / edit staff & permissions' },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.id));

const ROLE_PRESETS = {
  super_admin: [...ALL_PERMISSIONS],
  operations: [
    'dashboard.view',
    'orders.view',
    'orders.manage',
    'orders.hub',
    'orders.assign',
    'vendors.view',
    'products.view',
    'customers.view',
  ],
  catalog: [
    'dashboard.view',
    'moderation.products',
    'moderation.categories',
    'moderation.assign',
    'products.view',
    'products.manage',
    'categories.view',
    'categories.manage',
    'vendors.view',
  ],
  vendor_ops: [
    'dashboard.view',
    'vendors.view',
    'vendors.approve',
    'vendors.assign',
    'products.view',
    'moderation.products',
  ],
  finance: [
    'dashboard.view',
    'dashboard.analytics',
    'finance.view',
    'finance.manage',
    'payouts.view',
    'payouts.manage',
    'orders.view',
    'orders.view_all',
    'vendors.view',
    'vendors.view_all',
  ],
  support: [
    'dashboard.view',
    'orders.view',
    'orders.view_all',
    'disputes.view',
    'disputes.resolve',
    'disputes.assign',
    'customers.view',
    'customers.manage',
    'vendors.view',
  ],
  custom: [],
};

export function permissionsForStaffRole(staffRole) {
  if (staffRole === 'super_admin') return [...ALL_PERMISSIONS];
  return [...(ROLE_PRESETS[staffRole] || [])];
}

export function effectivePermissions(user) {
  if (!user || user.role !== 'admin') return [];
  if (user.staffRole === 'super_admin') return [...ALL_PERMISSIONS];
  const list = Array.isArray(user.permissions) ? user.permissions : [];
  return [...new Set(list.filter((p) => ALL_PERMISSIONS.includes(p)))];
}

export function hasPermission(user, permission) {
  if (!permission) return true;
  const perms = effectivePermissions(user);
  return perms.includes(permission);
}

export function hasAnyPermission(user, permissions = []) {
  return permissions.some((p) => hasPermission(user, p));
}

/** Without view_all, queues are limited to cases assigned to this user */
export function mustFilterAssigned(user, viewAllPermission) {
  if (user?.staffRole === 'super_admin') return false;
  return !hasPermission(user, viewAllPermission);
}

export function permissionCatalog() {
  return {
    staffRoles: STAFF_ROLES,
    groups: PERMISSION_GROUPS,
    all: ALL_PERMISSIONS,
    presets: Object.fromEntries(STAFF_ROLES.map((r) => [r.id, permissionsForStaffRole(r.id)])),
  };
}
