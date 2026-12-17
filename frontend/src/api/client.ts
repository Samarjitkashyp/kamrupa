import type {
  CommentOut,
  ConversationOut,
  DashboardAnalytics,
  GroupMemberOut,
  GroupOut,
  HashtagCount,
  MessageOut,
  NotificationOut,
  PageOut,
  PostCreate,
  PostOut,
  ReactionType,
  RegisterPayload,
  StoryOut,
  UserBrief,
  UserMe,
  UserProfileOut,
  UserPublic,
  UserUpdate,
  Visibility,
} from '../types';

const TOKEN_KEY = 'kamrupa_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !(options.body instanceof URLSearchParams) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const detail =
      (typeof data === 'object' && data !== null && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : null) || `Request failed (${res.status})`;
    throw new Error(detail);
  }

  return data as T;
}

export async function uploadMediaFile(
  file: File,
): Promise<{ url: string; media_type: 'image' | 'video' }> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<{ url: string; media_type: 'image' | 'video' }>(
    '/api/v1/posts/upload',
    {
      method: 'POST',
      body: form,
    },
  );
}

export const authApi = {
  login: async (username: string, password: string): Promise<{ access_token: string }> => {
    const body = new URLSearchParams();
    body.set('username', username);
    body.set('password', password);
    return apiFetch<{ access_token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body,
    });
  },
  register: (payload: RegisterPayload): Promise<UserMe> =>
    apiFetch<UserMe>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadAvatar: async (file: File): Promise<{ url: string }> => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<{ url: string }>('/api/v1/auth/upload-avatar', {
      method: 'POST',
      body: form,
    });
  },
};

export const usersApi = {
  me: (): Promise<UserMe> => apiFetch<UserMe>('/api/v1/users/me'),
  updateMe: (payload: UserUpdate): Promise<UserMe> =>
    apiFetch<UserMe>('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAvatar: (): Promise<UserMe> =>
    apiFetch<UserMe>('/api/v1/users/me/avatar', { method: 'DELETE' }),
  deleteCover: (): Promise<UserMe> =>
    apiFetch<UserMe>('/api/v1/users/me/cover', { method: 'DELETE' }),
  discover: (q?: string): Promise<UserPublic[]> => {
    const params = new URLSearchParams();
    if (q?.trim()) params.set('q', q.trim());
    params.set('limit', '12');
    return apiFetch<UserPublic[]>(`/api/v1/users/discover?${params.toString()}`);
  },
  getProfile: (userId: number): Promise<UserProfileOut> =>
    apiFetch<UserProfileOut>(`/api/v1/users/${userId}/profile`),
  follow: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/${userId}/follow`, { method: 'POST' }),
  unfollow: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/${userId}/follow`, { method: 'DELETE' }),
  listFriends: (): Promise<UserBrief[]> =>
    apiFetch<UserBrief[]>('/api/v1/users/friends'),
  listFriendRequests: (): Promise<UserBrief[]> =>
    apiFetch<UserBrief[]>('/api/v1/users/friend-requests'),
  listSentFriendRequests: (): Promise<UserBrief[]> =>
    apiFetch<UserBrief[]>('/api/v1/users/friend-requests/sent'),
  sendFriendRequest: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/${userId}/friend-request`, { method: 'POST' }),
  acceptFriendRequest: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/friend-requests/${userId}/accept`, { method: 'POST' }),
  removeFriendship: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/friend-requests/${userId}`, { method: 'DELETE' }),
  listBlocked: (): Promise<UserBrief[]> =>
    apiFetch<UserBrief[]>('/api/v1/users/blocked'),
  blockUser: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/${userId}/block`, { method: 'POST' }),
  unblockUser: (userId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/users/${userId}/block`, { method: 'DELETE' }),
};

export const postsApi = {
  getFeed: (params?: {
    hashtag?: string;
    page_id?: number;
    group_id?: number;
    reels_only?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<PostOut[]> => {
    const sp = new URLSearchParams();
    if (params?.hashtag) sp.set('hashtag', params.hashtag);
    if (params?.page_id !== undefined) sp.set('page_id', String(params.page_id));
    if (params?.group_id !== undefined) sp.set('group_id', String(params.group_id));
    if (params?.reels_only) sp.set('reels_only', 'true');
    if (params?.limit !== undefined) sp.set('limit', String(params.limit));
    if (params?.offset !== undefined) sp.set('offset', String(params.offset));
    const qs = sp.toString();
    return apiFetch<PostOut[]>(`/api/v1/posts/feed${qs ? `?${qs}` : ''}`);
  },
  getSaved: (): Promise<PostOut[]> =>
    apiFetch<PostOut[]>('/api/v1/posts/saved'),
  toggleSave: (postId: number): Promise<{ post_id: number; saved: boolean }> =>
    apiFetch(`/api/v1/posts/${postId}/save`, { method: 'POST' }),
  create: (payload: PostCreate): Promise<PostOut> =>
    apiFetch<PostOut>('/api/v1/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (
    postId: number,
    payload: { caption?: string | null; visibility?: Visibility },
  ): Promise<PostOut> =>
    apiFetch<PostOut>(`/api/v1/posts/${postId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  delete: (postId: number): Promise<void> =>
    apiFetch<void>(`/api/v1/posts/${postId}`, { method: 'DELETE' }),
  share: (
    postId: number,
    payload: { caption?: string | null; visibility: Visibility },
  ): Promise<PostOut> =>
    apiFetch<PostOut>(`/api/v1/posts/${postId}/share`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  react: (postId: number, type: ReactionType): Promise<unknown> =>
    apiFetch(`/api/v1/posts/${postId}/react`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    }),
  unreact: (postId: number): Promise<unknown> =>
    apiFetch(`/api/v1/posts/${postId}/react`, { method: 'DELETE' }),
  listComments: (postId: number): Promise<CommentOut[]> =>
    apiFetch<CommentOut[]>(`/api/v1/posts/${postId}/comments`),
  addComment: (
    postId: number,
    text: string,
    parentId?: number | null,
  ): Promise<CommentOut> =>
    apiFetch<CommentOut>(`/api/v1/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text, parent_id: parentId ?? null }),
    }),
  getTrendingHashtags: (): Promise<HashtagCount[]> =>
    apiFetch<HashtagCount[]>('/api/v1/posts/trending-hashtags?limit=10'),
  getAnalytics: (): Promise<DashboardAnalytics> =>
    apiFetch<DashboardAnalytics>('/api/v1/posts/dashboard/analytics'),
  listStories: (): Promise<StoryOut[]> =>
    apiFetch<StoryOut[]>('/api/v1/posts/stories'),
  createStory: (payload: { media_url: string; caption?: string | null }): Promise<StoryOut> =>
    apiFetch<StoryOut>('/api/v1/posts/stories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reactToStory: (storyId: number, type: ReactionType): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/posts/stories/${storyId}/react`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    }),
  toggleStoryHighlight: (storyId: number): Promise<StoryOut> =>
    apiFetch<StoryOut>(`/api/v1/posts/stories/${storyId}/highlight`, {
      method: 'POST',
    }),
};

export const communitiesApi = {
  listPages: (): Promise<PageOut[]> => apiFetch<PageOut[]>('/api/v1/pages'),
  createPage: (payload: {
    name: string;
    category: string;
    description?: string | null;
    avatar_url?: string | null;
    cover_url?: string | null;
  }): Promise<PageOut> =>
    apiFetch<PageOut>('/api/v1/pages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePage: (
    pageId: number,
    payload: {
      name?: string;
      category?: string;
      description?: string | null;
      avatar_url?: string | null;
      cover_url?: string | null;
    },
  ): Promise<PageOut> =>
    apiFetch<PageOut>(`/api/v1/pages/${pageId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deletePage: (pageId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/pages/${pageId}`, { method: 'DELETE' }),
  followPage: (pageId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/pages/${pageId}/follow`, { method: 'POST' }),
  unfollowPage: (pageId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/pages/${pageId}/follow`, { method: 'DELETE' }),

  listGroups: (): Promise<GroupOut[]> => apiFetch<GroupOut[]>('/api/v1/groups'),
  createGroup: (payload: {
    name: string;
    category?: string | null;
    description?: string | null;
    avatar_url?: string | null;
    cover_url?: string | null;
    is_private: boolean;
  }): Promise<GroupOut> =>
    apiFetch<GroupOut>('/api/v1/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGroup: (
    groupId: number,
    payload: {
      name?: string;
      category?: string | null;
      description?: string | null;
      avatar_url?: string | null;
      cover_url?: string | null;
      is_private?: boolean;
    },
  ): Promise<GroupOut> =>
    apiFetch<GroupOut>(`/api/v1/groups/${groupId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteGroup: (groupId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/groups/${groupId}`, { method: 'DELETE' }),
  joinGroup: (groupId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/groups/${groupId}/join`, { method: 'POST' }),
  leaveGroup: (groupId: number): Promise<{ detail: string }> =>
    apiFetch(`/api/v1/groups/${groupId}/leave`, { method: 'DELETE' }),
  listGroupMembers: (groupId: number): Promise<GroupMemberOut[]> =>
    apiFetch<GroupMemberOut[]>(`/api/v1/groups/${groupId}/members`),
};

export const chatApi = {
  listConversations: (): Promise<ConversationOut[]> =>
    apiFetch<ConversationOut[]>('/api/v1/messages/conversations'),
  getThread: (userId: number): Promise<MessageOut[]> =>
    apiFetch<MessageOut[]>(`/api/v1/messages/${userId}`),
  send: (payload: {
    receiver_id: number;
    text?: string | null;
    media_url?: string | null;
  }): Promise<MessageOut> =>
    apiFetch<MessageOut>('/api/v1/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const notificationsApi = {
  list: (): Promise<NotificationOut[]> =>
    apiFetch<NotificationOut[]>('/api/v1/notifications'),
  markAllRead: (): Promise<{ detail: string }> =>
    apiFetch('/api/v1/notifications/read-all', { method: 'POST' }),
};
