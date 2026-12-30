import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageSquareText, Send } from 'lucide-react';
import { kiqApi, type ModerationAppeal } from '../api/kiqApi';
import '../styles/appeals.css';

export function AppealsPage() {
  const [items, setItems] = useState<ModerationAppeal[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [videoId, setVideoId] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = async () => {
    try { setItems((await kiqApi.getMyAppeals()).items); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Войдите в аккаунт, чтобы просмотреть обращения.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setNotice('');
    try {
      const id = videoId.trim() ? Number(videoId) : undefined;
      if (id !== undefined && (!Number.isSafeInteger(id) || id < 1)) { throw new Error('Укажите корректный номер видео'); }
      await kiqApi.createAppeal(subject.trim(), message.trim(), id);
      setSubject(''); setMessage(''); setVideoId('');
      await load();
      setNotice('Обращение отправлено на рассмотрение.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Не удалось отправить обращение'); }
    finally { setBusy(false); }
  };
  return (
    <main className="appeals-page partners-shell">
      <div className="partners-chrome appeals-chrome">
        <Link className="partners-brand" to="/" aria-label="KIQ Cast — главная">
          <img src="/assets/brand/kiq-cast-wordmark.svg" alt="KIQ Cast" />
        </Link>
        <Link className="partners-exit" to="/studio">В Студию</Link>
      </div>
      <div className="appeals-content">
        <Link to="/studio" className="appeals-back">
          <ArrowLeft size={18} aria-hidden="true" />
          Назад
        </Link>

        <div className="appeals-mark" aria-hidden="true">
          <MessageSquareText size={25} strokeWidth={1.8} />
        </div>
        <header className="appeals-intro">
          <h1>Обращения в администрацию</h1>
          <p>Здесь можно обжаловать решение модерации, сообщить о проблеме с публикацией или уточнить причину ограничения.</p>
        </header>

        <section className="appeals-panel" aria-labelledby="appeal-form-title">
          <h2 id="appeal-form-title">Новое обращение</h2>
          <form className="appeals-form" onSubmit={event => void submit(event)}>
            <div className="appeals-form__row">
              <label>
                <span>Тема обращения</span>
                <input required minLength={5} maxLength={160} value={subject} onChange={e => setSubject(e.target.value)} placeholder="Например, обжалование видео" />
              </label>
              <label>
                <span>Номер видео <small>Необязательно</small></span>
                <input inputMode="numeric" value={videoId} onChange={e => setVideoId(e.target.value)} placeholder="Номер из Студии" />
              </label>
            </div>
            <label>
              <span>Описание ситуации</span>
              <textarea required minLength={10} maxLength={4000} rows={5} value={message} onChange={e => setMessage(e.target.value)} placeholder="Опишите проблему и какое решение хотите пересмотреть" />
            </label>
            <button type="submit" disabled={busy || subject.trim().length < 5 || message.trim().length < 10}>
              <Send size={17} aria-hidden="true" />
              {busy ? 'Отправляем…' : 'Отправить обращение'}
            </button>
          </form>
        </section>

        {notice && <p className="appeals-success" role="status">{notice}</p>}
        {error && <p className="appeals-error" role="alert">{error}</p>}

        <section className="appeals-panel appeals-history" aria-labelledby="appeals-history-title">
          <h2 id="appeals-history-title">Мои обращения</h2>
          {loading && <p className="appeals-muted">Загружаем…</p>}
          {!loading && !items.length && <p className="appeals-muted">Пока обращений нет.</p>}
          {items.map(item => (
            <article className="appeals-item" key={item.id}>
              <div className="appeals-item-heading">
                <h3>{item.subject}</h3>
                <span className={`appeals-status appeals-status--${item.status}`}>
                  {item.status === 'pending' ? 'На рассмотрении' : item.status === 'resolved' ? 'Рассмотрено' : 'Отклонено'}
                </span>
              </div>
              <small>{new Date(item.created_at).toLocaleString('ru-RU')}{item.video_id ? ` · Видео №${item.video_id}` : ''}</small>
              <p>{item.message}</p>
              {item.response && (
                <div className="appeals-response">
                  <strong>Ответ администрации</strong>
                  <p>{item.response}</p>
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

