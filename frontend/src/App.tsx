// src/App.tsx
import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";

import SessionSelect from "./pages/SessionSelect";
import SessionRun from "./pages/SessionRun";
import SessionAnalysis from "./pages/SessionAnalysis";
import SessionWaiting from "./pages/SessionWaiting";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import JoinTeam from "./pages/JoinTeam";
import Settings from "./pages/Settings";

import Sidebar from "./components/Sidebar";

// 🔒 認証ガード（AuthContext利用）
const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-500">
        読み込み中...
      </div>
    );

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="flex">
      <Sidebar />
      <div style={{ flex: 1 }}>{children}</div>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* 公開ページ */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          {/* 保護ページ */}
          <Route
            path="/"
            element={
              <PrivateRoute>
                <SessionSelect />
              </PrivateRoute>
            }
          />
          <Route
            path="/session/:id/waiting"
            element={
              <PrivateRoute>
                <SessionWaiting />
              </PrivateRoute>
            }
          />
          <Route
            path="/session/:id/run"
            element={
              <PrivateRoute>
                <SessionRun />
              </PrivateRoute>
            }
          />
          <Route
            path="/session/:id/analysis"
            element={
              <PrivateRoute>
                <SessionAnalysis />
              </PrivateRoute>
            }
          />
          <Route
            path="/join-team/:teamId"
            element={
              <PrivateRoute>
                <JoinTeam />
              </PrivateRoute>
            }
          />

          <Route
            path="/settings"
            element={
              <PrivateRoute>
                <Settings />
              </PrivateRoute>
            }
          />

          {/* 不明なパスはリダイレクト */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
