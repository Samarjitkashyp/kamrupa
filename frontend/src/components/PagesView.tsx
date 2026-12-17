import React, { useCallback, useEffect, useState } from 'react';
import { communitiesApi, postsApi, uploadMediaFile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { MediaType, PageOut, PostOut } from '../types';
import { Avatar } from './Avatar';
import { CameraIcon, CloseIcon, EditIcon, PagesIcon, PlusIcon, TrashIcon } from './Icons';
import { ComposerCard } from './PostComposer';
import { PostCard } from './PostCard';

type PagesTab = 'discover' | 'liked' | 'yours';

interface PagesViewProps {
  onOpenProfile: (userId: number) => void;
  onOpenLightbox: (url: string) => void;
  onSharePost: (post: PostOut) => void;
  onEditPost: (post: PostOut) => void;
  onOpenPageComposer: (page: { id: number; name: string }, mode: MediaType) => void;
  refreshSignal: number;
}

export function PagesView({
  onOpenProfile,
  onOpenLightbox,
  onSharePost,
  onEditPost,
  onOpenPageComposer,
  refreshSignal,
}: PagesViewProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [pages, setPages] = useState<PageOut[]>([]);
  const [tab, setTab] = useState<PagesTab>('discover');
  const [selectedPage, setSelectedPage] = useState<PageOut | null>(null);
  const [pagePosts, setPagePosts] = useState<PostOut[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<PageOut | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const list = await communitiesApi.listPages();
      setPages(list);
      setSelectedPage((prev) =>
        prev ? list.find((p) => p.id === prev.id) || null : null,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load pages', true);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadPagePosts = useCallback(async (pageId: number) => {
    try {
      const list = await postsApi.getFeed({ page_id: pageId, limit: 50 });
      setPagePosts(list);
    } catch {
      setPagePosts([]);
    }
  }, []);

  useEffect(() => {
    void loadPages();
  }, [loadPages, refreshSignal]);

  useEffect(() => {
    if (selectedPage) {
      void loadPagePosts(selectedPage.id);
    }
  }, [selectedPage, loadPagePosts, refreshSignal]);

  const openCreateModal = () => {
    setEditingPage(null);
    setName('');
    setCategory('');
    setDescription('');
    setAvatarUrl(null);
    setCoverUrl(null);
    setModalOpen(true);
  };

  const openEditModal = (page: PageOut) => {
    setEditingPage(page);
    setName(page.name);
    setCategory(page.category);
    setDescription(page.description || '');
    setAvatarUrl(page.avatar_url);
    setCoverUrl(page.cover_url);
    setModalOpen(true);
  };

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'cover',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadMediaFile(file);
      if (target === 'avatar') setAvatarUrl(res.url);
      else setCoverUrl(res.url);
      showToast('Image uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', true);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !category.trim()) {
      showToast('Page name and category are required', true);
      return;
    }
    setSaving(true);
    try {
      if (editingPage) {
        await communitiesApi.updatePage(editingPage.id, {
          name: name.trim(),
          category: category.trim(),
          description: description.trim() || null,
          avatar_url: avatarUrl,
          cover_url: coverUrl,
        });
        showToast('Page updated');
      } else {
        const created = await communitiesApi.createPage({
          name: name.trim(),
          category: category.trim(),
          description: description.trim() || null,
          avatar_url: avatarUrl,
          cover_url: coverUrl,
        });
        setSelectedPage(created);
        showToast('Page created');
      }
      setModalOpen(false);
      await loadPages();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save page', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async (pageId: number) => {
    if (!window.confirm('Delete this Page permanently?')) return;
    try {
      await communitiesApi.deletePage(pageId);
      showToast('Page deleted');
      setSelectedPage(null);
      setModalOpen(false);
      await loadPages();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete page', true);
    }
  };

  const handleToggleFollow = async (page: PageOut) => {
    try {
      if (page.is_following) {
        await communitiesApi.unfollowPage(page.id);
        showToast(`Unfollowed ${page.name}`);
      } else {
        await communitiesApi.followPage(page.id);
        showToast(`Following ${page.name}`);
      }
      await loadPages();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  const filteredPages = pages.filter((p) => {
    if (tab === 'liked') return p.is_following;
    if (tab === 'yours') return p.owner_id === currentUser?.id;
    return true;
  });

  if (selectedPage) {
    const isOwner = selectedPage.owner_id === currentUser?.id;
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedPage(null)}
          className="px-3.5 py-1.5 rounded-lg bg-white shadow-xs text-sm font-semibold text-[#050505] hover:bg-[#e4e6eb] transition"
        >
          ← Back to Pages
        </button>

        {/* Full-bleed Page Header */}
        <div className="fb-card overflow-hidden">
          <div className="h-48 sm:h-64 bg-gradient-to-r from-[#1877f2]/20 to-[#833ab4]/20">
            {selectedPage.cover_url && (
              <img
                src={selectedPage.cover_url}
                alt={selectedPage.name}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="px-5 pb-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10">
              <div className="flex items-end gap-4">
                <Avatar
                  src={selectedPage.avatar_url}
                  name={selectedPage.name}
                  sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                  textClass="text-2xl"
                  className="border-4 border-white shadow-md"
                />
                <div className="pb-1">
                  <h2 className="text-2xl font-bold text-[#050505]">{selectedPage.name}</h2>
                  <div className="text-sm text-[#65676b]">
                    {selectedPage.category} · {selectedPage.followers_count} followers
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleFollow(selectedPage)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    selectedPage.is_following
                      ? 'bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505]'
                      : 'bg-[#1877f2] hover:bg-[#166fe5] text-white'
                  }`}
                >
                  {selectedPage.is_following ? 'Following' : 'Follow'}
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedPage)}
                    className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <EditIcon className="w-4 h-4" />
                    <span>Edit Page</span>
                  </button>
                )}
              </div>
            </div>

            {selectedPage.description && (
              <p className="mt-3 text-sm text-[#1c1e21]">{selectedPage.description}</p>
            )}
          </div>
        </div>

        <div className="max-w-[600px] mx-auto space-y-4">
          {isOwner && (
            <ComposerCard
              placeholder={`Write something as ${selectedPage.name}...`}
              onOpenModal={(mode) =>
                onOpenPageComposer({ id: selectedPage.id, name: selectedPage.name }, mode)
              }
            />
          )}
          {pagePosts.length === 0 ? (
            <div className="fb-card p-8 text-center text-sm text-[#65676b]">
              No posts on this Page yet.
            </div>
          ) : (
            pagePosts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                onOpenProfile={onOpenProfile}
                onOpenLightbox={onOpenLightbox}
                onShare={onSharePost}
                onEdit={onEditPost}
                onDeleted={(pid) => setPagePosts((prev) => prev.filter((x) => x.id !== pid))}
                onHidden={(pid) => setPagePosts((prev) => prev.filter((x) => x.id !== pid))}
                onUpdated={(upd) =>
                  setPagePosts((prev) => prev.map((x) => (x.id === upd.id ? upd : x)))
                }
              />
            ))
          )}
        </div>

        {modalOpen && (
          <PageFormModal
            editingPage={editingPage}
            name={name}
            category={category}
            description={description}
            avatarUrl={avatarUrl}
            coverUrl={coverUrl}
            uploading={uploading}
            saving={saving}
            onNameChange={setName}
            onCategoryChange={setCategory}
            onDescriptionChange={setDescription}
            onUpload={handleUpload}
            onClearAvatar={() => setAvatarUrl(null)}
            onClearCover={() => setCoverUrl(null)}
            onDelete={editingPage ? () => void handleDeletePage(editingPage.id) : undefined}
            onClose={() => setModalOpen(false)}
            onSubmit={handleSaveModal}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="fb-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-[#e7f3ff] text-[#1877f2] flex items-center justify-center">
            <PagesIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#050505]">Pages</h2>
            <p className="text-xs text-[#65676b]">Discover creators, brands, and communities</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition"
        >
          <PlusIcon className="w-4 h-4" />
          <span>Create Page</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="fb-card p-2 flex items-center gap-1">
        {(
          [
            { id: 'discover', label: 'Discover' },
            { id: 'liked', label: 'Liked Pages' },
            { id: 'yours', label: 'Your Pages' },
          ] as { id: PagesTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-[#e7f3ff] text-[#1877f2]'
                : 'text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && pages.length === 0 ? (
        <div className="fb-card p-8 text-center text-sm text-[#65676b]">Loading pages...</div>
      ) : filteredPages.length === 0 ? (
        <div className="fb-card p-8 text-center text-sm text-[#65676b]">No pages found.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPages.map((p) => (
            <div key={p.id} className="fb-card overflow-hidden flex flex-col">
              <button
                type="button"
                onClick={() => setSelectedPage(p)}
                className="h-28 bg-gradient-to-r from-[#1877f2]/20 to-[#833ab4]/20 block w-full text-left"
              >
                {p.cover_url && (
                  <img src={p.cover_url} alt={p.name} className="w-full h-full object-cover" />
                )}
              </button>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3 -mt-9">
                  <Avatar
                    src={p.avatar_url}
                    name={p.name}
                    sizeClass="w-14 h-14"
                    className="border-4 border-white shadow-sm"
                  />
                  <div className="pt-6 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPage(p)}
                      className="text-base font-bold text-[#050505] hover:underline truncate block text-left"
                    >
                      {p.name}
                    </button>
                    <div className="text-xs text-[#65676b]">
                      {p.category} · {p.followers_count} followers
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow(p)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                      p.is_following
                        ? 'bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505]'
                        : 'bg-[#e7f3ff] hover:bg-[#dbeafe] text-[#1877f2]'
                    }`}
                  >
                    {p.is_following ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPage(p)}
                    className="px-3 py-2 rounded-lg bg-[#f0f2f5] hover:bg-[#e4e6eb] text-xs font-semibold text-[#050505]"
                  >
                    View
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <PageFormModal
          editingPage={editingPage}
          name={name}
          category={category}
          description={description}
          avatarUrl={avatarUrl}
          coverUrl={coverUrl}
          uploading={uploading}
          saving={saving}
          onNameChange={setName}
          onCategoryChange={setCategory}
          onDescriptionChange={setDescription}
          onUpload={handleUpload}
          onClearAvatar={() => setAvatarUrl(null)}
          onClearCover={() => setCoverUrl(null)}
          onDelete={editingPage ? () => void handleDeletePage(editingPage.id) : undefined}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSaveModal}
        />
      )}
    </div>
  );
}

interface PageFormModalProps {
  editingPage: PageOut | null;
  name: string;
  category: string;
  description: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  uploading: boolean;
  saving: boolean;
  onNameChange: (v: string) => void;
  onCategoryChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>, target: 'avatar' | 'cover') => void;
  onClearAvatar: () => void;
  onClearCover: () => void;
  onDelete?: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

function PageFormModal({
  editingPage,
  name,
  category,
  description,
  avatarUrl,
  coverUrl,
  uploading,
  saving,
  onNameChange,
  onCategoryChange,
  onDescriptionChange,
  onUpload,
  onClearAvatar,
  onClearCover,
  onDelete,
  onClose,
  onSubmit,
}: PageFormModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg max-h-[90vh] bg-white rounded-xl shadow-2xl border border-[#dddfe2] flex flex-col overflow-hidden">
        <div className="relative py-3.5 px-4 border-b border-[#e4e6eb] text-center">
          <h3 className="font-bold text-lg text-[#050505]">
            {editingPage ? 'Edit Page' : 'Create Page'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="overflow-y-auto p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#65676b] mb-1">Page Name *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g. Kamrupa Photography"
              className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#65676b] mb-1">Category *</label>
            <input
              type="text"
              required
              maxLength={80}
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              placeholder="e.g. Art, Technology, Creator"
              className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#65676b] mb-1">Description</label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Tell people what your Page is about..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2] resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg border border-[#dddfe2] space-y-2">
              <div className="text-xs font-semibold text-[#050505]">Page Photo</div>
              {avatarUrl && (
                <img src={avatarUrl} alt="Avatar" className="w-16 h-16 rounded-full object-cover" />
              )}
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold inline-flex items-center gap-1">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => onUpload(e, 'avatar')}
                  />
                  <CameraIcon className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Choose photo'}</span>
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={onClearAvatar}
                    className="text-xs text-rose-600 font-semibold"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-[#dddfe2] space-y-2">
              <div className="text-xs font-semibold text-[#050505]">Cover Photo</div>
              {coverUrl && (
                <img src={coverUrl} alt="Cover" className="w-full h-16 rounded-lg object-cover" />
              )}
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold inline-flex items-center gap-1">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => onUpload(e, 'cover')}
                  />
                  <CameraIcon className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Choose cover'}</span>
                </label>
                {coverUrl && (
                  <button
                    type="button"
                    onClick={onClearCover}
                    className="text-xs text-rose-600 font-semibold"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#e4e6eb] flex items-center justify-between gap-2">
            {onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                className="px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
              >
                <TrashIcon className="w-4 h-4" />
                <span>Delete Page</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#e4e6eb] text-sm font-semibold text-[#050505]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-5 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-50 text-sm font-semibold text-white"
              >
                {saving ? 'Saving...' : editingPage ? 'Save Changes' : 'Create Page'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
