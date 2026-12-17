import { useEffect, useState } from 'react';
import { postsApi, usersApi } from '../api/client';
import { useToast } from '../context/ToastContext';
import type { HashtagCount, UserPublic } from '../types';
import { Avatar } from './Avatar';

interface RightRailProps {
  searchQuery: string;
  activeHashtag: string | null;
  onSelectHashtag: (tag: string | null) => void;
  onOpenProfile: (userId: number) => void;
}

export function RightRail({
  searchQuery,
  activeHashtag,
  onSelectHashtag,
  onOpenProfile,
}: RightRailProps) {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [hashtags, setHashtags] = useState<HashtagCount[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<number>>(new Set());

  const loadDiscover = async (q?: string) => {
    try {
      const list = await usersApi.discover(q);
      setUsers(list);
    } catch {
      // ignore
    }
  };

  const loadHashtags = async () => {
    try {
      const list = await postsApi.getTrendingHashtags();
      setHashtags(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadDiscover(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    void loadHashtags();
  }, []);

  const handleFollow = async (user: UserPublic) => {
    try {
      if (followedIds.has(user.id)) {
        await usersApi.unfollow(user.id);
        setFollowedIds((prev) => {
          const next = new Set(prev);
          next.delete(user.id);
          return next;
        });
        showToast(`Unfollowed @${user.username}`);
      } else {
        const res = await usersApi.follow(user.id);
        setFollowedIds((prev) => new Set(prev).add(user.id));
        showToast(res.detail);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  return (
    <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-[72px] self-start">
      <div className="fb-card p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[15px] font-semibold text-[#65676b]">
            {searchQuery.trim() ? 'Search Results' : 'People to Follow'}
          </span>
          <button
            type="button"
            onClick={() => void loadDiscover(searchQuery)}
            className="text-xs font-semibold text-[#1877f2] hover:underline"
          >
            Refresh
          </button>
        </div>
        <div className="space-y-1.5">
          {users.length === 0 ? (
            <p className="text-xs text-[#65676b] py-2">No users found.</p>
          ) : (
            users.map((u) => {
              const isFollowed = followedIds.has(u.id);
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-[#f0f2f5] transition"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(u.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                  >
                    <Avatar
                      src={u.avatar_url}
                      name={u.full_name || u.username}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#050505] truncate">
                        {u.full_name || u.username}
                      </div>
                      <div className="text-xs text-[#65676b] truncate">@{u.username}</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFollow(u)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition shrink-0 ${
                      isFollowed
                        ? 'bg-[#e4e6eb] text-[#050505] hover:bg-[#d8dadf]'
                        : 'bg-[#e7f3ff] text-[#1877f2] hover:bg-[#dbeafe]'
                    }`}
                  >
                    {isFollowed ? 'Following' : 'Follow'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="fb-card p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[#050505]">Trending Hashtags</span>
          <button
            type="button"
            onClick={() => void loadHashtags()}
            className="text-xs font-semibold text-[#1877f2] hover:underline"
          >
            Refresh
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {hashtags.length === 0 ? (
            <span className="text-xs text-[#65676b]">No hashtags yet.</span>
          ) : (
            hashtags.map((h) => {
              const active = activeHashtag === h.tag;
              return (
                <button
                  key={h.tag}
                  type="button"
                  onClick={() => onSelectHashtag(active ? null : h.tag)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                    active
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-[#f0f2f5] text-[#050505] hover:bg-[#e4e6eb]'
                  }`}
                >
                  #{h.tag} ({h.count})
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
