import React, { useCallback, useEffect, useState } from 'react';
import { communitiesApi, postsApi, uploadMediaFile } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { GroupMemberOut, GroupOut, MediaType, PostOut } from '../types';
import { Avatar } from './Avatar';
import {
  CameraIcon,
  CloseIcon,
  EditIcon,
  GlobeIcon,
  GroupsIcon,
  LockIcon,
  PlusIcon,
  TrashIcon,
} from './Icons';
import { ComposerCard } from './PostComposer';
import { PostCard } from './PostCard';

type GroupsTab = 'discover' | 'joined' | 'yours';
type GroupDetailTab = 'discussion' | 'about' | 'members' | 'media';

interface GroupsViewProps {
  onOpenProfile: (userId: number) => void;
  onOpenLightbox: (url: string) => void;
  onSharePost: (post: PostOut) => void;
  onEditPost: (post: PostOut) => void;
  onOpenGroupComposer: (group: { id: number; name: string }, mode: MediaType) => void;
  refreshSignal: number;
}

export function GroupsView({
  onOpenProfile,
  onOpenLightbox,
  onSharePost,
  onEditPost,
  onOpenGroupComposer,
  refreshSignal,
}: GroupsViewProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [groups, setGroups] = useState<GroupOut[]>([]);
  const [tab, setTab] = useState<GroupsTab>('discover');
  const [selectedGroup, setSelectedGroup] = useState<GroupOut | null>(null);
  const [detailTab, setDetailTab] = useState<GroupDetailTab>('discussion');
  const [groupPosts, setGroupPosts] = useState<PostOut[]>([]);
  const [members, setMembers] = useState<GroupMemberOut[]>([]);
  const [loading, setLoading] = useState(true);

  // 4-Step Create Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wName, setWName] = useState('');
  const [wAvatar, setWAvatar] = useState<string | null>(null);
  const [wCategory, setWCategory] = useState('');
  const [wDescription, setWDescription] = useState('');
  const [wPrivate, setWPrivate] = useState(false);
  const [wCover, setWCover] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit Group modal state
  const [editOpen, setEditOpen] = useState(false);
  const [eName, setEName] = useState('');
  const [eCategory, setECategory] = useState('');
  const [eDescription, setEDescription] = useState('');
  const [ePrivate, setEPrivate] = useState(false);
  const [eAvatar, setEAvatar] = useState<string | null>(null);
  const [eCover, setECover] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const list = await communitiesApi.listGroups();
      setGroups(list);
      setSelectedGroup((prev) =>
        prev ? list.find((g) => g.id === prev.id) || null : null,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load groups', true);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadGroupDetails = useCallback(async (groupId: number) => {
    try {
      const [postsList, membersList] = await Promise.all([
        postsApi.getFeed({ group_id: groupId, limit: 50 }),
        communitiesApi.listGroupMembers(groupId),
      ]);
      setGroupPosts(postsList);
      setMembers(membersList);
    } catch {
      setGroupPosts([]);
      setMembers([]);
    }
  }, []);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups, refreshSignal]);

  useEffect(() => {
    if (selectedGroup) {
      void loadGroupDetails(selectedGroup.id);
    }
  }, [selectedGroup, loadGroupDetails, refreshSignal]);

  const openWizard = () => {
    setWizardStep(1);
    setWName('');
    setWAvatar(null);
    setWCategory('');
    setWDescription('');
    setWPrivate(false);
    setWCover(null);
    setWizardOpen(true);
  };

  const openEditModal = (g: GroupOut) => {
    setEName(g.name);
    setECategory(g.category || '');
    setEDescription(g.description || '');
    setEPrivate(g.is_private);
    setEAvatar(g.avatar_url);
    setECover(g.cover_url);
    setEditOpen(true);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadMediaFile(file);
      setter(res.url);
      showToast('Image uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', true);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateGroup = async () => {
    if (!wName.trim()) {
      showToast('Group name is required', true);
      setWizardStep(1);
      return;
    }
    setSaving(true);
    try {
      const created = await communitiesApi.createGroup({
        name: wName.trim(),
        category: wCategory.trim() || null,
        description: wDescription.trim() || null,
        avatar_url: wAvatar,
        cover_url: wCover,
        is_private: wPrivate,
      });
      showToast('Group created');
      setWizardOpen(false);
      setSelectedGroup(created);
      setDetailTab('discussion');
      await loadGroups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create group', true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !eName.trim()) return;
    setSaving(true);
    try {
      await communitiesApi.updateGroup(selectedGroup.id, {
        name: eName.trim(),
        category: eCategory.trim() || null,
        description: eDescription.trim() || null,
        is_private: ePrivate,
        avatar_url: eAvatar,
        cover_url: eCover,
      });
      showToast('Group updated');
      setEditOpen(false);
      await loadGroups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update group', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup) return;
    if (!window.confirm('Delete this Group permanently?')) return;
    try {
      await communitiesApi.deleteGroup(selectedGroup.id);
      showToast('Group deleted');
      setEditOpen(false);
      setSelectedGroup(null);
      await loadGroups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete group', true);
    }
  };

  const handleToggleJoin = async (g: GroupOut) => {
    try {
      if (g.is_member) {
        await communitiesApi.leaveGroup(g.id);
        showToast(`Left ${g.name}`);
      } else {
        await communitiesApi.joinGroup(g.id);
        showToast(`Joined ${g.name}`);
      }
      await loadGroups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  const filteredGroups = groups.filter((g) => {
    if (tab === 'joined') return g.is_member;
    if (tab === 'yours') return g.owner_id === currentUser?.id;
    return true;
  });

  if (selectedGroup) {
    const isOwner = selectedGroup.owner_id === currentUser?.id;
    const mediaPhotos = groupPosts.filter((p) => p.media_url && p.media_type === 'image');

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedGroup(null)}
          className="px-3.5 py-1.5 rounded-lg bg-white shadow-xs text-sm font-semibold text-[#050505] hover:bg-[#e4e6eb] transition"
        >
          ← Back to Groups
        </button>

        {/* Full-bleed Group Header */}
        <div className="fb-card overflow-hidden">
          <div className="h-48 sm:h-64 bg-gradient-to-r from-[#1877f2]/20 to-[#42b72a]/20">
            {selectedGroup.cover_url && (
              <img
                src={selectedGroup.cover_url}
                alt={selectedGroup.name}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="px-5 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10">
              <div className="flex items-end gap-4">
                <Avatar
                  src={selectedGroup.avatar_url}
                  name={selectedGroup.name}
                  sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                  textClass="text-2xl"
                  className="border-4 border-white shadow-md"
                />
                <div className="pb-1">
                  <h2 className="text-2xl font-bold text-[#050505]">{selectedGroup.name}</h2>
                  <div className="flex items-center gap-2 text-sm text-[#65676b]">
                    <span className="inline-flex items-center gap-1">
                      {selectedGroup.is_private ? (
                        <LockIcon className="w-3.5 h-3.5" />
                      ) : (
                        <GlobeIcon className="w-3.5 h-3.5" />
                      )}
                      <span>{selectedGroup.is_private ? 'Private group' : 'Public group'}</span>
                    </span>
                    <span>·</span>
                    <span>{selectedGroup.members_count} members</span>
                    {selectedGroup.category && (
                      <>
                        <span>·</span>
                        <span>{selectedGroup.category}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleJoin(selectedGroup)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    selectedGroup.is_member
                      ? 'bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505]'
                      : 'bg-[#1877f2] hover:bg-[#166fe5] text-white'
                  }`}
                >
                  {selectedGroup.is_member ? 'Joined' : 'Join group'}
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedGroup)}
                    className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <EditIcon className="w-4 h-4" />
                    <span>Edit Group</span>
                  </button>
                )}
              </div>
            </div>

            {/* Group Tabs */}
            <div className="mt-4 pt-1 border-t border-[#e4e6eb] flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['discussion', 'about', 'members', 'media'] as GroupDetailTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDetailTab(t)}
                  className={`px-4 py-2.5 text-sm font-semibold capitalize transition ${
                    detailTab === t
                      ? 'fb-tab-active text-[#1877f2]'
                      : 'text-[#65676b] hover:bg-[#f0f2f5] rounded-lg'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Group Tab Content */}
        {detailTab === 'discussion' && (
          <div className="max-w-[600px] mx-auto space-y-4">
            {selectedGroup.is_member && (
              <ComposerCard
                placeholder={`Write something in ${selectedGroup.name}...`}
                onOpenModal={(mode) =>
                  onOpenGroupComposer({ id: selectedGroup.id, name: selectedGroup.name }, mode)
                }
              />
            )}
            {groupPosts.length === 0 ? (
              <div className="fb-card p-8 text-center text-sm text-[#65676b]">
                No discussions in this Group yet.
              </div>
            ) : (
              groupPosts.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  onOpenProfile={onOpenProfile}
                  onOpenLightbox={onOpenLightbox}
                  onShare={onSharePost}
                  onEdit={onEditPost}
                  onDeleted={(pid) => setGroupPosts((prev) => prev.filter((x) => x.id !== pid))}
                  onHidden={(pid) => setGroupPosts((prev) => prev.filter((x) => x.id !== pid))}
                  onUpdated={(upd) =>
                    setGroupPosts((prev) => prev.map((x) => (x.id === upd.id ? upd : x)))
                  }
                />
              ))
            )}
          </div>
        )}

        {detailTab === 'about' && (
          <div className="fb-card p-5 space-y-3">
            <h3 className="text-lg font-bold text-[#050505]">About this group</h3>
            <p className="text-sm text-[#1c1e21]">
              {selectedGroup.description || 'No description provided.'}
            </p>
            <div className="text-xs text-[#65676b] flex items-center gap-2 pt-2">
              {selectedGroup.is_private ? (
                <LockIcon className="w-4 h-4" />
              ) : (
                <GlobeIcon className="w-4 h-4" />
              )}
              <span>
                {selectedGroup.is_private
                  ? 'Private — Only members can see who is in the group and what they post.'
                  : 'Public — Anyone can see who is in the group and what they post.'}
              </span>
            </div>
          </div>
        )}

        {detailTab === 'members' && (
          <div className="fb-card p-5 space-y-3">
            <h3 className="text-lg font-bold text-[#050505]">
              Members ({members.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {members.map((m) => (
                <button
                  key={m.user_id}
                  type="button"
                  onClick={() => onOpenProfile(m.user_id)}
                  className="flex items-center justify-between p-3 rounded-xl border border-[#dddfe2] hover:bg-[#f0f2f5] text-left transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={m.full_name || m.username} sizeClass="w-11 h-11" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#050505] truncate">
                        {m.full_name || m.username}
                      </div>
                      <div className="text-xs text-[#65676b] truncate">@{m.username}</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold capitalize">
                    {m.role}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {detailTab === 'media' && (
          <div className="fb-card p-5 space-y-3">
            <h3 className="text-lg font-bold text-[#050505]">Media</h3>
            {mediaPhotos.length === 0 ? (
              <p className="text-sm text-[#65676b]">No media shared in this Group yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {mediaPhotos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenLightbox(p.media_url!)}
                    className="aspect-square rounded-lg overflow-hidden bg-slate-100"
                  >
                    <img src={p.media_url!} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Edit Group Modal */}
        {editOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-lg max-h-[90vh] bg-white rounded-xl shadow-2xl border border-[#dddfe2] flex flex-col overflow-hidden">
              <div className="relative py-3.5 px-4 border-b border-[#e4e6eb] text-center">
                <h3 className="font-bold text-lg text-[#050505]">Edit Group</h3>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveEdit} className="overflow-y-auto p-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#65676b] mb-1">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={eName}
                    onChange={(e) => setEName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#65676b] mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={eCategory}
                    onChange={(e) => setECategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#65676b] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={eDescription}
                    onChange={(e) => setEDescription(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2] resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#65676b] mb-1">
                    Privacy
                  </label>
                  <select
                    value={ePrivate ? 'private' : 'public'}
                    onChange={(e) => setEPrivate(e.target.value === 'private')}
                    className="w-full px-3.5 py-2 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-[#dddfe2] space-y-2">
                    <div className="text-xs font-semibold text-[#050505]">Group Photo</div>
                    {eAvatar && (
                      <img src={eAvatar} alt="Avatar" className="w-16 h-16 rounded-full object-cover" />
                    )}
                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold inline-flex items-center gap-1">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleImageUpload(e, setEAvatar)}
                        />
                        <CameraIcon className="w-3.5 h-3.5" />
                        <span>{uploading ? 'Uploading...' : 'Choose photo'}</span>
                      </label>
                      {eAvatar && (
                        <button
                          type="button"
                          onClick={() => setEAvatar(null)}
                          className="text-xs text-rose-600 font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-[#dddfe2] space-y-2">
                    <div className="text-xs font-semibold text-[#050505]">Cover Photo</div>
                    {eCover && (
                      <img src={eCover} alt="Cover" className="w-full h-16 rounded-lg object-cover" />
                    )}
                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold inline-flex items-center gap-1">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleImageUpload(e, setECover)}
                        />
                        <CameraIcon className="w-3.5 h-3.5" />
                        <span>{uploading ? 'Uploading...' : 'Choose cover'}</span>
                      </label>
                      {eCover && (
                        <button
                          type="button"
                          onClick={() => setECover(null)}
                          className="text-xs text-rose-600 font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#e4e6eb] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => void handleDeleteGroup()}
                    className="px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <TrashIcon className="w-4 h-4" />
                    <span>Delete Group</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditOpen(false)}
                      className="px-4 py-2 rounded-lg bg-[#e4e6eb] text-sm font-semibold text-[#050505]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving || uploading}
                      className="px-5 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-sm font-semibold text-white"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="fb-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-[#e7f3ff] text-[#1877f2] flex items-center justify-center">
            <GroupsIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#050505]">Groups</h2>
            <p className="text-xs text-[#65676b]">Connect with communities that share your interests</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openWizard}
          className="px-4 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition"
        >
          <PlusIcon className="w-4 h-4" />
          <span>Create Group</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="fb-card p-2 flex items-center gap-1">
        {(
          [
            { id: 'discover', label: 'Discover' },
            { id: 'joined', label: 'Joined' },
            { id: 'yours', label: 'Your groups' },
          ] as { id: GroupsTab; label: string }[]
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

      {loading && groups.length === 0 ? (
        <div className="fb-card p-8 text-center text-sm text-[#65676b]">Loading groups...</div>
      ) : filteredGroups.length === 0 ? (
        <div className="fb-card p-8 text-center text-sm text-[#65676b]">No groups found.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGroups.map((g) => (
            <div key={g.id} className="fb-card overflow-hidden flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setSelectedGroup(g);
                  setDetailTab('discussion');
                }}
                className="h-28 bg-gradient-to-r from-[#1877f2]/20 to-[#42b72a]/20 block w-full text-left"
              >
                {g.cover_url && (
                  <img src={g.cover_url} alt={g.name} className="w-full h-full object-cover" />
                )}
              </button>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3 -mt-9">
                  <Avatar
                    src={g.avatar_url}
                    name={g.name}
                    sizeClass="w-14 h-14"
                    className="border-4 border-white shadow-sm"
                  />
                  <div className="pt-6 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGroup(g);
                        setDetailTab('discussion');
                      }}
                      className="text-base font-bold text-[#050505] hover:underline truncate block text-left"
                    >
                      {g.name}
                    </button>
                    <div className="flex items-center gap-1.5 text-xs text-[#65676b]">
                      {g.is_private ? (
                        <LockIcon className="w-3 h-3" />
                      ) : (
                        <GlobeIcon className="w-3 h-3" />
                      )}
                      <span>{g.is_private ? 'Private' : 'Public'}</span>
                      <span>·</span>
                      <span>{g.members_count} members</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleJoin(g)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                      g.is_member
                        ? 'bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505]'
                        : 'bg-[#e7f3ff] hover:bg-[#dbeafe] text-[#1877f2]'
                    }`}
                  >
                    {g.is_member ? 'Joined' : 'Join group'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGroup(g);
                      setDetailTab('discussion');
                    }}
                    className="px-3 py-2 rounded-lg bg-[#f0f2f5] hover:bg-[#e4e6eb] text-xs font-semibold text-[#050505]"
                  >
                    Open
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4-Step Create Group Wizard */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#dddfe2] overflow-hidden">
            <div className="relative py-3.5 px-4 border-b border-[#e4e6eb] text-center">
              <h3 className="font-bold text-lg text-[#050505]">
                Create Group · Step {wizardStep} of 4
              </h3>
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Step Progress */}
            <div className="grid grid-cols-4 gap-1 px-4 pt-3">
              {[1, 2, 3, 4].map((s) => (
                <div
                  key={s}
                  className={`h-1.5 rounded-full ${
                    s <= wizardStep ? 'bg-[#1877f2]' : 'bg-[#e4e6eb]'
                  }`}
                />
              ))}
            </div>

            <div className="p-5 space-y-4">
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div className="text-sm font-bold text-[#050505]">
                    Step 1: Group Photo & Name
                  </div>
                  <div className="flex items-center gap-4">
                    <Avatar src={wAvatar} name={wName || 'G'} sizeClass="w-16 h-16" textClass="text-xl" />
                    <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold inline-flex items-center gap-1.5">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleImageUpload(e, setWAvatar)}
                      />
                      <CameraIcon className="w-4 h-4" />
                      <span>{uploading ? 'Uploading...' : 'Choose group photo'}</span>
                    </label>
                    {wAvatar && (
                      <button
                        type="button"
                        onClick={() => setWAvatar(null)}
                        className="text-xs text-rose-600 font-semibold"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#65676b] mb-1">
                      Group Name *
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={wName}
                      onChange={(e) => setWName(e.target.value)}
                      placeholder="Enter group name"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div className="text-sm font-bold text-[#050505]">
                    Step 2: Category & Description
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#65676b] mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={wCategory}
                      onChange={(e) => setWCategory(e.target.value)}
                      placeholder="e.g. Tech, Photography, Study"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#65676b] mb-1">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={wDescription}
                      onChange={(e) => setWDescription(e.target.value)}
                      placeholder="What is this group about?"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#dddfe2] text-sm focus:outline-none focus:border-[#1877f2] resize-none"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-3">
                  <div className="text-sm font-bold text-[#050505]">
                    Step 3: Choose Privacy
                  </div>
                  <button
                    type="button"
                    onClick={() => setWPrivate(false)}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition ${
                      !wPrivate
                        ? 'border-[#1877f2] bg-[#e7f3ff]/50'
                        : 'border-[#dddfe2] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-[#e4e6eb] text-[#050505] flex items-center justify-center shrink-0">
                      <GlobeIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#050505]">Public</div>
                      <div className="text-xs text-[#65676b]">
                        Anyone can see who is in the group and what they post.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWPrivate(true)}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition ${
                      wPrivate
                        ? 'border-[#1877f2] bg-[#e7f3ff]/50'
                        : 'border-[#dddfe2] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-[#e4e6eb] text-[#050505] flex items-center justify-center shrink-0">
                      <LockIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#050505]">Private</div>
                      <div className="text-xs text-[#65676b]">
                        Only members can see who is in the group and what they post.
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="text-sm font-bold text-[#050505]">
                    Step 4: Cover Picture
                  </div>
                  <label className="block border-2 border-dashed border-[#ccd0d5] rounded-xl p-5 text-center cursor-pointer hover:bg-[#f0f2f5] transition">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleImageUpload(e, setWCover)}
                    />
                    {wCover ? (
                      <img
                        src={wCover}
                        alt="Group cover"
                        className="w-full h-36 object-cover rounded-lg"
                      />
                    ) : (
                      <div className="space-y-1.5 text-[#65676b]">
                        <CameraIcon className="w-7 h-7 mx-auto text-[#1877f2]" />
                        <div className="text-xs font-semibold text-[#050505]">
                          {uploading ? 'Uploading...' : 'Select cover picture (optional)'}
                        </div>
                      </div>
                    )}
                  </label>
                  {wCover && (
                    <button
                      type="button"
                      onClick={() => setWCover(null)}
                      className="text-xs text-rose-600 font-semibold"
                    >
                      Remove cover picture
                    </button>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-[#e4e6eb] flex items-center justify-between">
                {wizardStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
                    className="px-4 py-2 rounded-lg bg-[#e4e6eb] text-sm font-semibold text-[#050505]"
                  >
                    Back
                  </button>
                ) : (
                  <span />
                )}

                {wizardStep < 4 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (wizardStep === 1 && !wName.trim()) {
                        showToast('Please enter a group name', true);
                        return;
                      }
                      setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4);
                    }}
                    className="px-5 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-sm font-semibold text-white"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving || uploading}
                    onClick={() => void handleCreateGroup()}
                    className="px-5 py-2 rounded-lg bg-[#42b72a] hover:bg-[#36a420] disabled:opacity-50 text-sm font-semibold text-white"
                  >
                    {saving ? 'Creating...' : 'Create Group'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
