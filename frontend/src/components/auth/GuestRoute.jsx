import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import LoadingScreen from '../common/LoadingScreen.jsx';

const getSafeRedirectTarget = (state) => {
  const from = state?.from;
  if (!from || typeof from.pathname !== 'string') {
    return '/';
  }
  const path = `${from.pathname}${from.search || ''}${from.hash || ''}`;
  // Prevent redirecting back to auth routes or external URLs
  if (!path.startsWith('/') || path.startsWith('//') || path === '/login' || path === '/signup') {
    return '/';
  }
  return path;
};

export default function GuestRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to={getSafeRedirectTarget(location.state)} replace />;
  }

  return children;
}
