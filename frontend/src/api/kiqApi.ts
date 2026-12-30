const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export type ModerationAppeal = { id: number; user_id: number; author_name: string; author_email: string; username: string | null; video_id: number | null; subject: string; message: string; status: 'pending' | 'resolved' | 'rejected'; response: string | null; created_at: string; reviewed_at: string | null; };
export type AuthorSanction = { id: number; user_id: number; actor_id: number; reason: string; starts_at: string; expires_at: string | null; revoked_at: string | null; };

export type CommentReport = { id: number; comment_id: number; video_id: number; reporter_id: number; reason: string; details: string; status: string; comment_body: string; author_name: string; created_at: string; };

export type ChannelLink = { kind: 'youtube' | 'telegram' | 'vk' | 'tiktok' | 'twitch' | 'rutube' | 'boosty' | 'discord' | 'website' | 'other'; title: string; url: string };

export type PublicProfile = {
  id: number;
  username: string | null;
  display_name: string;
  bio: string | null;
  avatar_url: string;
  banner_url: string;
  youtube_url: string;
  telegram_url: string;
  social_links: ChannelLink[];
  created_at: string;
  author_status: 'regular' | 'trusted';
  is_trusted: boolean;
};

export type MeProfile = PublicProfile & {
  email: string;
  is_verified: boolean;
  role?: string;
  is_banned?: boolean;
  author_setup_complete: boolean;
  trusted_until?: string | null;
};


export type AuthorSummary = {
  id: number;
  username: string | null;
  display_name: string;
  avatar_url: string;
  bio?: string | null;
  is_trusted: boolean;
};

export type VideoItem = {
  id: number;
  public_uuid: string;
  title: string;
  description: string | null;
  video_url: string;
  stream_url?: string;
  quality_urls?: Record<string, string>;
  preview_urls?: Record<string, string>;
  thumbnail_url: string;
  duration: string;
  views_count: number;
  status: 'processing' | 'pending' | 'ready' | 'rejected' | 'error';
  visibility: 'public' | 'unlisted' | 'private';
  age_rating: 'unrated' | '0+' | '12+' | '16+' | '18+';
  series_title: string;
  season_number: number;
  episode_number: number;
  moderation_reason: string;
  moderated_at?: string | null;
  created_at: string;
  author: AuthorSummary;
};

export type PlatformSettings = {
  uploads_enabled: boolean;
  registration_enabled: boolean;
  trusted_applications_enabled: boolean;
  updated_at: string;
};
export type AuditEntry = { id: number; actor_id: number; action: string; target_id: number | null; details: string; created_at: string };
export type TrustedAuthorCode = { id: number; code_prefix: string; label: string; created_by: number; created_at: string; expires_at?: string | null; used_by?: number | null; used_at?: string | null; revoked_at?: string | null; code?: string };
export type TrustedAuthorApplicationVideo = {
  id: number;
  title: string;
  thumbnail_url: string;
  video_url: string;
  duration: string;
  status: 'processing' | 'pending' | 'ready' | 'rejected' | 'error';
  visibility: 'public' | 'unlisted' | 'private';
};

export type TrustedAuthorApplication = {
  id: number;
  user_id: number;
  about: string;
  original_content: boolean;
  agrees_rules: boolean;
  review_videos: TrustedAuthorApplicationVideo[];
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
  review_note: string;
  display_name: string;
  username?: string | null;
  email: string;
  avatar_url: string;
};
export type VideoComment = { id: number; user_id: number; body: string; author_name: string; avatar_url: string; is_trusted: boolean; created_at: string };

export type CreateVideoPayload = {
  title: string;
  description?: string;
  video_url: string;
  thumbnail_url?: string;
  duration?: string;
  visibility?: 'public' | 'unlisted' | 'private';
  age_rating: VideoItem['age_rating'];
  series_title?: string;
  season_number?: number;
  episode_number?: number;
};

export type LikeStatus = {
  count: number;
  is_liked: boolean;
};

export type DislikeStatus = {
  count: number;
  is_disliked: boolean;
};

export type FollowStatus = {
  followers_count: number;
  following_count: number;
  is_following: boolean;
  is_followed_by: boolean;
};

export type FollowUser = {
  id: number;
  username: string | null;
  display_name: string;
  avatar_url: string;
  bio: string | null;
  is_trusted: boolean;
  is_following: boolean;
};

export type FollowListResponse = {
  items: FollowUser[];
  total_count: number;
  page: number;
  limit: number;
};

export type PlaylistVideoItem = {
  video_id: number;
  public_uuid: string;
  position: number;
  title: string;
  thumbnail_url: string;
  duration: string;
  views_count: number;
  author_name: string;
  author_is_trusted: boolean;
};

export type PlaylistItem = {
  id: number;
  user_id: number;
  title: string;
  description: string | null;
  thumbnail_url: string;
  is_public: boolean;
  video_count: number;
  created_at: string;
  videos?: PlaylistVideoItem[];
};

export type CreatePlaylistPayload = {
  title: string;
  description?: string;
  thumbnail_url?: string;
  is_public?: boolean;
};

export type UpdatePlaylistPayload = {
  title?: string;
  description?: string;
  thumbnail_url?: string;
  is_public?: boolean;
};

type TokenResponse = {
  access_token: string;
  expires_in: number;
};

type ApiErrorBody = {
  error?: string;
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const getAccessToken = () => accessToken;

const saveAccessToken = (token: string) => {
  accessToken = token;
};

const clearAccessToken = () => {
  accessToken = null;
};

const readError = async (response: Response) => {
  try {
    const body = await response.json() as ApiErrorBody;
    return body.error || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
};

const refreshAccessToken = () => {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    if (!response.ok) {
      clearAccessToken();
      return false;
    }

    const tokens = await response.json() as TokenResponse;
    saveAccessToken(tokens.access_token);
    return true;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
};

const request = async <T>(path: string, init: RequestInit = {}, retry = true, parser?: (response: Response) => Promise<T>): Promise<T> => {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshAccessToken()) return request<T>(path, init, false, parser);
  }

  if (!response.ok) throw new ApiError(response.status, await readError(response));
  if (response.status === 204) return undefined as T;
  if (parser) return parser(response);
  return response.json() as Promise<T>;
};

const acceptTokens = (tokens: TokenResponse) => {
  saveAccessToken(tokens.access_token);
  return tokens;
};

export const kiqApi = {
  // ── Auth ─────────────────────────────────────────────────────────────────

  register(email: string, password: string) {
    return request<{ message: string; code?: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async verifyEmail(email: string, code: string) {
    const tokens = await request<TokenResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
    return acceptTokens(tokens);
  },

  resendVerification(email: string) {
    return request<{ message: string; code?: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  login(email: string, password: string) {
    return request<{ message: string; code?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async verifyLoginOTP(email: string, code: string) {
    const tokens = await request<TokenResponse>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
    return acceptTokens(tokens);
  },

  requestPasswordReset(email: string) {
    return request<{ message: string }>('/auth/password-reset/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  confirmPasswordReset(email: string, code: string, password: string) {
    return request<{ message: string }>('/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify({ email, code, password }),
    });
  },

  // ── Users / Profiles ────────────────────────────────────────────────────

  me() {
    return request<MeProfile>('/users/me');
  },

  publicProfile(username: string) {
    return request<PublicProfile>(`/users/by-username/${encodeURIComponent(username)}`, {}, false);
  },

  getAuthors(limit = 100) {
    return request<AuthorSummary[]>(`/users?limit=${limit}`, {}, false);
  },

  updateProfile(profile: {
    username?: string;
    display_name?: string;
    bio?: string;
    avatar_url?: string;
    banner_url?: string;
    youtube_url?: string;
    telegram_url?: string;
    social_links?: ChannelLink[];
  }) {
    return request<MeProfile>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
  },

  completeRegularAuthorSetup() {
    return request<{ author_status: 'regular'; author_setup_complete: boolean }>('/authors/setup/regular', { method: 'POST', body: '{}' });
  },

  redeemTrustedAuthorCode(code: string) {
    return request<{ author_status: 'trusted'; author_setup_complete: boolean; is_trusted: boolean }>('/authors/trusted/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  getTrustedAuthorApplication() {
    return request<{ application: TrustedAuthorApplication | null }>('/authors/trusted/application');
  },

  createTrustedAuthorApplication(payload: { about: string; original_content: boolean; agrees_rules: boolean; video_ids: [number, number] }) {
    return request<TrustedAuthorApplication>('/authors/trusted/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // ── Follows / Subscriptions ──────────────────────────────────────────────

  followStatus(userId: number) {
    return request<FollowStatus>(`/users/${userId}/follow-status`, {}, false);
  },

  follow(userId: number) {
    return request<{ message: string }>(`/users/${userId}/follow`, { method: 'POST', body: '{}' });
  },

  unfollow(userId: number) {
    return request<{ message: string }>(`/users/${userId}/follow`, { method: 'DELETE' });
  },

  getFollowers(userId: number, page = 1, limit = 20) {
    return request<FollowListResponse>(`/users/${userId}/followers?page=${page}&limit=${limit}`, {}, false);
  },

  getFollowing(userId: number, page = 1, limit = 20) {
    return request<FollowListResponse>(`/users/${userId}/following?page=${page}&limit=${limit}`, {}, false);
  },

  // ── Uploads ──────────────────────────────────────────────────────────────

  uploadImage(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return request<{ url: string }>('/uploads/image', {
      method: 'POST',
      body: formData,
    });
  },

  uploadAvatar(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return request<{
      url: string;
      variants: Record<'64' | '128' | '256' | '512', string>;
    }>('/uploads/avatar', {
      method: 'POST',
      body: formData,
    });
  },

  fetchDraftVideo(url: string) {
    return request<Blob>(
      `/uploads/video-draft?url=${encodeURIComponent(url)}`,
      {},
      true,
      (response) => response.blob(),
    );
  },

  async uploadVideo(file: File, onProgress?: (percent: number) => void, onTransferComplete?: () => void) {
    await request<MeProfile>('/users/me');
    return new Promise<{ url: string; processing: boolean; thumbnail_url?: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/uploads/video`);
      xhr.withCredentials = true;
      xhr.timeout = 10 * 60 * 1000;
      xhr.ontimeout = () => reject(new ApiError(408, 'Время загрузки истекло. Попробуйте ещё раз.'));
      xhr.upload.onload = () => onTransferComplete?.();

      const token = getAccessToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText) as { url: string; processing: boolean; thumbnail_url?: string };
            resolve(data);
          } catch {
            reject(new ApiError(500, 'Сервер вернул некорректный результат загрузки'));
          }
        } else {
          try {
            const errData = JSON.parse(xhr.responseText) as { error?: string };
            reject(new ApiError(xhr.status, errData.error || `Upload failed (status ${xhr.status})`));
          } catch {
            reject(new ApiError(xhr.status, `Upload failed (status ${xhr.status})`));
          }
        }
      };

      xhr.onerror = () => {
        reject(new ApiError(0, 'Сетевая ошибка при загрузке видео'));
      };

      const formData = new FormData();
      formData.append('file', file);
      xhr.send(formData);
    });
  },

  // ── Videos ───────────────────────────────────────────────────────────────

  createVideo(payload: CreateVideoPayload) {
    return request<VideoItem>('/videos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getVideos(sort: 'new' | 'popular' | 'old' = 'new', limit = 50, search = '') {
    return request<VideoItem[]>(`/videos?sort=${sort}&limit=${limit}&search=${encodeURIComponent(search)}`, {}, false);
  },

  resolveVideoUUID(uuid: string) {
    return request<{ id: number }>(`/videos/resolve/${encodeURIComponent(uuid)}`);
  },

  getVideoById(id: number) {
    return request<VideoItem>(`/videos/${id}`);
  },

  registerVideoView(id: number) {
    return request<{ views_count: number }>(`/videos/${id}/view`, { method: 'POST' });
  },

  updateVideoDetails(id: number, title: string, description: string, thumbnailUrl: string | undefined, ageRating: VideoItem['age_rating'], seriesTitle: string, seasonNumber: number, episodeNumber: number) {
    return request<VideoItem>(`/videos/${id}/details`, { method: 'PATCH', body: JSON.stringify({ title, description, thumbnail_url: thumbnailUrl, age_rating: ageRating, series_title: seriesTitle, season_number: seasonNumber, episode_number: episodeNumber }) });
  },

  updateVideoVisibility(id: number, visibility: VideoItem['visibility']) {
    return request<VideoItem>(`/videos/${id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility }),
    });
  },

  fetchPrivateVideo(id: number) {
    return request<Blob>(`/videos/${id}/file`, {}, true, (response) => response.blob());
  },
  getVideoComments(id: number, before = 0) { return request<VideoComment[]>(`/videos/${id}/comments?before=${before}`, {}, false); },
  addVideoComment(id: number, body: string) { return request<{message: string}>(`/videos/${id}/comments`, { method:'POST', body:JSON.stringify({body}) }); },
  deleteVideoComment(id: number) { return request<void>(`/comments/${id}`, { method:'DELETE' }); },
  reportComment(id: number, reason: string, details: string) { return request<{message: string}>(`/comments/${id}/reports`, { method: 'POST', body: JSON.stringify({reason, details}) }); },
  adminCommentReports() { return request<CommentReport[]>('/comment-reports'); },
  adminReviewCommentReport(id: number, action: 'dismiss' | 'delete') { return request<{message: string}>(`/comment-reports/${id}/review`, { method: 'POST', body: JSON.stringify({action}) }); },

  getUserVideos(username: string) {
    return request<VideoItem[]>(`/users/by-username/${encodeURIComponent(username)}/videos`, {}, false);
  },

  getMyVideos() {
    return request<VideoItem[]>('/videos/mine');
  },

  deleteVideo(id: number) {
    return request<void>(`/videos/${id}`, {
      method: 'DELETE',
    });
  },

  // ── Likes (video) ────────────────────────────────────────────────────────

  getVideoLikeStatus(videoId: number) {
    return request<LikeStatus>(`/likes/video/${videoId}`, {}, false);
  },

  likeVideo(videoId: number) {
    return request<{ message: string }>(`/likes/video/${videoId}`, { method: 'POST' });
  },

  unlikeVideo(videoId: number) {
    return request<{ message: string }>(`/likes/video/${videoId}`, { method: 'DELETE' });
  },

  getVideoDislikeStatus(videoId: number) {
    return request<DislikeStatus>(`/dislikes/video/${videoId}`, {}, false);
  },

  dislikeVideo(videoId: number) {
    return request<{ message: string }>(`/dislikes/video/${videoId}`, { method: 'POST' });
  },

  undislikeVideo(videoId: number) {
    return request<{ message: string }>(`/dislikes/video/${videoId}`, { method: 'DELETE' });
  },

  getLikedVideoIds() {
    return request<{ ids: number[] }>('/likes/video');
  },

  // ── Recommendations ──────────────────────────────────────────────────────

  getRecommendations(limit = 20) {
    return request<VideoItem[]>(`/recommendations?limit=${limit}`, {}, false);
  },

  getRelatedVideos(videoId: number, authorId?: number, limit = 10) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (authorId) params.set('author_id', String(authorId));
    return request<VideoItem[]>(`/videos/${videoId}/related?${params.toString()}`, {}, false);
  },

  // ── Playlists ────────────────────────────────────────────────────────────

  createPlaylist(payload: CreatePlaylistPayload) {
    return request<PlaylistItem>('/playlists', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getPlaylist(id: number) {
    return request<PlaylistItem>(`/playlists/${id}`, {}, false);
  },

  getUserPlaylists(userId: number) {
    return request<PlaylistItem[]>(`/users/${userId}/playlists`, {}, false);
  },

  updatePlaylist(id: number, payload: UpdatePlaylistPayload) {
    return request<PlaylistItem>(`/playlists/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deletePlaylist(id: number) {
    return request<void>(`/playlists/${id}`, { method: 'DELETE' });
  },

  addVideoToPlaylist(playlistId: number, videoId: number) {
    return request<{ message: string }>(`/playlists/${playlistId}/videos`, {
      method: 'POST',
      body: JSON.stringify({ video_id: videoId }),
    });
  },

  removeVideoFromPlaylist(playlistId: number, videoId: number) {
    return request<void>(`/playlists/${playlistId}/videos/${videoId}`, { method: 'DELETE' });
  },

  // ── Follows ─────────────────────────────────────────────────────────────

  getUserFollowing(userId: number, page = 1, limit = 20) {
    return request<{
      items: Array<{
        id: number;
        username: string | null;
        display_name: string;
        avatar_url: string;
        bio: string | null;
        is_trusted: boolean;
        is_following: boolean;
      }>;
      total_count: number;
      page: number;
      limit: number;
    }>(`/users/${userId}/following?page=${page}&limit=${limit}`, {}, false);
  },

  getUserFollowers(userId: number, page = 1, limit = 20) {
    return request<{
      items: Array<{
        id: number;
        username: string | null;
        display_name: string;
        avatar_url: string;
        bio: string | null;
        is_trusted: boolean;
        is_following: boolean;
      }>;
      total_count: number;
      page: number;
      limit: number;
    }>(`/users/${userId}/followers?page=${page}&limit=${limit}`, {}, false);
  },

  followUser(userId: number) {
    return request<{ message: string }>(`/users/${userId}/follow`, { method: 'POST' });
  },

  unfollowUser(userId: number) {
    return request<{ message: string }>(`/users/${userId}/follow`, { method: 'DELETE' });
  },

  getFollowStatus(userId: number) {
    return request<{
      followers_count: number;
      following_count: number;
      is_following: boolean;
      is_followed_by: boolean;
    }>(`/users/${userId}/follow-status`, {}, false);
  },

  // ── Admin ───────────────────────────────────────────────────────────────

  async adminLogin(payload: { email: string; password: string }) {
    const res = await request<{
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      user: {
        id: number;
        email: string;
        username: string | null;
        display_name: string;
        role: string;
        is_banned: boolean;
        is_verified: boolean;
        author_status: 'regular' | 'trusted';
        trusted_at?: string | null;
        is_trusted: boolean;
        video_count: number;
        created_at: string;
      };
    }>('/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false);

    saveAccessToken(res.access_token);
    return res;
  },

  adminGetStats() {
    return request<{
      total_users: number;
      total_admins: number;
      banned_users: number;
      total_videos: number;
      total_views: number;
      pending_videos: number;
    }>('/admin/stats');
  },

  getPlatformSettings() { return request<PlatformSettings>('/platform/settings', {}, false); },
  adminUpdateSettings(settings: Partial<Pick<PlatformSettings, 'uploads_enabled' | 'registration_enabled' | 'trusted_applications_enabled'>>) {
    return request<PlatformSettings>('/admin/settings', { method: 'PATCH', body: JSON.stringify(settings) });
  },
  adminModerateVideo(id: number, is_blocked: boolean, reason = '') {
    return request<{ message: string }>(`/admin/videos/${id}/moderation`, { method: 'PATCH', body: JSON.stringify({ is_blocked, reason }) });
  },
  adminAudit() { return request<AuditEntry[]>('/admin/audit'); },

  adminListTrustedAuthorCodes() {
    return request<{ items: TrustedAuthorCode[] }>('/admin/trusted-author-codes');
  },

  adminCreateTrustedAuthorCode(payload: { label?: string; expires_in_days?: number }) {
    return request<TrustedAuthorCode & { code: string }>('/admin/trusted-author-codes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminUpdateTrustedAuthorCode(id: number, payload: { label?: string; expires_in_days: number }) {
    return request<TrustedAuthorCode>(`/admin/trusted-author-codes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  adminRevokeTrustedAuthorCode(id: number) {
    return request<void>(`/admin/trusted-author-codes/${id}/revoke`, { method: 'POST' });
  },

  adminDeleteTrustedAuthorCode(id: number) {
    return request<void>(`/admin/trusted-author-codes/${id}`, { method: 'DELETE' });
  },

  adminRenewTrustedAuthor(userId: number) {
    return request<{ message: string }>(`/admin/users/${userId}/renew-trusted`, { method: 'POST' });
  },

  getMyAppeals() {
    return request<{ items: ModerationAppeal[] }>('/appeals/');
  },
  createAppeal(subject: string, message: string, videoId?: number) {
    return request<void>('/appeals/', { method: 'POST', body: JSON.stringify({ subject, message, video_id: videoId || null }) });
  },
  adminListAppeals() {
    return request<{ items: ModerationAppeal[] }>('/admin/appeals');
  },
  adminDecideAppeal(id: number, decision: 'resolved' | 'rejected', response: string) {
    return request<{ status: string }>(`/admin/appeals/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision, response }) });
  },
  adminListSanctions(userId: number) {
    return request<{ items: AuthorSanction[] }>(`/admin/users/${userId}/sanctions`);
  },
  adminSuspendAuthor(userId: number, reason: string, days: 7 | 30 | 90) {
    return request<void>(`/admin/users/${userId}/sanctions`, { method: 'POST', body: JSON.stringify({ reason, days }) });
  },
  adminRevokeSanction(id: number) {
    return request<void>(`/admin/sanctions/${id}/revoke`, { method: 'POST' });
  },

  adminRevokeTrustedAuthor(userId: number) {
    return request<{ message: string }>(`/admin/users/${userId}/revoke-trusted`, { method: 'POST' });
  },

  adminListTrustedAuthorApplications(status: 'pending' | 'approved' | 'rejected' = 'pending') {
    return request<{ items: TrustedAuthorApplication[] }>(`/admin/trusted-author-applications?status=${status}`);
  },

  adminApproveTrustedAuthorApplication(id: number, note = '') {
    return request<TrustedAuthorApplication>(`/admin/trusted-author-applications/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  adminRejectTrustedAuthorApplication(id: number, note = '') {
    return request<TrustedAuthorApplication>(`/admin/trusted-author-applications/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  adminListUsers(search = '', page = 1, limit = 20) {
    const params = new URLSearchParams({ search, page: String(page), limit: String(limit) });
    return request<{
      items: Array<{
        id: number;
        email: string;
        username: string | null;
        display_name: string;
        avatar_url: string;
        role: string;
        is_banned: boolean;
        is_verified: boolean;
        author_status: 'regular' | 'trusted';
        trusted_at?: string | null;
        is_trusted: boolean;
        video_count: number;
        created_at: string;
      }>;
      total: number;
      page: number;
      limit: number;
    }>(`/admin/users?${params.toString()}`);
  },

  adminBanUser(userId: number) {
    return request<{ message: string }>(`/admin/users/${userId}/ban`, { method: 'POST' });
  },

  adminUnbanUser(userId: number) {
    return request<{ message: string }>(`/admin/users/${userId}/unban`, { method: 'POST' });
  },

  adminSetUserRole(userId: number, role: 'admin' | 'user') {
    return request<{ message: string }>(`/admin/users/${userId}/role`, {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
  },

  adminCreateAdmin(payload: { email: string; username: string; display_name: string; password: string }) {
    return request<{
      id: number;
      email: string;
      username: string | null;
      display_name: string;
      role: string;
    }>('/admin/admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminListVideos(search = '', page = 1, limit = 20) {
    const params = new URLSearchParams({ search, page: String(page), limit: String(limit) });
    return request<{
      items: Array<{
        id: number;
        user_id: number;
        title: string;
        description: string | null;
        video_url: string;
        thumbnail_url: string;
        duration: string;
        views_count: number;
        created_at: string;
        author_name: string;
        author_email: string;
        author_is_trusted: boolean;
        is_blocked: boolean;
        block_reason: string;
        status: string;
        visibility: 'public' | 'unlisted' | 'private';
        moderation_reason: string;
        moderated_at?: string | null;
      }>;
      total: number;
      page: number;
      limit: number;
    }>(`/admin/videos?${params.toString()}`);
  },

  adminListModerationVideos(search = '', page = 1, limit = 20) {
    const params = new URLSearchParams({ search, page: String(page), limit: String(limit) });
    return request<{
      items: Array<{
        id: number;
        user_id: number;
        title: string;
        description: string | null;
        video_url: string;
        thumbnail_url: string;
        duration: string;
        views_count: number;
        created_at: string;
        author_name: string;
        author_email: string;
        author_is_trusted: boolean;
        is_blocked: boolean;
        block_reason: string;
        status: string;
        visibility: 'public' | 'unlisted' | 'private';
        moderation_reason: string;
        moderated_at?: string | null;
      }>;
      total: number;
      page: number;
      limit: number;
    }>(`/admin/moderation/videos?${params.toString()}`);
  },

  adminReviewVideo(videoId: number, decision: 'approve' | 'reject', reason = '') {
    return request<{ message: string }>(`/admin/moderation/videos/${videoId}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, reason }),
    });
  },

  adminFetchVideo(videoId: number) {
    return request<Blob>(
      `/admin/videos/${videoId}/file`,
      {},
      true,
      (response) => response.blob(),
    );
  },

  adminFetchModerationVideo(videoId: number) {
    return request<Blob>(
      `/admin/moderation/videos/${videoId}/file`,
      {},
      true,
      (response) => response.blob(),
    );
  },

  adminStartModerationVideoSession() {
    return request<void>('/admin/moderation/video-session', { method: 'POST' });
  },

  adminModerationVideoURL(videoId: number) {
    return `${API_BASE}/admin/moderation/videos/${videoId}/file`;
  },

  async adminCheckModerationVideo(videoId: number) {
    const response = await fetch(`${API_BASE}/admin/moderation/videos/${videoId}/file`, {
      credentials: 'include', headers: { Range: 'bytes=0-0' },
    });
    if (!response.ok) throw new ApiError(response.status, await readError(response));
    await response.body?.cancel();
  },

  adminDeleteVideo(videoId: number) {
    return request<{ message: string }>(`/admin/videos/${videoId}`, { method: 'DELETE' });
  },

  // ── Session ──────────────────────────────────────────────────────────────

  async restoreSession() {
    if (getAccessToken()) {
      try {
        return await request<MeProfile>('/users/me');
      } catch {
        // Fall through to refresh-cookie restoration.
      }
    }
    if (!await refreshAccessToken()) return null;
    try {
      return await request<MeProfile>('/users/me', {}, false);
    } catch {
      clearAccessToken();
      return null;
    }
  },

  async logout() {
    try {
      await request<{ message: string }>('/auth/logout', { method: 'POST', body: '{}' }, false);
    } finally {
      clearAccessToken();
    }
  },
};
