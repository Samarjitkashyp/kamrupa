import React, { useCallback, useEffect, useState } from 'react';
import { postsApi, uploadMediaFile, usersApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { MediaType, PostOut, UserBrief, UserProfileOut } from '../types';
import { Avatar } from './Avatar';
import { CameraIcon, EditIcon, PlusIcon, TrashIcon } from './Icons';
import { ComposerCard } from './PostComposer';
import { PostCard } from './PostCard';

type ProfileTab = 'posts' | 'about' | 'friends' | 'photos' | 'reels';

interface ProfileViewProps {
  userId: number;
  onOpenProfile: (userId: number) => void;
  onOpenEditProfile: () => void;
  onOpenStoryStudio: () => void;
  onOpenComposer: (mode: MediaType) => void;
  onOpenLightbox: (url: string) => void;
  onSharePost: (post: PostOut) => void;
  onEditPost: (post: PostOut) => void;
  onOpenChatWith: (userId: number) => void;
  refreshSignal: number;
}

export function ProfileView({
  userId,
  onOpenProfile,
  onOpenEditProfile,
  onOpenStoryStudio,
  onOpenComposer,
  onOpenLightbox,
  onSharePost,
  onEditPost,
  onOpenChatWith,
  refreshSignal,
}: ProfileViewProps) {
  const { currentUser, setCurrentUser } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<UserProfileOut | null>(null);
  const [posts, setPosts] = useState<PostOut[]>([]);
  const [friends, setFriends] = useState<UserBrief[]>([]);
  const [tab, setTab] = useState<ProfileTab>('posts');
  const [loading, setLoading] = useState(true);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const isOwnProfile = currentUser?.id === userId;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prof, feedPosts, friendList] = await Promise.all([
        usersApi.getProfile(userId),
        postsApi.getFeed({ limit: 100 }),
        isOwnProfile ? usersApi.listFriends().catch(() => []) : Promise.resolve([]),
      ]);
      setProfile(prof);
      setPosts(feedPosts.filter((p) => p.user_id === userId));
      setFriends(friendList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load profile', true);
    } finally {
      setLoading(false);
    }
  }, [userId, isOwnProfile, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshSignal]);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const uploaded = await uploadMediaFile(file);
      const updated = await usersApi.updateMe({ cover_url: uploaded.url });
      setCurrentUser(updated);
      showToast('Cover photo updated');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cover upload failed', true);
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleDeleteCover = async () => {
    try {
      const updated = await usersApi.deleteCover();
      setCurrentUser(updated);
      showToast('Cover photo removed');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove cover', true);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadMediaFile(file);
      const updated = await usersApi.updateMe({ avatar_url: uploaded.url });
      setCurrentUser(updated);
      showToast('Profile picture updated');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Avatar upload failed', true);
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleDeleteAvatar = async () => {
    try {
      const updated = await usersApi.deleteAvatar();
      setCurrentUser(updated);
      showToast('Profile picture removed');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove avatar', true);
    }
  };

  const handleToggleFollow = async () => {
    if (!profile) return;
    try {
      if (profile.is_following || profile.is_follow_pending) {
        await usersApi.unfollow(userId);
        showToast(
          profile.is_follow_pending
            ? `Cancelled follow request to @${profile.user.username}`
            : `Unfollowed @${profile.user.username}`,
        );
      } else {
        const res = await usersApi.follow(userId);
        showToast(res.detail);
      }
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  const handleSendFriendRequest = async () => {
    try {
      const res = await usersApi.sendFriendRequest(userId);
      showToast(res.detail);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Friend request failed', true);
    }
  };

  const handleAcceptFriendRequest = async () => {
    try {
      const res = await usersApi.acceptFriendRequest(userId);
      showToast(res.detail);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Accept failed', true);
    }
  };

  const handleRemoveFriendship = async () => {
    try {
      await usersApi.removeFriendship(userId);
      showToast(
        profile?.friendship_status === 'friends' ? 'Unfriended' : 'Friend request removed',
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  if (loading && !profile) {
    return (
      <div className="max-w-[1050px] mx-auto p-8 text-center text-sm text-[#65676b]">
        Loading profile...
      </div>
    );
  }

  if (!profile) return null;
  const user = profile.user;
  const reelPosts = posts.filter((p) => p.media_type === 'reel' || p.media_type === 'video');

  return (
    <div className="w-full -mt-4">
      {/* Full-bleed Facebook White Header with Ambient Blurred Cover Backdrop */}
      <div className="relative bg-white shadow-sm overflow-hidden">
        {user.cover_url && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-80 overflow-hidden pointer-events-none"
          >
            <img
              src={user.cover_url}
              alt=""
              className="w-full h-full object-cover blur-3xl opacity-40 scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-white" />
          </div>
        )}

        <div className="relative max-w-[1050px] mx-auto">
          {/* Cover Photo */}
          <div className="relative h-56 sm:h-80 w-full rounded-b-xl overflow-hidden bg-gradient-to-r from-[#1877f2]/20 via-[#833ab4]/20 to-[#e1306c]/20">
            {user.cover_url ? (
              <button
                type="button"
                onClick={() => onOpenLightbox(user.cover_url!)}
                className="w-full h-full block"
              >
                <img
                  src={user.cover_url}
                  alt="Cover"
                  className="w-full h-full object-cover"
                />
              </button>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#e4e6eb] to-[#cfd4da]" />
            )}

            {isOwnProfile && (
              <div className="absolute bottom-3 right-3 flex items-center gap-2">
                <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-white hover:bg-[#f0f2f5] text-[#050505] text-xs sm:text-sm font-semibold shadow-md inline-flex items-center gap-1.5 transition">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleCoverUpload(e)}
                  />
                  <CameraIcon className="w-4 h-4" />
                  <span>{uploadingCover ? 'Uploading...' : user.cover_url ? 'Change cover' : 'Add cover photo'}</span>
                </label>
                {user.cover_url && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCover()}
                    className="p-2 rounded-lg bg-white hover:bg-rose-50 text-rose-600 shadow-md transition"
                    title="Remove cover photo"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Avatar & Profile Identity */}
          <div className="px-4 sm:px-8 pb-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-12 sm:-mt-10">
              <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 text-center sm:text-left">
                <div className="relative">
                  <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-full border-4 border-white shadow-lg overflow-hidden bg-white">
                    {user.avatar_url ? (
                      <button
                        type="button"
                        onClick={() => onOpenLightbox(user.avatar_url!)}
                        className="w-full h-full block"
                      >
                        <img
                          src={user.avatar_url}
                          alt={user.full_name || user.username}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <Avatar
                        name={user.full_name || user.username}
                        sizeClass="w-full h-full"
                        textClass="text-4xl"
                      />
                    )}
                  </div>

                  {isOwnProfile && (
                    <div className="absolute bottom-1 right-1 flex items-center gap-1">
                      <label
                        className="cursor-pointer w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] border-2 border-white flex items-center justify-center text-[#050505] shadow"
                        title={uploadingAvatar ? 'Uploading...' : 'Upload profile picture'}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleAvatarUpload(e)}
                        />
                        <CameraIcon className="w-4 h-4" />
                      </label>
                      {user.avatar_url && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteAvatar()}
                          className="w-9 h-9 rounded-full bg-white hover:bg-rose-50 border-2 border-white flex items-center justify-center text-rose-600 shadow"
                          title="Remove profile picture"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="pb-2">
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#050505]">
                    {user.full_name || user.username}
                  </h1>
                  <div className="text-sm text-[#65676b] font-medium">
                    @{user.username} · {profile.followers_count} followers ·{' '}
                    {profile.following_count} following
                  </div>
                  {user.bio && (
                    <p className="text-sm text-[#1c1e21] mt-1 max-w-xl">{user.bio}</p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-center md:justify-end gap-2 pb-2">
                {isOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={onOpenStoryStudio}
                      className="px-4 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <PlusIcon className="w-4 h-4" />
                      <span>Add to story</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenEditProfile}
                      className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <EditIcon className="w-4 h-4" />
                      <span>Edit profile</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleToggleFollow()}
                      className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                        profile.is_following || profile.is_follow_pending
                          ? 'bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505]'
                          : 'bg-[#1877f2] hover:bg-[#166fe5] text-white'
                      }`}
                    >
                      {profile.is_following
                        ? 'Following'
                        : profile.is_follow_pending
                          ? 'Requested'
                          : 'Follow'}
                    </button>
                    {profile.friendship_status === 'friends' ? (
                      <button
                        type="button"
                        onClick={() => void handleRemoveFriendship()}
                        className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold transition"
                        title="Click to unfriend"
                      >
                        Friends
                      </button>
                    ) : profile.friendship_status === 'request_sent' ? (
                      <button
                        type="button"
                        onClick={() => void handleRemoveFriendship()}
                        className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold transition"
                      >
                        Cancel Request
                      </button>
                    ) : profile.friendship_status === 'request_received' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleAcceptFriendRequest()}
                          className="px-4 py-2 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white text-sm font-semibold transition"
                        >
                          Accept Request
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveFriendship()}
                          className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold transition"
                        >
                          Decline
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendFriendRequest()}
                        className="px-4 py-2 rounded-lg bg-[#e7f3ff] hover:bg-[#dbeafe] text-[#1877f2] text-sm font-semibold transition"
                      >
                        Add Friend
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenChatWith(user.id)}
                      className="px-4 py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-sm font-semibold transition"
                    >
                      Message
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Profile Tabs */}
            <div className="mt-4 pt-1 border-t border-[#e4e6eb] flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['posts', 'about', 'friends', 'photos', 'reels'] as ProfileTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-4 py-3 text-sm font-semibold capitalize transition whitespace-nowrap ${
                    tab === t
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
      </div>

      {/* Profile Content */}
      <div className="max-w-[1050px] mx-auto px-2 sm:px-4 pt-4 pb-10">
        {tab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Column: Intro, Photos, Friends */}
            <div className="lg:col-span-5 space-y-4">
              <div className="fb-card p-4 space-y-3">
                <h3 className="text-lg font-bold text-[#050505]">Intro</h3>
                {user.bio && (
                  <p className="text-sm text-[#1c1e21] text-center py-1">{user.bio}</p>
                )}
                <div className="space-y-2 text-sm text-[#050505]">
                  {user.work && (
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#65676b]">Works at</span>
                      <strong>{user.work}</strong>
                    </div>
                  )}
                  {user.education && (
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#65676b]">Studied at</span>
                      <strong>{user.education}</strong>
                    </div>
                  )}
                  {user.location && (
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#65676b]">Lives in</span>
                      <strong>{user.location}</strong>
                    </div>
                  )}
                  {user.hometown && (
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#65676b]">From</span>
                      <strong>{user.hometown}</strong>
                    </div>
                  )}
                  {!user.work && !user.education && !user.location && !user.hometown && (
                    <div className="text-xs text-[#65676b]">No intro details added yet.</div>
                  )}
                </div>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={onOpenEditProfile}
                    className="w-full py-2 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-sm font-semibold text-[#050505] transition"
                  >
                    Edit details
                  </button>
                )}
              </div>

              <div className="fb-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[#050505]">Photos</h3>
                  <button
                    type="button"
                    onClick={() => setTab('photos')}
                    className="text-sm font-semibold text-[#1877f2] hover:underline"
                  >
                    See all photos
                  </button>
                </div>
                {profile.photos.length === 0 ? (
                  <p className="text-xs text-[#65676b]">No photos yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl overflow-hidden">
                    {profile.photos.slice(0, 9).map((url, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onOpenLightbox(url)}
                        className="aspect-square bg-slate-100 overflow-hidden"
                      >
                        <img src={url} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="fb-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[#050505]">Friends</h3>
                  <button
                    type="button"
                    onClick={() => setTab('friends')}
                    className="text-sm font-semibold text-[#1877f2] hover:underline"
                  >
                    See all friends
                  </button>
                </div>
                {!isOwnProfile ? (
                  <p className="text-xs text-[#65676b]">Friends list is only visible on your own profile.</p>
                ) : friends.length === 0 ? (
                  <p className="text-xs text-[#65676b]">No friends to show yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {friends.slice(0, 6).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onOpenProfile(f.id)}
                        className="text-left space-y-1"
                      >
                        <Avatar
                          src={f.avatar_url}
                          name={f.full_name || f.username}
                          sizeClass="w-full aspect-square rounded-lg"
                          className="rounded-lg"
                        />
                        <div className="text-xs font-semibold text-[#050505] truncate">
                          {f.full_name || f.username}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Composer + Posts */}
            <div className="lg:col-span-7 space-y-4">
              {isOwnProfile && <ComposerCard onOpenModal={onOpenComposer} />}
              {posts.length === 0 ? (
                <div className="fb-card p-8 text-center text-sm text-[#65676b]">
                  No posts yet.
                </div>
              ) : (
                posts.map((p) => (
                  <PostCard
                    key={p.id}
                    post={p}
                    onOpenProfile={onOpenProfile}
                    onOpenLightbox={onOpenLightbox}
                    onShare={onSharePost}
                    onEdit={onEditPost}
                    onDeleted={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                    onHidden={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                    onUpdated={(upd) =>
                      setPosts((prev) => prev.map((x) => (x.id === upd.id ? upd : x)))
                    }
                  />
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'about' && (
          <div className="fb-card p-6 space-y-4">
            <h3 className="text-xl font-bold text-[#050505]">About {user.full_name || user.username}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-lg bg-[#f0f2f5]">
                <div className="text-xs text-[#65676b] font-semibold">Work</div>
                <div className="font-medium text-[#050505] mt-0.5">{user.work || 'Not specified'}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#f0f2f5]">
                <div className="text-xs text-[#65676b] font-semibold">Education</div>
                <div className="font-medium text-[#050505] mt-0.5">{user.education || 'Not specified'}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#f0f2f5]">
                <div className="text-xs text-[#65676b] font-semibold">Current City</div>
                <div className="font-medium text-[#050505] mt-0.5">{user.location || 'Not specified'}</div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#f0f2f5]">
                <div className="text-xs text-[#65676b] font-semibold">Hometown</div>
                <div className="font-medium text-[#050505] mt-0.5">{user.hometown || 'Not specified'}</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'friends' && (
          <div className="fb-card p-6 space-y-4">
            <h3 className="text-xl font-bold text-[#050505]">Friends</h3>
            {!isOwnProfile ? (
              <p className="text-sm text-[#65676b]">Friends list is only visible on your own profile.</p>
            ) : friends.length === 0 ? (
              <p className="text-sm text-[#65676b]">No friends yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {friends.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onOpenProfile(f.id)}
                    className="flex items-center gap-3 p-3 rounded-xl border border-[#dddfe2] hover:bg-[#f0f2f5] text-left transition"
                  >
                    <Avatar
                      src={f.avatar_url}
                      name={f.full_name || f.username}
                      sizeClass="w-14 h-14"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#050505] truncate">
                        {f.full_name || f.username}
                      </div>
                      <div className="text-xs text-[#65676b] truncate">@{f.username}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'photos' && (
          <div className="fb-card p-6 space-y-4">
            <h3 className="text-xl font-bold text-[#050505]">Photos</h3>
            {profile.photos.length === 0 ? (
              <p className="text-sm text-[#65676b]">No photos uploaded yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {profile.photos.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onOpenLightbox(url)}
                    className="aspect-square rounded-lg overflow-hidden bg-slate-100"
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'reels' && (
          <div className="space-y-4 max-w-[600px] mx-auto">
            {reelPosts.length === 0 ? (
              <div className="fb-card p-8 text-center text-sm text-[#65676b]">
                No reels or videos yet.
              </div>
            ) : (
              reelPosts.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  onOpenProfile={onOpenProfile}
                  onOpenLightbox={onOpenLightbox}
                  onShare={onSharePost}
                  onEdit={onEditPost}
                  onDeleted={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                  onHidden={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                  onUpdated={(upd) =>
                    setPosts((prev) => prev.map((x) => (x.id === upd.id ? upd : x)))
                  }
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
