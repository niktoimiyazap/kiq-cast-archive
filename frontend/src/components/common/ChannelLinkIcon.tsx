import { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { SocialBrandIcon } from './SocialBrandIcon';
import type { ChannelLink } from '../../api/kiqApi';

type ChannelLinkIconProps = {
  kind: ChannelLink['kind'];
  url?: string;
  size?: number;
};

const platformHosts: Partial<Record<ChannelLink['kind'], string>> = {
  vk: 'vk.com',
  tiktok: 'tiktok.com',
  twitch: 'twitch.tv',
  rutube: 'rutube.ru',
  boosty: 'boosty.to',
  discord: 'discord.com',
};

const getHost = (value: string) => {
  try {
    const url = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') ? url.hostname : '';
  } catch {
    return '';
  }
};

/** Brand icon where available, real domain favicon otherwise, globe as a reliable fallback. */
export const ChannelLinkIcon = ({ kind, url = '', size = 20 }: ChannelLinkIconProps) => {
  const [failedSource, setFailedSource] = useState('');
  if (kind === 'youtube' || kind === 'telegram') {
    return <SocialBrandIcon service={kind} size={size} />;
  }

  const host = (kind === 'website' || kind === 'other' ? getHost(url) : platformHosts[kind]) ?? '';
  const source = host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : '';

  if (!source || source === failedSource) {
    return <Globe2 size={size} aria-hidden="true" />;
  }
  return (
    <img
      className="channel-link-icon__image"
      width={size}
      height={size}
      src={source}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSource(source)}
    />
  );
};
