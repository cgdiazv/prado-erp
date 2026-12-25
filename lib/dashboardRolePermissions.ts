import { cache } from 'react';
import { createAdminClient } from '@/lib/supabaseAdmin';
import {
  type DashboardModule,
  type DashboardPermissionRole,
  DASHBOARD_MODULES,
  type DashboardRolePermissionsMap,
  DEFAULT_ROLE_MODULES,
  SUBMENU_DASHBOARD_MODULES,
  getDefaultModulesForRole,
  isDashboardModule,
  isEditableDashboardRole,
  isLegacyDashboardModule,
  sanitizeModules,
} from './dashboardRolePermissions.config';

export * from './dashboardRolePermissions.config';

const GRANULAR_PERMISSIONS_EVENT_TYPE = 'organization_role_permissions_granular';

function hasExplicitSubmenuKey(modules: readonly string[] | null | undefined): boolean {
  if (!Array.isArray(modules)) return false;
  return modules.some((m) => (SUBMENU_DASHBOARD_MODULES as readonly string[]).includes(m));
}

function expandLegacyModulesForRole(
  role: DashboardPermissionRole,
  legacyModules: readonly string[] | null | undefined
): DashboardModule[] {
  const base = sanitizeModules(legacyModules);
  if (hasExplicitSubmenuKey(legacyModules)) {
    return base;
  }

  const expanded = new Set<DashboardModule>(base);
  if (expanded.has('dispatch')) {
    if (role === 'driver') {
      expanded.add('driver_shift');
    } else if (role === 'subcontractor') {
      expanded.add('driver_shift');
    } else {
      expanded.add('tracking');
      expanded.add('driver_shift');
    }
  }
  if (expanded.has('invoice')) {
    expanded.add('payouts');
  }
  return DASHBOARD_MODULES.filter((moduleId) => expanded.has(moduleId));
}

const loadStoredRolePermissions = cache(async (organizationId: string) => {
  const supabaseAdmin = createAdminClient();
  const [{ data, error }, { data: auditRow }] = await Promise.all([
    supabaseAdmin
      .from('organization_role_permissions')
      .select('role, modules')
      .eq('organization_id', organizationId),
    supabaseAdmin
      .from('audit_logs')
      .select('metadata')
      .eq('organization_id', organizationId)
      .eq('event_type', GRANULAR_PERMISSIONS_EVENT_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const granularRolesRaw = (auditRow?.metadata as any)?.roles;
  const granularByRole: Record<string, string[]> =
    granularRolesRaw && typeof granularRolesRaw === 'object' ? granularRolesRaw : {};

  if (error) {
    return {
      rows: [] as Array<{ role: string; modules: string[] | null }>,
      granularByRole,
      error,
    };
  }

  return {
    rows: (data || []) as Array<{ role: string; modules: string[] | null }>,
    granularByRole,
    error: null,
  };
});

export async function persistOrganizationRolePermissions(params: {
  organizationId: string;
  role: DashboardPermissionRole;
  modules: DashboardModule[];
  actorUserId?: string | null;
  actorEmail?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const { organizationId, role, modules, actorUserId, actorEmail } = params;
  const supabaseAdmin = createAdminClient();
  const normalized = sanitizeModules(modules);

  // 1. Try saving full granular list directly to organization_role_permissions
  const { error: upsertErr } = await supabaseAdmin
    .from('organization_role_permissions')
    .upsert(
      {
        organization_id: organizationId,
        role,
        modules: normalized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,role' }
    );

  // 2. Always persist the exact granular selection in audit_logs (acts as authoritative fallback
  // when the DB's legacy modules check constraint hasn't been expanded yet)
  const isConstraintError =
    Boolean(upsertErr) &&
    (String(upsertErr?.code || '') === '23514' ||
      String(upsertErr?.message || '').includes('organization_role_permissions_modules_check'));

  if (upsertErr && !isConstraintError) {
    return { success: false, error: upsertErr.message };
  }

  if (isConstraintError) {
    const legacySubset = normalized.filter((m) => isLegacyDashboardModule(m));
    await supabaseAdmin
      .from('organization_role_permissions')
      .upsert(
        {
          organization_id: organizationId,
          role,
          modules: legacySubset,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,role' }
      );
  }

  const { data: existingAudit } = await supabaseAdmin
    .from('audit_logs')
    .select('id, metadata')
    .eq('organization_id', organizationId)
    .eq('event_type', GRANULAR_PERMISSIONS_EVENT_TYPE)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const existingRoles: Record<string, string[]> =
    existingAudit?.metadata && typeof (existingAudit.metadata as any).roles === 'object'
      ? { ...((existingAudit.metadata as any).roles as Record<string, string[]>) }
      : {};

  existingRoles[role] = normalized;
  const payload = { roles: existingRoles, updated_at: new Date().toISOString() };

  if (existingAudit?.id) {
    const { error: auditUpdateErr } = await supabaseAdmin
      .from('audit_logs')
      .update({
        metadata: payload,
        actor_user_id: actorUserId || null,
        actor_email: actorEmail || null,
      })
      .eq('id', existingAudit.id);

    if (auditUpdateErr && isConstraintError) {
      return { success: false, error: auditUpdateErr.message };
    }
  } else {
    const { error: auditInsertErr } = await supabaseAdmin.from('audit_logs').insert({
      event_type: GRANULAR_PERMISSIONS_EVENT_TYPE,
      organization_id: organizationId,
      actor_user_id: actorUserId || null,
      actor_email: actorEmail || null,
      metadata: payload,
    });

    if (auditInsertErr && isConstraintError) {
      return { success: false, error: auditInsertErr.message };
    }
  }

  return { success: true };
}

export async function getOrganizationRolePermissions(organizationId: string): Promise<DashboardRolePermissionsMap> {
  const merged: DashboardRolePermissionsMap = {
    owner: [...DEFAULT_ROLE_MODULES.owner],
    manager: [...DEFAULT_ROLE_MODULES.manager],
    supervisor: [...DEFAULT_ROLE_MODULES.supervisor],
    dispatcher: [...DEFAULT_ROLE_MODULES.dispatcher],
    billing: [...DEFAULT_ROLE_MODULES.billing],
    subcontractor: [...DEFAULT_ROLE_MODULES.subcontractor],
    driver: [...DEFAULT_ROLE_MODULES.driver],
  };

  const { rows, granularByRole } = await loadStoredRolePermissions(organizationId);

  rows.forEach((row) => {
    if (!isEditableDashboardRole(row.role)) {
      return;
    }

    // If a granular entry exists for this role, it takes precedence below
    if (Object.prototype.hasOwnProperty.call(granularByRole, row.role)) {
      return;
    }

    merged[row.role] = expandLegacyModulesForRole(row.role, row.modules);
  });

  Object.entries(granularByRole).forEach(([roleKey, modules]) => {
    if (!isEditableDashboardRole(roleKey)) {
      return;
    }
    merged[roleKey] = sanitizeModules(modules);
  });

  return merged;
}

export async function getAllowedDashboardModules(
  organizationId: string,
  role: string | null | undefined
): Promise<DashboardModule[]> {
  const normalizedRole = String(role || '').toLowerCase();

  if (!normalizedRole) {
    return [];
  }

  if (
    normalizedRole === 'admin' ||
    normalizedRole === 'member' ||
    normalizedRole === 'accountant' ||
    normalizedRole === 'viewer' ||
    normalizedRole === 'guest'
  ) {
    return getDefaultModulesForRole(normalizedRole);
  }

  if (!isEditableDashboardRole(normalizedRole)) {
    return getDefaultModulesForRole(normalizedRole);
  }

  const permissionsMap = await getOrganizationRolePermissions(organizationId);
  return permissionsMap[normalizedRole];
}

export async function hasDashboardModuleAccess(
  organizationId: string,
  role: string | null | undefined,
  moduleId: DashboardModule
): Promise<boolean> {
  const allowedModules = await getAllowedDashboardModules(organizationId, role);
  return allowedModules.includes(moduleId);
}
