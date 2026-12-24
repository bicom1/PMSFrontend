import { Navigate } from 'react-router-dom';

export default function QrIntakeScreen() {
  const path = window.location.pathname.replace(/\/qr\/?$/, '/scanner');
  return <Navigate to={path} replace />;
}
