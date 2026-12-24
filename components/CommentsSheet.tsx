"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { checkComment, MAX_COMMENT_LENGTH } from "@/lib/comments";
import { formatShortTime } from "@/lib/client";
import type { Repo, RepoComment } from "@/lib/types";
import { useDialog } from "@/lib/useDialog";
import { CloseIcon, CommentIcon, SendIcon, TrashIcon } from "./icons";

interface CommentsSheetProps {
  repo: Repo;
  comments: RepoComment[];
  onClose: () => void;
  /** Adds a comment; returns an error message, or null on success. */
  onAdd: (repoId: string, text: string) => string | null;
  onDelete: (repoId: string, commentId: string) => void;
}

export function CommentsSheet({ repo, comments, onClose, onAdd, onDelete }: CommentsSheetProps) {
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const ordered = [...comments].sort((a, b) => a.at - b.at);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [comments.length]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = checkComment(text);
    if (!checked.ok) {
      setError(checked.reason);
      return;
    }
    const addError = onAdd(repo.id, checked.text);
    if (addError) {
      setError(addError);
      return;
    }
    setText("");
    setError(null);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="sheet comments-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="comments-title"
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" aria-hidden="true" />

        <header className="comments-head">
          <div className="comments-head-text">
            <span className="eyebrow">COMMENTS</span>
            <h2 id="comments-title">评论区</h2>
            <p>
              {repo.owner}/{repo.name}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭评论区"
            ref={closeButtonRef}
          >
            <CloseIcon size={21} />
          </button>
        </header>

        <div className="comments-local-note">
          <CommentIcon size={14} />
          <span>本机评论区：评论只保存在这台设备上，其他人暂时看不到。</span>
        </div>

        <div className="comment-list" ref={listRef}>
          {ordered.length === 0 ? (
            <div className="comments-empty">
              <CommentIcon size={32} />
              <h3>还没有评论</h3>
              <p>说说你对这个项目的看法，或者留个使用体验。</p>
            </div>
          ) : (
            ordered.map((comment) => (
              <article className="comment-item" key={comment.id}>
                <div className="comment-avatar" aria-hidden="true">
                  我
                </div>
                <div className="comment-main">
                  <div className="comment-meta">
                    <strong>我</strong>
                    <time>{formatShortTime(comment.at)}</time>
                    <button
                      type="button"
                      className="comment-delete"
                      onClick={() => onDelete(repo.id, comment.id)}
                      aria-label="删除这条评论"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                  <p className="comment-text">{comment.text}</p>
                </div>
              </article>
            ))
          )}
        </div>

        <form className="comment-composer" onSubmit={submit}>
          <div className={`comment-field${error ? " has-error" : ""}`}>
            <textarea
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (error) setError(null);
              }}
              onKeyDown={handleComposerKeyDown}
              placeholder="说点什么…（Ctrl / ⌘ + Enter 发送）"
              maxLength={MAX_COMMENT_LENGTH}
              rows={2}
              aria-label="写下你的评论"
              aria-invalid={Boolean(error)}
            />
            <span className="comment-count" aria-hidden="true">
              {text.length}/{MAX_COMMENT_LENGTH}
            </span>
          </div>
          {error && (
            <p className="comment-error" role="alert">
              {error}
            </p>
          )}
          <div className="comment-composer-foot">
            <span>评论仅保存在本机</span>
            <button type="submit" className="comment-send" disabled={!text.trim()}>
              <SendIcon size={15} />
              发送
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
