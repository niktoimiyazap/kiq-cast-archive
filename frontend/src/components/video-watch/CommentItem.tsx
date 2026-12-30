import { useEffect, useRef, useState } from 'react';
import { ChevronDown, EllipsisVertical, Flag, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ReportDialog } from '../common/ReportDialog';
import { useToast } from '../common/ToastContext';
import { VideoReactions } from './VideoReactions';

export type CommentData = {
  id: number;
  author: string;
  avatar: string;
  isOwn?: boolean;
  text: string;
  time: string;
  replies: CommentData[];
};

type CommentItemProps = {
  comment: CommentData;
  onDelete: (commentId: number) => void;
  onReplyRequest: (comment: CommentData) => void;
  replyingToId?: number;
};

export const CommentItem = ({ comment, onDelete, onReplyRequest, replyingToId }: CommentItemProps) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [repliesExpanded, setRepliesExpanded] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const closeMenu = (event: globalThis.PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeMenu);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeMenu);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  return (
    <article className="comment-item" id={`comment-${comment.id}`}>
      <header className="comment-item__header">
        <img src={comment.avatar} alt="" />
        <div className="comment-item__meta">
          <strong>{comment.author}</strong>
          <time>{comment.time}</time>
        </div>
        <div className="comment-item__menu" ref={menuRef}>
          <button
            className="comment-item__menu-trigger"
            type="button"
            aria-label="Действия с комментарием"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <EllipsisVertical aria-hidden="true" />
          </button>
          {menuOpen && (
            <div className="comment-item__menu-popover" role="menu">
              {comment.isOwn ? (
                <button
                  className="is-danger"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setDeleteConfirmOpen(true);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                  Удалить
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                >
                  <Flag aria-hidden="true" />
                  Пожаловаться
                </button>
              )}
            </div>
          )}
        </div>
      </header>
      <p className="comment-item__body">{comment.text}</p>
      <div className="comment-item__actions">
        <VideoReactions compact />
        <button
          className={replyingToId === comment.id ? 'is-active' : undefined}
          type="button"
          aria-pressed={replyingToId === comment.id}
          onClick={() => {
            setRepliesExpanded(true);
            onReplyRequest(comment);
          }}
        >
          Ответить
        </button>
      </div>

      {comment.replies.length > 0 && (
        <button
          className={`comment-item__replies-toggle${repliesExpanded ? ' is-expanded' : ''}`}
          type="button"
          aria-expanded={repliesExpanded}
          onClick={() => setRepliesExpanded((value) => !value)}
        >
          <ChevronDown aria-hidden="true" />
          {repliesExpanded ? 'Скрыть ответы' : `Ответы ${comment.replies.length}`}
        </button>
      )}

      {repliesExpanded && comment.replies.length > 0 && (
        <div className="comment-item__replies">
          {comment.replies.map((child) => (
            <div className="comment-item__reply" key={child.id}>
              <span className="comment-item__reply-connector" aria-hidden="true">
                <svg viewBox="0 0 24 20" preserveAspectRatio="none">
                  <path d="M1 6C1 14 7 19 15 19H24" />
                </svg>
              </span>
              <CommentItem
                comment={child}
                onDelete={onDelete}
                onReplyRequest={onReplyRequest}
                replyingToId={replyingToId}
              />
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Удалить комментарий?"
        description="Комментарий и ответы на него будут удалены. Это действие нельзя отменить."
        confirmLabel="Удалить"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          onDelete(comment.id);
          showToast('Комментарий удалён');
        }}
      />
      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} />
    </article>
  );
};
