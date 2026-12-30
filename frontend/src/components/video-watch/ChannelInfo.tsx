import { TrustedBadge } from '../common/TrustedBadge';

type ChannelInfoProps = {
  avatar: string;
  href?: string;
  name: string;
  subscribers: string;
  isTrusted?: boolean;
};

export const ChannelInfo = ({ avatar, href, name, subscribers, isTrusted = false }: ChannelInfoProps) => {
  const content = <>
    <img src={avatar} alt="" />
    <div>
      <strong className={isTrusted ? 'trusted-name' : undefined}>
        {name}
        {isTrusted && <TrustedBadge size={16} />}
      </strong>
      <span>{subscribers}</span>
    </div>
  </>;

  return href ? (
    <a className="video-channel" href={href} aria-label={`Автор: ${name}`}>{content}</a>
  ) : (
    <div className="video-channel" aria-label={`Автор: ${name}`}>{content}</div>
  );
};
