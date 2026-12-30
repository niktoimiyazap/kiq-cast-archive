import { useLocation } from 'react-router-dom';

export const NavigationProgress = () => {
  const { pathname } = useLocation();

  return (
    <div className="navigation-progress" aria-hidden="true">
      <span key={pathname} />
    </div>
  );
};
