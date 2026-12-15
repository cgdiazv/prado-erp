import { randomUUID } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface CustomerPhotoFolder {
  id: string;
  organization_id: string;
  customer_id: string;
  job_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerPhotoItem {
  id: string;
  organization_id: string;
  customer_id: string;
  folder_id: string | null;
  storage_path: string;
  public_url: string;
  file_name: string;
  caption: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  created_at: string;
}

export interface CustomerPhotosBundle {
  folders: CustomerPhotoFolder[];
  photos: CustomerPhotoItem[];
}

const AUDIT_EVENT_PREFIX = 'customer_job_photos_manifest:';

function getManifestEventType(customerId: string): string {
  return `${AUDIT_EVENT_PREFIX}${customerId}`;
}

export function getCustomerPhotosBucket(): string {
  return (
    process.env.SUPABASE_CUSTOMER_PHOTOS_BUCKET ||
    process.env.SUPABASE_JOB_PHOTOS_BUCKET ||
    'job-photos'
  );
}

function isMissingPhotosTableError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    ((msg.includes('customer_photo_folders') || msg.includes('customer_photos')) &&
      (msg.includes('does not exist') || msg.includes('schema cache')))
  );
}

export async function ensureCustomerPhotosBucket(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>
): Promise<string> {
  const bucket = getCustomerPhotosBucket();
  try {
    const { data: buckets } = await adminClient.storage.listBuckets();
    const exists = buckets?.some((b) => b.name === bucket);
    if (!exists) {
      await adminClient.storage.createBucket(bucket, {
        public: true,
        fileSizeLimit: 10485760, // 10MB per image
      });
    }
  } catch (err) {
    console.warn('Customer photos bucket ensure notice:', err);
  }
  return bucket;
}

async function loadManifestFallback(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  organizationId: string,
  customerId: string
): Promise<CustomerPhotosBundle> {
  try {
    const { data: row } = await adminClient
      .from('audit_logs')
      .select('metadata')
      .eq('organization_id', organizationId)
      .eq('event_type', getManifestEventType(customerId))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const meta = (row?.metadata as Record<string, unknown> | null) || null;
    const folders = Array.isArray(meta?.folders) ? (meta.folders as CustomerPhotoFolder[]) : [];
    const photos = Array.isArray(meta?.photos) ? (meta.photos as CustomerPhotoItem[]) : [];
    return { folders, photos };
  } catch {
    return { folders: [], photos: [] };
  }
}

async function saveManifestFallback(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  organizationId: string,
  customerId: string,
  userId: string,
  bundle: CustomerPhotosBundle
): Promise<{ success: boolean; error?: string }> {
  const eventType = getManifestEventType(customerId);
  await adminClient
    .from('audit_logs')
    .delete()
    .eq('organization_id', organizationId)
    .eq('event_type', eventType);

  const { error } = await adminClient.from('audit_logs').insert([
    {
      organization_id: organizationId,
      actor_user_id: userId,
      event_type: eventType,
      metadata: {
        customer_id: customerId,
        folders: bundle.folders,
        photos: bundle.photos,
      },
    },
  ]);

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function loadCustomerPhotosBundle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  organizationId: string,
  customerId: string
): Promise<CustomerPhotosBundle> {
  const [foldersRes, photosRes] = await Promise.all([
    adminClient
      .from('customer_photo_folders')
      .select('id, organization_id, customer_id, job_id, name, created_at, updated_at')
      .eq('organization_id', organizationId)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false }),
    adminClient
      .from('customer_photos')
      .select(
        'id, organization_id, customer_id, folder_id, storage_path, public_url, file_name, caption, file_size_bytes, mime_type, created_at'
      )
      .eq('organization_id', organizationId)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false }),
  ]);

  if (isMissingPhotosTableError(foldersRes.error) || isMissingPhotosTableError(photosRes.error)) {
    return loadManifestFallback(adminClient, organizationId, customerId);
  }

  return {
    folders: (foldersRes.data || []) as CustomerPhotoFolder[],
    photos: (photosRes.data || []) as CustomerPhotoItem[],
  };
}

export async function createCustomerPhotoFolder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    name: string;
    jobId?: string | null;
  }
): Promise<{ folder?: CustomerPhotoFolder; error?: string }> {
  const cleanName = params.name.trim().slice(0, 120);
  if (!cleanName) {
    return { error: 'Folder name is required.' };
  }

  const { data, error } = await adminClient
    .from('customer_photo_folders')
    .insert({
      organization_id: params.organizationId,
      customer_id: params.customerId,
      job_id: params.jobId || null,
      name: cleanName,
      created_by: params.userId,
    })
    .select('id, organization_id, customer_id, job_id, name, created_at, updated_at')
    .single();

  if (!error && data) {
    return { folder: data as CustomerPhotoFolder };
  }

  if (!isMissingPhotosTableError(error)) {
    return { error: error?.message || 'Failed to create folder.' };
  }

  const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
  const nowIso = new Date().toISOString();
  const folder: CustomerPhotoFolder = {
    id: randomUUID(),
    organization_id: params.organizationId,
    customer_id: params.customerId,
    job_id: params.jobId || null,
    name: cleanName,
    created_at: nowIso,
    updated_at: nowIso,
  };
  bundle.folders = [folder, ...bundle.folders];
  const saved = await saveManifestFallback(
    adminClient,
    params.organizationId,
    params.customerId,
    params.userId,
    bundle
  );
  if (!saved.success) return { error: saved.error };
  return { folder };
}

export async function renameCustomerPhotoFolder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    folderId: string;
    name: string;
    jobId?: string | null;
  }
): Promise<{ folder?: CustomerPhotoFolder; error?: string }> {
  const cleanName = params.name.trim().slice(0, 120);
  if (!cleanName) {
    return { error: 'Folder name is required.' };
  }

  const updatePayload: Record<string, unknown> = {
    name: cleanName,
    updated_at: new Date().toISOString(),
  };
  if (params.jobId !== undefined) {
    updatePayload.job_id = params.jobId || null;
  }

  const { data, error } = await adminClient
    .from('customer_photo_folders')
    .update(updatePayload)
    .eq('id', params.folderId)
    .eq('organization_id', params.organizationId)
    .eq('customer_id', params.customerId)
    .select('id, organization_id, customer_id, job_id, name, created_at, updated_at')
    .single();

  if (!error && data) {
    return { folder: data as CustomerPhotoFolder };
  }

  if (!isMissingPhotosTableError(error)) {
    return { error: error?.message || 'Failed to rename folder.' };
  }

  const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
  const idx = bundle.folders.findIndex((f) => f.id === params.folderId);
  if (idx === -1) return { error: 'Folder not found.' };

  const updated: CustomerPhotoFolder = {
    ...bundle.folders[idx],
    name: cleanName,
    job_id: params.jobId !== undefined ? params.jobId || null : bundle.folders[idx].job_id,
    updated_at: new Date().toISOString(),
  };
  bundle.folders[idx] = updated;
  const saved = await saveManifestFallback(
    adminClient,
    params.organizationId,
    params.customerId,
    params.userId,
    bundle
  );
  if (!saved.success) return { error: saved.error };
  return { folder: updated };
}

export async function deleteCustomerPhotoFolder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    folderId: string;
    deletePhotosInside?: boolean;
  }
): Promise<{ success?: boolean; error?: string }> {
  const bucket = getCustomerPhotosBucket();

  if (params.deletePhotosInside) {
    const { data: folderPhotos, error: fetchErr } = await adminClient
      .from('customer_photos')
      .select('id, storage_path')
      .eq('organization_id', params.organizationId)
      .eq('customer_id', params.customerId)
      .eq('folder_id', params.folderId);

    if (!fetchErr && folderPhotos && folderPhotos.length > 0) {
      const paths = folderPhotos.map((p: { storage_path: string }) => p.storage_path).filter(Boolean);
      if (paths.length > 0) {
        await adminClient.storage.from(bucket).remove(paths);
      }
      await adminClient
        .from('customer_photos')
        .delete()
        .eq('organization_id', params.organizationId)
        .eq('customer_id', params.customerId)
        .eq('folder_id', params.folderId);
    }
  }

  const { error } = await adminClient
    .from('customer_photo_folders')
    .delete()
    .eq('id', params.folderId)
    .eq('organization_id', params.organizationId)
    .eq('customer_id', params.customerId);

  if (!error) {
    return { success: true };
  }

  if (!isMissingPhotosTableError(error)) {
    return { error: error.message || 'Failed to delete folder.' };
  }

  const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
  bundle.folders = bundle.folders.filter((f) => f.id !== params.folderId);

  if (params.deletePhotosInside) {
    const toRemove = bundle.photos.filter((p) => p.folder_id === params.folderId);
    const paths = toRemove.map((p) => p.storage_path).filter(Boolean);
    if (paths.length > 0) {
      await adminClient.storage.from(bucket).remove(paths);
    }
    bundle.photos = bundle.photos.filter((p) => p.folder_id !== params.folderId);
  } else {
    bundle.photos = bundle.photos.map((p) =>
      p.folder_id === params.folderId ? { ...p, folder_id: null } : p
    );
  }

  const saved = await saveManifestFallback(
    adminClient,
    params.organizationId,
    params.customerId,
    params.userId,
    bundle
  );
  if (!saved.success) return { error: saved.error };
  return { success: true };
}

export async function insertCustomerPhotos(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    items: Array<{
      folderId: string | null;
      storagePath: string;
      publicUrl: string;
      fileName: string;
      caption?: string | null;
      fileSizeBytes: number | null;
      mimeType: string | null;
    }>;
  }
): Promise<{ photos?: CustomerPhotoItem[]; error?: string }> {
  if (params.items.length === 0) {
    return { photos: [] };
  }

  const rows = params.items.map((item) => ({
    organization_id: params.organizationId,
    customer_id: params.customerId,
    folder_id: item.folderId || null,
    storage_path: item.storagePath,
    public_url: item.publicUrl,
    file_name: item.fileName,
    caption: item.caption || null,
    file_size_bytes: item.fileSizeBytes,
    mime_type: item.mimeType,
    uploaded_by: params.userId,
  }));

  const { data, error } = await adminClient
    .from('customer_photos')
    .insert(rows)
    .select(
      'id, organization_id, customer_id, folder_id, storage_path, public_url, file_name, caption, file_size_bytes, mime_type, created_at'
    );

  if (!error && data) {
    return { photos: data as CustomerPhotoItem[] };
  }

  if (!isMissingPhotosTableError(error)) {
    return { error: error?.message || 'Failed to save uploaded photos.' };
  }

  const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
  const nowIso = new Date().toISOString();
  const created: CustomerPhotoItem[] = params.items.map((item) => ({
    id: randomUUID(),
    organization_id: params.organizationId,
    customer_id: params.customerId,
    folder_id: item.folderId || null,
    storage_path: item.storagePath,
    public_url: item.publicUrl,
    file_name: item.fileName,
    caption: item.caption || null,
    file_size_bytes: item.fileSizeBytes,
    mime_type: item.mimeType,
    created_at: nowIso,
  }));

  bundle.photos = [...created, ...bundle.photos];
  const saved = await saveManifestFallback(
    adminClient,
    params.organizationId,
    params.customerId,
    params.userId,
    bundle
  );
  if (!saved.success) return { error: saved.error };
  return { photos: created };
}

export async function updateCustomerPhoto(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    photoId: string;
    folderId?: string | null;
    caption?: string | null;
  }
): Promise<{ photo?: CustomerPhotoItem; error?: string }> {
  const updatePayload: Record<string, unknown> = {};
  if (params.folderId !== undefined) updatePayload.folder_id = params.folderId || null;
  if (params.caption !== undefined) updatePayload.caption = params.caption?.trim() || null;

  const { data, error } = await adminClient
    .from('customer_photos')
    .update(updatePayload)
    .eq('id', params.photoId)
    .eq('organization_id', params.organizationId)
    .eq('customer_id', params.customerId)
    .select(
      'id, organization_id, customer_id, folder_id, storage_path, public_url, file_name, caption, file_size_bytes, mime_type, created_at'
    )
    .single();

  if (!error && data) {
    return { photo: data as CustomerPhotoItem };
  }

  if (!isMissingPhotosTableError(error)) {
    return { error: error?.message || 'Failed to update photo.' };
  }

  const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
  const idx = bundle.photos.findIndex((p) => p.id === params.photoId);
  if (idx === -1) return { error: 'Photo not found.' };

  const updated: CustomerPhotoItem = {
    ...bundle.photos[idx],
    folder_id: params.folderId !== undefined ? params.folderId || null : bundle.photos[idx].folder_id,
    caption: params.caption !== undefined ? params.caption?.trim() || null : bundle.photos[idx].caption,
  };
  bundle.photos[idx] = updated;
  const saved = await saveManifestFallback(
    adminClient,
    params.organizationId,
    params.customerId,
    params.userId,
    bundle
  );
  if (!saved.success) return { error: saved.error };
  return { photo: updated };
}

export async function deleteCustomerPhoto(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    photoId: string;
  }
): Promise<{ success?: boolean; error?: string }> {
  const bucket = getCustomerPhotosBucket();

  const { data: existing, error: selectErr } = await adminClient
    .from('customer_photos')
    .select('id, storage_path')
    .eq('id', params.photoId)
    .eq('organization_id', params.organizationId)
    .eq('customer_id', params.customerId)
    .maybeSingle();

  if (!selectErr) {
    if (existing?.storage_path) {
      await adminClient.storage.from(bucket).remove([existing.storage_path]);
    }
    const { error: delErr } = await adminClient
      .from('customer_photos')
      .delete()
      .eq('id', params.photoId)
      .eq('organization_id', params.organizationId)
      .eq('customer_id', params.customerId);

    if (delErr) return { error: delErr.message };
    return { success: true };
  }

  if (!isMissingPhotosTableError(selectErr)) {
    return { error: selectErr.message };
  }

  const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
  const target = bundle.photos.find((p) => p.id === params.photoId);
  if (target?.storage_path) {
    await adminClient.storage.from(bucket).remove([target.storage_path]);
  }
  bundle.photos = bundle.photos.filter((p) => p.id !== params.photoId);
  const saved = await saveManifestFallback(
    adminClient,
    params.organizationId,
    params.customerId,
    params.userId,
    bundle
  );
  if (!saved.success) return { error: saved.error };
  return { success: true };
}

export interface SyncPhotoInput {
  storagePath: string;
  publicUrl: string;
  fileName: string;
  caption?: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
}

export async function findOrCreateJobPhotoFolder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    jobId: string;
    folderName: string;
  }
): Promise<{ folder?: CustomerPhotoFolder; error?: string }> {
  const { data: existing, error: selectErr } = await adminClient
    .from('customer_photo_folders')
    .select('id, organization_id, customer_id, job_id, name, created_at, updated_at')
    .eq('organization_id', params.organizationId)
    .eq('customer_id', params.customerId)
    .eq('job_id', params.jobId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!selectErr && existing) {
    return { folder: existing as CustomerPhotoFolder };
  }

  if (selectErr && isMissingPhotosTableError(selectErr)) {
    const bundle = await loadManifestFallback(adminClient, params.organizationId, params.customerId);
    const matched = bundle.folders.find((f) => f.job_id === params.jobId);
    if (matched) {
      return { folder: matched };
    }
  }

  return createCustomerPhotoFolder(adminClient, {
    organizationId: params.organizationId,
    customerId: params.customerId,
    userId: params.userId,
    name: params.folderName,
    jobId: params.jobId,
  });
}

export async function syncUploadedPhotosToCustomerGallery(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any>,
  params: {
    organizationId: string;
    customerId: string;
    userId: string;
    jobId?: string | null;
    jobFolderName?: string | null;
    photos: SyncPhotoInput[];
  }
): Promise<{ folderId: string | null; photos?: CustomerPhotoItem[]; error?: string }> {
  if (!params.photos || params.photos.length === 0) {
    return { folderId: null, photos: [] };
  }

  let folderId: string | null = null;
  if (params.jobId) {
    const folderRes = await findOrCreateJobPhotoFolder(adminClient, {
      organizationId: params.organizationId,
      customerId: params.customerId,
      userId: params.userId,
      jobId: params.jobId,
      folderName: (params.jobFolderName || '').trim() || 'Job Photos',
    });
    if (folderRes.folder?.id) {
      folderId = folderRes.folder.id;
    }
  }

  const insertRes = await insertCustomerPhotos(adminClient, {
    organizationId: params.organizationId,
    customerId: params.customerId,
    userId: params.userId,
    items: params.photos.map((photo) => ({
      folderId,
      storagePath: photo.storagePath,
      publicUrl: photo.publicUrl,
      fileName: photo.fileName,
      caption: photo.caption || null,
      fileSizeBytes: photo.fileSizeBytes,
      mimeType: photo.mimeType,
    })),
  });

  if (insertRes.error) {
    return { folderId, error: insertRes.error };
  }

  return { folderId, photos: insertRes.photos || [] };
}
