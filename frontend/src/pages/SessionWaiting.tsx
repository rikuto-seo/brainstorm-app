import React, { useState, useEffect, useRef } from "react";
import { Copy, Play, Clock, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useParams, useNavigate } from "react-router-dom";
import { auth, db } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import "../styles/session-waiting.css";

interface Participant {
  id: string;
  name: string;
  uid?: string;
  photoURL?: string;
}

// 🔹 参加者アイコン表示コンポーネント
const ParticipantAvatar: React.FC<{ participant: Participant; currentUser: any }> = ({
  participant,
  currentUser,
}) => {
  const [photoURL, setPhotoURL] = useState<string | undefined>(participant.photoURL);

  useEffect(() => {
    if (!participant.uid) return;

    const fetchPhoto = async () => {
      try {
        const docRef = doc(db, "users", participant.uid!);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          if (data.photoURL) setPhotoURL(data.photoURL);
        }
      } catch (err) {
        console.error("Failed to fetch participant photo:", err);
      }
    };

    fetchPhoto();
  }, [participant.uid]);

  return (
    <span
      className="participant-chip"
      style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}
    >
      {photoURL ? (
        <img
          src={photoURL}
          alt={participant.name}
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            objectFit: "cover",
          }}
        />
      ) : (
        <div
          style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            backgroundColor: "#666",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "12px",
            color: "#fff",
          }}
        >
          {participant.name.charAt(0)}
        </div>
      )}
      {participant.name}
      {participant.uid === currentUser.uid && "（あなた）"}
    </span>
  );
};

export default function SessionWaiting() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<any>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [copied, setCopied] = useState(false);
  const [settingTime, setSettingTime] = useState(false);
  const [timeLimit, setTimeLimit] = useState<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [user, setUser] = useState<any>(null);
  const [displayName, setDisplayName] = useState<string>("");
  const [photoURL, setPhotoURL] = useState<string>("");

  // --- Firebaseログイン状態の確認 ---
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        navigate("/login");
      } else {
        setUser(u);

        // Firestoreのユーザー情報を取得
        const userRef = doc(db, "users", u.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data();
          setDisplayName(data.name || u.displayName || u.email || "匿名ユーザー");
          setPhotoURL(data.photoURL || u.photoURL || "");
        } else {
          setDisplayName(u.displayName || u.email || "匿名ユーザー");
          setPhotoURL(u.photoURL || "");
        }
      }
    });
    return () => unsub();
  }, [navigate]);

  // --- セッション情報取得 & WebSocket接続 ---
  useEffect(() => {
    if (!user || !displayName) return;

    // RESTで初期データ取得
    fetch(`http://localhost:8000/sessions/${id}`)
      .then((res) => res.json())
      .then((data) => {
        setSession(data);
        if (data.time_limit != null) setTimeLimit(data.time_limit);
      })
      .catch(console.error);

    // WebSocket 接続
    const ws = new WebSocket(`ws://localhost:8000/ws/${id}`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("✅ WebSocket connected (waiting)");
      ws.send(
        JSON.stringify({
          type: "join",
          name: displayName,
          uid: user.uid,
          photoURL: photoURL,
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        // 👥 参加者リスト更新
        if (data.type === "participants") {
          setParticipants(data.list);
        }

        // 🔄 セッション更新通知
        if (data.type === "session_update") {
          setSession(data.session);
          if (data.session?.time_limit != null)
            setTimeLimit(data.session.time_limit);
        }

        // ▶️ セッション開始通知（全員に同期）
        if (data.type === "status" && data.status === "running") {
          navigate(`/session/${id}/run`, {
            state: {
              sessionId: id,
              theme: data.theme ?? session?.theme ?? "未設定",
              time_limit: data.time_limit ?? timeLimit ?? 0,
              start_time: data.start_time ?? Date.now(),
            },
          });
        }
      } catch (err) {
        console.error("WebSocket parse error:", err);
      }
    };

    ws.onclose = () => console.log("WebSocket closed (waiting)");

    return () => ws.close();
  }, [id, user, displayName, photoURL, navigate, session?.theme, timeLimit]);

  if (!user)
    return (
      <div className="session-waiting-page">
        <p className="waiting-subtext">認証を確認中...</p>
      </div>
    );

  if (!session)
    return (
      <div className="session-waiting-page">
        <p className="waiting-subtext">読み込み中...</p>
      </div>
    );

  const handleCopy = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const updateTimeLimit = (newLimit: number | null) => {
    setTimeLimit(newLimit);
    wsRef.current?.send(
      JSON.stringify({
        type: "update_session",
        field: "time_limit",
        value: newLimit,
      })
    );
  };

  const handleStart = () => {
    if (participants.length === 0) {
      alert("参加者がいません。少なくとも1人以上必要です。");
      return;
    }
    wsRef.current?.send(
      JSON.stringify({
        type: "start",
        time_limit: timeLimit ?? session?.time_limit ?? 0,
      })
    );
  };

  return (
    <div className="session-waiting-page">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="waiting-card"
        style={{ maxWidth: "36rem", width: "100%", padding: "2rem" }}
      >
        <h1 className="waiting-title">セッション待機中</h1>
        <p className="waiting-subtext">他の参加者の接続を待っています…</p>

        {/* === テーマ === */}
        <div style={{ textAlign: "center", margin: "1.5rem 0" }}>
          <p className="waiting-subtext" style={{ marginBottom: "0.3rem" }}>
            テーマ
          </p>
          <span className="waiting-theme">{session.theme}</span>
        </div>

        {/* === 制限時間 === */}
        <div className="waiting-timelimit waiting-section-divider">
          <p
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.4rem",
              marginBottom: "0.5rem",
            }}
          >
            <Clock size={16} /> 制限時間
          </p>

          <AnimatePresence>
            {settingTime ? (
              <motion.div
                key="set"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="time-setting-modal"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  marginTop: "0.5rem",
                }}
              >
                <input
                  type="number"
                  min={1}
                  placeholder="秒"
                  value={timeLimit ?? ""}
                  onChange={(e) =>
                    updateTimeLimit(Number(e.target.value) || null)
                  }
                  style={{ width: "5rem" }}
                />
                <button
                  onClick={() => setSettingTime(false)}
                  className="btn-primary"
                >
                  設定完了
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="view"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: "0.5rem",
                  marginTop: "0.5rem",
                }}
              >
                <span style={{ fontSize: "1.1rem", fontWeight: 500 }}>
                  {timeLimit ?? session.time_limit ?? "なし"} 秒
                </span>
                <button
                  className="btn-outline"
                  onClick={() => setSettingTime(true)}
                >
                  制限時間を設定する
                </button>
                <button
                  className="btn-ghost"
                  onClick={() => updateTimeLimit(null)}
                >
                  制限時間なし
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* === 参加者リスト === */}
        <div className="waiting-section-divider" style={{ textAlign: "center" }}>
          <p className="waiting-subtext" style={{ marginBottom: "0.5rem" }}>
            現在の参加者
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "0.5rem",
            }}
          >
            {participants.length === 0 ? (
              <p className="waiting-subtext">まだ参加者はいません。</p>
            ) : (
              participants.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <ParticipantAvatar participant={p} currentUser={user} />
                </motion.div>
              ))
            )}
          </div>
        </div>

        {/* === 参加リンクコピー === */}
        <div className="waiting-section-divider" style={{ textAlign: "center" }}>
          <button
            onClick={handleCopy}
            className="btn-outline"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
            }}
          >
            {copied ? (
              <>
                <CheckCircle2 size={18} color="var(--color-success)" />
                <span className="copied-anim">コピー済み！</span>
              </>
            ) : (
              <>
                <Copy size={18} />
                参加リンクをコピー
              </>
            )}
          </button>
        </div>

        {/* === セッション開始 === */}
        <div className="waiting-section-divider" style={{ textAlign: "center" }}>
          <button
            onClick={handleStart}
            disabled={participants.length === 0}
            className="btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              fontSize: "1rem",
              padding: "0.75rem 2rem",
            }}
          >
            <Play size={18} />
            セッション開始
          </button>
        </div>
      </motion.div>
    </div>
  );
}
