// src/pages/SessionSelect.tsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { PlusCircle, FolderOpen } from "lucide-react";
import "../styles/session-select.css";

interface Session {
  id: number;
  name?: string;
  theme: string;
  word_count?: number;
}

const BACKEND_URL = "http://localhost:8000";

const SessionSelect: React.FC = () => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [newTheme, setNewTheme] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        const res = await axios.get(`${BACKEND_URL}/sessions`);
        setSessions(res.data);
      } catch (err) {
        console.error("Failed to fetch sessions:", err);
      }
    };
    fetchSessions();
  }, []);

  const handleCreate = async () => {
    if (!newTheme.trim()) return;
    try {
      const res = await axios.post(`${BACKEND_URL}/sessions`, {
        theme: newTheme,
      });
      const newSession = res.data;

      navigate(`/session/${newSession.id}/waiting`, {
        state: {
          sessionId: newSession.id,
          theme: newSession.theme,
        },
      });
    } catch (err) {
      console.error("Failed to create session:", err);
    }
  };

  const handleSelect = (session: Session) => {
    navigate(`/session/${session.id}/waiting`, {
      state: {
        sessionId: session.id,
        theme: session.theme,
      },
    });
  };

  return (
    <div className="session-container fade-scale-in">
      <div style={{ width: "100%", maxWidth: "48rem" }}>
        {/* === Header === */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 600 }}>
            セッションを選択
          </h1>
          <p style={{ color: "var(--color-text-sub)" }}>
            過去のセッションを再開するか、新しいテーマで始めましょう
          </p>
        </div>

        {/* === セッションリスト === */}
        <div className="card" style={{ marginBottom: "2rem", padding: "2rem" }}>
          {sessions.length === 0 ? (
            <p style={{ textAlign: "center", color: "var(--color-text-sub)", padding: "2rem 0" }}>
              まだセッションはありません。
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: "1rem",
              }}
            >
              {sessions.map((s, i) => (
                <motion.div
                  key={s.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <button
                    onClick={() => handleSelect(s)}
                    className="session-item"
                    style={{ width: "100%", textAlign: "left" }}
                  >
                    <div className="title" style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
                      <FolderOpen size={18} color="var(--color-blue-main)" />
                      <span>{s.name ?? s.theme}</span>
                    </div>
                    <div className="meta">単語数: {s.word_count ?? 0}</div>
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* === 新規作成フォーム === */}
        <div className="card" style={{ padding: "2rem" }}>
          <h2
            style={{
              fontSize: "1.125rem",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              marginBottom: "1rem",
            }}
          >
            <PlusCircle size={20} color="var(--color-blue-main)" />
            新しいセッションを作成
          </h2>

          <div style={{ display: "flex", gap: "0.75rem" }}>
            <input
              type="text"
              placeholder="テーマを入力"
              value={newTheme}
              onChange={(e) => setNewTheme(e.target.value)}
              className="input-theme"
              style={{ flex: 1 }}
            />
            <button onClick={handleCreate} className="btn-primary">
              作成して開始
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SessionSelect;
