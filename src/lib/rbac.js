export const CLINIC_RESOURCES = [
  { key: 'overview', label: 'Overview', href: '/dashboard' },
  { key: 'appointments', label: 'Appointments', href: '/dashboard/appointments' },
  { key: 'patients', label: 'Patients', href: '/dashboard/patients' },
  { key: 'families', label: 'Family Accounts', href: '/dashboard/families' },
  { key: 'queue', label: 'Queue Board', href: '/dashboard/queue' },
  { key: 'visit', label: 'New Visit & Charting', href: '/dashboard/visit' },
  { key: 'stats', label: 'Statistics', href: '/dashboard/stats' },
  { key: 'my_clinic', label: 'My Clinic Financials', href: '/dashboard/my-clinic' },
  { key: 'schedule', label: 'Schedule & Holidays', href: '/dashboard/schedule' },
  { key: 'due_reminders', label: 'Due Reminders', href: '/dashboard/due-reminders' },
  { key: 'media', label: 'Shared Media', href: '/dashboard/media' },
  { key: 'feedback', label: 'Patient Reviews', href: '/dashboard/feedback' },
  { key: 'settings', label: 'Settings & Team', href: '/dashboard/settings' },
];

export const PATH_TO_RESOURCE = {
  '/dashboard': 'overview',
  '/dashboard/appointments': 'appointments',
  '/dashboard/patients': 'patients',
  '/dashboard/families': 'families',
  '/dashboard/queue': 'queue',
  '/dashboard/visit': 'visit',
  '/dashboard/stats': 'stats',
  '/dashboard/my-clinic': 'my_clinic',
  '/dashboard/schedule': 'schedule',
  '/dashboard/due-reminders': 'due_reminders',
  '/dashboard/media': 'media',
  '/dashboard/feedback': 'feedback',
  '/dashboard/settings': 'settings',
};

function allPermissions(val) {
  const obj = {};
  for (const r of CLINIC_RESOURCES) obj[r.key] = val;
  return obj;
}

export const DEFAULT_RBAC = {
  roles: {
    doctor: {
      label: 'Doctor',
      system: true,
      permissions: {
        ...allPermissions(true),
        stats: false,
        my_clinic: false,
        settings: false,
      },
    },
    reception: {
      label: 'Reception',
      system: true,
      permissions: {
        ...allPermissions(false),
        overview: true,
        appointments: true,
        patients: true,
        families: true,
        queue: true,
        due_reminders: true,
        media: true,
        feedback: true,
      },
    },
  },
};

export function normalizeRbac(raw) {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = {}; }
  }
  const roles = {};
  for (const [key, def] of Object.entries(DEFAULT_RBAC.roles)) {
    const incoming = raw?.roles?.[key];
    roles[key] = {
      label: def.label,
      system: true,
      permissions: { ...def.permissions, ...(incoming?.permissions || {}) },
    };
  }
  if (raw?.roles && typeof raw.roles === 'object') {
    for (const [key, val] of Object.entries(raw.roles)) {
      if (roles[key] || key === 'admin' || key === 'super_admin') continue;
      if (!val || typeof val !== 'object') continue;
      roles[key] = {
        label: String(val.label || key).trim() || key,
        system: false,
        permissions: { ...allPermissions(false), ...(val.permissions || {}) },
      };
    }
  }
  const hiddenTabs = Array.isArray(raw?.hiddenTabs)
    ? Array.from(new Set(raw.hiddenTabs.filter(k => k && k !== 'overview' && k !== 'settings')))
    : [];
  return { roles, hiddenTabs };
}

export function isTabVisible(rbac, roleOrRoles, resourceKey, isSuperAdmin = false) {
  if (resourceKey !== 'overview' && resourceKey !== 'settings' && rbac?.hiddenTabs?.includes(resourceKey)) {
    return false;
  }
  return hasPermission(rbac, roleOrRoles, resourceKey, isSuperAdmin);
}

export function slugifyRoleKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
}

export function hasPermission(rbac, roleOrRoles, resourceKey, isSuperAdmin = false) {
  const roles = Array.isArray(roleOrRoles)
    ? roleOrRoles
    : (roleOrRoles ? [roleOrRoles] : []);
  if (isSuperAdmin || roles.includes('admin') || roles.includes('super_admin')) return true;
  if (roles.length === 0) return false;
  const normalized = normalizeRbac(rbac);
  return roles.some(r => Boolean(normalized.roles[r]?.permissions?.[resourceKey]));
}
