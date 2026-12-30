export type AvatarSize = 64 | 128 | 256 | 512;

const avatarVariantPattern = /_(64|128|256|512)(\.(?:jpe?g|png))(?=$|[?#])/i;

export const avatarForSize = (url: string | null | undefined, size: AvatarSize) => {
  if (!url) return '';
  if (!url.includes('/uploads/avatars/')) return url;
  return url.replace(avatarVariantPattern, `_${size}$2`);
};
