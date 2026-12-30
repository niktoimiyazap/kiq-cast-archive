import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clapperboard, Clock3 } from 'lucide-react';
import type { TrustedAuthorApplication, VideoItem } from '../../api/kiqApi';
import { TrustedBadge } from '../common/TrustedBadge';

export type StudioAuthorStatus = 'regular' | 'trusted';

type TrustedApplicationPayload = {
  about: string;
  original_content: boolean;
  agrees_rules: boolean;
  video_ids: [number, number];
};

export type TrustedAuthorRouteStep = 'intro' | 'application' | 'trusted-code' | 'terms';

type StudioAuthorGateProps = {
  open: boolean;
  mode?: 'setup' | 'upgrade';
  application?: TrustedAuthorApplication | null;
  availableVideos?: VideoItem[];
  routeStep?: TrustedAuthorRouteStep;
  onRouteStepChange?: (step: TrustedAuthorRouteStep) => void;
  embedded?: boolean;
  onResolved: (status: StudioAuthorStatus, code?: string) => Promise<void>;
  onSubmitApplication?: (payload: TrustedApplicationPayload) => Promise<TrustedAuthorApplication>;
  onClose?: () => void;
};

type GateStep = 'choice' | TrustedAuthorRouteStep | 'application-status';

const animatedTitleLine = (text: string, offset = 0) => (
  <span className="studio-author-gate__title-line" aria-hidden="true">
    {Array.from(text).map((char, index) => (
      char === ' '
        ? <span className="studio-author-gate__title-space" key={`space-${offset}-${index}`}> </span>
        : (
          <span
            className="studio-author-gate__title-letter"
            key={`${char}-${offset}-${index}`}
            style={{ animationDelay: `${1.25 + (offset + index) * 0.055}s` }}
          >
            {char}
          </span>
        )
    ))}
  </span>
);

const upgradeStep = (
  application?: TrustedAuthorApplication | null,
  routeStep: TrustedAuthorRouteStep = 'intro',
): GateStep => {
  if (application?.status === 'pending' && (routeStep === 'intro' || routeStep === 'application')) {
    return application.review_videos?.length === 2 ? 'application-status' : 'application';
  }
  return routeStep;
};

export const StudioAuthorGate = ({
  open,
  mode = 'setup',
  application = null,
  availableVideos = [],
  routeStep = 'intro',
  onRouteStepChange,
  embedded = false,
  onResolved,
  onSubmitApplication,
  onClose,
}: StudioAuthorGateProps) => {
  const [step, setStep] = useState<GateStep>(
    mode === 'upgrade' ? upgradeStep(application, routeStep) : 'choice',
  );
  const [trustedCode, setTrustedCode] = useState('');
  const [about, setAbout] = useState('');
  const [originalContent, setOriginalContent] = useState(false);
  const [agreesRules, setAgreesRules] = useState(false);
  const [selectedVideoIds, setSelectedVideoIds] = useState<number[]>([]);
  const [submittedApplication, setSubmittedApplication] = useState<TrustedAuthorApplication | null>(application);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (!(mode === 'upgrade' && embedded)) {
      setStep(mode === 'upgrade' ? upgradeStep(application, routeStep) : 'choice');
    }
    setTrustedCode('');
    setAbout(application?.about ?? '');
    setOriginalContent(application?.original_content ?? false);
    setAgreesRules(application?.agrees_rules ?? false);
    setSelectedVideoIds((application?.review_videos ?? []).map((video) => video.id).slice(0, 2));
    setSubmittedApplication(application);
    setError('');

    if (embedded) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [application, embedded, mode, open]);

  if (!open) return null;

  const effectiveApplication = submittedApplication ?? application;
  const activeStep: GateStep = mode === 'upgrade' && embedded
    ? upgradeStep(effectiveApplication, routeStep)
    : step;

  const reviewVideos = availableVideos.filter((video) =>
    Boolean(video.video_url) && (video.status === 'ready' || video.status === 'pending'),
  );

  const toggleReviewVideo = (videoId: number) => {
    if (submitting) return;
    setError('');
    setSelectedVideoIds((current) => {
      if (current.includes(videoId)) return current.filter((id) => id !== videoId);
      if (current.length >= 2) {
        setError('Для проверки нужно выбрать ровно два видео.');
        return current;
      }
      return [...current, videoId];
    });
  };

  const resolve = async (status: StudioAuthorStatus, code?: string) => {
    if (submitting) return;
    if (status === 'trusted' && !code?.trim()) {
      setError('Введите код');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onResolved(status, code?.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось подтвердить статус');
    } finally {
      setSubmitting(false);
    }
  };

  const submitApplication = async () => {
    if (submitting || !onSubmitApplication) return;
    const cleanAbout = about.trim();
    if (cleanAbout.length < 10) {
      setError('Расскажите немного подробнее — хотя бы 10 символов.');
      return;
    }
    if (selectedVideoIds.length !== 2) {
      setError('Выберите два видео, которые посмотрит модерация.');
      return;
    }
    if (!originalContent || !agreesRules) {
      setError('Подтвердите оба пункта перед отправкой.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const item = await onSubmitApplication({
        about: cleanAbout,
        original_content: originalContent,
        agrees_rules: agreesRules,
        video_ids: [selectedVideoIds[0], selectedVideoIds[1]],
      });
      setSubmittedApplication(item);
      setStep('application-status');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить заявку');
    } finally {
      setSubmitting(false);
    }
  };

  const goToUpgradeStep = (next: TrustedAuthorRouteStep) => {
    setError('');
    if (mode === 'upgrade' && embedded && onRouteStepChange) {
      onRouteStepChange(next);
      return;
    }
    setStep(upgradeStep(submittedApplication, next));
    onRouteStepChange?.(next);
  };

  const goBack = () => {
    if (submitting) return;
    setError('');
    if (mode === 'upgrade') {
      if (activeStep === 'trusted-code' || activeStep === 'terms') {
        goToUpgradeStep('application');
        return;
      }
      onClose?.();
      return;
    }
    if (activeStep === 'trusted-code') {
      setStep('choice');
    }
  };

  return (
    <div
      className={`studio-author-gate${embedded ? ' studio-author-gate--embedded' : ''}`}
      aria-label={mode === 'upgrade' ? 'Стать доверенным автором' : 'Выбор статуса автора'}
    >
      {!embedded && (
        <div className="studio-author-gate__brand" aria-label="KIQ Cast">
          <img src="/assets/brand/kiq-cast-wordmark.svg" alt="KIQ Cast" />
        </div>
      )}

      <main className={`studio-author-gate__main${activeStep === 'intro' ? ' studio-author-gate__main--intro' : ''}`}>
        {activeStep === 'choice' && (
          <>
            <header className="studio-author-gate__header">
              <h1>Выберите статус автора</h1>
              <p>От статуса зависит, как будут публиковаться ваши видео.</p>
            </header>

            <div className="studio-author-gate__choices">
              <button
                className="studio-author-gate__choice studio-author-gate__choice--trusted"
                type="button"
                disabled={submitting}
                onClick={() => {
                  setError('');
                  if (onRouteStepChange) {
                    onRouteStepChange('intro');
                  } else {
                    setStep('trusted-code');
                  }
                }}
              >
                <TrustedBadge size={32} />
                <strong>Доверенный автор</strong>
                <small>Видео публикуются сразу</small>
              </button>

              <button
                className="studio-author-gate__choice"
                type="button"
                disabled={submitting}
                onClick={() => void resolve('regular')}
              >
                <Clapperboard size={32} strokeWidth={1.7} aria-hidden="true" />
                <strong>Обычный автор</strong>
                <small>Видео проходят модерацию</small>
              </button>
            </div>
          </>
        )}

        {activeStep === 'intro' && (
          <section className="studio-author-gate__intro">
            <div className="studio-author-gate__intro-glow studio-author-gate__intro-glow--one" aria-hidden="true" />
            <div className="studio-author-gate__intro-glow studio-author-gate__intro-glow--two" aria-hidden="true" />
            <div className="studio-author-gate__intro-particles" aria-hidden="true">
              <i /><i /><i /><i /><i /><i /><i />
            </div>
            <div className="studio-author-gate__intro-orbits" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>

            <button className="studio-author-gate__back studio-author-gate__intro-back" type="button" onClick={goBack}>
              <ArrowLeft size={17} aria-hidden="true" />
              Назад
            </button>

            <div className="studio-author-gate__intro-content">
              <div className="studio-author-gate__intro-copy">
                <h1 aria-label="Стать доверенным автором">
                  {animatedTitleLine('Стать доверенным')}
                  {animatedTitleLine('автором', 16)}
                </h1>
                <p>
                  Публикуйте видео без ожидания модерации и получите отметку доверенного автора рядом с именем канала.
                </p>

                <div className="studio-author-gate__intro-actions">
                  <button
                    className="studio-author-gate__intro-submit"
                    type="button"
                    onClick={() => goToUpgradeStep('application')}
                  >
                    Подать заявку
                  </button>
                  <button
                    className="studio-author-gate__code-link"
                    type="button"
                    onClick={() => goToUpgradeStep('trusted-code')}
                  >
                    У меня уже есть код
                  </button>
                </div>

                <button
                  className="studio-author-gate__terms-link"
                  type="button"
                  onClick={() => goToUpgradeStep('terms')}
                >
                  Условия для доверенных авторов
                </button>
              </div>

              <div className="studio-author-gate__intro-emblem" aria-hidden="true">
                <img
                  className="studio-author-gate__intro-mark"
                  src="/assets/brand/kiq-cast-mark.svg"
                  alt=""
                />
              </div>

            </div>
          </section>
        )}

        {activeStep === 'terms' && (
          <section className="studio-author-gate__verify studio-author-gate__terms">
            <button className="studio-author-gate__back" type="button" onClick={goBack}>
              <ArrowLeft size={17} aria-hidden="true" />
              Назад
            </button>

            <header className="studio-author-gate__header studio-author-gate__header--verify">
              <h1>Условия для доверенных авторов</h1>
              <p>
                На тестовом этапе требования простые. Позже мы сможем расширить их без изменения самой системы заявок.
              </p>
            </header>

            <div className="studio-author-gate__terms-list">
              <div>
                <strong>Публикуйте свой контент</strong>
                <span>Либо убедитесь, что у вас есть права на его размещение в KIQ Cast.</span>
              </div>
              <div>
                <strong>Соблюдайте правила сервиса</strong>
                <span>Доверенный статус не отменяет общие правила публикации и ответственность автора.</span>
              </div>
              <div>
                <strong>Расскажите о своём канале</strong>
                <span>В заявке достаточно коротко описать, какой контент вы планируете публиковать.</span>
              </div>
            </div>

            <button
              className="studio-author-gate__submit"
              type="button"
              onClick={() => goToUpgradeStep('application')}
            >
              Перейти к заявке
            </button>
          </section>
        )}

        {activeStep === 'application' && (
          <section className="studio-author-gate__verify studio-author-gate__application">
            <button className="studio-author-gate__back" type="button" disabled={submitting} onClick={goBack}>
              <ArrowLeft size={17} aria-hidden="true" />
              Назад
            </button>

            <div className="studio-author-gate__verify-mark" aria-hidden="true">
              <TrustedBadge size={26} />
            </div>

            <header className="studio-author-gate__header studio-author-gate__header--verify">
              <h1>Стать доверенным автором</h1>
              <p>Доверенные авторы публикуют новые видео сразу, без ожидания модерации.</p>
            </header>

            {application?.status === 'rejected' && (
              <div className="studio-author-gate__previous-result">
                <strong>Решение по прошлой заявке: отклонено</strong>
                <span>{application.review_note ? `Комментарий KIQ Cast: ${application.review_note}` : 'Можно заполнить новую заявку.'}</span>
              </div>
            )}

            {application?.status === 'pending' && (application.review_videos?.length ?? 0) < 2 && (
              <div className="studio-author-gate__previous-result">
                <strong>Нужно заново выбрать два видео</strong>
                <span>Заявка сохранена, но ролики не привязались из-за старой версии сервера. Текст и подтверждения уже восстановлены — выберите два видео и отправьте форму ещё раз.</span>
              </div>
            )}

            <form
              className="studio-author-gate__application-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submitApplication();
              }}
            >
              <label className="studio-author-gate__textarea-field">
                <span>Что вы планируете публиковать?</span>
                <textarea
                  value={about}
                  maxLength={500}
                  placeholder="Например: обзоры, игровые видео, музыка, короткие авторские ролики…"
                  disabled={submitting}
                  onChange={(event) => {
                    setAbout(event.target.value);
                    setError('');
                  }}
                />
                <small>{about.length}/500</small>
              </label>

              <div className="studio-author-gate__review-videos">
                <div className="studio-author-gate__review-videos-head">
                  <div>
                    <strong>Видео для проверки</strong>
                    <span>Выберите 2 ролика, по которым модерация сможет оценить ваш контент.</span>
                  </div>
                  <small>{selectedVideoIds.length}/2</small>
                </div>

                {reviewVideos.length > 0 ? (
                  <div className="studio-author-gate__review-videos-list">
                    {reviewVideos.map((video) => {
                      const selected = selectedVideoIds.includes(video.id);
                      const selectionLocked = !selected && selectedVideoIds.length >= 2;

                      return (
                        <label
                          className={`studio-author-gate__review-video${selected ? ' is-selected' : ''}`}
                          key={video.id}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={submitting || selectionLocked}
                            onChange={() => toggleReviewVideo(video.id)}
                          />
                          <span className="studio-author-gate__checkbox" aria-hidden="true" />
                          <span className="studio-author-gate__review-video-thumb">
                            {video.thumbnail_url ? (
                              <img src={video.thumbnail_url} alt="" />
                            ) : (
                              <Clapperboard size={20} aria-hidden="true" />
                            )}
                          </span>
                          <span className="studio-author-gate__review-video-copy">
                            <strong>{video.title}</strong>
                            <small>
                              {video.status === 'pending'
                                ? 'На модерации'
                                : video.visibility === 'private'
                                  ? 'Приватное'
                                  : 'Опубликовано'}
                            </small>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="studio-author-gate__review-videos-empty">
                    Пока нет видео, которые можно отправить на проверку. Сначала загрузите хотя бы два ролика в Студии.
                  </p>
                )}
              </div>

              <label className="studio-author-gate__check">
                <input
                  type="checkbox"
                  checked={originalContent}
                  disabled={submitting}
                  onChange={(event) => {
                    setOriginalContent(event.target.checked);
                    setError('');
                  }}
                />
                <span className="studio-author-gate__checkbox" aria-hidden="true" />
                <span>Я публикую свой контент или имею право его размещать.</span>
              </label>

              <label className="studio-author-gate__check">
                <input
                  type="checkbox"
                  checked={agreesRules}
                  disabled={submitting}
                  onChange={(event) => {
                    setAgreesRules(event.target.checked);
                    setError('');
                  }}
                />
                <span className="studio-author-gate__checkbox" aria-hidden="true" />
                <span>Я буду соблюдать правила KIQ Cast.</span>
              </label>

              {error && <p className="studio-author-gate__error" role="alert">{error}</p>}

              <div className="studio-author-gate__application-actions">
                <button className="studio-author-gate__submit" type="submit" disabled={submitting}>
                  {submitting ? 'Отправляем…' : 'Отправить заявку'}
                </button>
                <div className="studio-author-gate__secondary-links">
                  <button
                    className="studio-author-gate__code-link"
                    type="button"
                    disabled={submitting}
                    onClick={() => goToUpgradeStep('trusted-code')}
                  >
                    У меня есть код
                  </button>
                  <button
                    className="studio-author-gate__code-link"
                    type="button"
                    disabled={submitting}
                    onClick={() => goToUpgradeStep('terms')}
                  >
                    Изучить условия и требования партнёрства
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {activeStep === 'application-status' && (
          <section className="studio-author-gate__verify studio-author-gate__status-screen">
            <button className="studio-author-gate__back" type="button" disabled={submitting} onClick={goBack}>
              <ArrowLeft size={17} aria-hidden="true" />
              Назад
            </button>

            <div className={`studio-author-gate__status-pill${submittedApplication?.status === 'approved' ? ' is-approved' : ''}`}>
              {submittedApplication?.status === 'approved'
                ? <CheckCircle2 size={15} aria-hidden="true" />
                : <Clock3 size={15} aria-hidden="true" />}
              <span>{submittedApplication?.status === 'approved' ? 'Одобрено' : 'На рассмотрении'}</span>
            </div>

            <header className="studio-author-gate__header studio-author-gate__header--verify studio-author-gate__status-header">
              <h1>{submittedApplication?.status === 'approved' ? 'Заявка одобрена' : 'Заявка отправлена'}</h1>
              <p>
                {submittedApplication?.status === 'approved'
                  ? 'Статус доверенного автора уже активен. Можно возвращаться в Студию.'
                  : 'Мы получили заявку и выбранные видео. Команда KIQ Cast проверит их вручную, а результат появится в Студии.'}
              </p>
            </header>

            {submittedApplication?.status !== 'approved' && (
              <div className="studio-author-gate__status-note">
                Пока заявка проверяется, ничего дополнительно делать не нужно.
              </div>
            )}

            <div className="studio-author-gate__application-actions studio-author-gate__status-actions">
              <button className="studio-author-gate__submit" type="button" onClick={() => onClose?.()}>
                В Студию
              </button>
              {submittedApplication?.status !== 'approved' && (
                <button
                  className="studio-author-gate__code-link"
                  type="button"
                  onClick={() => goToUpgradeStep('trusted-code')}
                >
                  У меня есть код
                </button>
              )}
            </div>
          </section>
        )}

        {activeStep === 'trusted-code' && (
          <section className="studio-author-gate__verify studio-author-gate__code">
            <button className="studio-author-gate__back" type="button" disabled={submitting} onClick={goBack}>
              <ArrowLeft size={17} aria-hidden="true" />
              Назад
            </button>

            <div className="studio-author-gate__verify-mark" aria-hidden="true">
              <TrustedBadge size={26} />
            </div>

            <header className="studio-author-gate__header studio-author-gate__header--verify">
              <h1>Введите код</h1>
              <p>Если KIQ Cast уже выдал вам код, активируйте его здесь — это займёт один шаг.</p>
            </header>

            <form
              className="studio-author-gate__form"
              onSubmit={(event) => {
                event.preventDefault();
                void resolve('trusted', trustedCode);
              }}
            >
              <label className="studio-author-gate__code-field">
                <span>Код</span>
                <div className="studio-author-gate__code-row">
                  <input
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={Boolean(error)}
                    placeholder="KIQ-XXXX-XXXX-XXXX-XXXX"
                    value={trustedCode}
                    disabled={submitting}
                    onChange={(event) => {
                      setTrustedCode(event.target.value.toUpperCase());
                      setError('');
                    }}
                    autoFocus
                  />
                  <button className="studio-author-gate__submit" type="submit" disabled={submitting}>
                    {submitting ? 'Проверяем…' : 'Подтвердить'}
                  </button>
                </div>
              </label>

              {error && <p className="studio-author-gate__error" role="alert">{error}</p>}
              <p className="studio-author-gate__hint">
                После подтверждения появится галочка, а новые видео будут публиковаться сразу.
              </p>
            </form>
          </section>
        )}
      </main>
    </div>
  );
};
