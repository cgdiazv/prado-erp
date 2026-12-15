'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Upload,
  Pencil,
  Trash2,
  Check,
  X,
  FolderInput,
  Download,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Images,
} from 'lucide-react';
import type { CustomerPhotoFolder, CustomerPhotoItem } from '@/lib/customerPhotos';
import { compressImageToMaxBytes } from '@/lib/clientImageCompress';

interface CustomerJobOption {
  id: string;
  job_type: string;
  scheduled_date?: string | null;
}

interface CustomerPhotosGalleryProps {
  customerId: string;
  locale?: string;
  initialFolders: CustomerPhotoFolder[];
  initialPhotos: CustomerPhotoItem[];
  customerJobs?: CustomerJobOption[];
}

type SelectedView = 'all' | 'unfiled' | string;

const MAX_FILES_PER_SELECTION = 10;
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4MB per image (stays under Vercel's 4.5MB request cap)
const MAX_BATCH_BYTES = 4 * 1024 * 1024; // 4MB max total payload per HTTP request

export default function CustomerPhotosGallery({
  customerId,
  locale = 'en',
  initialFolders,
  initialPhotos,
  customerJobs = [],
}: CustomerPhotosGalleryProps) {
  const isEs = locale.toLowerCase().startsWith('es');

  const [folders, setFolders] = useState<CustomerPhotoFolder[]>(initialFolders);
  const [photos, setPhotos] = useState<CustomerPhotoItem[]>(initialPhotos);
  const [selectedView, setSelectedView] = useState<SelectedView>('all');

  useEffect(() => {
    setFolders(initialFolders);
  }, [initialFolders]);

  useEffect(() => {
    setPhotos(initialPhotos);
  }, [initialPhotos]);

  // Create folder UI state
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderJobId, setNewFolderJobId] = useState('');
  const [isSavingFolder, setIsSavingFolder] = useState(false);

  // Rename folder state
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // Delete folder modal state
  const [folderToDelete, setFolderToDelete] = useState<CustomerPhotoFolder | null>(null);
  const [isDeletingFolder, setIsDeletingFolder] = useState(false);

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ completed: number; total: number } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Lightbox & photo editing state
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [isSavingPhotoMeta, setIsSavingPhotoMeta] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);

  const folderById = useMemo(() => {
    const map = new Map<string, CustomerPhotoFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const jobById = useMemo(() => {
    const map = new Map<string, CustomerJobOption>();
    for (const j of customerJobs) map.set(j.id, j);
    return map;
  }, [customerJobs]);

  const photoCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    let unfiled = 0;
    for (const photo of photos) {
      if (photo.folder_id && folderById.has(photo.folder_id)) {
        counts.set(photo.folder_id, (counts.get(photo.folder_id) || 0) + 1);
      } else {
        unfiled += 1;
      }
    }
    return { counts, unfiled };
  }, [photos, folderById]);

  const visiblePhotos = useMemo(() => {
    if (selectedView === 'all') return photos;
    if (selectedView === 'unfiled') {
      return photos.filter((p) => !p.folder_id || !folderById.has(p.folder_id));
    }
    return photos.filter((p) => p.folder_id === selectedView);
  }, [photos, selectedView, folderById]);

  const activeFolder = selectedView !== 'all' && selectedView !== 'unfiled' ? folderById.get(selectedView) || null : null;

  const lightboxIndex = useMemo(
    () => (lightboxPhotoId ? visiblePhotos.findIndex((p) => p.id === lightboxPhotoId) : -1),
    [lightboxPhotoId, visiblePhotos]
  );
  const lightboxPhoto = lightboxIndex >= 0 ? visiblePhotos[lightboxIndex] : null;

  const openLightbox = (photo: CustomerPhotoItem) => {
    setLightboxPhotoId(photo.id);
    setCaptionDraft(photo.caption || '');
  };

  const navigateLightbox = (delta: number) => {
    if (visiblePhotos.length === 0 || lightboxIndex < 0) return;
    const nextIdx = (lightboxIndex + delta + visiblePhotos.length) % visiblePhotos.length;
    const nextPhoto = visiblePhotos[nextIdx];
    setLightboxPhotoId(nextPhoto.id);
    setCaptionDraft(nextPhoto.caption || '');
  };

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;

    setIsSavingFolder(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/customers/${customerId}/photo-folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmed,
          jobId: newFolderJobId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.folder) {
        showToast('error', data?.error || (isEs ? 'No se pudo crear la carpeta.' : 'Failed to create folder.'));
        return;
      }

      setFolders((prev) => [data.folder, ...prev]);
      setSelectedView(data.folder.id);
      setNewFolderName('');
      setNewFolderJobId('');
      setIsCreatingFolder(false);
      showToast('success', isEs ? 'Carpeta creada correctamente.' : 'Folder created.');
    } catch {
      showToast('error', isEs ? 'Error de red al crear carpeta.' : 'Network error creating folder.');
    } finally {
      setIsSavingFolder(false);
    }
  };

  const handleRenameFolder = async (folderId: string) => {
    const trimmed = editingFolderName.trim();
    if (!trimmed) return;

    setIsSavingFolder(true);
    try {
      const res = await fetch(`/api/customers/${customerId}/photo-folders`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId, name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data?.folder) {
        showToast('error', data?.error || (isEs ? 'No se pudo renombrar la carpeta.' : 'Failed to rename folder.'));
        return;
      }

      setFolders((prev) => prev.map((f) => (f.id === folderId ? data.folder : f)));
      setEditingFolderId(null);
      setEditingFolderName('');
    } catch {
      showToast('error', isEs ? 'Error al renombrar carpeta.' : 'Failed to rename folder.');
    } finally {
      setIsSavingFolder(false);
    }
  };

  const handleDeleteFolder = async (deletePhotosInside: boolean) => {
    if (!folderToDelete) return;
    const targetId = folderToDelete.id;
    setIsDeletingFolder(true);
    try {
      const res = await fetch(`/api/customers/${customerId}/photo-folders`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId: targetId, deletePhotosInside }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data?.error || (isEs ? 'No se pudo eliminar la carpeta.' : 'Failed to delete folder.'));
        return;
      }

      setFolders((prev) => prev.filter((f) => f.id !== targetId));
      if (deletePhotosInside) {
        setPhotos((prev) => prev.filter((p) => p.folder_id !== targetId));
      } else {
        setPhotos((prev) => prev.map((p) => (p.folder_id === targetId ? { ...p, folder_id: null } : p)));
      }
      if (selectedView === targetId) {
        setSelectedView('all');
      }
      setFolderToDelete(null);
      showToast('success', isEs ? 'Carpeta eliminada.' : 'Folder deleted.');
    } catch {
      showToast('error', isEs ? 'Error al eliminar carpeta.' : 'Failed to delete folder.');
    } finally {
      setIsDeletingFolder(false);
    }
  };

  const uploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.size > 0);
    if (files.length === 0) return;

    if (files.length > MAX_FILES_PER_SELECTION) {
      showToast(
        'error',
        isEs
          ? `Puedes subir hasta ${MAX_FILES_PER_SELECTION} fotos a la vez.`
          : `You can upload up to ${MAX_FILES_PER_SELECTION} photos at a time.`
      );
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const needsOptimization = files.some((f) => f.size > MAX_FILE_SIZE_BYTES);
    setIsUploading(true);
    setIsOptimizing(needsOptimization);
    setFeedback(null);

    let totalUploadedCount = 0;
    let totalProcessedCount = 0;
    let lastError: string | null = null;

    try {
      const validFiles: File[] = [];
      const oversizedFiles: File[] = [];

      for (const file of files) {
        const prepared =
          file.size > MAX_FILE_SIZE_BYTES
            ? await compressImageToMaxBytes(file, MAX_FILE_SIZE_BYTES)
            : file;

        if (prepared.size > MAX_FILE_SIZE_BYTES) {
          oversizedFiles.push(prepared);
        } else {
          validFiles.push(prepared);
        }
      }

      setIsOptimizing(false);

      if (validFiles.length === 0) {
        showToast(
          'error',
          isEs
            ? 'No se pudieron comprimir las imágenes a menos de 4MB. Prueba con JPG o PNG.'
            : 'Could not compress images under 4MB. Please try JPG or PNG.'
        );
        return;
      }

      // Group valid files into batches <= 4MB each so no single request exceeds Vercel's 4.5MB limit
      const batches: File[][] = [];
      let currentBatch: File[] = [];
      let currentBatchBytes = 0;

      for (const file of validFiles) {
        if (currentBatch.length > 0 && currentBatchBytes + file.size > MAX_BATCH_BYTES) {
          batches.push(currentBatch);
          currentBatch = [];
          currentBatchBytes = 0;
        }
        currentBatch.push(file);
        currentBatchBytes += file.size;
      }
      if (currentBatch.length > 0) {
        batches.push(currentBatch);
      }

      setUploadProgress({ completed: 0, total: validFiles.length });
      const skippedReasons: string[] = oversizedFiles.map((f) => `${f.name}: exceeds 4MB limit`);

      for (const batch of batches) {
        const formData = new FormData();
        if (activeFolder) {
          formData.set('folderId', activeFolder.id);
        }
        for (const file of batch) {
          formData.append('files', file);
        }

        const res = await fetch(`/api/customers/${customerId}/photos`, {
          method: 'POST',
          body: formData,
        });
        const data = await res.json().catch(() => null);

        totalProcessedCount += batch.length;
        setUploadProgress({ completed: totalProcessedCount, total: validFiles.length });

        if (!res.ok) {
          lastError =
            res.status === 413
              ? isEs
                ? 'El tamaño del lote superó el límite de 4MB por solicitud.'
                : 'Upload payload exceeded the 4MB per-request limit.'
              : data?.error || (isEs ? 'No se pudieron subir las fotos.' : 'Failed to upload photos.');
          skippedReasons.push(...batch.map((f) => f.name));
          continue;
        }

        const uploaded = (data?.photos || []) as CustomerPhotoItem[];
        if (uploaded.length > 0) {
          totalUploadedCount += uploaded.length;
          setPhotos((prev) => [...uploaded, ...prev]);
        }

        if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
          skippedReasons.push(...data.warnings);
        }
      }

      if (totalUploadedCount === 0) {
        showToast('error', lastError || (isEs ? 'No se pudieron subir las fotos.' : 'Failed to upload photos.'));
        return;
      }

      const warnText =
        skippedReasons.length > 0
          ? ` (${skippedReasons.length} ${isEs ? 'omitidas' : 'skipped'})`
          : '';
      showToast(
        'success',
        isEs
          ? `${totalUploadedCount} ${totalUploadedCount === 1 ? 'imagen subida' : 'imágenes subidas'}${warnText}.`
          : `Uploaded ${totalUploadedCount} ${totalUploadedCount === 1 ? 'photo' : 'photos'}${warnText}.`
      );
    } catch {
      showToast('error', isEs ? 'Error de red al subir imágenes.' : 'Network error uploading photos.');
    } finally {
      setIsOptimizing(false);
      setIsUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleMovePhoto = async (photoId: string, nextFolderId: string) => {
    setIsSavingPhotoMeta(true);
    try {
      const resolvedFolderId = nextFolderId === 'unfiled' ? null : nextFolderId;
      const res = await fetch(`/api/customers/${customerId}/photos`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoId, folderId: resolvedFolderId }),
      });
      const data = await res.json();
      if (!res.ok || !data?.photo) {
        showToast('error', data?.error || (isEs ? 'No se pudo mover la foto.' : 'Failed to move photo.'));
        return;
      }

      setPhotos((prev) => prev.map((p) => (p.id === photoId ? data.photo : p)));
      showToast('success', isEs ? 'Foto movida de carpeta.' : 'Photo moved to folder.');
    } catch {
      showToast('error', isEs ? 'Error al mover la foto.' : 'Failed to move photo.');
    } finally {
      setIsSavingPhotoMeta(false);
    }
  };

  const handleSaveCaption = async (photoId: string) => {
    setIsSavingPhotoMeta(true);
    try {
      const res = await fetch(`/api/customers/${customerId}/photos`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoId, caption: captionDraft }),
      });
      const data = await res.json();
      if (!res.ok || !data?.photo) {
        showToast('error', data?.error || (isEs ? 'No se pudo guardar la nota.' : 'Failed to save caption.'));
        return;
      }

      setPhotos((prev) => prev.map((p) => (p.id === photoId ? data.photo : p)));
      showToast('success', isEs ? 'Nota guardada.' : 'Caption saved.');
    } catch {
      showToast('error', isEs ? 'Error al guardar la nota.' : 'Failed to save caption.');
    } finally {
      setIsSavingPhotoMeta(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    setDeletingPhotoId(photoId);
    try {
      const res = await fetch(`/api/customers/${customerId}/photos`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data?.error || (isEs ? 'No se pudo eliminar la foto.' : 'Failed to delete photo.'));
        return;
      }

      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      if (lightboxPhotoId === photoId) {
        setLightboxPhotoId(null);
      }
      showToast('success', isEs ? 'Foto eliminada.' : 'Photo deleted.');
    } catch {
      showToast('error', isEs ? 'Error al eliminar la foto.' : 'Failed to delete photo.');
    } finally {
      setDeletingPhotoId(null);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(isEs ? 'es-ES' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  return (
    <div className="space-y-4">
      {feedback ? (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        {/* Left Sidebar: Job Folders */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {isEs ? 'Carpetas de Jobs' : 'Job Folders'}
            </span>
            <button
              type="button"
              onClick={() => {
                setIsCreatingFolder((v) => !v);
                setNewFolderName('');
                setNewFolderJobId('');
              }}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer shadow-2xs"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{isEs ? 'Nueva' : 'New Folder'}</span>
            </button>
          </div>

          {isCreatingFolder ? (
            <form onSubmit={handleCreateFolder} className="p-3.5 border-b border-slate-200 bg-emerald-50/30 space-y-2.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={isEs ? 'Nombre del job / carpeta...' : 'Job folder name...'}
                autoFocus
                required
                maxLength={120}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
              />

              {customerJobs.length > 0 ? (
                <select
                  value={newFolderJobId}
                  onChange={(e) => {
                    const nextJobId = e.target.value;
                    setNewFolderJobId(nextJobId);
                    if (nextJobId && !newFolderName.trim()) {
                      const matched = jobById.get(nextJobId);
                      if (matched) {
                        const dateSuffix = matched.scheduled_date
                          ? ` (${matched.scheduled_date})`
                          : '';
                        setNewFolderName(`${matched.job_type}${dateSuffix}`);
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-emerald-600"
                >
                  <option value="">{isEs ? 'Vincular a un job (opcional)' : 'Link to a job (optional)'}</option>
                  {customerJobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.job_type}
                      {job.scheduled_date ? ` • ${job.scheduled_date}` : ''}
                    </option>
                  ))}
                </select>
              ) : null}

              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  disabled={isSavingFolder || !newFolderName.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSavingFolder ? (isEs ? 'Creando...' : 'Creating...') : (isEs ? 'Crear' : 'Create')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreatingFolder(false)}
                  className="rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 px-2.5 py-1.5 text-xs font-medium transition cursor-pointer"
                >
                  {isEs ? 'Cancelar' : 'Cancel'}
                </button>
              </div>
            </form>
          ) : null}

          <nav className="p-2 space-y-1">
            {/* All Photos */}
            <button
              type="button"
              onClick={() => setSelectedView('all')}
              className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition cursor-pointer ${
                selectedView === 'all'
                  ? 'bg-emerald-50 text-emerald-800 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Images className={`w-4 h-4 shrink-0 ${selectedView === 'all' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span className="truncate">{isEs ? 'Todas las Fotos' : 'All Photos'}</span>
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                {photos.length}
              </span>
            </button>

            {/* Unfiled Photos */}
            <button
              type="button"
              onClick={() => setSelectedView('unfiled')}
              className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition cursor-pointer ${
                selectedView === 'unfiled'
                  ? 'bg-emerald-50 text-emerald-800 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <ImageIcon className={`w-4 h-4 shrink-0 ${selectedView === 'unfiled' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span className="truncate">{isEs ? 'Sin Carpeta' : 'Unfiled Photos'}</span>
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                {photoCountByFolder.unfiled}
              </span>
            </button>

            {folders.length > 0 ? (
              <div className="pt-2 mt-2 border-t border-slate-100 space-y-1">
                {folders.map((folder) => {
                  const isActive = selectedView === folder.id;
                  const count = photoCountByFolder.counts.get(folder.id) || 0;
                  const linkedJob = folder.job_id ? jobById.get(folder.job_id) : null;

                  if (editingFolderId === folder.id) {
                    return (
                      <div key={folder.id} className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                        <input
                          type="text"
                          value={editingFolderName}
                          onChange={(e) => setEditingFolderName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleRenameFolder(folder.id);
                            } else if (e.key === 'Escape') {
                              setEditingFolderId(null);
                            }
                          }}
                          autoFocus
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-emerald-600"
                        />
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void handleRenameFolder(folder.id)}
                            disabled={isSavingFolder || !editingFolderName.trim()}
                            className="inline-flex items-center justify-center rounded-md bg-emerald-600 hover:bg-emerald-700 text-white p-1 transition cursor-pointer"
                            title={isEs ? 'Guardar' : 'Save'}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFolderId(null)}
                            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 p-1 transition cursor-pointer"
                            title={isEs ? 'Cancelar' : 'Cancel'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={folder.id}
                      className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 transition ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedView(folder.id)}
                        className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <Folder
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-emerald-600 fill-emerald-100' : 'text-amber-500 fill-amber-100'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className={`text-xs truncate ${isActive ? 'font-semibold text-emerald-900' : 'font-medium text-slate-800'}`}>
                            {folder.name}
                          </p>
                          {linkedJob ? (
                            <p className="text-[10px] text-slate-400 truncate">
                              {linkedJob.job_type}
                            </p>
                          ) : null}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingFolderId(folder.id);
                            setEditingFolderName(folder.name);
                          }}
                          title={isEs ? 'Renombrar carpeta' : 'Rename folder'}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFolderToDelete(folder);
                          }}
                          title={isEs ? 'Eliminar carpeta' : 'Delete folder'}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                          {count}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-3 py-4 text-center">
                <p className="text-[11px] text-slate-400">
                  {isEs
                    ? 'Crea carpetas para organizar las fotos por cada job realizado.'
                    : 'Create folders to organize photos by job.'}
                </p>
              </div>
            )}
          </nav>
        </div>

        {/* Right Panel: Photos Grid & Upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingOver(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              void uploadFiles(e.dataTransfer.files);
            }
          }}
          className={`bg-white rounded-xl border shadow-xs overflow-hidden transition ${
            isDraggingOver ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
          }`}
        >
          {/* Gallery Header */}
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                {activeFolder ? (
                  <>
                    <Folder className="w-4 h-4 text-emerald-600" />
                    <span>{activeFolder.name}</span>
                  </>
                ) : selectedView === 'unfiled' ? (
                  <span>{isEs ? 'Fotos Sin Carpeta' : 'Unfiled Photos'}</span>
                ) : (
                  <span>{isEs ? 'Todas las Fotos de Jobs' : 'All Job Photos'}</span>
                )}
                <span className="text-xs font-medium text-slate-400">
                  ({visiblePhotos.length})
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeFolder
                  ? isEs
                    ? `Las imágenes que subas aquí se guardarán en "${activeFolder.name}". Hasta ${MAX_FILES_PER_SELECTION} fotos por carga (las fotos grandes se comprimen automáticamente).`
                    : `Images uploaded here will be saved directly into "${activeFolder.name}". Up to ${MAX_FILES_PER_SELECTION} photos per upload (large photos are automatically compressed).`
                  : isEs
                  ? `Sube fotos de trabajos terminados o selecciona una carpeta a la izquierda para organizarlas. Hasta ${MAX_FILES_PER_SELECTION} fotos por carga (las fotos grandes se comprimen automáticamente).`
                  : `Upload photos of completed jobs, or pick a folder on the left to organize by job. Up to ${MAX_FILES_PER_SELECTION} photos per upload (large photos are automatically compressed).`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void uploadFiles(e.target.files);
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold transition shadow-xs cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {isOptimizing
                        ? isEs
                          ? 'Optimizando fotos...'
                          : 'Optimizing photos...'
                        : uploadProgress && uploadProgress.total > 1
                        ? isEs
                          ? `Subiendo (${uploadProgress.completed}/${uploadProgress.total})...`
                          : `Uploading (${uploadProgress.completed}/${uploadProgress.total})...`
                        : isEs
                        ? 'Subiendo...'
                        : 'Uploading...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isEs ? 'Subir Fotos' : 'Upload Photos'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Gallery Body */}
          <div className="p-5">
            {visiblePhotos.length === 0 ? (
              <div
                onClick={() => !isUploading && fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/20 rounded-xl p-10 text-center transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {activeFolder
                    ? isEs
                      ? `Aún no hay fotos en "${activeFolder.name}"`
                      : `No photos in "${activeFolder.name}" yet`
                    : isEs
                    ? 'Aún no hay fotos subidas para este cliente'
                    : 'No job photos uploaded for this customer yet'}
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {isEs
                    ? `Arrastra y suelta tus imágenes aquí o haz clic para seleccionar hasta ${MAX_FILES_PER_SELECTION} fotos a la vez (PNG, JPG, WEBP, HEIC — las fotos mayores a 4MB se comprimen automáticamente).`
                    : `Drag and drop images here or click to browse up to ${MAX_FILES_PER_SELECTION} photos at a time (PNG, JPG, WEBP, HEIC — photos over 4MB are automatically compressed).`}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {visiblePhotos.map((photo) => {
                  const photoFolder = photo.folder_id ? folderById.get(photo.folder_id) : null;
                  const isDeletingThis = deletingPhotoId === photo.id;

                  return (
                    <div
                      key={photo.id}
                      className="group rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs hover:shadow-sm transition flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => openLightbox(photo)}
                        className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden cursor-pointer block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.public_url}
                          alt={photo.caption || photo.file_name}
                          loading="lazy"
                          className="w-full h-full object-cover transition duration-200 group-hover:scale-105"
                        />
                        {selectedView === 'all' && photoFolder ? (
                          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 backdrop-blur-xs px-2 py-0.5 text-[10px] font-semibold text-white max-w-[85%] truncate">
                            <Folder className="w-2.5 h-2.5 shrink-0 text-emerald-300" />
                            <span className="truncate">{photoFolder.name}</span>
                          </span>
                        ) : null}
                      </button>

                      <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-xs font-semibold text-slate-800 truncate" title={photo.caption || photo.file_name}>
                            {photo.caption || photo.file_name}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(photo.created_at)}</p>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                          <div className="flex items-center gap-1 min-w-0 flex-1">
                            <FolderInput className="w-3 h-3 text-slate-400 shrink-0" />
                            <select
                              value={photo.folder_id && folderById.has(photo.folder_id) ? photo.folder_id : 'unfiled'}
                              onChange={(e) => void handleMovePhoto(photo.id, e.target.value)}
                              disabled={isSavingPhotoMeta}
                              aria-label={isEs ? 'Mover a carpeta' : 'Move to folder'}
                              className="w-full min-w-0 bg-transparent text-[11px] font-medium text-slate-600 outline-none cursor-pointer truncate"
                            >
                              <option value="unfiled">{isEs ? 'Sin carpeta' : 'Unfiled'}</option>
                              {folders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleDeletePhoto(photo.id)}
                            disabled={isDeletingThis}
                            title={isEs ? 'Eliminar foto' : 'Delete photo'}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {isDeletingThis ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Folder Confirmation Modal */}
      {folderToDelete ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  {isEs ? 'Eliminar carpeta' : 'Delete folder'}
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  {isEs
                    ? `¿Qué deseas hacer con las fotos dentro de "${folderToDelete.name}"?`
                    : `What would you like to do with the photos inside "${folderToDelete.name}"?`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFolderToDelete(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleDeleteFolder(false)}
                disabled={isDeletingFolder}
                className="w-full rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 transition cursor-pointer disabled:opacity-60"
              >
                {isEs
                  ? 'Eliminar carpeta y conservar fotos (mover a Sin Carpeta)'
                  : 'Delete folder & keep photos (move to Unfiled)'}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteFolder(true)}
                disabled={isDeletingFolder}
                className="w-full rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-4 py-2.5 text-xs font-semibold text-rose-700 transition cursor-pointer disabled:opacity-60"
              >
                {isEs
                  ? 'Eliminar carpeta y todas las fotos dentro'
                  : 'Delete folder and all photos inside'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Fullscreen Photo Lightbox */}
      {lightboxPhoto ? (
        <div
          onClick={() => setLightboxPhotoId(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/85 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {lightboxPhoto.caption || lightboxPhoto.file_name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {formatDate(lightboxPhoto.created_at)}
                  {visiblePhotos.length > 1 ? ` • ${lightboxIndex + 1} / ${visiblePhotos.length}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={lightboxPhoto.public_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={lightboxPhoto.file_name}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Descargar' : 'Download'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleDeletePhoto(lightboxPhoto.id)}
                  disabled={deletingPhotoId === lightboxPhoto.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Eliminar' : 'Delete'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPhotoId(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Image Stage */}
            <div className="relative bg-slate-950 flex-1 min-h-[260px] flex items-center justify-center overflow-hidden">
              {visiblePhotos.length > 1 ? (
                <button
                  type="button"
                  onClick={() => navigateLightbox(-1)}
                  className="absolute left-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow hover:bg-white transition cursor-pointer"
                  aria-label={isEs ? 'Anterior' : 'Previous'}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              ) : null}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.public_url}
                alt={lightboxPhoto.caption || lightboxPhoto.file_name}
                className="max-h-[60vh] w-auto object-contain"
              />

              {visiblePhotos.length > 1 ? (
                <button
                  type="button"
                  onClick={() => navigateLightbox(1)}
                  className="absolute right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow hover:bg-white transition cursor-pointer"
                  aria-label={isEs ? 'Siguiente' : 'Next'}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              ) : null}
            </div>

            {/* Bottom Controls: Folder Move + Caption */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {isEs ? 'Carpeta:' : 'Folder:'}
                </label>
                <select
                  value={lightboxPhoto.folder_id && folderById.has(lightboxPhoto.folder_id) ? lightboxPhoto.folder_id : 'unfiled'}
                  onChange={(e) => void handleMovePhoto(lightboxPhoto.id, e.target.value)}
                  disabled={isSavingPhotoMeta}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-600"
                >
                  <option value="unfiled">{isEs ? 'Sin carpeta' : 'Unfiled'}</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  placeholder={isEs ? 'Agregar nota o descripción de la foto...' : 'Add photo caption or note...'}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveCaption(lightboxPhoto.id)}
                  disabled={isSavingPhotoMeta}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0"
                >
                  {isEs ? 'Guardar' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
