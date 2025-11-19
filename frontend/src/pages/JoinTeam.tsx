// src/pages/JoinTeam.tsx
import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { auth, db } from "../firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";

const JoinTeam: React.FC = () => {
  const { teamId } = useParams<{ teamId: string }>();
  const [teamName, setTeamName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const user = auth.currentUser;

  useEffect(() => {
    if (!teamId) return;
    const fetchTeam = async () => {
      try {
        const teamRef = doc(db, "teams", teamId);
        const docSnap = await getDoc(teamRef);
        if (docSnap.exists()) {
          setTeamName(docSnap.data().name);
        } else {
          setError("チームが存在しません");
        }
      } catch (err) {
        setError("読み込み中にエラーが発生しました");
      } finally {
        setLoading(false);
      }
    };
    fetchTeam();
  }, [teamId]);

  const handleJoin = async () => {
    if (!user || !teamName) return;
    const userRef = doc(db, "users", user.uid);
    await updateDoc(userRef, {
      team: teamName,
      invitations: [],
    });
    navigate("/"); // 参加完了後、トップページにリダイレクト
  };

  if (loading) return <div>読み込み中...</div>;
  if (error) return <div>{error}</div>;

  return (
    <div style={{ padding: 20 }}>
      <h2>チーム参加確認</h2>
      <p>チーム <strong>{teamName}</strong> に参加しますか？</p>
      <button onClick={() => navigate(-1)} style={{ marginRight: 8 }}>キャンセル</button>
      <button onClick={handleJoin}>参加</button>
    </div>
  );
};

export default JoinTeam;
