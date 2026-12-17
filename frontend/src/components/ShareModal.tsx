import React, { useState } from 'react';
import { postsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { PostOut, Visibility } from '../types';
import { Avatar } from './Avatar';
import { CloseIcon } from './Icons';

interface ShareModalProps {
  post: PostOut | null;
  onClose: () => void;
  onShared: (newPost: PostOut) => void;
}

export function ShareModal({ post, onClose, onShared }: ShareModalProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [submitting, setSubmitting] = useState(false);

  if (!post || !currentUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const targetId = post.shared_post ? post.shared_post.id : post.id;
      const created = await postsApi.share(targetId, {
        caption: caption.trim() || null,
        visibility,
      });
      showToast('Post shared to your feed');
      setCaption('');
      onShared(created);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to share post', true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-[500px] bg-white rounded-xl shadow-2xl border border-[#dddfe2] overflow-hidden">
        <div className="relative py-3.5 px-4 border-b border-[#e4e6eb] text-center">
          <h3 className="font-bold text-lg text-[#050505]">Share post</h3>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div className="flex items-center gap-2.5">
            <Avatar
              src={currentUser.avatar_url}
              name={currentUser.full_name || currentUser.username}
              sizeClass="w-10 h-10"
            />
            <div>
              <div className="text-[15px] font-semibold text-[#050505]">
                {currentUser.full_name || currentUser.username}
              </div>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Visibility)}
                className="mt-0.5 px-2 py-0.5 rounded-md bg-[#e4e6eb] text-xs font-semibold text-[#050505] focus:outline-none"
              >
                <option value="public">Public</option>
                <option value="friends">Friends</option>
                <option value="only_me">Only me</option>
              </select>
            </div>
          </div>

          <textarea
            rows={3}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Say something about this..."
            className="w-full text-[15px] text-[#050505] placeholder-[#65676b] focus:outline-none resize-none"
          />

          <div className="p-3 rounded-lg border border-[#dddfe2] bg-[#f0f2f5]/50 text-xs text-[#65676b]">
            <div className="font-semibold text-[#050505] mb-1">
              @{post.author?.username || 'user'}
            </div>
            <div className="line-clamp-2">{post.caption || 'Media post'}</div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-50 text-white font-semibold text-sm transition"
          >
            {submitting ? 'Sharing...' : 'Share now'}
          </button>
        </form>
      </div>
    </div>
  );
}
