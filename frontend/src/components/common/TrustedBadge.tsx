import { CircleCheck } from 'lucide-react';

type TrustedBadgeProps = {
  size?: number;
  className?: string;
};

export const TrustedBadge = ({ size = 16, className = '' }: TrustedBadgeProps) => (
  <CircleCheck
    className={`trusted-badge${className ? ` ${className}` : ''}`}
    size={size}
    strokeWidth={2}
    aria-label="Доверенный автор"
  />
);
