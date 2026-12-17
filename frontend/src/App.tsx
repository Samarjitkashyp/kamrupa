import { useCallback, useEffect, useState } from 'react';
import { postsApi } from './api/client';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AuthScreen } from './components/AuthScreen';
import { EditProfileModal } from './components/EditProfileModal';
import { FriendsView } from './components/FriendsView';
import { GroupsView } from './components/GroupsView';
import { Header } from './components/Header';
import { LeftSidebar } from './components/LeftSidebar';
import { MessengerModal } from './components/MessengerModal';
import { PagesView } from './components/PagesView';
import { PhotoLightbox } from './components/PhotoLightbox';
import { PostCard } from './components/PostCard';
import { ComposerCard, PostModal } from './components/PostComposer';
import { ProfileView } from './components/ProfileView';
import { RightRail } from './components/RightRail';
import { ShareModal } from './components/ShareModal';
import { StoriesBar } from './components/StoriesBar';
import { StoryStudioModal, StoryViewerModal } from './components/StoryModals';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import type { AppView, MediaType, PostOut, StoryOut } from './types';

function parseInitialRoute(): { view: AppView; profileId: number | null } {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const profileMatch = path.match(/^\/profile\/(\d+)$/);
  if (profileMatch) {
    return { view: 'profile', profileId: Number(profileMatch[1]) };
  }
  if (path === '/reels') return { view: 'reel', profileId: null };
  if (path === '/friends') return { view: 'friends', profileId: null };
  if (path === '/saved') return { view: 'saved', profileId: null };
  if (path === '/dashboard') return { view: 'dashboard', profileId: null };
  if (path === '/pages') return { view: 'pages', profileId: null };
  if (path === '/groups') return { view: 'groups', profileId: null };
  return { view: 'all', profileId: null };
}

function routePathFor(view: AppView, profileId: number | null): string {
  if (view === 'profile' && profileId) return `/profile/${profileId}`;
  if (view === 'reel') return '/reels';
  if (view === 'friends') return '/friends';
  if (view === 'saved') return '/saved';
  if (view === 'dashboard') return '/dashboard';
  if (view === 'pages') return '/pages';
  if (view === 'groups') return '/groups';
  return '/';
}

function KamrupaApp() {
  const { currentUser, loading } = useAuth();
  const { showToast } = useToast();

  const initialRoute = parseInitialRoute();
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [profileUserId, setProfileUserId] = useState<number | null>(initialRoute.profileId);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);

  const [posts, setPosts] = useState<PostOut[]>([]);
  const [stories, setStories] = useState<StoryOut[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Modals
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [postModalMode, setPostModalMode] = useState<MediaType>('text');
  const [editingPost, setEditingPost] = useState<PostOut | null>(null);
  const [pageContext, setPageContext] = useState<{ id: number; name: string } | null>(null);
  const [groupContext, setGroupContext] = useState<{ id: number; name: string } | null>(null);

  const [sharePost, setSharePost] = useState<PostOut | null>(null);
  const [storyStudioOpen, setStoryStudioOpen] = useState(false);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [chatPartnerId, setChatPartnerId] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadStories = useCallback(async () => {
    if (!currentUser) return;
    try {
      const list = await postsApi.listStories();
      setStories(list);
    } catch {
      // ignore
    }
  }, [currentUser]);

  const loadFeed = useCallback(async () => {
    if (!currentUser) return;
    if (activeView !== 'all' && activeView !== 'reel' && activeView !== 'saved') return;
    setFeedLoading(true);
    try {
      if (activeView === 'saved') {
        const saved = await postsApi.getSaved();
        setPosts(saved);
      } else {
        const feed = await postsApi.getFeed({
          hashtag: activeHashtag || undefined,
          reels_only: activeView === 'reel',
          limit: 50,
        });
        setPosts(feed);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load feed', true);
    } finally {
      setFeedLoading(false);
    }
  }, [currentUser, activeView, activeHashtag, showToast]);

  useEffect(() => {
    if (!currentUser) return;
    void loadStories();
    void loadFeed();
  }, [currentUser, loadStories, loadFeed]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseInitialRoute();
      setActiveView(next.view);
      setProfileUserId(next.profileId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0f2f5]">
        <div className="w-12 h-12 rounded-2xl ig-fb-grad text-white font-extrabold text-2xl flex items-center justify-center animate-pulse">
          K
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen />;
  }

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    const nextProfileId = view === 'profile' ? profileUserId : null;
    if (view !== 'profile') {
      setProfileUserId(null);
    }
    const targetPath = routePathFor(view, nextProfileId);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  };

  const handleOpenProfile = (userId: number) => {
    setProfileUserId(userId);
    setActiveView('profile');
    const targetPath = routePathFor('profile', userId);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openNewPostModal = (
    mode: MediaType,
    pCtx: { id: number; name: string } | null = null,
    gCtx: { id: number; name: string } | null = null,
  ) => {
    setEditingPost(null);
    setPostModalMode(mode);
    setPageContext(pCtx);
    setGroupContext(gCtx);
    setPostModalOpen(true);
  };

  const openEditPostModal = (post: PostOut) => {
    setEditingPost(post);
    setPostModalMode(post.media_type);
    setPageContext(null);
    setGroupContext(null);
    setPostModalOpen(true);
  };

  const handlePostSaved = (savedPost: PostOut, isEdit: boolean) => {
    if (isEdit) {
      setPosts((prev) => prev.map((p) => (p.id === savedPost.id ? savedPost : p)));
    } else if (
      activeView !== 'reel' ||
      savedPost.media_type === 'reel' ||
      savedPost.media_type === 'video'
    ) {
      setPosts((prev) => [savedPost, ...prev]);
    }
    setRefreshSignal((s) => s + 1);
  };

  const isProfileView = activeView === 'profile';
  const isWideView =
    activeView === 'dashboard' || activeView === 'pages' || activeView === 'groups';

  return (
    <div className="min-h-screen flex flex-col bg-[#f0f2f5]">
      <Header
        activeView={activeView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigate={handleNavigate}
        onOpenProfile={handleOpenProfile}
        onOpenStoryStudio={() => setStoryStudioOpen(true)}
        onOpenMessenger={() => {
          setChatPartnerId(null);
          setMessengerOpen(true);
        }}
      />

      {isProfileView ? (
        <main className="flex-1 pt-4">
          <ProfileView
            userId={profileUserId ?? currentUser.id}
            onOpenProfile={handleOpenProfile}
            onOpenEditProfile={() => setEditProfileOpen(true)}
            onOpenStoryStudio={() => setStoryStudioOpen(true)}
            onOpenComposer={(mode) => openNewPostModal(mode)}
            onOpenLightbox={setLightboxUrl}
            onSharePost={setSharePost}
            onEditPost={openEditPostModal}
            onOpenChatWith={(uid) => {
              setChatPartnerId(uid);
              setMessengerOpen(true);
            }}
            refreshSignal={refreshSignal}
          />
        </main>
      ) : (
        <div className="max-w-[1440px] w-full mx-auto px-2 sm:px-4 pt-4 pb-10 grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
          <LeftSidebar
            activeView={activeView}
            onNavigate={handleNavigate}
            onOpenProfile={handleOpenProfile}
            onOpenSettings={() => setEditProfileOpen(true)}
          />

          <main
            className={
              isWideView
                ? 'lg:col-span-9 w-full space-y-4'
                : 'lg:col-span-6 w-full max-w-[600px] mx-auto space-y-4'
            }
          >
            {(activeView === 'all' || activeView === 'reel' || activeView === 'saved') && (
              <>
                {activeView === 'all' && (
                  <>
                    <StoriesBar
                      stories={stories}
                      onOpenStudio={() => setStoryStudioOpen(true)}
                      onViewStory={(idx) => setStoryViewerIndex(idx)}
                    />
                    <ComposerCard onOpenModal={(mode) => openNewPostModal(mode)} />
                  </>
                )}

                {activeView === 'saved' && (
                  <div className="fb-card p-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-[#050505]">Saved Posts</h2>
                      <p className="text-xs text-[#65676b]">
                        Posts you bookmarked for later
                      </p>
                    </div>
                  </div>
                )}

                {activeView === 'reel' && (
                  <div className="fb-card p-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-[#050505]">Reels & Videos</h2>
                      <p className="text-xs text-[#65676b]">Short videos and reels</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openNewPostModal('reel')}
                      className="px-3.5 py-1.5 rounded-lg bg-[#1877f2] text-white text-xs font-semibold"
                    >
                      Create Reel
                    </button>
                  </div>
                )}

                {activeHashtag && (
                  <div className="fb-card px-4 py-2.5 flex items-center justify-between text-sm">
                    <span>
                      Filtering by <strong className="text-[#1877f2]">#{activeHashtag}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveHashtag(null)}
                      className="text-xs font-semibold text-[#65676b] hover:underline"
                    >
                      Clear filter
                    </button>
                  </div>
                )}

                {feedLoading && posts.length === 0 ? (
                  <div className="fb-card p-8 text-center text-sm text-[#65676b]">
                    Loading feed...
                  </div>
                ) : posts.length === 0 ? (
                  <div className="fb-card p-8 text-center text-sm text-[#65676b]">
                    No posts to display yet.
                  </div>
                ) : (
                  posts.map((p) => (
                    <PostCard
                      key={p.id}
                      post={p}
                      onOpenProfile={handleOpenProfile}
                      onSelectHashtag={(tag) => {
                        setActiveHashtag(tag);
                        setActiveView('all');
                      }}
                      onOpenLightbox={setLightboxUrl}
                      onShare={setSharePost}
                      onEdit={openEditPostModal}
                      onDeleted={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                      onHidden={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
                      onUpdated={(upd) =>
                        setPosts((prev) => prev.map((x) => (x.id === upd.id ? upd : x)))
                      }
                    />
                  ))
                )}
              </>
            )}

            {activeView === 'friends' && (
              <FriendsView
                onOpenProfile={handleOpenProfile}
                onOpenChatWith={(uid) => {
                  setChatPartnerId(uid);
                  setMessengerOpen(true);
                }}
              />
            )}

            {activeView === 'dashboard' && <AnalyticsDashboard />}

            {activeView === 'pages' && (
              <PagesView
                onOpenProfile={handleOpenProfile}
                onOpenLightbox={setLightboxUrl}
                onSharePost={setSharePost}
                onEditPost={openEditPostModal}
                onOpenPageComposer={(page, mode) => openNewPostModal(mode, page, null)}
                refreshSignal={refreshSignal}
              />
            )}

            {activeView === 'groups' && (
              <GroupsView
                onOpenProfile={handleOpenProfile}
                onOpenLightbox={setLightboxUrl}
                onSharePost={setSharePost}
                onEditPost={openEditPostModal}
                onOpenGroupComposer={(group, mode) => openNewPostModal(mode, null, group)}
                refreshSignal={refreshSignal}
              />
            )}
          </main>

          {!isWideView && (
            <RightRail
              searchQuery={searchQuery}
              activeHashtag={activeHashtag}
              onSelectHashtag={(tag) => {
                setActiveHashtag(tag);
                setActiveView('all');
              }}
              onOpenProfile={handleOpenProfile}
            />
          )}
        </div>
      )}

      {/* Global Modals */}
      <PostModal
        open={postModalOpen}
        initialMode={postModalMode}
        editingPost={editingPost}
        pageContext={pageContext}
        groupContext={groupContext}
        onClose={() => setPostModalOpen(false)}
        onSaved={handlePostSaved}
      />

      <ShareModal
        post={sharePost}
        onClose={() => setSharePost(null)}
        onShared={(newPost) => {
          setPosts((prev) => [newPost, ...prev]);
          setRefreshSignal((s) => s + 1);
        }}
      />

      <StoryStudioModal
        open={storyStudioOpen}
        onClose={() => setStoryStudioOpen(false)}
        onCreated={() => void loadStories()}
      />

      <StoryViewerModal
        stories={stories}
        initialIndex={storyViewerIndex}
        onClose={() => setStoryViewerIndex(null)}
        onUpdated={() => void loadStories()}
      />

      <EditProfileModal
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        onSaved={() => setRefreshSignal((s) => s + 1)}
      />

      <MessengerModal
        open={messengerOpen}
        initialPartnerId={chatPartnerId}
        onClose={() => setMessengerOpen(false)}
      />

      <PhotoLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <KamrupaApp />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
