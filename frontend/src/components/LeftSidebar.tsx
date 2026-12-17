import { useAuth } from '../context/AuthContext';
import type { AppView } from '../types';
import { Avatar } from './Avatar';
import { DashboardIcon, FriendsIcon, SavedIcon, SettingsIcon } from './Icons';

interface LeftSidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenProfile: (userId: number) => void;
  onOpenSettings: () => void;
}

export function LeftSidebar({
  activeView,
  onNavigate,
  onOpenProfile,
  onOpenSettings,
}: LeftSidebarProps) {
  const { currentUser } = useAuth();
  if (!currentUser) return null;

  return (
    <aside className="hidden lg:block lg:col-span-3 space-y-1 sticky top-[72px] self-start">
      <button
        type="button"
        onClick={() => onOpenProfile(currentUser.id)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#e4e6eb]/70 transition text-left ${
          activeView === 'profile' ? 'bg-[#e7f3ff]' : ''
        }`}
      >
        <div className="w-9 h-9 rounded-full ig-ring shrink-0">
          <Avatar
            src={currentUser.avatar_url}
            name={currentUser.full_name || currentUser.username}
            sizeClass="w-full h-full"
          />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-semibold text-[#050505] truncate">
            {currentUser.full_name || currentUser.username}
          </div>
          <div className="text-xs text-[#65676b] truncate">@{currentUser.username}</div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('dashboard')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#e4e6eb]/70 text-[15px] font-medium text-[#050505] transition ${
          activeView === 'dashboard' ? 'bg-[#e7f3ff] text-[#1877f2]' : ''
        }`}
      >
        <span className="w-9 h-9 rounded-full bg-[#e7f3ff] text-[#1877f2] flex items-center justify-center shrink-0">
          <DashboardIcon className="w-5 h-5" />
        </span>
        <span>Dashboard</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('saved')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#e4e6eb]/70 text-[15px] font-medium text-[#050505] transition ${
          activeView === 'saved' ? 'bg-[#e7f3ff] text-[#1877f2]' : ''
        }`}
      >
        <span className="w-9 h-9 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
          <SavedIcon className="w-5 h-5" />
        </span>
        <span>Saved</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('friends')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#e4e6eb]/70 text-[15px] font-medium text-[#050505] transition ${
          activeView === 'friends' ? 'bg-[#e7f3ff] text-[#1877f2]' : ''
        }`}
      >
        <span className="w-9 h-9 rounded-full bg-sky-50 text-[#1877f2] flex items-center justify-center shrink-0">
          <FriendsIcon className="w-5 h-5" />
        </span>
        <span>Friends</span>
      </button>

      <button
        type="button"
        onClick={onOpenSettings}
        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#e4e6eb]/70 text-[15px] font-medium text-[#050505] transition"
      >
        <span className="w-9 h-9 rounded-full bg-[#e4e6eb] text-[#1c1e21] flex items-center justify-center shrink-0">
          <SettingsIcon className="w-5 h-5" />
        </span>
        <span>Settings</span>
      </button>
    </aside>
  );
}
