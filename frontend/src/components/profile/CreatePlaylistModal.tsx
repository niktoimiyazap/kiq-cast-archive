import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { kiqApi, type PlaylistItem } from '../../api/kiqApi';

type CreatePlaylistModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated: (playlist: PlaylistItem) => void;
};

export const CreatePlaylistModal = (props: CreatePlaylistModalProps) =>
  props.open ? <CreatePlaylistModalForm {...props} /> : null;

const CreatePlaylistModalForm = ({ open, onClose, onCreated }: CreatePlaylistModalProps) => {
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!title.trim()) {
      setError('Название обязательно');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const playlist = await kiqApi.createPlaylist({
        title: title.trim(),
        description: description.trim() || undefined,
        is_public: isPublic,
      });
      onCreated(playlist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать плейлист');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="pm-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="pm-card pm-card--compact" role="dialog" aria-modal="true" aria-labelledby="create-playlist-title">
        <div className="pm-header">
          <h2 id="create-playlist-title">Новый плейлист</h2>
          <button
            className="pm-close-btn"
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="pm-body">
            <div className="pm-field">
              <label htmlFor="playlist-title" className="pm-label">Название</label>
              <input
                id="playlist-title"
                ref={titleRef}
                type="text"
                className="pm-input"
                placeholder="Название плейлиста"
                value={title}
                maxLength={255}
                onChange={(event) => setTitle(event.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className="pm-field">
              <div className="pm-field-header">
                <label htmlFor="playlist-description" className="pm-label">Описание</label>
                <span className="pm-counter">{description.length}/500</span>
              </div>
              <textarea
                id="playlist-description"
                className="pm-textarea"
                placeholder="Необязательно"
                value={description}
                maxLength={500}
                rows={3}
                onChange={(event) => setDescription(event.target.value)}
                disabled={saving}
              />
            </div>

            <div className="pm-switch-row">
              <div>
                <span className="pm-label">Публичный плейлист</span>
                <span className="pm-switch-row__hint">Будет виден на странице канала</span>
              </div>
              <button
                id="playlist-public"
                type="button"
                role="switch"
                aria-checked={isPublic}
                className={`toggle-switch${isPublic ? ' toggle-switch--on' : ''}`}
                onClick={() => setIsPublic((value) => !value)}
                disabled={saving}
              >
                <span className="toggle-switch__thumb" />
              </button>
            </div>

            {error && <div className="pm-error-alert">{error}</div>}
          </div>

          <div className="pm-footer">
            <button type="button" className="pm-btn-cancel" onClick={onClose} disabled={saving}>
              Отмена
            </button>
            <button type="submit" className="pm-btn-submit" disabled={saving || !title.trim()}>
              {saving ? 'Создание…' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
