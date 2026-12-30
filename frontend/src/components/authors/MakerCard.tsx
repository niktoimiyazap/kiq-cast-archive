import { Link } from 'react-router-dom';
import { TrustedBadge } from '../common/TrustedBadge';

type MakerCardProps = {
  href?: string;
  name: string;
  role: string;
  image: string;
  isTrusted?: boolean;
};

export const MakerCard = ({ href, name, role, image, isTrusted = false }: MakerCardProps) => {
  const content = (
    <>
      <img
        className="maker-card__image"
        src={image}
        alt=""
        onError={(event) => {
          event.currentTarget.src = '/assets/profile/profile-avatar.png';
        }}
      />
      <div className="maker-card__gradient" aria-hidden="true" />
      <div className="maker-card__info">
        <h2 className={isTrusted ? 'trusted-name' : undefined}>
          {name}
          {isTrusted && <TrustedBadge size={17} />}
        </h2>
        <p>{role}</p>
      </div>
    </>
  );

  return <article className="maker-card">{href ? <Link to={href} aria-label={name}>{content}</Link> : content}</article>;
};
