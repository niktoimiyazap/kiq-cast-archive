type SocialBrandIconProps = { service: 'youtube' | 'telegram'; size?: number };

export const SocialBrandIcon = ({ service, size = 18 }: SocialBrandIconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {service === 'youtube' ? (
      <><path fill="#FF0033" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8Z"/><path fill="#fff" d="m9.6 15.6 6.2-3.6-6.2-3.6v7.2Z"/></>
    ) : (
      <><circle cx="12" cy="12" r="12" fill="#229ED9"/><path fill="#fff" d="m5.1 11.7 12.9-5c.6-.2 1.1.2.9 1l-2.2 10.2c-.2.7-.8.9-1.4.5l-3.4-2.5-1.7 1.7c-.2.2-.4.3-.7.3l.3-3.5 6.4-5.8c.3-.3-.1-.4-.4-.2l-7.9 5-3.4-1.1c-.8-.2-.8-.7-.4-1Z"/></>
    )}
  </svg>
);
