import { useEffect, useState } from 'react';
import { kiqApi, type ModerationAppeal, type AuthorSanction } from '../../api/kiqApi';
import { Modal } from './Modal';

const humanDate = (value: string | null) => value ? new Date(value).toLocaleString('ru-RU') : 'Бессрочно';

export function AdminAppeals() {
  const [items, setItems] = useState<ModerationAppeal[]>([]);
  const [selected, setSelected] = useState<ModerationAppeal | null>(null);
  const [response, setResponse] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await kiqApi.adminListAppeals();
      setItems(data.items);
      setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Не удалось загрузить обращения'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const decide = async (decision: 'resolved' | 'rejected') => {
    if (!selected || response.trim().length < 5) return;
    setBusy(true);
    try {
      await kiqApi.adminDecideAppeal(selected.id, decision, response.trim());
      setSelected(null); setResponse(''); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Не удалось сохранить решение'); }
    finally { setBusy(false); }
  };
  return (
    <section aria-label="Обращения авторов">
      <div className="admin-section-heading"><h2>Обращения авторов</h2><button type="button" className="admin-btn admin-btn--secondary" onClick={() => void load()} disabled={loading}>Обновить</button></div>
      {error && <p className="admin-error-box" role="alert">{error}</p>}
      {loading && <p className="admin-empty">Загружаем обращения…</p>}
      {!loading && !items.length && <p className="admin-empty">Пока обращений нет.</p>}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Автор</th><th>Обращение</th><th>Статус</th><th>Дата</th><th>Действие</th></tr></thead>
          <tbody>{items.map(item => (
            <tr key={item.id}>
              <td data-label="Автор"><strong>{item.author_name || item.username || `Автор №${item.user_id}`}</strong><br/><small>{item.author_email}</small></td>
              <td data-label="Обращение"><strong>{item.subject}</strong><p>{item.message}</p>{item.video_id && <a href={`/video/${item.video_id}`} target="_blank" rel="noopener noreferrer">Открыть видео №{item.video_id}</a>}{item.response && <p>Ответ: {item.response}</p>}</td>
              <td data-label="Статус">{item.status === 'pending' ? 'Ожидает ответа' : item.status === 'resolved' ? 'Рассмотрено' : 'Отклонено'}</td>
              <td data-label="Дата">{humanDate(item.created_at)}</td>
              <td data-label="Действие">{item.status === 'pending' && <button className="admin-btn admin-btn--secondary admin-btn--sm" type="button" onClick={() => { setSelected(item); setResponse(''); }}>Рассмотреть</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {selected && (
        <div className="admin-table-wrap" style={{ marginTop: 20, padding: 16 }}>
          <h3>Ответ по обращению #{selected.id}</h3><p>{selected.subject}</p><p>{selected.message}</p>
          <label className="admin-field">Решение и пояснение автору
            <textarea className="admin-input" rows={4} maxLength={4000} value={response} onChange={e => setResponse(e.target.value)} placeholder="Объясните принятое решение" />
          </label>
          <div className="admin-action-group">
            <button type="button" className="admin-btn admin-btn--primary" disabled={busy || response.trim().length < 5} onClick={() => void decide('resolved')}>Удовлетворить</button>
            <button type="button" className="admin-btn admin-btn--secondary" disabled={busy || response.trim().length < 5} onClick={() => void decide('rejected')}>Отклонить</button>
            <button type="button" className="admin-btn admin-btn--secondary" disabled={busy} onClick={() => setSelected(null)}>Отмена</button>
          </div>
        </div>
      )}
    </section>
  );
}

type SuspensionProps = { userId: number; name: string; onClose: () => void };

export function AdminSanctions({ userId, name, onClose }: SuspensionProps) {
  const [items, setItems] = useState<AuthorSanction[]>([]);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<7 | 30 | 90>(7);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setItems((await kiqApi.adminListSanctions(userId)).items);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось получить ограничения');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [userId]);

  const save = async () => {
    if (reason.trim().length < 5 || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await kiqApi.adminSuspendAuthor(userId, reason.trim(), days);
      setReason('');
      await load();
      setNotice('Ограничение применено');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось применить ограничение');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: number) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await kiqApi.adminRevokeSanction(id);
      await load();
      setNotice('Ограничение снято');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось снять ограничение');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title="Ограничения публикаций" description={name} className="admin-sanctions-modal" closeDisabled={busy} onClose={onClose}>
      <div className="admin-sanctions">
        <p className="admin-modal-note">Пользователь сможет входить в аккаунт и смотреть видео, но не сможет публиковать новые ролики до окончания ограничения.</p>
        {error && <p className="admin-error-box" role="alert">{error}</p>}
        {notice && <p className="admin-notice" role="status">{notice}</p>}

        <form className="admin-sanctions__form" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <label className="admin-field">
            Причина
            <textarea
              className="admin-input admin-textarea"
              rows={3}
              minLength={5}
              maxLength={1000}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Опишите нарушение правил"
              disabled={busy}
              data-modal-autofocus
            />
          </label>
          <label className="admin-field">
            Срок ограничения
            <select
              className="admin-input"
              value={days}
              onChange={(event) => setDays(Number(event.target.value) as 7 | 30 | 90)}
              disabled={busy}
            >
              <option value={7}>7 дней</option>
              <option value={30}>30 дней</option>
              <option value={90}>90 дней</option>
            </select>
          </label>
          <button type="submit" className="admin-btn admin-btn--primary" disabled={busy || reason.trim().length < 5}>
            {busy ? 'Сохраняем…' : 'Ограничить публикации'}
          </button>
        </form>

        <section className="admin-sanctions__history" aria-label="История ограничений">
          <h3>История ограничений</h3>
          {loading ? (
            <p className="admin-sanctions__empty">Загружаем…</p>
          ) : items.length === 0 ? (
            <p className="admin-sanctions__empty">Ограничений пока не было.</p>
          ) : (
            <div className="admin-sanctions__list">
              {items.map((item) => {
                const active = !item.revoked_at && (!item.expires_at || new Date(item.expires_at).getTime() > Date.now());
                return (
                  <div key={item.id} className="admin-sanctions__item">
                    <div className="admin-sanctions__item-heading">
                      <strong>{item.reason}</strong>
                      <span className={`admin-status ${active ? 'admin-status--danger' : ''}`}>
                        {item.revoked_at ? 'Снято' : active ? 'Действует' : 'Истекло'}
                      </span>
                    </div>
                    <small>{humanDate(item.starts_at)} — {humanDate(item.expires_at)}</small>
                    {active && (
                      <button
                        type="button"
                        className="admin-btn admin-btn--secondary admin-btn--sm"
                        disabled={busy}
                        onClick={() => void revoke(item.id)}
                      >
                        Снять досрочно
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}

