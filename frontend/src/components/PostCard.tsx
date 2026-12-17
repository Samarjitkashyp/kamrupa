import React, { useEffect, useRef, useState } from 'react';
import { postsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { CommentOut, PostOut, ReactionType } from '../types';
import { timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import { CleanVideo } from './CleanVideo';
import {
  EditIcon,
  GlobeIcon,
  LockIcon,
  MoreDotsIcon,
  REACTION_META,
  ReactionBadge,
  SavedIcon,
  TrashIcon,
} from './Icons';

interface PostCardProps {
  post: PostOut;
  onOpenProfile: (userId: number) => void;
  onSelectHashtag?: (tag: string) => void;
  onOpenLightbox: (url: string) => void;
  onShare: (post: PostOut) => void;
  onEdit: (post: PostOut) => void;
  onDeleted: (postId: number) => void;
  onHidden: (postId: number) => void;
  onUpdated: (post: PostOut) => void;
}

export function PostCard({
  post,
  onOpenProfile,
  onSelectHashtag,
  onOpenLightbox,
  onShare,
  onEdit,
  onDeleted,
  onHidden,
  onUpdated,
}: PostCardProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentOut[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentOut | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isOwner = currentUser?.id === post.user_id;

  const handleToggleSave = async () => {
    setMenuOpen(false);
    try {
      const res = await postsApi.toggleSave(post.id);
      onUpdated({ ...post, is_saved: res.saved });
      showToast(res.saved ? 'Saved to your collection' : 'Removed from saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save post', true);
    }
  };

  const handleCopyLink = async () => {
    setMenuOpen(false);
    const url = `${window.location.origin}/?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Post link copied');
    } catch {
      showToast('Could not copy link', true);
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    if (!window.confirm('Move this post to trash?')) return;
    try {
      await postsApi.delete(post.id);
      showToast('Post moved to trash');
      onDeleted(post.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete post', true);
    }
  };

  const handleReact = async (type: ReactionType) => {
    try {
      const prevMy = post.my_reaction;
      const nextCounts = { ...post.reaction_counts };
      let nextTotal = post.reactions_count;

      if (prevMy === type) {
        await postsApi.unreact(post.id);
        if (nextCounts[type]) nextCounts[type] = Math.max(0, nextCounts[type] - 1);
        nextTotal = Math.max(0, nextTotal - 1);
        onUpdated({
          ...post,
          my_reaction: null,
          reaction_counts: nextCounts,
          reactions_count: nextTotal,
        });
      } else {
        await postsApi.react(post.id, type);
        if (prevMy && nextCounts[prevMy]) {
          nextCounts[prevMy] = Math.max(0, nextCounts[prevMy] - 1);
          nextTotal = Math.max(0, nextTotal - 1);
        }
        nextCounts[type] = (nextCounts[type] || 0) + 1;
        nextTotal += 1;
        onUpdated({
          ...post,
          my_reaction: type,
          reaction_counts: nextCounts,
          reactions_count: nextTotal,
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reaction failed', true);
    }
  };

  const toggleComments = async () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && comments.length === 0) {
      setLoadingComments(true);
      try {
        const list = await postsApi.listComments(post.id);
        setComments(list);
      } catch {
        // ignore
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await postsApi.addComment(
        post.id,
        commentText.trim(),
        replyTo?.id ?? null,
      );
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setReplyTo(null);
      onUpdated({ ...post, comments_count: post.comments_count + 1 });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Comment failed', true);
    } finally {
      setPostingComment(false);
    }
  };

  const renderCaption = (text: string | null) => {
    if (!text) return null;
    const parts = text.split(/(#[A-Za-z0-9_]+)/g);
    return (
      <p className="px-4 pb-2.5 text-[15px] text-[#050505] whitespace-pre-wrap break-words">
        {parts.map((part, idx) =>
          part.startsWith('#') && part.length > 1 ? (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectHashtag?.(part.slice(1).toLowerCase())}
              className="text-[#1877f2] hover:underline font-medium"
            >
              {part}
            </button>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          ),
        )}
      </p>
    );
  };

  const topReactionTypes = (Object.entries(post.reaction_counts || {}) as [ReactionType, number][])
    .filter(([, cnt]) => cnt > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([rt]) => rt);

  const rootComments = comments.filter((c) => !c.parent_id);
  const repliesByParent = comments.reduce<Record<number, CommentOut[]>>((acc, c) => {
    if (c.parent_id) {
      acc[c.parent_id] = acc[c.parent_id] || [];
      acc[c.parent_id].push(c);
    }
    return acc;
  }, {});

  return (
    <article className="fb-card overflow-visible">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => post.author && onOpenProfile(post.author.id)}
            className="shrink-0"
          >
            <Avatar
              src={post.author?.avatar_url}
              name={post.author?.full_name || post.author?.username || 'User'}
              sizeClass="w-10 h-10"
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-1.5 text-[15px] leading-snug">
              <button
                type="button"
                onClick={() => post.author && onOpenProfile(post.author.id)}
                className="font-semibold text-[#050505] hover:underline truncate"
              >
                {post.author?.full_name || post.author?.username || 'User'}
              </button>
              {post.page_name && (
                <span className="text-xs font-medium text-[#65676b]">
                  in <strong className="text-[#050505]">{post.page_name}</strong>
                </span>
              )}
              {post.group_name && (
                <span className="text-xs font-medium text-[#65676b]">
                  in <strong className="text-[#050505]">{post.group_name}</strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#65676b]">
              <span>{timeAgo(post.created_at)}</span>
              <span>·</span>
              {post.visibility === 'only_me' ? (
                <LockIcon className="w-3.5 h-3.5" />
              ) : (
                <GlobeIcon className="w-3.5 h-3.5" />
              )}
              <span className="capitalize">{post.visibility.replace('_', ' ')}</span>
            </div>
          </div>
        </div>

        {/* 3-dot Menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-9 h-9 rounded-full hover:bg-[#f0f2f5] text-[#65676b] flex items-center justify-center transition"
            aria-label="Post options"
          >
            <MoreDotsIcon className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-60 bg-white rounded-xl shadow-xl border border-[#dddfe2] py-1.5 z-40">
              <button
                type="button"
                onClick={() => void handleToggleSave()}
                className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#f0f2f5] flex items-center gap-2.5"
              >
                <SavedIcon className="w-4 h-4 text-[#65676b]" />
                <span>{post.is_saved ? 'Unsave post' : 'Save post'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onShare(post);
                }}
                className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#f0f2f5] flex items-center gap-2.5"
              >
                <svg className="w-4 h-4 text-[#65676b]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                <span>Share post</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#f0f2f5] flex items-center gap-2.5"
              >
                <svg className="w-4 h-4 text-[#65676b]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                <span>Copy link</span>
              </button>
              {isOwner && (
                <>
                  <div className="my-1 border-t border-[#e4e6eb]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(post);
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#f0f2f5] flex items-center gap-2.5"
                  >
                    <EditIcon className="w-4 h-4 text-[#65676b]" />
                    <span>Edit post</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    className="w-full px-3.5 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5"
                  >
                    <TrashIcon className="w-4 h-4" />
                    <span>Move to trash</span>
                  </button>
                </>
              )}
              <div className="my-1 border-t border-[#e4e6eb]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onHidden(post.id);
                  showToast('Post hidden from your feed');
                }}
                className="w-full px-3.5 py-2 text-left text-sm font-medium text-[#050505] hover:bg-[#f0f2f5] flex items-center gap-2.5"
              >
                <svg className="w-4 h-4 text-[#65676b]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
                <span>Hide post</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Caption */}
      {renderCaption(post.caption)}

      {/* Media */}
      {post.media_url && (
        <div className="bg-black/5 overflow-hidden">
          {post.media_type === 'image' ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(post.media_url!)}
              className="block w-full"
            >
              <img
                src={post.media_url}
                alt={post.caption || 'Post image'}
                className="w-full max-h-[540px] object-cover"
              />
            </button>
          ) : (
            <CleanVideo
              src={post.media_url}
              isReel={post.media_type === 'reel'}
              className={
                post.media_type === 'reel'
                  ? 'w-full max-h-[600px] bg-black'
                  : 'w-full max-h-[540px] bg-black'
              }
            />
          )}
        </div>
      )}

      {/* Shared Post Embed */}
      {post.shared_post && (
        <div className="mx-4 mb-3 rounded-xl border border-[#dddfe2] overflow-hidden bg-white">
          <div className="p-3 flex items-center gap-2">
            <Avatar
              src={post.shared_post.author?.avatar_url}
              name={
                post.shared_post.author?.full_name ||
                post.shared_post.author?.username ||
                'User'
              }
              sizeClass="w-8 h-8"
            />
            <div>
              <div className="text-sm font-semibold text-[#050505]">
                {post.shared_post.author?.full_name ||
                  post.shared_post.author?.username ||
                  'User'}
              </div>
              <div className="text-[11px] text-[#65676b]">
                {timeAgo(post.shared_post.created_at)}
              </div>
            </div>
          </div>
          {post.shared_post.caption && (
            <p className="px-3 pb-2.5 text-sm text-[#050505] whitespace-pre-wrap">
              {post.shared_post.caption}
            </p>
          )}
          {post.shared_post.media_url &&
            (post.shared_post.media_type === 'image' ? (
              <img
                src={post.shared_post.media_url}
                alt="Shared"
                className="w-full max-h-80 object-cover"
              />
            ) : (
              <CleanVideo
                src={post.shared_post.media_url}
                isReel={post.shared_post.media_type === 'reel'}
                className="w-full max-h-80 bg-black"
              />
            ))}
        </div>
      )}

      {/* Counts Bar */}
      {(post.reactions_count > 0 || post.comments_count > 0 || post.shares_count > 0) && (
        <div className="px-4 py-2 flex items-center justify-between text-xs text-[#65676b]">
          <div className="flex items-center gap-1.5">
            {topReactionTypes.length > 0 && (
              <div className="flex items-center -space-x-1">
                {topReactionTypes.map((rt) => (
                  <ReactionBadge key={rt} type={rt} size={18} />
                ))}
              </div>
            )}
            {post.reactions_count > 0 && <span>{post.reactions_count}</span>}
          </div>
          <div className="flex items-center gap-3">
            {post.comments_count > 0 && (
              <button
                type="button"
                onClick={() => void toggleComments()}
                className="hover:underline"
              >
                {post.comments_count} comment{post.comments_count === 1 ? '' : 's'}
              </button>
            )}
            {post.shares_count > 0 && (
              <span>
                {post.shares_count} share{post.shares_count === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="mx-3 py-1 border-t border-[#e4e6eb] grid grid-cols-3 gap-1">
        {/* Reaction Dock */}
        <div className="relative reaction-dock">
          <button
            type="button"
            onClick={() => void handleReact(post.my_reaction || 'like')}
            className="w-full py-2 rounded-lg hover:bg-[#f0f2f5] flex items-center justify-center gap-2 text-[13px] font-semibold transition"
            style={{
              color: post.my_reaction
                ? REACTION_META[post.my_reaction].color
                : '#65676b',
            }}
          >
            {post.my_reaction ? (
              <ReactionBadge type={post.my_reaction} size={18} />
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
              </svg>
            )}
            <span>{post.my_reaction ? REACTION_META[post.my_reaction].label : 'Like'}</span>
          </button>

          {/* 6-Reaction Tray */}
          <div className="reaction-tray hidden absolute bottom-full left-0 mb-1.5 bg-white rounded-full shadow-xl border border-[#dddfe2] px-2 py-1.5 items-center gap-1.5 z-30 after:content-[''] after:absolute after:-bottom-2 after:inset-x-0 after:h-2">
            {(['like', 'love', 'haha', 'wow', 'sad', 'angry'] as ReactionType[]).map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => void handleReact(rt)}
                className="hover:scale-125 transition-transform"
                title={REACTION_META[rt].label}
              >
                <ReactionBadge type={rt} size={28} />
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void toggleComments()}
          className="py-2 rounded-lg hover:bg-[#f0f2f5] flex items-center justify-center gap-2 text-[13px] font-semibold text-[#65676b] transition"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          <span>Comment</span>
        </button>

        <button
          type="button"
          onClick={() => onShare(post)}
          className="py-2 rounded-lg hover:bg-[#f0f2f5] flex items-center justify-center gap-2 text-[13px] font-semibold text-[#65676b] transition"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
          </svg>
          <span>Share</span>
        </button>
      </div>

      {/* Comments Section */}
      {commentsOpen && (
        <div className="px-4 py-3 border-t border-[#e4e6eb] space-y-3 bg-[#f9fafb]">
          {loadingComments ? (
            <div className="text-xs text-[#65676b]">Loading comments...</div>
          ) : (
            <div className="space-y-2.5">
              {rootComments.map((c) => {
                const cUser =
                  c.user_id === currentUser?.id
                    ? currentUser
                    : c.user_id === post.author?.id
                      ? post.author
                      : null;
                const cName = cUser
                  ? cUser.full_name || cUser.username
                  : `User #${c.user_id}`;
                return (
                <div key={c.id} className="space-y-1.5">
                  <div className="flex items-start gap-2">
                    <Avatar src={cUser?.avatar_url} name={cName} sizeClass="w-8 h-8" textClass="text-[11px]" />
                    <div className="flex-1 min-w-0">
                      <div className="inline-block bg-[#f0f2f5] rounded-2xl px-3 py-1.5 max-w-full">
                        <div className="text-xs font-semibold text-[#050505]">
                          {cName}
                        </div>
                        <div className="text-sm text-[#050505] break-words">{c.text}</div>
                      </div>
                      <div className="flex items-center gap-3 px-2 mt-0.5 text-[11px] text-[#65676b]">
                        <span>{timeAgo(c.created_at)}</span>
                        <button
                          type="button"
                          onClick={() => setReplyTo(c)}
                          className="font-semibold hover:underline"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Nested Replies */}
                  {(repliesByParent[c.id] || []).map((rep) => {
                    const rUser =
                      rep.user_id === currentUser?.id
                        ? currentUser
                        : rep.user_id === post.author?.id
                          ? post.author
                          : null;
                    const rName = rUser
                      ? rUser.full_name || rUser.username
                      : `User #${rep.user_id}`;
                    return (
                    <div key={rep.id} className="ml-9 flex items-start gap-2">
                      <Avatar src={rUser?.avatar_url} name={rName} sizeClass="w-7 h-7" textClass="text-[10px]" />
                      <div className="flex-1 min-w-0">
                        <div className="inline-block bg-[#f0f2f5] rounded-2xl px-3 py-1.5 max-w-full">
                          <div className="text-xs font-semibold text-[#050505]">
                            {rName}
                          </div>
                          <div className="text-sm text-[#050505] break-words">{rep.text}</div>
                        </div>
                        <div className="px-2 mt-0.5 text-[11px] text-[#65676b]">
                          {timeAgo(rep.created_at)}
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
                );
              })}
            </div>
          )}

          {replyTo && (
            <div className="flex items-center justify-between text-xs bg-[#e7f3ff] text-[#1877f2] px-3 py-1.5 rounded-lg">
              <span>Replying to User #{replyTo.user_id}</span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="font-semibold hover:underline"
              >
                Cancel
              </button>
            </div>
          )}

          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <Avatar
              src={currentUser?.avatar_url}
              name={currentUser?.full_name || currentUser?.username}
              sizeClass="w-8 h-8"
              textClass="text-[11px]"
            />
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={replyTo ? 'Write a reply...' : 'Write a comment...'}
              className="flex-1 px-3.5 py-2 rounded-full bg-[#f0f2f5] text-sm text-[#050505] placeholder-[#65676b] focus:outline-none"
            />
            <button
              type="submit"
              disabled={postingComment || !commentText.trim()}
              className="px-3.5 py-1.5 rounded-full bg-[#1877f2] text-white text-xs font-semibold disabled:opacity-50"
            >
              Post
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
