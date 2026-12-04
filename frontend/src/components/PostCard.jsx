import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  ArrowBigUp,
  ArrowBigDown,
  Bookmark,
  Clock3
} from 'lucide-react';

import { api } from '../api';
import { useAuth } from '../context/AuthContext';

export default function PostCard({ post }) {
  const { user } = useAuth();

  const [score, setScore] = useState(post.score || 0);
  const [ownVote, setOwnVote] = useState(post.ownVote || 0);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setScore(post.score || 0);
    setOwnVote(post.ownVote || 0);
  }, [post.id, post.score, post.ownVote]);

  const vote = async (value) => {
    if (!user) {
      alert('Please sign in to vote.');
      return;
    }

    if (busy) return;

    setBusy(true);

    try {
      const { data } = await api.post(
        `/posts/${post.id}/vote`,
        { value }
      );

      setScore(data.score);
      setOwnVote(data.value);
    } catch (e) {
      alert(e.response?.data?.error || 'Could not vote.');
    } finally {
      setBusy(false);
    }
  };

  const bookmark = async () => {
    if (!user) {
      alert('Please sign in to save posts.');
      return;
    }

    try {
      const { data } = await api.post(
        `/posts/${post.id}/bookmark`
      );

      setSaved(data.bookmarked);
    } catch (e) {
      alert(e.response?.data?.error || 'Could not save post.');
    }
  };

  return (
    <article className="post-card">
      <div className="post-main">
        <div className="post-meta">
          <span className="category-pill">
            {post.category?.name || 'Discussion'}
          </span>

          <span className="meta-sep">·</span>

          <span>
            {post.author?.name || 'Member'}
          </span>

          <span className="meta-sep">·</span>

          <span>
            <Clock3 size={12} />
            {' '}
            {new Date(post.createdAt).toLocaleDateString()}
          </span>
        </div>

        <Link
          to={`/posts/${post.id}`}
          className="post-title"
        >
          {post.title}
        </Link>

        <p className="post-excerpt">
          {post.content.length > 190
            ? post.content.slice(0, 190) + '…'
            : post.content}
        </p>

        <div className="post-bottom">
          <div className="post-tags">
            {post.tags?.slice(0, 3).map((x) => (
              <span key={x.tag.id}>
                #{x.tag.name}
              </span>
            ))}
          </div>

          <div className="post-stats">
            <span>
              <MessageSquare size={15} />
              {post._count?.comments || 0}
            </span>

            <button
              className="save-btn"
              onClick={bookmark}
              title="Bookmark"
            >
              <Bookmark
                size={15}
                fill={saved ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="vote-rail">
        <button
          onClick={() => vote(1)}
          disabled={busy}
          aria-label="Upvote"
          aria-pressed={ownVote === 1}
          className={ownVote === 1 ? 'active' : ''}
        >
          <ArrowBigUp size={21} />
        </button>

        <b>{score}</b>

        <button
          onClick={() => vote(-1)}
          disabled={busy}
          aria-label="Downvote"
          aria-pressed={ownVote === -1}
          className={ownVote === -1 ? 'active' : ''}
        >
          <ArrowBigDown size={21} />
        </button>
      </div>
    </article>
  );
}