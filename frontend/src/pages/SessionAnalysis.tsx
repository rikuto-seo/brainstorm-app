// src/pages/SessionAnalysis.tsx
import React, { useEffect, useState, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import "../styles/session-analysis.css"; // ← CSSファイルをインポート

interface Word {
  text: string;
  x: number;
  y: number;
  timestamp: number;
}

interface LocationState {
  sessionId: number;
  theme: string;
}

const BACKEND_URL = "http://localhost:8000";

const SessionAnalysis: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as LocationState;

  const [words, setWords] = useState<Word[]>([]);
  const [visibleWords, setVisibleWords] = useState<Word[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoveredWord, setHoveredWord] = useState<Word | null>(null);
  const [avgDistance, setAvgDistance] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // === データ取得 ===
  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await axios.get(
          `${BACKEND_URL}/sessions/${state.sessionId}/analysis`
        );
        const sorted = (res.data.words || []).sort(
          (a: Word, b: Word) => a.timestamp - b.timestamp
        );
        setWords(sorted);
      } catch (err) {
        console.error("Failed to fetch words:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [state.sessionId]);

  // === 座標正規化 ===
  const normalized = useMemo(() => {
    if (!words.length) return [];
    const xs = words.map((w) => w.x);
    const ys = words.map((w) => w.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    return words.map((w) => ({
      ...w,
      x: ((w.x - minX) / (maxX - minX + 1e-6)) * 80 + 10,
      y: ((w.y - minY) / (maxY - minY + 1e-6)) * 70 + 15,
    }));
  }, [words]);

  // === 初回表示で全単語を一発表示 ===
  useEffect(() => {
    if (normalized.length) {
      setVisibleWords(normalized);
    }
  }, [normalized]);

  // === 平均距離計算 ===
  useEffect(() => {
    if (!normalized.length) {
      setAvgDistance(0);
      return;
    }
    const distances = normalized.map((w) => {
      const dx = w.x - 50;
      const dy = w.y - 50;
      return Math.sqrt(dx * dx + dy * dy);
    });
    setAvgDistance(distances.reduce((a, b) => a + b, 0) / distances.length);
  }, [normalized]);

  // === タイムラプス再生 ===
  const handlePlay = () => {
    if (!normalized.length) return;
    if (timerRef.current) clearInterval(timerRef.current);

    setVisibleWords([]);
    let index = 0;
    setIsPlaying(true);

    timerRef.current = setInterval(() => {
      index += 1;
      setVisibleWords(normalized.slice(0, index));
      if (index >= normalized.length) {
        if (timerRef.current) clearInterval(timerRef.current);
        setIsPlaying(false);
      }
    }, 1000);
  };

  const handlePause = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsPlaying(false);
  };

  const handleReset = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsPlaying(false);
    setVisibleWords(normalized);
  };

  if (loading) return <div className="analysis-page">読み込み中...</div>;

  return (
    <div className="analysis-page">
      {/* === ヘッダー === */}
      <div className="analysis-header">
        <h2>意味空間マップ - テーマ: {state.theme}</h2>
        <p>単語を意味ベクトルに基づいて配置しています。</p>
      </div>

      {/* === 平均距離パネル === */}
      <div className="analysis-metric">平均距離: {avgDistance.toFixed(2)}</div>

      {/* === 単語要素 === */}
      {visibleWords.map((w, i) => (
        <motion.div
          key={i}
          className="word-point"
          data-index={i % 4} // ← これで4種類の色をループ
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 120, damping: 10 }}
          style={{
            left: `${w.x}%`,
            top: `${w.y}%`,
            color:
              hoveredWord?.text === w.text
                ? "var(--color-blue)"
                : "var(--color-text-main)",
            fontWeight: hoveredWord?.text === w.text ? 600 : 400,
          }}
          onMouseEnter={() => setHoveredWord(w)}
          onMouseLeave={() => setHoveredWord(null)}
        >
          {w.text}
        </motion.div>
      ))}

      {/* === コントロールパネル === */}
      <div className="analysis-controls">
        {!isPlaying ? (
          <button className="analysis-btn btn-play" onClick={handlePlay}>
            ▶ 再生
          </button>
        ) : (
          <button className="analysis-btn btn-pause" onClick={handlePause}>
            ⏸ 停止
          </button>
        )}
        <button className="analysis-btn btn-reset" onClick={handleReset}>
          ⏹ リセット
        </button>
        <button className="analysis-btn btn-back" onClick={() => navigate("/")}>
          戻る
        </button>
      </div>
    </div>
  );
};

export default SessionAnalysis;
