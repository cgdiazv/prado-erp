import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabaseServer';
import { createAdminClient } from '@/lib/supabaseAdmin';
import { getUserOrganization } from '@/lib/organization';
import { hasDashboardModuleAccess } from '@/lib/dashboardRolePermissions';
import {
  createCustomerPhotoFolder,
  renameCustomerPhotoFolder,
  deleteCustomerPhotoFolder,
} from '@/lib/customerPhotos';

async function authorizeCustomerAccess(customerId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const { organization: org, role } = await getUserOrganization(user.id);
  if (!org) {
    return { error: NextResponse.json({ error: 'Organization not found.' }, { status: 404 }) };
  }

  const canAccessCustomers = await hasDashboardModuleAccess(org.id, role, 'customers');
  if (!canAccessCustomers) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }

  const { data: customer } = await supabase
    .from('customers')
    .select('id, organization_id')
    .eq('id', customerId)
    .eq('organization_id', org.id)
    .maybeSingle();

  if (!customer) {
    return { error: NextResponse.json({ error: 'Customer not found.' }, { status: 404 }) };
  }

  return { user, org, adminClient: createAdminClient() };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await context.params;
    const auth = await authorizeCustomerAccess(customerId);
    if ('error' in auth) return auth.error;

    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name : '';
    const jobId = typeof body?.jobId === 'string' && body.jobId.trim() ? body.jobId.trim() : null;

    const result = await createCustomerPhotoFolder(auth.adminClient, {
      organizationId: auth.org.id,
      customerId,
      userId: auth.user.id,
      name,
      jobId,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, folder: result.folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create folder.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await context.params;
    const auth = await authorizeCustomerAccess(customerId);
    if ('error' in auth) return auth.error;

    const body = await request.json();
    const folderId = typeof body?.folderId === 'string' ? body.folderId.trim() : '';
    const name = typeof body?.name === 'string' ? body.name : '';
    const jobId =
      body?.jobId === undefined
        ? undefined
        : typeof body.jobId === 'string' && body.jobId.trim()
        ? body.jobId.trim()
        : null;

    if (!folderId) {
      return NextResponse.json({ error: 'Folder ID is required.' }, { status: 400 });
    }

    const result = await renameCustomerPhotoFolder(auth.adminClient, {
      organizationId: auth.org.id,
      customerId,
      userId: auth.user.id,
      folderId,
      name,
      jobId,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, folder: result.folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to rename folder.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await context.params;
    const auth = await authorizeCustomerAccess(customerId);
    if ('error' in auth) return auth.error;

    const body = await request.json();
    const folderId = typeof body?.folderId === 'string' ? body.folderId.trim() : '';
    const deletePhotosInside = Boolean(body?.deletePhotosInside);

    if (!folderId) {
      return NextResponse.json({ error: 'Folder ID is required.' }, { status: 400 });
    }

    const result = await deleteCustomerPhotoFolder(auth.adminClient, {
      organizationId: auth.org.id,
      customerId,
      userId: auth.user.id,
      folderId,
      deletePhotosInside,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete folder.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
