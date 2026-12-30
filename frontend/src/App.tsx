import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ToastProvider } from './components/common/ToastProvider';
import { UploadDraftReminder } from './components/profile/UploadDraftReminder';
import { Authors } from './pages/Authors';
import { Home } from './pages/Home';
import { ProfilePage } from './pages/Profile';
import { ChannelEditPage } from './pages/ChannelEdit';
import { Video } from './pages/Video';
import { VideoWatchPage } from './pages/VideoWatch';
import { EmbedVideoPage } from './pages/EmbedVideo';
import { PlaylistViewPage } from './pages/PlaylistView';
import { AdminPage } from './pages/Admin';
import { StudioPage } from './pages/Studio';
import { PartnersPage } from './pages/Partners';
import { AppealsPage } from './pages/Appeals';
import { authPaths, channelEditRoute, channelRoute, getPageFromPath, pagePaths } from './types/navigation';

function App() {
  const { pathname } = useLocation();
  const activePage = getPageFromPath(pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  if (pathname.startsWith('/embed/')) {
    return <ToastProvider><Routes><Route path="/embed/:videoId" element={<EmbedVideoPage />} /></Routes></ToastProvider>;
  }

  if (pathname.startsWith('/admin')) {
    return (
      <ToastProvider>
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/*" element={<AdminPage />} />
        </Routes>
      </ToastProvider>
    );
  }

  if (pathname.startsWith('/studio/trusted')) {
    const partnerPath =
      pathname === '/studio/trusted/apply'
        ? '/partners/apply'
        : pathname === '/studio/trusted/code'
          ? '/partners/code'
          : pathname === '/studio/trusted/terms'
            ? '/partners/terms'
            : '/partners';
    return <Navigate to={partnerPath} replace />;
  }

  if (pathname.startsWith('/partners')) {
    return (
      <ToastProvider>
        <Routes>
          <Route path="/partners/*" element={<PartnersPage />} />
        </Routes>
      </ToastProvider>
    );
  }

  if (pathname === '/appeals') {
    return <ToastProvider><AppealsPage /></ToastProvider>;
  }

  if (pathname.startsWith('/studio')) {
    return (
      <ToastProvider>
        <Routes>
          <Route path="/studio/*" element={<StudioPage />} />
        </Routes>
        <UploadDraftReminder />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <AppShell activePage={activePage}>
        <Routes>
          <Route path={pagePaths.home} element={<Home />} />
          <Route path={authPaths.login} element={<Home />} />
          <Route path={authPaths.register} element={<Home />} />
          <Route path={channelEditRoute} element={<ChannelEditPage />} />
          <Route path={channelRoute} element={<ProfilePage />} />
          <Route path={pagePaths.video} element={<Video />} />
          <Route path={`${pagePaths.video}/:videoId`} element={<VideoWatchPage />} />
          <Route path={pagePaths.authors} element={<Authors />} />
          <Route path="/playlists/:playlistId" element={<PlaylistViewPage />} />
          <Route path="*" element={<Navigate to={pagePaths.home} replace />} />
        </Routes>
      </AppShell>
    </ToastProvider>
  );
}

export default App;
