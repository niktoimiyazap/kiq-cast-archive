import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { kiqApi, type CommentReport } from '../../api/kiqApi';
import './admin-comment-reports.css';

const reasonLabels: Record<string, string> = { spam: 'Спам', harassment: 'Оскорбления и травля', hate: 'Разжигание ненависти', misinformation: 'Ложная информация', other: 'Другое' };

export const AdminCommentReports = () => {
  const [reports, setReports] = useState<CommentReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState<number | null>(null);
  const refresh = async () => { setReports(await kiqApi.adminCommentReports()); };
  useEffect(() => { let active = true; kiqApi.adminCommentReports().then((data) => { if (active) setReports(data); }).catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Не удалось загрузить жалобы'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const review = async (report: CommentReport, action: 'dismiss' | 'delete') => {
    if (processing !== null) return;
    if (action === 'delete' && !window.confirm('Удалить комментарий и закрыть жалобу?')) return;
    setProcessing(report.id); setError('');
    try { await kiqApi.adminReviewCommentReport(report.id, action); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Ошибка рассмотрения жалобы'); }
    finally { setProcessing(null); }
  };
  return <section className="admin-section admin-comment-reports">
    <div className="admin-section__heading"><h2>Жалобы на комментарии</h2></div>
    {error && <p role="alert" className="admin-error">{error}</p>}
    {loading ? <p>Загружаем жалобы…</p> : reports.length === 0 ? <p>Новых жалоб нет.</p> : (
      <div className="admin-comment-reports__list">{reports.map((report) => <article className="admin-comment-reports__item" key={report.id}>
        <div className="admin-comment-reports__meta"><strong>{reasonLabels[report.reason] || report.reason}</strong><span>{new Date(report.created_at).toLocaleString('ru-RU')}</span></div>
        <p className="admin-comment-reports__comment">{report.comment_body}</p>
        <p className="admin-comment-reports__author">Автор: {report.author_name} · {report.details || 'Без пояснения'}</p>
        <div className="admin-comment-reports__actions"><Link to={`/video/${report.video_id}`}>Открыть видео</Link><button type="button" disabled={processing !== null} onClick={() => void review(report, 'dismiss')}>Отклонить</button><button type="button" disabled={processing !== null} onClick={() => void review(report, 'delete')}>Удалить комментарий</button></div>
      </article>)}</div>
    )}
  </section>;
};
