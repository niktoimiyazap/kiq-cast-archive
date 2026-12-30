export type ShareContentOptions = {
  text?: string;
  title?: string;
  url?: string;
};

export const SHARE_FALLBACK_EVENT = 'kiq:share-fallback';

export const shareContent = async ({
  text,
  title = document.title,
  url = window.location.href,
}: ShareContentOptions = {}) => {
  const content = { text, title, url };
  try {
    if (navigator.share) {
      await navigator.share(content);
      return;
    }
    window.dispatchEvent(new CustomEvent(SHARE_FALLBACK_EVENT, { detail: content }));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    window.dispatchEvent(new CustomEvent(SHARE_FALLBACK_EVENT, { detail: content }));
  }
};
