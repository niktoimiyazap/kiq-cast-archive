import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { kiqApi } from '../../api/kiqApi';
import {
  clearUploadDraft,
  readUploadDraft,
  readUploadDraftFile,
  UPLOAD_DRAFT_CHANGED_EVENT,
  UPLOAD_MODAL_VISIBILITY_EVENT,
  type UploadDraft,
} from '../../utils/uploadDraft';

export const UploadDraftReminder = () => {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<UploadDraft | null>(() => readUploadDraft());
  const [modalOpen, setModalOpen] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const syncDraft = () => setDraft(readUploadDraft());
    const syncFromStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'kiq-upload-draft-v1') syncDraft();
    };
    const syncModal = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      setModalOpen(Boolean(detail?.open));
    };

    window.addEventListener(UPLOAD_DRAFT_CHANGED_EVENT, syncDraft);
    window.addEventListener(UPLOAD_MODAL_VISIBILITY_EVENT, syncModal);
    window.addEventListener('storage', syncFromStorage);

    return () => {
      window.removeEventListener(UPLOAD_DRAFT_CHANGED_EVENT, syncDraft);
      window.removeEventListener(UPLOAD_MODAL_VISIBILITY_EVENT, syncModal);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);


  useEffect(() => {
    let active = true;
    let objectUrl = '';

    if (!draft || draft.videoUrl) {
      setLocalPreviewUrl(null);
      return () => undefined;
    }

    void (async () => {
      let file = await readUploadDraftFile('video').catch(() => null);

      if (!file && draft.videoUrl) {
        const session = await kiqApi.restoreSession().catch(() => null);
        if (session) {
          const blob = await kiqApi.fetchDraftVideo(draft.videoUrl).catch(() => null);
          if (blob) {
            file = new File([blob], draft.fileName, {
              type: blob.type || 'video/mp4',
              lastModified: Date.now(),
            });
          }
        }
      }

      if (!active || !file) {
        if (active) setLocalPreviewUrl(null);
        return;
      }

      objectUrl = URL.createObjectURL(file);
      setLocalPreviewUrl(objectUrl);
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [draft]);

  if (!draft || modalOpen) return null;

  return (
    <aside className="upload-draft-reminder" aria-label="Неопубликованное видео">
      <button
        className="upload-draft-reminder__main"
        type="button"
        onClick={() => navigate('/studio?upload=1')}
      >
        <span className="upload-draft-reminder__preview" aria-hidden="true">
          {localPreviewUrl ? (
            <video src={localPreviewUrl || undefined} muted playsInline preload="metadata" />
          ) : (
            <img src="/assets/common/upload.svg" alt="" />
          )}
        </span>

        <span className="upload-draft-reminder__copy">
          <strong>Вы не выложили это видео</strong>
          <span>{draft.title || draft.fileName}</span>
        </span>
      </button>

      <button
        className="upload-draft-reminder__discard"
        type="button"
        aria-label="Удалить черновик"
        onClick={() => {
          clearUploadDraft();
          setDraft(null);
        }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
};

