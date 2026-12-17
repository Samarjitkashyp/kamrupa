import { useEffect, useRef, useState } from 'react';
import { notificationsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AppView, NotificationOut } from '../types';
import { timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import {
  BellIcon,
  FriendsIcon,
  GroupsIcon,
  HomeIcon,
  MessengerIcon,
  PagesIcon,
  PlusIcon,
  ProfileIcon,
  ReelsIcon,
  SearchIcon,
} from './Icons';

interface HeaderProps {
  activeView: AppView;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenProfile: (userId: number) => void;
  onOpenStoryStudio: () => void;
  onOpenMessenger: () => void;
}

export function Header({
  activeView,
  searchQuery,
  onSearchChange,
  onNavigate,
  onOpenProfile,
  onOpenStoryStudio,
  onOpenMessenger,
}: HeaderProps) {
  const { currentUser, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationOut[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    try {
      const list = await notificationsApi.list();
      setNotifications(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [currentUser]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!currentUser) return null;

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  const navBtnClass = (isActive: boolean) =>
    `h-full px-3 sm:px-5 lg:px-7 flex items-center justify-center transition ${
      isActive
        ? 'fb-tab-active text-[#1877f2]'
        : 'text-[#65676b] hover:bg-[#f0f2f5] rounded-lg my-1'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white shadow-sm h-14 px-3 sm:px-4 flex items-center justify-between gap-2">
      {/* Left: Logo + Search */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('all')}
          className="w-10 h-10 rounded-full ig-fb-grad text-white font-extrabold text-xl flex items-center justify-center cursor-pointer shrink-0"
          title="Kamrupa Home"
        >
          K
        </button>
        <div className="relative hidden sm:block">
          <SearchIcon className="w-4 h-4 text-[#65676b] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search Kamrupa"
            className="w-48 lg:w-64 pl-9 pr-4 py-2 rounded-full bg-[#f0f2f5] text-sm text-[#1c1e21] placeholder-[#65676b] focus:outline-none focus:ring-1 focus:ring-[#1877f2]"
          />
        </div>
      </div>

      {/* Center: Navigation */}
      <nav className="flex items-center h-full gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => onNavigate('all')}
          className={navBtnClass(activeView === 'all')}
          title="Home"
        >
          <HomeIcon className="w-6 h-6" filled={activeView === 'all'} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reel')}
          className={navBtnClass(activeView === 'reel')}
          title="Reels"
        >
          <ReelsIcon className="w-6 h-6" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('friends')}
          className={navBtnClass(activeView === 'friends')}
          title="Friends"
        >
          <FriendsIcon className="w-6 h-6" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('pages')}
          className={navBtnClass(activeView === 'pages')}
          title="Pages"
        >
          <PagesIcon className="w-6 h-6" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('groups')}
          className={navBtnClass(activeView === 'groups')}
          title="Groups"
        >
          <GroupsIcon className="w-6 h-6" />
        </button>
        <button
          type="button"
          onClick={() => onOpenProfile(currentUser.id)}
          className={navBtnClass(activeView === 'profile')}
          title="Profile"
        >
          <ProfileIcon className="w-6 h-6" />
        </button>
      </nav>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenStoryStudio}
          className="w-10 h-10 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] flex items-center justify-center text-[#050505] transition"
          title="Create Story"
        >
          <PlusIcon className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onOpenMessenger}
          className="w-10 h-10 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] flex items-center justify-center text-[#050505] transition"
          title="Messenger"
        >
          <MessengerIcon className="w-5 h-5" />
        </button>

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              void loadNotifications();
            }}
            className="relative w-10 h-10 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] flex items-center justify-center text-[#050505] transition"
            title="Notifications"
          >
            <BellIcon className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e41e3f] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-2xl border border-[#dddfe2] z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#e4e6eb] flex items-center justify-between">
                <h3 className="text-base font-bold text-[#050505]">Notifications</h3>
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="text-xs font-semibold text-[#1877f2] hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-[#f0f2f5]">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#65676b]">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`px-4 py-3 text-sm ${
                        n.is_read ? 'bg-white' : 'bg-[#e7f3ff]/60'
                      }`}
                    >
                      <div className="text-[#050505]">{n.text}</div>
                      <div className="text-[11px] text-[#65676b] mt-0.5">
                        {timeAgo(n.created_at)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenProfile(currentUser.id)}
          className="hidden md:flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full hover:bg-[#f0f2f5] transition"
        >
          <Avatar
            src={currentUser.avatar_url}
            name={currentUser.full_name || currentUser.username}
            sizeClass="w-8 h-8"
          />
          <span className="text-sm font-semibold text-[#050505] max-w-[100px] truncate">
            {currentUser.full_name || currentUser.username}
          </span>
        </button>

        <button
          type="button"
          onClick={logout}
          className="px-3 py-1.5 rounded-md bg-[#e4e6eb] hover:bg-[#d8dadf] text-xs font-semibold text-[#050505] transition"
        >
          Log out
        </button>
      </div>
    </header>
  );
}
