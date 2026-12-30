import { shareContent } from './shareContent';

export const ShareButton = () => (
  <button className="video-share" type="button" aria-label="Поделиться" onClick={() => void shareContent()}>
    <img src="/assets/video-watch/share-button.svg" alt="" />
  </button>
);
