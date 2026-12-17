import React, { useEffect, useState } from 'react';
import { postsApi, uploadMediaFile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { MediaType, PostOut, Visibility } from '../types';
import { Avatar } from './Avatar';
import { CleanVideo } from './CleanVideo';
import { CloseIcon } from './Icons';

interface ComposerCardProps {
  placeholder?: string;
  onOpenModal: (mode: MediaType) => void;
}

export function ComposerCard({
  placeholder = "What's on your mind?",
  onOpenModal,
}: ComposerCardProps) {
  const { currentUser } = useAuth();
  if (!currentUser) return null;

  return (
    <div className="fb-card p-3.5 sm:px-4 sm:py-3">
      <div className="flex items-center gap-2.5">
        <Avatar
          src={currentUser.avatar_url}
          name={currentUser.full_name || currentUser.username}
          sizeClass="w-10 h-10"
        />
        <button
          type="button"
          onClick={() => onOpenModal('text')}
          className="flex-1 text-left px-4 py-2.5 rounded-full bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[15px] text-[#65676b] transition"
        >
          {placeholder}
        </button>
      </div>
      <div className="mt-3 pt-2 border-t border-[#e4e6eb] grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => onOpenModal('reel')}
          className="py-2 rounded-lg hover:bg-[#f0f2f5] flex items-center justify-center gap-2 text-[13px] font-semibold text-[#65676b] transition"
        >
          <svg className="w-6 h-6 text-[#f3425f]" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" />
          </svg>
          <span>Reel</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenModal('image')}
          className="py-2 rounded-lg hover:bg-[#f0f2f5] flex items-center justify-center gap-2 text-[13px] font-semibold text-[#65676b] transition"
        >
          <svg className="w-6 h-6 text-[#45bd62]" fill="currentColor" viewBox="0 0 24 24">
            <path d="M21 19V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" />
          </svg>
          <span>Photo/video</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenModal('text')}
          className="py-2 rounded-lg hover:bg-[#f0f2f5] flex items-center justify-center gap-2 text-[13px] font-semibold text-[#65676b] transition"
        >
          <svg className="w-6 h-6 text-[#f7b928]" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2a10 10 0 1010 10A10 10 0 0012 2zm3.5 6a1.5 1.5 0 11-1.5 1.5A1.5 1.5 0 0115.5 8zm-7 0A1.5 1.5 0 117 9.5 1.5 1.5 0 018.5 8zm3.5 9.5a5.5 5.5 0 01-4.9-3h9.8a5.5 5.5 0 01-4.9 3z" />
          </svg>
          <span>Feeling</span>
        </button>
      </div>
    </div>
  );
}

interface PostModalProps {
  open: boolean;
  initialMode?: MediaType;
  editingPost?: PostOut | null;
  pageContext?: { id: number; name: string } | null;
  groupContext?: { id: number; name: string } | null;
  onClose: () => void;
  onSaved: (post: PostOut, isEdit: boolean) => void;
}

export function PostModal({
  open,
  initialMode = 'text',
  editingPost = null,
  pageContext = null,
  groupContext = null,
  onClose,
  onSaved,
}: PostModalProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<MediaType>(initialMode);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingPost) {
      setCaption(editingPost.caption || '');
      setVisibility(editingPost.visibility);
      setMediaUrl(editingPost.media_url);
      setMediaType(editingPost.media_type);
    } else {
      setCaption('');
      setVisibility('public');
      setMediaUrl(null);
      setMediaType(initialMode);
    }
  }, [open, editingPost, initialMode]);

  if (!open || !currentUser) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadMediaFile(file);
      setMediaUrl(res.url);
      if (initialMode === 'reel' && res.media_type === 'video') {
        setMediaType('reel');
      } else {
        setMediaType(res.media_type);
      }
      showToast('Media uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', true);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() && !mediaUrl && !editingPost?.shared_post) {
      showToast('Please write something or attach a photo/video', true);
      return;
    }
    setSubmitting(true);
    try {
      if (editingPost) {
        const updated = await postsApi.update(editingPost.id, {
          caption: caption.trim() || null,
          visibility,
        });
        showToast('Post updated');
        onSaved(updated, true);
      } else {
        const created = await postsApi.create({
          caption: caption.trim() || null,
          media_url: mediaUrl,
          media_type: mediaUrl ? mediaType : 'text',
          visibility,
          page_id: pageContext?.id ?? null,
          group_id: groupContext?.id ?? null,
        });
        showToast('Post published');
        onSaved(created, false);
      }
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save post', true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-[500px] bg-white rounded-xl shadow-2xl border border-[#dddfe2] overflow-hidden">
        <div className="relative py-3.5 px-4 border-b border-[#e4e6eb] text-center">
          <h3 className="font-bold text-lg text-[#050505]">
            {editingPost ? 'Edit post' : initialMode === 'reel' ? 'Create Reel' : 'Create post'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <Avatar
              src={currentUser.avatar_url}
              name={currentUser.full_name || currentUser.username}
              sizeClass="w-10 h-10"
            />
            <div>
              <div className="text-[15px] font-semibold text-[#050505] leading-tight">
                {currentUser.full_name || currentUser.username}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as Visibility)}
                  className="px-2 py-0.5 rounded-md bg-[#e4e6eb] text-xs font-semibold text-[#050505] focus:outline-none"
                >
                  <option value="public">Public</option>
                  <option value="friends">Friends</option>
                  <option value="only_me">Only me</option>
                </select>
                {pageContext && (
                  <span className="px-2 py-0.5 rounded-md bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold">
                    Page: {pageContext.name}
                  </span>
                )}
                {groupContext && (
                  <span className="px-2 py-0.5 rounded-md bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold">
                    Group: {groupContext.name}
                  </span>
                )}
              </div>
            </div>
          </div>

          <textarea
            rows={4}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={`What's on your mind, ${currentUser.full_name || currentUser.username}?`}
            className="w-full text-lg text-[#050505] placeholder-[#65676b] focus:outline-none resize-none"
          />

          <div className="flex items-center justify-between gap-2 text-xs text-[#65676b]">
            <button
              type="button"
              onClick={() => setCaption((c) => (c ? `${c} #` : '#'))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f0f2f5] hover:bg-[#e7f3ff] text-[#1877f2] font-semibold transition"
            >
              <span>#</span>
              <span>Add hashtag</span>
            </button>
            <span>Use #tags to reach more people</span>
          </div>

          {mediaUrl && (
            <div className="relative rounded-lg border border-[#dddfe2] overflow-hidden bg-slate-50">
              {!editingPost && (
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrl(null);
                    setMediaType('text');
                  }}
                  className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-white shadow text-[#050505] flex items-center justify-center"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              )}
              {mediaType === 'image' ? (
                <img src={mediaUrl} alt="Preview" className="w-full max-h-64 object-cover" />
              ) : (
                <CleanVideo
                  src={mediaUrl}
                  isReel={mediaType === 'reel'}
                  className="w-full max-h-64 bg-black"
                />
              )}
            </div>
          )}

          {!editingPost && (
            <div className="px-3.5 py-2.5 rounded-lg border border-[#dddfe2] flex items-center justify-between">
              <span className="text-sm font-semibold text-[#050505]">
                {initialMode === 'reel' ? 'Upload Reel Video' : 'Add to your post'}
              </span>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-2.5 py-1.5 rounded-lg hover:bg-[#f0f2f5] flex items-center gap-1.5 text-xs font-semibold text-[#45bd62]">
                  <input
                    type="file"
                    accept={
                      initialMode === 'reel'
                        ? 'video/*,.mp4,.mov,.webm,.mkv,.avi,.m4v'
                        : 'image/*,video/*,.mp4,.mov,.webm,.mkv'
                    }
                    className="hidden"
                    onChange={(e) => void handleFileChange(e)}
                  />
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M21 19V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" />
                  </svg>
                  <span>
                    {uploading ? 'Uploading...' : initialMode === 'reel' ? 'Select Video' : 'Photo/Video'}
                  </span>
                </label>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full py-2.5 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-50 text-white font-semibold text-sm transition"
          >
            {submitting ? 'Saving...' : editingPost ? 'Save changes' : 'Post'}
          </button>
        </form>
      </div>
    </div>
  );
}
