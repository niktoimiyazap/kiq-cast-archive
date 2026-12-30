import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { kiqApi, type MeProfile, type VideoComment } from '../../api/kiqApi';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PageSkeleton } from '../common/PageSkeleton';
import { TrustedBadge } from '../common/TrustedBadge';
import { avatarForSize } from '../../utils/avatarUrl';
import './comment-report.css';

const formatCommentDate = (value: string) =>
  new Date(value).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export const PublishedComments = ({ videoId }: { videoId: number }) => {
  const [items, setItems] = useState<VideoComment[]>([]);
  const [me, setMe] = useState<MeProfile | null>(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [more, setMore] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [reportTargetId, setReportTargetId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportedIds, setReportedIds] = useState<number[]>([]);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');
  const commentInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;

    kiqApi.getVideoComments(videoId)
      .then((data) => {
        if (!active) return;
        setItems(data);
        setMore(data.length === 50);
      })
      .catch(() => {
        if (active) setError('Не удалось загрузить комментарии');
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    kiqApi.restoreSession()
      .then((profile) => {
        if (active) setMe(profile);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [videoId]);

  const action = async (work: () => Promise<void>) => {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить комментарий');
    } finally {
      setBusy(false);
    }
  };

  const submitComment = () => {
    const comment = body.trim();
    if (!comment) return;

    void action(async () => {
      await kiqApi.addVideoComment(videoId, comment);
      setBody('');
      if (commentInputRef.current) commentInputRef.current.style.height = '';

      const data = await kiqApi.getVideoComments(videoId);
      setItems(data);
      setMore(data.length === 50);
    });
  };

  return (
    <section className="published-comments">
      <div className="published-comments__heading">
        <h2>Комментарии</h2>
        {loaded && <span>{items.length}</span>}
      </div>

      {me ? (
        <form
          className="published-comments__form"
          onSubmit={(event) => {
            event.preventDefault();
            submitComment();
          }}
        >
          <img
            className="published-comments__me-avatar"
            src={avatarForSize(me.avatar_url, 64) || '/assets/avatar.png'}
            alt=""
            onError={(event) => {
              event.currentTarget.src = '/assets/avatar.png';
            }}
          />

          <div className="published-comments__composer">
            <label className="published-comments__field">
              <span className="sr-only">Ваш комментарий</span>
              <textarea
                ref={commentInputRef}
                maxLength={2000}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  event.currentTarget.style.height = 'auto';
                  event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 112)}px`;
                }}
                placeholder="Оставить комментарий"
                rows={1}
                required
                disabled={busy}
              />
            </label>

            <button
              className="published-comments__submit"
              type="submit"
              disabled={busy || !body.trim()}
            >
              Отправить
            </button>
          </div>
        </form>
      ) : (
        <p className="published-comments__login">
          <Link to="/login">Войдите</Link>, чтобы оставить комментарий
        </p>
      )}

      {error && <p className="published-comments__error" role="alert">{error}</p>}
      {!loaded && <PageSkeleton variant="comments" />}

      {loaded && items.length === 0 && !error && (
        <p className="published-comments__empty">Комментариев пока нет</p>
      )}

      {items.length > 0 && (
        <div className="published-comments__list">
          {items.map((item) => (
            <article className="published-comment" key={item.id}>
              <img
                className="published-comment__avatar"
                src={avatarForSize(item.avatar_url, 64) || '/assets/avatar.png'}
                alt=""
                onError={(event) => {
                  event.currentTarget.src = '/assets/avatar.png';
                }}
              />

              <div className="published-comment__content">
                <div className="published-comment__meta">
                  <strong className={item.is_trusted ? 'trusted-name' : undefined}>
                    {item.author_name || 'Пользователь'}
                    {item.is_trusted && <TrustedBadge size={14} />}
                  </strong>
                  <time dateTime={item.created_at}>{formatCommentDate(item.created_at)}</time>
                </div>

                <p>{item.body}</p>

                {me && me.id !== item.user_id && (
                  <button className="published-comment__delete" type="button" disabled={reportedIds.includes(item.id)} onClick={() => { setReportTargetId(item.id); setReportError(''); setReportReason('spam'); setReportDetails(''); }}>
                    {reportedIds.includes(item.id) ? 'Жалоба отправлена' : 'Пожаловаться'}
                  </button>
                )}
                {me && (me.id === item.user_id || me.role === 'admin') && (
                  <button
                    className="published-comment__delete"
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleteTargetId(item.id)}
                  >
                    Удалить
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {more && (
        <button
          className="published-comments__more"
          type="button"
          disabled={busy}
          onClick={() => void action(async () => {
            const data = await kiqApi.getVideoComments(videoId, items[items.length - 1]?.id);
            setItems((previous) => [...previous, ...data]);
            setMore(data.length === 50);
          })}
        >
          Показать ещё
        </button>
      )}

      {reportTargetId !== null && (
        <div className="comment-report-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !reportBusy) setReportTargetId(null); }}>
          <form className="comment-report-dialog" role="dialog" aria-modal="true" aria-labelledby="comment-report-title" onSubmit={async (event) => {
            event.preventDefault();
            if (reportBusy) return;
            setReportBusy(true);
            setReportError('');
            try {
              await kiqApi.reportComment(reportTargetId, reportReason, reportDetails.trim());
              setReportedIds((ids) => [...ids, reportTargetId]);
              setReportTargetId(null);
            } catch (err) { setReportError(err instanceof Error ? err.message : 'Не удалось отправить жалобу'); }
            finally { setReportBusy(false); }
          }}>
            <h3 id="comment-report-title">Пожаловаться на комментарий</h3>
            <p>Выберите причину. Модерация рассмотрит вашу жалобу.</p>
            <label>Причина
              <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} disabled={reportBusy}>
                <option value="spam">Спам</option><option value="harassment">Оскорбления и травля</option><option value="hate">Разжигание ненависти</option><option value="misinformation">Ложная информация</option><option value="other">Другое</option>
              </select>
            </label>
            <label>Дополнительная информация (необязательно)
              <textarea value={reportDetails} maxLength={500} rows={3} onChange={(event) => setReportDetails(event.target.value)} disabled={reportBusy} placeholder="Уточните, что произошло" />
            </label>
            {reportError && <p role="alert">{reportError}</p>}
            <div className="comment-report-actions"><button type="button" disabled={reportBusy} onClick={() => setReportTargetId(null)}>Отмена</button><button type="submit" disabled={reportBusy}>{reportBusy ? 'Отправляем…' : 'Отправить жалобу'}</button></div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={deleteTargetId !== null}
        title="Удалить комментарий?"
        description="Комментарий будет удалён без возможности восстановления."
        confirmLabel="Удалить"
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          const commentId = deleteTargetId;
          setDeleteTargetId(null);
          if (commentId === null) return;

          void action(async () => {
            await kiqApi.deleteVideoComment(commentId);
            setItems((previous) => previous.filter((entry) => entry.id !== commentId));
          });
        }}
      />
    </section>
  );
};
