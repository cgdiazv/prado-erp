-- Expand allowed dashboard module permission keys to include Dispatch and Money submenus
alter table public.organization_role_permissions
  drop constraint if exists organization_role_permissions_modules_check;

alter table public.organization_role_permissions
  add constraint organization_role_permissions_modules_check
  check (
    modules <@ array[
      'customers',
      'estimates',
      'jobs',
      'invoice',
      'dispatch',
      'tracking',
      'driver_shift',
      'payouts',
      'expenses',
      'settings'
    ]::text[]
  );
