import React, { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getCurrentUser } from "../api";
import type { User } from "../types";

interface AdminRouteProps {
  children: React.ReactNode;
}

function isAdminRole(role?: string): boolean {
  return role === "SUPER_ADMIN" || role === "REVIEWER_ADMIN";
}

export default function AdminRoute({ children }: AdminRouteProps) {
  const location = useLocation();
  const [serverDenied, setServerDenied] = useState(false);

  const token = localStorage.getItem("token");
  const userJson = localStorage.getItem("user");

  useEffect(() => {
    if (!token || !userJson) return;
    let active = true;
    getCurrentUser()
      .then((res) => {
        if (!active) return;
        const serverUser = res?.user as User | undefined;
        if (!serverUser || !isAdminRole(serverUser.role)) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          setServerDenied(true);
        } else {
          localStorage.setItem("user", JSON.stringify(serverUser));
        }
      })
      .catch(() => {
        // 401 is handled globally by the axios interceptor
      });
    return () => {
      active = false;
    };
  }, [token, userJson]);

  if (serverDenied) {
    return (
      <Navigate
        to="/admin/login"
        state={{ error: "Access denied: Administrator privileges are required." }}
        replace
      />
    );
  }

  if (!token || !userJson) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  try {
    const user: User = JSON.parse(userJson);
    if (!isAdminRole(user.role)) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      return (
        <Navigate
          to="/admin/login"
          state={{ error: "Access denied: Applicant accounts are not permitted in the Admin Portal." }}
          replace
        />
      );
    }
  } catch {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return <Navigate to="/admin/login" replace />;
  }

  return <>{children}</>;
}
