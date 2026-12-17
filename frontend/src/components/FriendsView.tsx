import { useCallback, useEffect, useState } from 'react';
import { usersApi } from '../api/client';
import { useToast } from '../context/ToastContext';
import type { UserBrief, UserPublic } from '../types';
import { Avatar } from './Avatar';

interface FriendsViewProps {
  onOpenProfile: (userId: number) => void;
  onOpenChatWith: (userId: number) => void;
}

export function FriendsView({ onOpenProfile, onOpenChatWith }: FriendsViewProps) {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<UserBrief[]>([]);
  const [sentRequests, setSentRequests] = useState<UserBrief[]>([]);
  const [friends, setFriends] = useState<UserBrief[]>([]);
  const [suggestions, setSuggestions] = useState<UserPublic[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, sent, frs, disc] = await Promise.all([
        usersApi.listFriendRequests(),
        usersApi.listSentFriendRequests(),
        usersApi.listFriends(),
        usersApi.discover(),
      ]);
      setRequests(reqs);
      setSentRequests(sent);
      setFriends(frs);
      const friendIds = new Set(frs.map((f) => f.id));
      const reqIds = new Set(reqs.map((r) => r.id));
      const sentIds = new Set(sent.map((s) => s.id));
      setSuggestions(
        disc.filter((u) => !friendIds.has(u.id) && !reqIds.has(u.id) && !sentIds.has(u.id)),
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load friends', true);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAccept = async (userId: number) => {
    try {
      await usersApi.acceptFriendRequest(userId);
      showToast('Friend request accepted');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  const handleRemove = async (userId: number) => {
    try {
      await usersApi.removeFriendship(userId);
      showToast('Removed');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  const handleAddFriend = async (userId: number) => {
    try {
      const res = await usersApi.sendFriendRequest(userId);
      showToast(res.detail);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', true);
    }
  };

  if (loading && friends.length === 0 && requests.length === 0) {
    return (
      <div className="fb-card p-8 text-center text-sm text-[#65676b]">
        Loading friends...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Friend Requests */}
      <div className="fb-card p-4 space-y-3">
        <h2 className="text-lg font-bold text-[#050505]">
          Friend Requests {requests.length > 0 && `(${requests.length})`}
        </h2>
        {requests.length === 0 ? (
          <p className="text-sm text-[#65676b]">No pending friend requests.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {requests.map((u) => (
              <div
                key={u.id}
                className="p-3 rounded-xl border border-[#dddfe2] flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.id)}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <Avatar
                    src={u.avatar_url}
                    name={u.full_name || u.username}
                    sizeClass="w-12 h-12"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#050505] truncate">
                      {u.full_name || u.username}
                    </div>
                    <div className="text-xs text-[#65676b] truncate">@{u.username}</div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleAccept(u.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#1877f2] hover:bg-[#166fe5] text-white text-xs font-semibold"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(u.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-xs font-semibold"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sent Friend Requests */}
      {sentRequests.length > 0 && (
        <div className="fb-card p-4 space-y-3">
          <h2 className="text-lg font-bold text-[#050505]">
            Sent Requests ({sentRequests.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sentRequests.map((u) => (
              <div
                key={u.id}
                className="p-3 rounded-xl border border-[#dddfe2] flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.id)}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <Avatar
                    src={u.avatar_url}
                    name={u.full_name || u.username}
                    sizeClass="w-12 h-12"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#050505] truncate">
                      {u.full_name || u.username}
                    </div>
                    <div className="text-xs text-[#65676b] truncate">@{u.username} · Request sent</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemove(u.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] text-xs font-semibold shrink-0"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Your Friends */}
      <div className="fb-card p-4 space-y-3">
        <h2 className="text-lg font-bold text-[#050505]">
          Your Friends ({friends.length})
        </h2>
        {friends.length === 0 ? (
          <p className="text-sm text-[#65676b]">You have not added any friends yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {friends.map((u) => (
              <div
                key={u.id}
                className="p-3 rounded-xl border border-[#dddfe2] flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.id)}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <Avatar
                    src={u.avatar_url}
                    name={u.full_name || u.username}
                    sizeClass="w-12 h-12"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#050505] truncate">
                      {u.full_name || u.username}
                    </div>
                    <div className="text-xs text-[#65676b] truncate">@{u.username}</div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenChatWith(u.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#e7f3ff] text-[#1877f2] text-xs font-semibold"
                  >
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(u.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#e4e6eb] text-[#050505] text-xs font-semibold"
                  >
                    Unfriend
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* People You May Know */}
      <div className="fb-card p-4 space-y-3">
        <h2 className="text-lg font-bold text-[#050505]">People You May Know</h2>
        {suggestions.length === 0 ? (
          <p className="text-sm text-[#65676b]">No suggestions available right now.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {suggestions.map((u) => (
              <div
                key={u.id}
                className="p-3 rounded-xl border border-[#dddfe2] flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.id)}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <Avatar
                    src={u.avatar_url}
                    name={u.full_name || u.username}
                    sizeClass="w-12 h-12"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#050505] truncate">
                      {u.full_name || u.username}
                    </div>
                    <div className="text-xs text-[#65676b] truncate">@{u.username}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleAddFriend(u.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#e7f3ff] hover:bg-[#dbeafe] text-[#1877f2] text-xs font-semibold shrink-0"
                >
                  Add Friend
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
