import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Camera, Plus, Save, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { kiqApi, type ChannelLink, type MeProfile } from '../api/kiqApi';
import { AvatarUploadMatrix } from '../components/common/AvatarUploadMatrix';
import { ChannelLinkIcon } from '../components/common/ChannelLinkIcon';
import { ChannelLinkPlatformPicker, channelPlatforms } from '../components/common/ChannelLinkPlatformPicker';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { channelEditPath, channelPath } from '../types/navigation';

type EditableChannelLink = ChannelLink & { id: number };

const normalizeLinkURL = (value: string, kind: ChannelLink['kind']) => {
  const trimmed = value.trim();
  if (trimmed.startsWith('@') && kind === 'youtube') return 'https://www.youtube.com/' + trimmed;
  if (trimmed.startsWith('@') && kind === 'telegram') return 'https://t.me/' + trimmed.slice(1);
  return /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
};

export const ChannelEditPage = () => {
  const navigate = useNavigate();
  const { handle = '' } = useParams();
  const routeUsername = decodeURIComponent(handle).replace(/^@/, '');

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const nextLinkID = useRef(0);

  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [links, setLinks] = useState<EditableChannelLink[]>([]);
  const [avatarPreview, setAvatarPreview] = useState('/assets/profile/profile-avatar.png');
  const [bannerPreview, setBannerPreview] = useState('/assets/profile/profile-hero.png');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    void kiqApi.restoreSession().then((me) => {
      if (!active) return;

      if (!me || !me.username) {
        navigate('/login', { replace: true });
        return;
      }

      if (routeUsername && routeUsername !== me.username) {
        navigate(channelEditPath(me.username), { replace: true });
        return;
      }

      setProfile(me);
      setDisplayName(me.display_name || '');
      setUsername(me.username || '');
      setBio(me.bio || '');
      const previousLinks: ChannelLink[] = me.social_links ?? [
        ...(me.youtube_url ? [{ kind: 'youtube' as const, title: 'YouTube', url: me.youtube_url }] : []),
        ...(me.telegram_url ? [{ kind: 'telegram' as const, title: 'Telegram', url: me.telegram_url }] : []),
      ];
      setLinks(previousLinks.map((link) => ({ ...link, id: nextLinkID.current++ })));
      setAvatarPreview(me.avatar_url || '/assets/profile/profile-avatar.png');
      setBannerPreview(me.banner_url || '/assets/profile/profile-hero.png');
      setLoading(false);
    }).catch(() => {
      if (active) navigate('/login', { replace: true });
    });

    return () => {
      active = false;
    };
  }, [navigate, routeUsername]);

  const selectImage = (
    event: ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner',
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('Изображение не должно превышать 10 МБ');
      return;
    }

    const preview = URL.createObjectURL(file);
    setError('');

    if (kind === 'avatar') {
      setAvatarFile(file);
      setAvatarPreview(preview);
    } else {
      setBannerFile(file);
      setBannerPreview(preview);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!profile || saving) return;

    const cleanLinks = links.map(({ kind, title, url }) => ({
      kind,
      title: title.trim(),
      url: normalizeLinkURL(url, kind),
    }));
    if (links.some((link) => !link.title.trim() || !link.url.trim())) {
      setError('Заполните название и адрес каждой ссылки');
      return;
    }

    setSaving(true);
    setError('');

    try {
      let avatarUrl = profile.avatar_url;
      let bannerUrl = profile.banner_url;

      if (avatarFile) {
        avatarUrl = (await kiqApi.uploadAvatar(avatarFile)).url;
      }

      if (bannerFile) {
        bannerUrl = (await kiqApi.uploadImage(bannerFile)).url;
      }

      const updated = await kiqApi.updateProfile({
        display_name: displayName.trim(),
        username: username.trim(),
        bio: bio.trim(),
        social_links: cleanLinks,
        avatar_url: avatarUrl,
        banner_url: bannerUrl,
      });

      localStorage.setItem('kiq-profile', JSON.stringify({
        id: updated.id,
        nickname: updated.username || updated.display_name || updated.email.split('@')[0],
        avatar: updated.avatar_url || null,
        role: updated.role || 'user',
      }));
      window.dispatchEvent(new Event('kiq-profile-updated'));

      navigate(updated.username ? channelPath(updated.username) : '/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить канал');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !profile) {
    return <div className="channel-edit-page"><PageSkeleton variant="editor" /></div>;
  }

  const returnPath = profile.username ? channelPath(profile.username) : '/';

  return (
    <main className="channel-edit-page">
      <header className="channel-edit__header">
        <div className="channel-edit__title">
          <Link className="channel-edit__back" to={returnPath} aria-label="Вернуться к каналу">
            <ArrowLeft size={19} aria-hidden="true" />
          </Link>
          <div>
            <h1>Редактирование канала</h1>
            <p>Настройте то, как ваш канал выглядит для зрителей.</p>
          </div>
        </div>

        <div className="channel-edit__header-actions">
          <Link className="channel-edit__cancel" to={returnPath}>Отмена</Link>
          <button
            className="channel-edit__save"
            type="submit"
            form="channel-edit-form"
            disabled={saving}
          >
            <Save size={17} aria-hidden="true" />
            <span>{saving ? 'Сохраняем…' : 'Сохранить'}</span>
          </button>
        </div>
      </header>

      <form id="channel-edit-form" className="channel-edit__form" onSubmit={save}>
        {error && <p className="channel-edit__error" role="alert">{error}</p>}

        <section className="channel-edit__section channel-edit__appearance" aria-labelledby="channel-appearance-title">
          <div className="channel-edit__section-heading">
            <h2 id="channel-appearance-title">Оформление</h2>
            <p>Обложка и аватар отображаются на странице канала и рядом с вашими видео.</p>
          </div>

          <input
            ref={bannerInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => selectImage(event, 'banner')}
          />
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => selectImage(event, 'avatar')}
          />

          <div className="channel-edit__preview">
            <button
              className="channel-edit__banner"
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              aria-label="Изменить обложку канала"
            >
              <img src={bannerPreview} alt="" />
              <span><Camera size={18} aria-hidden="true" /> Изменить обложку</span>
            </button>

            <button
              className="channel-edit__avatar"
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label="Изменить аватар канала"
            >
              <img src={avatarPreview} alt="" />
              <AvatarUploadMatrix key={avatarPreview} active={Boolean(avatarFile)} />
              <span><Camera size={18} aria-hidden="true" /></span>
            </button>
          </div>
        </section>

        <section className="channel-edit__section" aria-labelledby="channel-info-title">
          <div className="channel-edit__section-heading">
            <h2 id="channel-info-title">Основные сведения</h2>
            <p>Имя, адрес канала и описание можно изменить здесь.</p>
          </div>

          <div className="channel-edit__fields">
            <label className="channel-edit__field">
              <span>
                <strong>Название канала</strong>
                <small>{displayName.length}/100</small>
              </span>
              <input
                type="text"
                value={displayName}
                maxLength={100}
                required
                disabled={saving}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Название канала"
              />
            </label>

            <label className="channel-edit__field">
              <span>
                <strong>Никнейм</strong>
                <small>{username.length}/30</small>
              </span>
              <div className="channel-edit__handle-field">
                <span aria-hidden="true">@</span>
                <input
                  type="text"
                  value={username}
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9_]{3,30}"
                  required
                  disabled={saving}
                  onChange={(event) => setUsername(event.target.value.replace(/^@/, ''))}
                  placeholder="username"
                />
              </div>
            </label>

            <label className="channel-edit__field channel-edit__field--bio">
              <span>
                <strong>Описание</strong>
                <small>{bio.length}/500</small>
              </span>
              <textarea
                value={bio}
                maxLength={500}
                disabled={saving}
                onChange={(event) => setBio(event.target.value)}
                placeholder="Расскажите о канале"
              />
            </label>
          </div>
        </section>

        <section className="channel-edit__section" aria-labelledby="channel-socials-title">
          <div className="channel-edit__section-heading">
            <h2 id="channel-socials-title">Ссылки</h2>
            <p>Добавьте свои площадки и сайты — зрители увидят их на странице канала.</p>
          </div>
          <div className="channel-edit__links">
            <div className="channel-edit__links-list">
              {links.map((link, index) => (
                <div className="channel-edit__link-card" key={link.id}>
                  <div className="channel-edit__link-card-header">
                    <span className="channel-edit__link-card-icon">
                      <ChannelLinkIcon kind={link.kind} url={link.url} size={24} />
                    </span>
                    <div className="channel-edit__link-card-heading">
                      <strong>{link.title.trim() || channelPlatforms.find((item) => item.kind === link.kind)?.label || 'Новая ссылка'}</strong>
                      <span>{link.url.trim() ? link.url.replace(/^https?:\/\//i, '') : 'Новая ссылка канала'}</span>
                    </div>
                    <button
                      type="button"
                      className="channel-edit__link-remove"
                      aria-label={`Удалить ссылку ${index + 1}`}
                      title="Удалить ссылку"
                      disabled={saving}
                      onClick={() => setLinks((prev) => prev.filter((item) => item.id !== link.id))}
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="channel-edit__link-fields">
                    <div className="channel-edit__link-field">
                      <span>Площадка</span>
                      <ChannelLinkPlatformPicker
                        kind={link.kind}
                        url={link.url}
                        disabled={saving}
                        onChange={(kind) => {
                          setLinks((prev) => prev.map((item) => item.id === link.id ? {
                            ...item,
                            kind,
                            title: !item.title || channelPlatforms.some((platform) => platform.label === item.title)
                              ? channelPlatforms.find((platform) => platform.kind === kind)?.label ?? ''
                              : item.title,
                          } : item));
                        }}
                      />
                    </div>
                    <label className="channel-edit__link-field">
                      <span>Название</span>
                      <input
                        type="text"
                        aria-label={`Название ссылки ${index + 1}`}
                        placeholder="Например, мой блог"
                        maxLength={50}
                        required
                        disabled={saving}
                        value={link.title}
                        onChange={(event) => setLinks((prev) => prev.map((item) => item.id === link.id ? { ...item, title: event.target.value } : item))}
                      />
                    </label>
                    <label className="channel-edit__link-field channel-edit__link-field--url">
                      <span>Адрес ссылки</span>
                      <input
                        type="text"
                        inputMode="url"
                        aria-label={`Адрес ссылки ${index + 1}`}
                        placeholder="https://example.com"
                        maxLength={512}
                        required
                        disabled={saving}
                        value={link.url}
                        onChange={(event) => setLinks((prev) => prev.map((item) => item.id === link.id ? { ...item, url: event.target.value } : item))}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <div className="channel-edit__link-actions">
              <button
                type="button"
                className="channel-edit__add-link"
                disabled={saving || links.length >= 10}
                onClick={() => setLinks((prev) => prev.length >= 10 ? prev : [...prev, {
                  id: nextLinkID.current++,
                  kind: 'website',
                  title: 'Веб-сайт',
                  url: '',
                }])}
              >
                <Plus size={17} aria-hidden="true" />
                Добавить ссылку
              </button>
              <span>{links.length} из 10</span>
            </div>
          </div>
        </section>

        <div className="channel-edit__mobile-actions">
          <Link className="channel-edit__cancel" to={returnPath}>Отмена</Link>
          <button className="channel-edit__save" type="submit" disabled={saving}>
            <Save size={17} aria-hidden="true" />
            <span>{saving ? 'Сохраняем…' : 'Сохранить'}</span>
          </button>
        </div>
      </form>
    </main>
  );
};
