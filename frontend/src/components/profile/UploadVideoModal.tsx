import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { CheckCircle2, ChevronDown, Copy, ExternalLink, ImagePlus, LoaderCircle } from 'lucide-react';
import { kiqApi, type VideoItem } from '../../api/kiqApi';
import { usePlatformSettings } from '../../api/usePlatformSettings';
import { Modal } from '../common/Modal';
import '../../styles/video-metadata.css';
import '../../styles/video-metadata-refine.css';
import '../../styles/video-cover-tiles.css';
import '../../styles/video-modal-compact.css';
import '../../styles/video-age-classic.css';
import {
  clearUploadDraft,
  readUploadDraft,
  readUploadDraftFile,
  saveUploadDraft,
  saveUploadDraftFile,
  UPLOAD_DRAFT_CHANGED_EVENT,
  UPLOAD_MODAL_VISIBILITY_EVENT,
} from '../../utils/uploadDraft';

type UploadVideoModalProps = {
  authorStatus: 'regular' | 'trusted';
  onClose: () => void;
  onVideoUploaded: (video: VideoItem) => void;
  open: boolean;
  editVideo?: VideoItem;
  onVideoUpdated?: (video: VideoItem) => void;
};

type UploadedVideo = {
  url: string;
  processing: boolean;
  thumbnail_url?: string;
};


type VideoVisibility = 'public' | 'unlisted' | 'private';

const visibilityOptions: Array<{
  value: VideoVisibility;
  label: string;
  description: string;
}> = [
  {
    value: 'public',
    label: 'Открытый',
    description: 'Виден на канале и в поиске',
  },
  {
    value: 'unlisted',
    label: 'По ссылке',
    description: 'Не показывается на канале',
  },
  {
    value: 'private',
    label: 'Только вы',
    description: 'Скрыто от остальных',
  },
];

const ageOptions = [
  { value: '0+', description: 'Без ограничений' },
  { value: '12+', description: 'От 12 лет' },
  { value: '16+', description: 'От 16 лет' },
  { value: '18+', description: 'Только для взрослых' }
] as const;

const automaticCoverFor = (videoUrl?: string): string => {
  const match = videoUrl?.match(/^\/uploads\/videos\/([^/?#]+)\.(?:mp4|webm)$/i);
  return match ? `/uploads/images/${match[1]}.jpg` : '';
};

const formatSeconds = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
};




type CropPoint = { x: number; y: number };
type CropSize = { width: number; height: number };

const cropRectFor = (size: CropSize, center: CropPoint) => {
  const targetAspect = 16 / 9;
  const sourceAspect = size.width / size.height;
  const baseWidth = sourceAspect > targetAspect ? size.height * targetAspect : size.width;
  const baseHeight = sourceAspect > targetAspect ? size.height : size.width / targetAspect;
  const width = baseWidth;
  const height = baseHeight;
  const centerX = Math.min(size.width - width / 2, Math.max(width / 2, center.x * size.width));
  const centerY = Math.min(size.height - height / 2, Math.max(height / 2, center.y * size.height));

  return {
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
    center: { x: centerX / size.width, y: centerY / size.height },
  };
};


const suggestVideoTitle = (filename: string) => {
  const withoutExtension = filename.replace(/\.[^/.]+$/, '');
  const withoutTimestamp = withoutExtension.replace(/(?:[_\s-]+)?\d{8,}(?:[_\s-]+\d{4,})?$/, '');
  const readable = withoutTimestamp
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return readable || withoutExtension;
};

export const UploadVideoModal = (props: UploadVideoModalProps) => (
  <UploadVideoModalForm {...props} />
);

const UploadVideoModalForm = ({
  authorStatus,
  onClose,
  onVideoUploaded,
  open,
  editVideo,
  onVideoUpdated,
}: UploadVideoModalProps) => {
  const { settings, error: settingsError } = usePlatformSettings();
  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement>(null);
  const cropImageRef = useRef<HTMLImageElement | null>(null);
  const cropDragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const uploadPromiseRef = useRef<Promise<UploadedVideo | null> | null>(null);
  const initialDraftRef = useRef(editVideo ? null : readUploadDraft());
  const initialDraft = initialDraftRef.current;

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [durationStr, setDurationStr] = useState(editVideo?.duration || initialDraft?.duration || '00:00');
  const [fileName, setFileName] = useState(initialDraft?.fileName || '');
  const [fileSize, setFileSize] = useState(initialDraft?.fileSize || 0);

  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);
  const [coverMode, setCoverMode] = useState<'auto' | 'custom'>(editVideo?.thumbnail_url && editVideo.thumbnail_url !== automaticCoverFor(editVideo.video_url) ? 'custom' : 'auto');
  const [autoCoverFailed, setAutoCoverFailed] = useState(false);
  const [cropSourceFile, setCropSourceFile] = useState<File | null>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropSize, setCropSize] = useState<CropSize>({ width: 0, height: 0 });
  const [cropCenter, setCropCenter] = useState<CropPoint>({ x: 0.5, y: 0.5 });
  const [cropBusy, setCropBusy] = useState(false);

  const [title, setTitle] = useState(editVideo?.title || initialDraft?.title || '');
  const [description, setDescription] = useState(editVideo?.description || initialDraft?.description || '');
  const [visibility, setVisibility] = useState<VideoVisibility>(editVideo?.visibility || initialDraft?.visibility || 'public');
  const [ageRating, setAgeRating] = useState<VideoItem['age_rating']>(editVideo?.age_rating || initialDraft?.ageRating || 'unrated');
  const [seriesTitle, setSeriesTitle] = useState(editVideo?.series_title || initialDraft?.seriesTitle || '');
  const [seasonNumber, setSeasonNumber] = useState(editVideo?.season_number || initialDraft?.seasonNumber || 0);
  const [episodeNumber, setEpisodeNumber] = useState(editVideo?.episode_number || initialDraft?.episodeNumber || 0);
  const [seriesExpanded, setSeriesExpanded] = useState(Boolean(editVideo?.series_title || initialDraft?.seriesTitle));

  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(editVideo || initialDraft?.videoUrl ? 100 : 0);
  const [waitingForServer, setWaitingForServer] = useState(false);
  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideo | null>(
    initialDraft?.videoUrl
      ? { url: initialDraft.videoUrl, processing: initialDraft.processing }
      : null,
  );
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [step, setStep] = useState<'details' | 'age'>('details');
  const detailsBodyRef = useRef<HTMLDivElement>(null);

  const busy = uploading || publishing || cropBusy;

  useEffect(() => {
    if (!open) setStep('details');
  }, [open]);

  useEffect(() => {
    detailsBodyRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(UPLOAD_MODAL_VISIBILITY_EVENT, { detail: { open } }));
    return () => {
      if (open) {
        window.dispatchEvent(new CustomEvent(UPLOAD_MODAL_VISIBILITY_EVENT, { detail: { open: false } }));
      }
    };
  }, [open]);

  useEffect(() => {
    let active = true;

    if (initialDraft?.fileName && !editVideo) {
      void (async () => {
        let file = await readUploadDraftFile('video').catch(() => null);

        if (!file && initialDraft.videoUrl) {
          const blob = await kiqApi.fetchDraftVideo(initialDraft.videoUrl).catch(() => null);
          if (blob) {
            file = new File([blob], initialDraft.fileName, {
              type: blob.type || 'video/mp4',
              lastModified: Date.now(),
            });
            void saveUploadDraftFile('video', file).catch(() => undefined);
          }
        }

        if (!active || !file) return;
        setVideoFile(file);
        setVideoPreviewUrl(URL.createObjectURL(file));
        setFileName(file.name || initialDraft.fileName);
        setFileSize(file.size || initialDraft.fileSize);
      })();
    }

    if (initialDraft?.fileName && !editVideo) {
      void readUploadDraftFile('thumbnail').then((file) => {
        if (!active || !file) return;
        setThumbFile(file);
        setThumbPreviewUrl(URL.createObjectURL(file));
        setCoverMode('custom');
      }).catch(() => undefined);
    }

    return () => {
      active = false;
    };
  }, [initialDraft, editVideo]);

  useEffect(() => {
    if (editVideo || !fileName) return;

    saveUploadDraft({
      title,
      description,
      ageRating, visibility, seriesTitle, seasonNumber, episodeNumber,
      duration: durationStr,
      fileName,
      fileSize,
      videoUrl: uploadedVideo?.url || '',
      processing: Boolean(uploadedVideo?.processing),
      updatedAt: Date.now(),
    });
  }, [description, ageRating, visibility, seriesTitle, seasonNumber, episodeNumber, durationStr, editVideo, fileName, fileSize, title, uploadedVideo]);

  useEffect(() => {
    const syncClearedDraft = () => {
      if (readUploadDraft()) return;
      setVideoFile(null);
      setVideoPreviewUrl(null);
      setDurationStr('00:00');
      setFileName('');
      setFileSize(0);
      setThumbFile(null);
      setThumbPreviewUrl(null);
      setCoverMode('auto');
      setAutoCoverFailed(false);
      if (cropSourceUrl) URL.revokeObjectURL(cropSourceUrl);
      setCropSourceFile(null);
      setCropSourceUrl(null);
      setCropSize({ width: 0, height: 0 });
      setCropCenter({ x: 0.5, y: 0.5 });
      setTitle('');
      setDescription('');
      setAgeRating('unrated');
      setStep('details');
      setVisibility('public');
      setSeriesTitle('');
      setSeasonNumber(0);
      setEpisodeNumber(0);
      setProgress(0);
      setUploadedVideo(null);
      setUploadError(null);
      setError(null);
      uploadPromiseRef.current = null;
    };

    if (editVideo) return;
    window.addEventListener(UPLOAD_DRAFT_CHANGED_EVENT, syncClearedDraft);
    return () => window.removeEventListener(UPLOAD_DRAFT_CHANGED_EVENT, syncClearedDraft);
  }, [editVideo]);

  useEffect(() => {
    if (!cropSourceUrl) {
      cropImageRef.current = null;
      setCropSize({ width: 0, height: 0 });
      return;
    }

    let active = true;
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      cropImageRef.current = image;
      setCropSize({ width: image.naturalWidth, height: image.naturalHeight });
      setCropCenter({ x: 0.5, y: 0.5 });
    };
    image.onerror = () => {
      if (active) setError('Не удалось открыть изображение');
    };
    image.src = cropSourceUrl;

    return () => {
      active = false;
    };
  }, [cropSourceUrl]);

  useEffect(() => {
    const canvas = cropCanvasRef.current;
    const image = cropImageRef.current;
    if (!canvas || !image || !cropSize.width || !cropSize.height) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const crop = cropRectFor(cropSize, cropCenter);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, [cropCenter, cropSize]);

  useEffect(() => () => {
    if (videoPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(videoPreviewUrl);
  }, [videoPreviewUrl]);

  useEffect(() => () => {
    if (thumbPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(thumbPreviewUrl);
  }, [thumbPreviewUrl]);


  useEffect(() => () => {
    if (cropSourceUrl?.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
  }, [cropSourceUrl]);

  if (!open) return null;

  const startVideoUpload = (file: File) => {
    setUploading(true);
    setProgress(0);
    setWaitingForServer(false);
    setUploadedVideo(null);
    setUploadError(null);

    const uploadPromise = kiqApi.uploadVideo(file, setProgress, () => setWaitingForServer(true))
      .then((result) => {
        setProgress(100);
        setUploadedVideo(result);

        const existingDraft = readUploadDraft();
        if (existingDraft) {
          saveUploadDraft({
            ...existingDraft,
            videoUrl: result.url,
            processing: result.processing,
            updatedAt: Date.now(),
          });
        }

        return result;
      })
      .catch((uploadFailure) => {
        const message = uploadFailure instanceof Error ? uploadFailure.message : 'Ошибка при загрузке видео';
        setUploadError(message);
        setError(message);
        return null;
      })
      .finally(() => {
        setUploading(false);
        setWaitingForServer(false);
      });

    uploadPromiseRef.current = uploadPromise;
  };

  const handleVideoSelect = async (file: File) => {
    if (!settings?.uploads_enabled) {
      setError(settingsError || 'Загрузка видео временно недоступна.');
      return;
    }

    if (!['video/mp4', 'video/webm'].includes(file.type)) {
      setError('Выберите видео MP4 или WebM');
      return;
    }

    if (file.size > 500 * 1024 * 1024) {
      setError('Размер видеофайла превышает лимит 500 МБ');
      return;
    }

    setError(null);
    setVideoFile(file);
    setFileName(file.name);
    setFileSize(file.size);

    if (videoPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(videoPreviewUrl);
    const previewUrl = URL.createObjectURL(file);
    setVideoPreviewUrl(previewUrl);

    const nextTitle = title.trim() || suggestVideoTitle(file.name);
    if (!title.trim()) {
      setTitle(nextTitle);
    }

    saveUploadDraft({
      title: nextTitle,
      description,
      ageRating, visibility, seriesTitle, seasonNumber, episodeNumber,
      duration: durationStr,
      fileName: file.name,
      fileSize: file.size,
      videoUrl: '',
      processing: false,
      updatedAt: Date.now(),
    });

    // Start the network transfer immediately. Saving a full copy into IndexedDB
    // can take seconds and must not block the upload request.
    void saveUploadDraftFile('video', file).catch(() => {
      // Recovery after a reload is optional; upload still works.
    });

    const tempVideo = document.createElement('video');
    tempVideo.preload = 'metadata';
    tempVideo.src = previewUrl;
    tempVideo.onloadedmetadata = () => {
      if (!Number.isNaN(tempVideo.duration) && Number.isFinite(tempVideo.duration)) {
        setDurationStr(formatSeconds(tempVideo.duration));
      }
    };

    startVideoUpload(file);
  };

  const handleVideoInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void handleVideoSelect(file);
    event.target.value = '';
  };

  const handleDrag = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'dragenter' || event.type === 'dragover') {
      setDragActive(true);
    } else if (event.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);

    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    void handleVideoSelect(file);
  };

  const handleDropzoneKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      videoInputRef.current?.click();
    }
  };

  const closeCropEditor = () => {
    if (cropSourceUrl?.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
    setCropSourceFile(null);
    setCropSourceUrl(null);
    setCropSize({ width: 0, height: 0 });
    setCropCenter({ x: 0.5, y: 0.5 });
    cropDragRef.current = null;
    if (thumbInputRef.current) thumbInputRef.current.value = '';
  };

  const handleThumbSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Выберите PNG, JPG или WebP');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('Обложка должна быть меньше 10 МБ');
      return;
    }

    if (cropSourceUrl?.startsWith('blob:')) URL.revokeObjectURL(cropSourceUrl);
    setCropSourceFile(file);
    setCropSourceUrl(URL.createObjectURL(file));
    setError(null);
  };

  const handleCropPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!cropSize.width || !cropSize.height) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const handleCropPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = cropDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !cropSize.width || !cropSize.height) return;

    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const deltaX = event.clientX - drag.x;
    const deltaY = event.clientY - drag.y;
    cropDragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };

    setCropCenter((current) => {
      const crop = cropRectFor(cropSize, current);
      const next = {
        x: current.x - (deltaX / rect.width) * (crop.width / cropSize.width),
        y: current.y - (deltaY / rect.height) * (crop.height / cropSize.height),
      };
      return cropRectFor(cropSize, next).center;
    });
  };

  const handleCropPointerEnd = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (cropDragRef.current?.pointerId === event.pointerId) {
      cropDragRef.current = null;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const applyCoverCrop = async () => {
    const canvas = cropCanvasRef.current;
    if (!canvas || !cropSourceFile) return;

    setCropBusy(true);
    setError(null);

    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => result ? resolve(result) : reject(new Error('Не удалось создать обложку')),
          'image/webp',
          0.92,
        );
      });

      const baseName = cropSourceFile.name.replace(/\.[^/.]+$/, '') || 'cover';
      const croppedFile = new File([blob], `${baseName}-16x9.webp`, {
        type: 'image/webp',
        lastModified: Date.now(),
      });

      if (thumbPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(thumbPreviewUrl);
      setThumbFile(croppedFile);
      setCoverMode('custom');
      setThumbPreviewUrl(URL.createObjectURL(croppedFile));
      if (!editVideo) void saveUploadDraftFile('thumbnail', croppedFile).catch(() => undefined);
      closeCropEditor();
    } catch (cropError) {
      setError(cropError instanceof Error ? cropError.message : 'Не удалось обработать обложку');
    } finally {
      setCropBusy(false);
    }
  };

  const isTrustedAuthor = authorStatus === 'trusted';
  const requiresModeration = visibility !== 'private' && !isTrustedAuthor;

  const handleContinue = () => {
    if (!editVideo && !settings?.uploads_enabled) {
      setError('Загрузка видео временно отключена');
      detailsBodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (!editVideo && !videoFile && !uploadedVideo) {
      setError('Выберите видео для загрузки');
      detailsBodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (!title.trim()) {
      setError('Введите название видео');
      detailsBodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (cropSourceUrl) {
      setError('Сначала сохраните или отмените кадрирование обложки');
      detailsBodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    if (uploadError) {
      setError(uploadError);
      detailsBodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    if ((seriesTitle.trim() || seasonNumber || episodeNumber) && (seriesTitle.trim().length < 2 || seasonNumber < 1 || episodeNumber < 1)) {
      setError('Для сериала укажите название передачи, сезон и номер выпуска');
      detailsBodyRef.current?.scrollTo({ top: 0 });
      return;
    }
    setError(null);
    setStep('age');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (step !== 'age') return;

    if (!editVideo && !settings?.uploads_enabled) {
      setError('Загрузка видео временно отключена');
      return;
    }

    if (!editVideo && !videoFile && !uploadedVideo) {
      setError('Выберите видео для загрузки');
      return;
    }

    if (!title.trim()) {
      setError('Введите название видео');
      return;
    }

    if (cropSourceUrl) {
      setError('Сначала сохраните или отмените кадрирование обложки');
      return;
    }

    if (uploadError) {
      setError(uploadError);
      return;
    }

    if (ageRating === 'unrated') {
      setError('Выберите возрастную категорию видео');
      return;
    }
    if ((seriesTitle.trim() || seasonNumber || episodeNumber) && (seriesTitle.trim().length < 2 || seasonNumber < 1 || episodeNumber < 1)) {
      setError('Для сериала укажите название передачи, сезон и номер выпуска');
      return;
    }

    setError(null);

    setPublishing(true);

    try {
      if (editVideo) {
        let updated = editVideo;
        // A no-op PATCH can be misreported as 404 by the current MySQL repository
        // when RowsAffected() is zero. Only send a thumbnail when it really changed.
        let thumbnailUrl: string | undefined;
        if (coverMode === 'auto' && autoCoverVisible && autoCoverUrl !== editVideo.thumbnail_url) {
          thumbnailUrl = autoCoverUrl;
        } else if (coverMode === 'custom' && thumbFile) {
          const image = await kiqApi.uploadImage(thumbFile);
          if (image.url !== editVideo.thumbnail_url) thumbnailUrl = image.url;
        }

        const detailsChanged = title.trim() !== editVideo.title
          || description !== (editVideo.description || '')
          || thumbnailUrl !== undefined
          || ageRating !== editVideo.age_rating
          || seriesTitle.trim() !== (editVideo.series_title || '')
          || seasonNumber !== (editVideo.season_number || 0)
          || episodeNumber !== (editVideo.episode_number || 0);

        if (detailsChanged) {
          updated = await kiqApi.updateVideoDetails(updated.id, title.trim(), description, thumbnailUrl, ageRating, seriesTitle.trim(), seasonNumber, episodeNumber);
        }
        if (visibility !== updated.visibility) {
          updated = await kiqApi.updateVideoVisibility(updated.id, visibility);
        }
        onVideoUpdated?.(updated);
        onClose();
        return;
      }
      let videoUploadResult = uploadedVideo ?? await uploadPromiseRef.current;

      if (!videoUploadResult && videoFile) {
        setUploading(true);
        try {
          videoUploadResult = await kiqApi.uploadVideo(videoFile, setProgress, () => setWaitingForServer(true));
          setUploadedVideo(videoUploadResult);
          setProgress(100);

          const existingDraft = readUploadDraft();
          if (existingDraft) {
            saveUploadDraft({
              ...existingDraft,
              videoUrl: videoUploadResult.url,
              processing: videoUploadResult.processing,
              updatedAt: Date.now(),
            });
          }
        } finally {
          setUploading(false);
        }
      }

      if (!videoUploadResult) {
        setError('Не удалось завершить загрузку видео');
        return;
      }

      let finalThumbUrl = coverMode === 'auto' ? (videoUploadResult.thumbnail_url || '') : '';
      if (coverMode === 'custom' && thumbFile) {
        const thumbResult = await kiqApi.uploadImage(thumbFile);
        finalThumbUrl = thumbResult.url;
      }

      const createdVideo = await kiqApi.createVideo({
        title: title.trim(),
        description: description.trim() || undefined,
        video_url: videoUploadResult.url,
        thumbnail_url: finalThumbUrl,
        duration: durationStr,
        visibility,
        age_rating: ageRating,
        series_title: seriesTitle.trim(),
        season_number: seasonNumber,
        episode_number: episodeNumber,
      });

      clearUploadDraft();
      onVideoUploaded(createdVideo);
      onClose();
    } catch (publishError) {
      const message = publishError instanceof Error ? publishError.message : 'Ошибка при публикации видео';
      setError(message === 'Not Found' || message === 'video not found'
        ? 'Видео не найдено или больше недоступно для редактирования. Обновите список видео.'
        : message);
    } finally {
      setPublishing(false);
    }
  };

  const uploadComplete = Boolean(uploadedVideo) && !uploading && !uploadError;
  const hasVideo = Boolean(editVideo || fileName || videoFile || uploadedVideo);
  const autoCoverUrl = uploadedVideo?.thumbnail_url || automaticCoverFor(editVideo?.video_url);
  const customCoverUrl = thumbPreviewUrl || (editVideo?.thumbnail_url !== autoCoverUrl ? editVideo?.thumbnail_url : '') || '';
  const autoCoverVisible = Boolean(autoCoverUrl && !autoCoverFailed);

  return (
    <Modal
      open={open}
      className={`upload-video-modal ${hasVideo ? 'upload-video-modal--details' : 'upload-video-modal--select'}${hasVideo && step === 'age' ? ' upload-video-modal--age' : ''}${editVideo ? ' upload-video-modal--editing kiq-video-editor' : ''}`}
      title={step === 'age' ? 'Возрастная категория' : editVideo ? 'Редактировать видео' : 'Загрузить видео'}
      description={hasVideo ? (step === 'details' ? 'Шаг 1 из 2 · Сведения о видео' : 'Шаг 2 из 2') : undefined}
      closeDisabled={busy}
      onClose={onClose}
    >

        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm"
          hidden
          onChange={handleVideoInputChange}
        />
        <input
          ref={thumbInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={handleThumbSelect}
        />

        {!hasVideo ? (
          <div className="pm-body pm-upload-select-body">
            {error && <div className="pm-error-alert">{error}</div>}
            {!settings?.uploads_enabled && (
              <p className="pm-upload-disabled" role="status">
                {settingsError || 'Загрузка видео временно недоступна.'}
              </p>
            )}

            <div
              className={`pm-upload-select ${dragActive ? 'pm-upload-select--active' : ''}`}
              role="button"
              tabIndex={settings?.uploads_enabled ? 0 : -1}
              aria-disabled={!settings?.uploads_enabled}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => {
                if (settings?.uploads_enabled) videoInputRef.current?.click();
              }}
              onKeyDown={handleDropzoneKeyDown}
            >
              <div className="pm-upload-select__icon">
                <img src="/assets/common/upload.svg" alt="" width={28} aria-hidden="true" />
              </div>
              <h3>Загрузить видео</h3>
              <p>Перетащите файл сюда или выберите на устройстве</p>
              <span className="pm-upload-select__button">Выбрать файл</span>
              <small>MP4 или WebM · до 500 МБ</small>
            </div>
          </div>
        ) : (
          <form className="pm-upload-form" onSubmit={handleSubmit}>
            <div ref={detailsBodyRef} className="pm-body pm-upload-details-body">
              {error && <div className="pm-error-alert">{error}</div>}

              {step === 'details' ? <div className="pm-upload-details">
                <section className="pm-upload-fields" aria-label="Сведения о видео">
                  <h3 className="pm-section-heading">Основные сведения</h3>
                  <div className="pm-field">
                    <div className="pm-field-header">
                      <label className="pm-label" htmlFor="pm-video-title">Название</label>
                      {title.length >= 220 && <span className="pm-counter">{title.length}/255</span>}
                    </div>
                    <input
                      id="pm-video-title"
                      className="pm-input"
                      type="text"
                      placeholder="Название видео"
                      maxLength={255}
                      required
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      disabled={publishing}
                      autoFocus={!editVideo}
                    />
                  </div>

                  <div className="pm-field">
                    <div className="pm-field-header">
                      <label className="pm-label" htmlFor="pm-video-desc">Описание</label>
                      {description.length >= 900 && <span className="pm-counter">{description.length}/1000</span>}
                    </div>
                    <textarea
                      id="pm-video-desc"
                      className="pm-textarea pm-upload-description"
                      placeholder="Расскажите, о чём это видео"
                      maxLength={1000}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      disabled={publishing}
                    />
                  </div>

                  <div className="pm-field">
                    <div className="pm-field-header">
                      <span className="pm-label">Обложка</span>
                    </div>
                    <div className="pm-cover-tiles" role="radiogroup" aria-label="Обложка видео">
                      <div className="pm-cover-option">
                        <button className={`pm-cover-tile${coverMode === 'auto' && !cropSourceUrl ? ' is-selected' : ''}`} type="button" role="radio" aria-checked={coverMode === 'auto' && !cropSourceUrl} disabled={publishing || cropBusy} onClick={() => { closeCropEditor(); setCoverMode('auto'); }}>
                          <span className="pm-cover-tile__media">
                            {autoCoverVisible ? <img src={autoCoverUrl} alt="" onError={() => setAutoCoverFailed(true)} /> : (videoPreviewUrl || editVideo?.video_url || uploadedVideo?.url) ? (
                              <video src={videoPreviewUrl || editVideo?.video_url || uploadedVideo?.url} muted playsInline preload="metadata" aria-label="Кадр из видео" onLoadedMetadata={(event) => { const video = event.currentTarget; if (Number.isFinite(video.duration) && video.duration > 0) video.currentTime = Math.min(1, video.duration / 2); }} />
                            ) : <span className="pm-cover-tile__placeholder">Нет превью</span>}
                          </span>
                          <span className="pm-cover-tile__caption">Автоматическая</span>
                        </button>
                      </div>
                      <div className="pm-cover-option">
                        <button className={`pm-cover-tile${coverMode === 'custom' || cropSourceUrl ? ' is-selected' : ''}`} type="button" role="radio" aria-checked={coverMode === 'custom' || Boolean(cropSourceUrl)} disabled={publishing || cropBusy} onClick={() => { if (customCoverUrl) { closeCropEditor(); setCoverMode('custom'); } else thumbInputRef.current?.click(); }}>
                          <span className="pm-cover-tile__media">
                            {customCoverUrl ? <img src={customCoverUrl} alt="" /> : <ImagePlus size={24} strokeWidth={1.7} aria-hidden="true" />}
                          </span>
                          <span className="pm-cover-tile__caption">Своя обложка</span>
                        </button>
                        {customCoverUrl && <button className="pm-cover-replace" type="button" onClick={() => thumbInputRef.current?.click()} disabled={publishing || cropBusy}>Заменить</button>}
                      </div>
                    </div>
                    {cropSourceUrl && (
                      <div className="pm-cover-editor">
                        <div className="pm-cover-editor__frame">
                          <canvas
                            ref={cropCanvasRef}
                            className="pm-cover-editor__canvas"
                            width={1280}
                            height={720}
                            onPointerDown={handleCropPointerDown}
                            onPointerMove={handleCropPointerMove}
                            onPointerUp={handleCropPointerEnd}
                            onPointerCancel={handleCropPointerEnd}
                          />
                          <span className="pm-cover-editor__hint">Перетащите изображение</span>
                        </div>

                        <div className="pm-cover-editor__controls">
                          <span className="pm-cover-editor__caption">Настройка обложки</span>
                          <div className="pm-cover-editor__actions">
                            <button type="button" onClick={closeCropEditor} disabled={cropBusy}>Отмена</button>
                            <button
                              className="is-primary"
                              type="button"
                              onClick={() => void applyCoverCrop()}
                              disabled={cropBusy || !cropSize.width}
                            >
                              {cropBusy ? 'Сохраняем…' : 'Готово'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <h3 className="pm-section-heading pm-section-heading--secondary">Настройки публикации</h3>
                  <div className="pm-field pm-series-field">
                    <button className="pm-series-trigger" type="button" aria-expanded={seriesExpanded} aria-controls="pm-series-details" onClick={() => setSeriesExpanded(!seriesExpanded)} disabled={publishing}>
                      
                      <span className="pm-series-trigger__copy"><strong>Сериал или передача</strong>{!seriesExpanded && seriesTitle.trim() && <small>{seriesTitle.trim()} · сезон {seasonNumber || '—'} · выпуск {episodeNumber || '—'}</small>}</span>
                      <ChevronDown className={seriesExpanded ? 'is-open' : ''} size={18} aria-hidden="true" />
                    </button>
                    {seriesExpanded && (
                      <div className="pm-series-details" id="pm-series-details">
                        <label className="pm-label" htmlFor="pm-series-title">Название сериала или передачи</label>
                        <input id="pm-series-title" className="pm-input" maxLength={160} value={seriesTitle} onChange={event => setSeriesTitle(event.target.value)} placeholder="Например, Истории города" disabled={publishing} />
                        <div className="pm-series-numbers">
                          <label className="pm-label" htmlFor="pm-season-number">Сезон
                            <input id="pm-season-number" type="number" className="pm-input" min={1} max={9999} value={seasonNumber || ''} onChange={event => setSeasonNumber(Number(event.target.value))} disabled={publishing} placeholder="1" />
                          </label>
                          <label className="pm-label" htmlFor="pm-episode-number">Выпуск
                            <input id="pm-episode-number" type="number" className="pm-input" min={1} max={9999} value={episodeNumber || ''} onChange={event => setEpisodeNumber(Number(event.target.value))} disabled={publishing} placeholder="1" />
                          </label>
                        </div>
                        <button className="pm-series-clear" type="button" disabled={publishing || (!seriesTitle && !seasonNumber && !episodeNumber)} onClick={() => { setSeriesTitle(''); setSeasonNumber(0); setEpisodeNumber(0); setSeriesExpanded(false); }}>Очистить сведения о серии</button>
                      </div>
                    )}
                  </div>

                  <div className="pm-field">
                    <div className="pm-field-header">
                      <span className="pm-label">Доступ</span>
                    </div>
                    <div className="pm-visibility-radio-list" role="radiogroup" aria-label="Доступ к видео">
                      {visibilityOptions.map((option) => {
                        const selected = visibility === option.value;

                        return (
                          <button
                            key={option.value}
                            className="pm-visibility-radio"
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setVisibility(option.value)}
                            disabled={publishing}
                          >
                            <span className={`pm-visibility-radio__dot ${selected ? 'is-selected' : ''}`} aria-hidden="true" />
                            <span className="pm-visibility-radio__copy">
                              <strong>{option.label}</strong>
                              <span>{option.description}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                <aside className="pm-upload-summary" aria-label="Предпросмотр видео">
                  <h3 className="pm-preview-heading">Предпросмотр</h3>
                  <div className="pm-upload-preview">
                    {editVideo && previewFailed ? (
                      (thumbPreviewUrl || editVideo.thumbnail_url) ? (
                        <img src={thumbPreviewUrl || editVideo.thumbnail_url} alt="Обложка видео" />
                      ) : (
                        <span className="pm-upload-preview__unavailable">Предпросмотр недоступен</span>
                      )
                    ) : (
                      <video
                        src={editVideo?.video_url || videoPreviewUrl || undefined}
                        poster={thumbPreviewUrl || editVideo?.thumbnail_url || undefined}
                        controls
                        preload="metadata"
                        playsInline
                        onError={() => { if (editVideo) setPreviewFailed(true); }}
                      />
                    )}
                  </div>

                  {editVideo ? (
                    <div className="kve-video-link">
                      <label htmlFor="kve-video-url">Ссылка на видео</label>
                      <div className="kve-video-link__control">
                        <input
                          id="kve-video-url"
                          type="text"
                          readOnly
                          value={`${window.location.origin}/video/${editVideo.public_uuid || editVideo.id}`}
                          onFocus={(event) => event.currentTarget.select()}
                          aria-label="Адрес видео"
                        />
                        <button
                          type="button"
                          aria-label={linkCopied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
                          title={linkCopied ? 'Скопировано' : 'Скопировать ссылку'}
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(`${window.location.origin}/video/${editVideo.public_uuid || editVideo.id}`);
                              setLinkCopied(true);
                            } catch {
                              document.getElementById('kve-video-url')?.focus();
                            }
                          }}
                        >
                          {linkCopied ? <CheckCircle2 size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                        </button>
                        <a href={`/video/${editVideo.public_uuid || editVideo.id}`} target="_blank" rel="noopener noreferrer" title="Открыть видео" aria-label="Открыть видео в новой вкладке">
                          <ExternalLink size={18} aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="pm-upload-status" role="status" aria-live="polite">
                      <div className="pm-upload-status__headline">
                        <span className={`pm-upload-status__icon ${uploadComplete ? 'is-complete' : ''}`}>
                          {uploadComplete ? <CheckCircle2 size={18} aria-hidden="true" /> : <LoaderCircle className={uploading ? 'is-spinning' : ''} size={18} aria-hidden="true" />}
                        </span>
                        <strong>{uploadError ? 'Загрузка не удалась' : uploadComplete ? 'Видео загружено' : waitingForServer ? 'Завершаем загрузку…' : `Загружаем · ${progress}%`}</strong>
                        {!uploading && !publishing && (
                          <button type="button" className="pm-replace-video" onClick={() => videoInputRef.current?.click()}>Заменить</button>
                        )}
                      </div>
                      {uploading && !uploadError && (
                        <div className="pm-upload-progress" role="progressbar" aria-label="Загрузка видео" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                          <div className="pm-upload-progress__fill" style={{ width: `${progress}%` }} />
                        </div>
                      )}
                    </div>
                  )}
                </aside>
              </div> : (
                <section className="pm-age-stage" aria-label="Выбор возрастной категории">
                  <p className="pm-age-stage__hint">Укажите возраст зрителей. Категория будет указана рядом с видео.</p>
                  <div className="pm-age-list" role="radiogroup" aria-label="Возрастная категория">
                    {ageOptions.map(({ value, description: ageDescription }, index) => {
                      const selected = ageRating === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={selected || (ageRating === 'unrated' && index === 0) ? 0 : -1}
                          className={`pm-age-list__item${selected ? ' is-selected' : ''}`}
                          disabled={publishing}
                          onClick={() => { setAgeRating(value); setError(null); }}
                          onKeyDown={(event) => {
                            const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
                            if (!delta) return;
                            event.preventDefault();
                            const next = (index + delta + ageOptions.length) % ageOptions.length;
                            setAgeRating(ageOptions[next].value);
                            setError(null);
                            event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                          }}
                        >
                          <span className="pm-age-list__radio" aria-hidden="true" />
                          <span className="pm-age-list__copy"><strong>{value}</strong><small>{ageDescription}</small></span>
                        </button>
                      );
                    })}
                  </div>
                  <a href="/legal/kiq-cast-author-rules-2026-10-20.pdf" target="_blank" rel="noopener noreferrer" className="pm-age-rules">
                    Правила возрастных ограничений <ExternalLink size={13} aria-hidden="true" />
                  </a>
                </section>
              )}
            </div>

            <div className="pm-footer pm-upload-footer">
              <div className="pm-upload-footer__actions">
                <button
                  className="pm-btn-cancel"
                  type="button"
                  onClick={step === 'age' ? () => { setStep('details'); setError(null); } : onClose}
                  disabled={publishing || (step === 'details' && busy)}
                >
                  {step === 'age' ? 'Назад' : 'Отмена'}
                </button>
                {step === 'details' ? (
                  <button
                    className="pm-btn-submit"
                    type="button"
                    onClick={handleContinue}
                    disabled={publishing || cropBusy || Boolean(uploadError) || (!editVideo && !settings?.uploads_enabled)}
                  >
                    Продолжить
                  </button>
                ) : (
                  <button
                    className={`pm-btn-submit ${!editVideo && requiresModeration ? 'pm-btn-submit--moderation' : ''}`}
                    type="submit"
                    disabled={publishing || uploading || cropBusy || Boolean(cropSourceUrl) || (!editVideo && !settings?.uploads_enabled) || Boolean(uploadError) || ageRating === 'unrated'}
                  >
                    {editVideo ? (publishing ? 'Сохраняем…' : 'Сохранить изменения') : publishing && requiresModeration ? 'Отправляем…' : publishing ? 'Публикуем…' : uploading ? 'Загружаем…' : requiresModeration ? 'Отправить на модерацию' : 'Опубликовать'}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
    </Modal>
  );
};
