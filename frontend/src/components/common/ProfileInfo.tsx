import { Tooltip } from './Tooltip';

type ProfileSocialLink = {
  href: string;
  icon: string;
  label: string;
};

type ProfileInfoProps = {
  description: string;
  socialLinks: ProfileSocialLink[];
};

export const ProfileInfo = ({ description, socialLinks }: ProfileInfoProps) => (
  <div className="artist-info-layout">
    <div className="artist-info">
      <h3>Описание</h3>
      <p>{description}</p>
    </div>
    <div className="artist-info__links">
      {socialLinks.map((link) => (
        <Tooltip label={link.label} key={link.label}>
          <a href={link.href} target="_blank" rel="noreferrer" aria-label={link.label}>
            <img src={link.icon} alt="" />
          </a>
        </Tooltip>
      ))}
    </div>
  </div>
);
