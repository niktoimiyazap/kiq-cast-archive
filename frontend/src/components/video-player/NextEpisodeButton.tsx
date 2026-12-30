type NextEpisodeButtonProps = {
  onClick?: () => void;
  visible: boolean;
};

export const NextEpisodeButton = ({ onClick, visible }: NextEpisodeButtonProps) => visible ? (
  <button className="video-player__next-episode" type="button" disabled={!onClick} onClick={onClick}>
    Следующая серия <img src="/assets/video-player/next-episode.svg" alt="" />
  </button>
) : null;
