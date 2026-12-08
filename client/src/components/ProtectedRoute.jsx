import React from 'react';
import { Navigate } from 'react-router-dom';
import { getAuthToken, getAuthUser } from '../utils/api';

export default function ProtectedRoute({ children, allowedRoles }) {
  const token = getAuthToken();
  const user = getAuthUser();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'kasir' ? '/pos' : '/admin'} replace />;
  }

  return children;
}
