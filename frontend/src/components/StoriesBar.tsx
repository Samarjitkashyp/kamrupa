import { useAuth } from '../context/AuthContext';
import type { StoryOut } from '../types';
import { Avatar } from './Avatar';
import { PlusIcon } from './Icons';

const VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi|m4v|3gp|ogv)(\?|#|$)/i;

interface StoriesBarProps {
  stories: StoryOut[];
  onOpenStudio: () => void;
  onViewStory: (index: number) => void;
}

export function StoriesBar({ stories, onOpenStudio, onViewStory }: StoriesBarProps) {
  const { currentUser } = useAuth();
  if (!currentUser) return null;

  return (
    <div className="fb-card p-3.5">
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
        {/* Create Story Card */}
        <button
          type="button"
          onClick={onOpenStudio}
          className="relative w-28 h-44 rounded-xl overflow-hidden border border-[#dddfe2] bg-[#f0f2f5] shrink-0 group flex flex-col justify-end text-center"
        >
          <div className="absolute inset-x-0 top-0 h-32 overflow-hidden bg-slate-200">
            {currentUser.avatar_url ? (
              <img
                src={currentUser.avatar_url}
                alt="Create story"
                className="w-full h-full object-cover group-hover:scale-105 transition"
              />
            ) : (
              <div className="w-full h-full ig-fb-grad opacity-80" />
            )}
          </div>
          <div className="relative z-10 bg-white pt-5 pb-2 px-2">
            <div className="w-8 h-8 rounded-full bg-[#1877f2] text-white border-4 border-white flex items-center justify-center mx-auto -mt-9 mb-1">
              <PlusIcon className="w-4 h-4" />
            </div>
            <div className="text-xs font-semibold text-[#050505]">Create story</div>
          </div>
        </button>

        {/* Active Stories */}
        {stories.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onViewStory(idx)}
            className="relative w-28 h-44 rounded-xl overflow-hidden shrink-0 group text-left bg-slate-900"
          >
            {VIDEO_EXT_RE.test(s.media_url) ? (
              <video
                src={s.media_url}
                muted
                playsInline
                preload="metadata"
                className="w-full h-full object-cover group-hover:scale-105 transition"
              />
            ) : (
              <img
                src={s.media_url}
                alt={s.caption || 'Story'}
                className="w-full h-full object-cover group-hover:scale-105 transition"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />
            <div className="absolute top-2.5 left-2.5 w-9 h-9 rounded-full ig-ring">
              <Avatar
                name={s.author_username || 'U'}
                sizeClass="w-full h-full"
                textClass="text-[11px]"
              />
            </div>
            <div className="absolute bottom-2 left-2 right-2 text-xs font-semibold text-white truncate">
              @{s.author_username || 'user'}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
