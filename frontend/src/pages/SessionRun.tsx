// src/pages/SessionRun.tsx
import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Send, StopCircle } from "lucide-react";
import "../styles/session-run.css";

interface Word {
  text: string;
  timestamp: number;
}

interface LocationState {
  sessionId: string | number;
  theme: string;
  time_limit?: number | null;
}

export default function SessionRun() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as LocationState;

  if (!state) {
    navigate("/");
    return null;
  }

  const sessionTimeLimit = Number(state.time_limit ?? 0);
  const hasLimit = sessionTimeLimit > 0;

  const [input, setInput] = useState("");
  const [words, setWords] = useState<Word[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(sessionTimeLimit);
  const [running, setRunning] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // --- WebSocket 接続 ---
  useEffect(() => {
    const ws = new WebSocket(`ws://localhost:8000/ws/${state.sessionId}`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("WebSocket connected (run)");
      ws.send(JSON.stringify({ type: "join", name: "ActiveUser" }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        // 💬 単語受信
        if (data.type === "word" && data.data) {
          setWords((prev) => [...prev, data.data]);
        }

        // 🕒 セッション情報（初回 join 時などに送られる）
        if (data.type === "session_info") {
          if (data.status === "running" && data.start_time) {
            startTimerFromServer(data.start_time, data.time_limit);
          }
        }

        // ▶️ セッション開始 (全員同時スタート)
        if (data.type === "status" && data.status === "running") {
          if (data.start_time) {
            startTimerFromServer(data.start_time, data.time_limit);
          }
        }

        // ⏹ 終了通知
        if (data.type === "status" && data.status === "finished") {
          endSessionAndNavigate();
        }
      } catch (err) {
        console.error("WebSocket parse error:", err);
      }
    };

    ws.onclose = () => console.log("WebSocket closed (run)");

    return () => {
      ws.close();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state.sessionId]);

  // --- サーバー送信 start_time に基づいてタイマーを同期開始 ---
  const startTimerFromServer = (serverStartTime: number, limit?: number) => {
    setRunning(true);
    setStartTime(serverStartTime);
    const timeLimit = limit ?? sessionTimeLimit;

    if (timerRef.current) clearInterval(timerRef.current);

    const updateTime = () => {
      const now = Date.now();
      const elapsed = Math.floor((now - serverStartTime) / 1000);
      if (hasLimit) {
        const remaining = Math.max(timeLimit - elapsed, 0);
        setTimeLeft(remaining);
        if (remaining <= 0) handleEnd(true);
      } else {
        setTimeLeft(elapsed);
      }
    };

    updateTime(); // 即時反映
    timerRef.current = setInterval(updateTime, 1000);
  };

  // --- 手動送信 ---
  const handleSend = () => {
    if (!input.trim() || !running) return;

    wsRef.current?.send(
      JSON.stringify({
        type: "word",
        text: input.trim(),
        timestamp: Date.now(),
      })
    );
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleSend();
  };

  // --- 終了処理 ---
  const handleEnd = (auto = false) => {
    if (!running) return;

    const confirmMove = auto
      ? window.confirm("時間切れです。分析画面に移動しますか？")
      : window.confirm("ブレストを終了して分析画面に移動しますか？");

    if (confirmMove) endSessionAndNavigate();
    else if (auto) {
      setRunning(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const endSessionAndNavigate = () => {
    setRunning(false);
    if (timerRef.current) clearInterval(timerRef.current);

    wsRef.current?.send(JSON.stringify({ type: "finish" }));

    navigate(`/session/${state.sessionId}/analysis`, {
      state: {
        sessionId: state.sessionId,
        theme: state.theme,
        mode: "review",
      },
    });
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="session-run-page">
      {/* === ヘッダー === */}
      <div className="run-header">
        <div>
          <h1>テーマ: {state.theme}</h1>
          <p>自由に単語を入力してください</p>
        </div>
        <button className="btn-destructive" onClick={() => handleEnd(false)}>
          <StopCircle size={18} style={{ marginRight: "0.4rem" }} />
          終了
        </button>
      </div>

      {/* === タイマー === */}
      <div
        className={`run-timer ${
          hasLimit && timeLeft <= 10 ? "warning" : ""
        }`}
      >
        {running ? (
          hasLimit
            ? `残り時間：${formatTime(timeLeft)}`
            : `経過時間：${formatTime(timeLeft)}`
        ) : (
          "待機中..."
        )}
      </div>

      {/* === メインカード === */}
      <div className="run-card" style={{ padding: "1.5rem" }}>
        {/* 単語表示 */}
        <div className="word-list">
          <AnimatePresence>
            {words.length === 0 ? (
              <p style={{ color: "var(--color-text-sub)", margin: "auto" }}>
                まだ単語がありません
              </p>
            ) : (
              words.map((w, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="word-item"
                >
                  {w.text}
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>

        {/* 入力エリア */}
        <div className="input-area" style={{ marginTop: "1.5rem" }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              running ? "単語を入力して Enter または送信" : "セッション未開始"
            }
            disabled={!running}
          />
          <button
            className="btn-send"
            onClick={handleSend}
            disabled={!running}
          >
            <Send size={16} style={{ marginRight: "0.3rem" }} />
            送信
          </button>
        </div>
      </div>
    </div>
  );
}
