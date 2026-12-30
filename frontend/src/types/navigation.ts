export type PageId = 'home' | 'video' | 'authors';

export const pagePaths: Record<PageId, string> = {
  home: '/',
  video: '/video',
  authors: '/authors',
};

export const authPaths = {
  login: '/login',
  register: '/register',
} as const;

export const channelRoute = '/channels/:handle';
export const channelEditRoute = '/channels/:handle/edit';
export const studioPath = '/studio';

export const channelPath = (username: string) => `/channels/@${encodeURIComponent(username)}`;
export const channelEditPath = (username: string) => `${channelPath(username)}/edit`;

export const getPageFromPath = (pathname: string): PageId => {
  if (pathname.startsWith(`${pagePaths.video}/`)) {
    return 'video';
  }

  if (pathname.startsWith(`${pagePaths.authors}/`)) {
    return 'authors';
  }

  const page = (Object.entries(pagePaths) as Array<[PageId, string]>)
    .find(([, path]) => path === pathname);

  return page?.[0] ?? 'home';
};
