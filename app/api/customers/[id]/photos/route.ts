import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabaseServer';
import { createAdminClient } from '@/lib/supabaseAdmin';
import { getUserOrganization } from '@/lib/organization';
import { hasDashboardModuleAccess } from '@/lib/dashboardRolePermissions';
import {
  ensureCustomerPhotosBucket,
  loadCustomerPhotosBundle,
  insertCustomerPhotos,
  updateCustomerPhoto,
  deleteCustomerPhoto,
} from '@/lib/customerPhotos';

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4MB per image (stays under Vercel's 4.5MB request cap)
const MAX_TOTAL_REQUEST_BYTES = 4 * 1024 * 1024; // 4MB total payload per request
const MAX_FILES_PER_REQUEST = 10;
const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'avif']);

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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await context.params;
    const auth = await authorizeCustomerAccess(customerId);
    if ('error' in auth) return auth.error;

    const bundle = await loadCustomerPhotosBundle(auth.adminClient, auth.org.id, customerId);
    return NextResponse.json({ success: true, ...bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load customer photos.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await context.params;
    const auth = await authorizeCustomerAccess(customerId);
    if ('error' in auth) return auth.error;

    const formData = await request.formData();
    const rawFolderId = formData.get('folderId');
    const folderId =
      typeof rawFolderId === 'string' && rawFolderId.trim() && rawFolderId !== 'unfiled' && rawFolderId !== 'all'
        ? rawFolderId.trim()
        : null;
    const rawCaption = formData.get('caption');
    const caption = typeof rawCaption === 'string' && rawCaption.trim() ? rawCaption.trim().slice(0, 300) : null;

    const fileEntries = formData.getAll('files').filter((item): item is File => item instanceof File && item.size > 0);
    if (fileEntries.length === 0) {
      return NextResponse.json({ error: 'Please select at least one image to upload.' }, { status: 400 });
    }

    if (fileEntries.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        { error: `You can upload up to ${MAX_FILES_PER_REQUEST} images per request.` },
        { status: 400 }
      );
    }

    const totalRequestBytes = fileEntries.reduce((sum, file) => sum + file.size, 0);
    if (totalRequestBytes > MAX_TOTAL_REQUEST_BYTES) {
      return NextResponse.json(
        { error: 'Total upload size exceeds the 4MB request limit. Please upload fewer or smaller images.' },
        { status: 413 }
      );
    }

    const bucket = await ensureCustomerPhotosBucket(auth.adminClient);
    const uploadedItems: Array<{
      folderId: string | null;
      storagePath: string;
      publicUrl: string;
      fileName: string;
      caption?: string | null;
      fileSizeBytes: number | null;
      mimeType: string | null;
    }> = [];
    const skippedErrors: string[] = [];

    for (let i = 0; i < fileEntries.length; i += 1) {
      const file = fileEntries[i];
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const isImageMime = file.type.startsWith('image/');
      const isAllowedExt = ALLOWED_IMAGE_EXTENSIONS.has(ext);

      if (!isImageMime && !isAllowedExt) {
        skippedErrors.push(`${file.name}: unsupported file format`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        skippedErrors.push(`${file.name}: exceeds 4MB limit`);
        continue;
      }

      const safeExt = isAllowedExt ? ext : 'jpg';
      const folderSegment = folderId || 'unfiled';
      const uniqueKey = `${Date.now()}-${i + 1}-${Math.random().toString(36).slice(2, 7)}.${safeExt}`;
      const storagePath = `${auth.org.id}/customers/${customerId}/${folderSegment}/${uniqueKey}`;

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const { error: uploadError } = await auth.adminClient.storage
        .from(bucket)
        .upload(storagePath, buffer, {
          contentType: file.type || `image/${safeExt === 'jpg' ? 'jpeg' : safeExt}`,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        skippedErrors.push(`${file.name}: ${uploadError.message}`);
        continue;
      }

      const { data: publicData } = auth.adminClient.storage.from(bucket).getPublicUrl(storagePath);
      if (!publicData?.publicUrl) {
        skippedErrors.push(`${file.name}: failed to generate public URL`);
        continue;
      }

      uploadedItems.push({
        folderId,
        storagePath,
        publicUrl: publicData.publicUrl,
        fileName: file.name,
        caption,
        fileSizeBytes: file.size,
        mimeType: file.type || null,
      });
    }

    if (uploadedItems.length === 0) {
      return NextResponse.json(
        { error: skippedErrors[0] || 'No valid images could be uploaded.' },
        { status: 400 }
      );
    }

    const insertRes = await insertCustomerPhotos(auth.adminClient, {
      organizationId: auth.org.id,
      customerId,
      userId: auth.user.id,
      items: uploadedItems,
    });

    if (insertRes.error) {
      return NextResponse.json({ error: insertRes.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      photos: insertRes.photos || [],
      warnings: skippedErrors,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload photos.';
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
    const photoId = typeof body?.photoId === 'string' ? body.photoId.trim() : '';
    if (!photoId) {
      return NextResponse.json({ error: 'Photo ID is required.' }, { status: 400 });
    }

    const folderId =
      body?.folderId === undefined
        ? undefined
        : typeof body.folderId === 'string' && body.folderId.trim() && body.folderId !== 'unfiled'
        ? body.folderId.trim()
        : null;
    const caption = body?.caption === undefined ? undefined : typeof body.caption === 'string' ? body.caption : null;

    const result = await updateCustomerPhoto(auth.adminClient, {
      organizationId: auth.org.id,
      customerId,
      userId: auth.user.id,
      photoId,
      folderId,
      caption,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, photo: result.photo });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update photo.';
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
    const photoId = typeof body?.photoId === 'string' ? body.photoId.trim() : '';
    if (!photoId) {
      return NextResponse.json({ error: 'Photo ID is required.' }, { status: 400 });
    }

    const result = await deleteCustomerPhoto(auth.adminClient, {
      organizationId: auth.org.id,
      customerId,
      userId: auth.user.id,
      photoId,
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete photo.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
