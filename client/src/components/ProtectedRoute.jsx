import React from 'react';
import { Navigate } from 'react-router-dom';
import { getAuthToken, getAuthUser } from '../utils/api';

export default function ProtectedRoute({ children, allowedRoles, allowIfHasAnyAdminPerm = false }) {
  const token = getAuthToken();
  const user = getAuthUser();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  const adminMenus = ['dashboard', 'orders', 'inventory', 'finance', 'reports', 'settings'];
  const userPerms = Array.isArray(user.permissions) ? user.permissions : [];
  const hasAdminMenuPerm = allowIfHasAnyAdminPerm && userPerms.some((p) => adminMenus.includes(p));

  if (allowedRoles && !allowedRoles.includes(user.role) && !hasAdminMenuPerm) {
    return <Navigate to={user.role === 'kasir' ? '/pos' : '/admin'} replace />;
  }

  return children;
}
