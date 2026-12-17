export type MediaType = 'text' | 'image' | 'video' | 'reel';
export type Visibility = 'public' | 'friends' | 'only_me';
export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

export interface UserPublic {
  id: number;
  username: string;
  full_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  work: string | null;
  education: string | null;
  location: string | null;
  hometown: string | null;
  is_private: boolean;
  created_at: string;
}

export interface UserMe extends UserPublic {
  email: string;
  gender?: string | null;
  nationality?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  mobile_number?: string | null;
  postal_code?: string | null;
}

export interface RegisterPayload {
  full_name: string;
  username?: string;
  email: string;
  password: string;
  avatar_url?: string | null;
  gender?: string;
  nationality?: string;
  city?: string;
  state?: string;
  country?: string;
  mobile_number?: string;
  postal_code?: string;
}

export interface UserUpdate {
  full_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  work?: string | null;
  education?: string | null;
  location?: string | null;
  hometown?: string | null;
  is_private?: boolean;
}

export interface UserBrief {
  id: number;
  username: string;
  full_name: string | null;
  avatar_url?: string | null;
}

export type FriendshipStatus = 'none' | 'friends' | 'request_sent' | 'request_received';

export interface StoryOut {
  id: number;
  user_id: number;
  author_username: string | null;
  media_url: string;
  caption: string | null;
  is_highlighted: boolean;
  created_at: string;
  expires_at: string;
}

export interface UserProfileOut {
  user: UserPublic;
  followers_count: number;
  following_count: number;
  posts_count: number;
  is_following: boolean;
  is_follow_pending?: boolean;
  friendship_status?: FriendshipStatus;
  highlights: StoryOut[];
  photos: string[];
}

export interface PostOut {
  id: number;
  user_id: number;
  caption: string | null;
  media_url: string | null;
  media_type: MediaType;
  visibility: Visibility;
  created_at: string;
  author: UserPublic | null;
  reactions_count: number;
  reaction_counts: Record<string, number>;
  my_reaction: ReactionType | null;
  comments_count: number;
  shares_count: number;
  is_saved: boolean;
  shared_post: PostOut | null;
  page_id: number | null;
  group_id: number | null;
  page_name: string | null;
  group_name: string | null;
}

export interface PostCreate {
  caption?: string | null;
  media_url?: string | null;
  media_type?: MediaType;
  visibility?: Visibility;
  page_id?: number | null;
  group_id?: number | null;
}

export interface CommentOut {
  id: number;
  post_id: number;
  user_id: number;
  parent_id: number | null;
  text: string;
  created_at: string;
}

export interface PageOut {
  id: number;
  owner_id: number;
  name: string;
  category: string;
  description: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  followers_count: number;
  is_following: boolean;
  created_at: string;
}

export interface GroupOut {
  id: number;
  owner_id: number;
  name: string;
  category: string | null;
  description: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  is_private: boolean;
  members_count: number;
  is_member: boolean;
  created_at: string;
}

export interface GroupMemberOut {
  user_id: number;
  username: string;
  full_name: string | null;
  role: string;
}

export interface NotificationOut {
  id: number;
  type: string;
  actor_username: string;
  text: string;
  is_read: boolean;
  created_at: string;
}

export interface MessageOut {
  id: number;
  sender_id: number;
  receiver_id: number;
  text: string | null;
  media_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ConversationOut {
  user_id: number;
  username: string;
  full_name: string | null;
  last_message: string;
  created_at: string;
}

export interface HashtagCount {
  tag: string;
  count: number;
}

export interface AnalyticsBucket {
  label: string;
  count: number;
}

export interface AnalyticsLocationBucket {
  location: string;
  count: number;
}

export interface LikeActivityItem {
  user_id: number;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  reaction_type: ReactionType;
  post_id: number;
  post_caption: string;
  created_at: string;
}

export interface CommentActivityItem {
  user_id: number;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  text: string;
  post_id: number;
  post_caption: string;
  created_at: string;
}

export interface ShareActivityItem {
  user_id: number;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  share_caption: string | null;
  post_id: number;
  post_caption: string;
  created_at: string;
}

export interface DashboardAnalytics {
  summary: {
    total_posts: number;
    total_views: number;
    total_likes: number;
    total_comments: number;
    total_shares: number;
  };
  views_daily: AnalyticsBucket[];
  views_weekly: AnalyticsBucket[];
  views_monthly: AnalyticsBucket[];
  views_by_location: AnalyticsLocationBucket[];
  likes_activity: LikeActivityItem[];
  comments_activity: CommentActivityItem[];
  shares_activity: ShareActivityItem[];
}

export type AppView =
  | 'all'
  | 'reel'
  | 'friends'
  | 'saved'
  | 'dashboard'
  | 'pages'
  | 'groups'
  | 'profile';
