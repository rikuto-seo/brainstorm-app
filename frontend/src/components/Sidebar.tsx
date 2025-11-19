// src/components/Sidebar.tsx
import React, { useEffect, useState } from "react";
import { db } from "../firebase";
import {
  doc,
  collection,
  getDocs,
  query,
  where,
  updateDoc,
  addDoc,
  onSnapshot,
} from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import { useAuth } from "../context/AuthContext";
import "../styles/sidebar.css";

interface UserProfile {
  name: string;
  team: string;
  email: string;
  photoURL?: string;
  invitations?: string[];
}

interface Team {
  id: string;
  name: string;
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
}

const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<UserProfile>({
    name: "",
    team: "",
    email: "",
  });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false); // ハンバーガー開閉状態
  const [teams, setTeams] = useState<Team[]>([]);
  const [membersMap, setMembersMap] = useState<Record<string, TeamMember[]>>({});
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<string[]>([]);
  const [qrModalTeam, setQrModalTeam] = useState<Team | null>(null);

  // 🔹 ユーザープロフィール取得
  useEffect(() => {
    if (!user) return;

    const docRef = doc(db, "users", user.uid);

    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as UserProfile;
        setProfile({
          name: data.name || user.displayName || "",
          team: data.team || "",
          email: data.email || user.email || "",
          photoURL: data.photoURL || user.photoURL || "",
          invitations: data.invitations || [],
        });
        setInvitations(data.invitations || []);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);


  // 🔹 チーム一覧取得
  useEffect(() => {
    const fetchTeams = async () => {
      const snapshot = await getDocs(collection(db, "teams"));
      const teamsData: Team[] = snapshot.docs.map((doc) => ({
        id: doc.id,
        name: doc.data().name,
      }));
      setTeams(teamsData);
    };
    fetchTeams();
  }, []);

  // 🔹 チームメンバー取得
  useEffect(() => {
    const fetchMembers = async () => {
      const newMap: Record<string, TeamMember[]> = {};
      for (const t of teams) {
        const q = query(collection(db, "users"), where("team", "==", t.name));
        const snapshot = await getDocs(q);
        newMap[t.id] = snapshot.docs.map((doc) => {
          const data = doc.data();
          return { id: doc.id, name: data.name, email: data.email };
        });
      }
      setMembersMap(newMap);
    };
    if (teams.length) fetchMembers();
  }, [teams]);

  // 🔹 チーム作成
  const handleCreateTeam = async () => {
    const teamName = prompt("新しいチーム名を入力してください:");
    if (!teamName || !user) return;

    const teamRef = await addDoc(collection(db, "teams"), { name: teamName });
    const userRef = doc(db, "users", user.uid);
    await updateDoc(userRef, { team: teamName });

    setTeams((prev) => [...prev, { id: teamRef.id, name: teamName }]);
    setProfile((prev) => ({ ...prev, team: teamName }));
    alert(`チーム「${teamName}」を作成しました`);
  };

  // 🔹 チーム参加
  const handleJoinTeam = async (teamId: string, teamName: string) => {
    if (!user) return;
    const userRef = doc(db, "users", user.uid);
    await updateDoc(userRef, {
      team: teamName,
      invitations: invitations.filter((id) => id !== teamId),
    });
    setProfile((prev) => ({ ...prev, team: teamName }));
    setInvitations((prev) => prev.filter((id) => id !== teamId));
  };

  if (loading)
    return <div className={`sidebar ${open ? "open" : ""}`}>読み込み中...</div>;

  return (
    <>
      {/* ハンバーガー */}
      {!open && (
        <div className="hamburger" onClick={() => setOpen(true)}>
          <div></div>
          <div></div>
          <div></div>
        </div>
      )}

      {/* オーバーレイ */}
      {open && (
        <div
          className="sidebar-overlay open"
          onClick={() => setOpen(false)}
        />
      )}

      {/* サイドバー本体 */}
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-content">
          <h2>プロフィール</h2>
          <div className="text-center mb-3">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt="avatar"
                className="profile-avatar"
              />
            ) : (
              <div className="profile-avatar bg-gray-300 flex items-center justify-center text-gray-600">
                No Img
              </div>
            )}

          </div>

          <div className="profile-field">
            <label>名前</label>
            <input type="text" value={profile.name} disabled />
          </div>
          <div className="profile-field">
            <label>メール</label>
            <input type="text" value={profile.email} disabled />
          </div>

          <h2 style={{ marginTop: "1rem" }}>チーム一覧</h2>

          {!profile.team && (
            <button
              style={{
                marginBottom: "0.75rem",
                padding: "0.5rem 1rem",
                background: "#28a745",
                color: "#fff",
                border: "none",
                borderRadius: "0.5rem",
                cursor: "pointer",
              }}
              onClick={handleCreateTeam}
            >
              ＋ チーム作成
            </button>
          )}

          <div className="team-list">
            {teams.map((t) => {
              const isInvited = invitations.includes(t.id);
              const isExpanded = expandedTeam === t.id;
              const isMyTeam = profile.team === t.name;

              return (
                <div key={t.id} className="team-item">
                  <div
                    className="team-header"
                    onClick={() =>
                      setExpandedTeam(isExpanded ? null : t.id)
                    }
                    style={{
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>{t.name}</span>
                    <div>
                      {isInvited && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleJoinTeam(t.id, t.name);
                          }}
                        >
                          参加
                        </button>
                      )}
                      {isMyTeam && (
                        <button
                          style={{ marginLeft: 8 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setQrModalTeam(t);
                          }}
                        >
                          ＋
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && membersMap[t.id] && (
                    <div className="team-members">
                      {membersMap[t.id].map((m) => (
                        <div key={m.id} className="member-item">
                          {m.name} ({m.email})
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="sidebar-footer">

          {/* 🔹 ホームボタン */}
          <button
            className="btn-home"
            onClick={() => {
              navigate("/");
              setOpen(false); // モバイル時に閉じる
            }}
          >
            🏠 ホーム
          </button>
          <button
            className="btn-settings"
            onClick={() => navigate("/settings")}
          >
            ⚙️ 設定
          </button>
          <button className="btn-logout" onClick={logout}>
            🚪 ログアウト
          </button>
        </div>
      </aside>

      {/* QRコードモーダル */}
      {qrModalTeam && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.6)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 2000,
          }}
          onClick={() => setQrModalTeam(null)}
        >
          <div
            style={{
              backgroundColor: "#fff",
              padding: "1.5rem",
              borderRadius: "1rem",
              textAlign: "center",
              boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginBottom: "1rem" }}>
              チーム参加QRコード: {qrModalTeam.name}
            </h3>
            <QRCodeCanvas
              value={`${window.location.origin}/join-team/${qrModalTeam.id}`}
              size={220}
            />
            <p style={{ marginTop: "0.75rem" }}>
              このQRを共有してメンバーを招待してください。
            </p>
            <button
              style={{
                marginTop: "1rem",
                padding: "0.5rem 1rem",
                borderRadius: "0.5rem",
                border: "none",
                background: "#007bff",
                color: "#fff",
                cursor: "pointer",
              }}
              onClick={() => setQrModalTeam(null)}
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default Sidebar;
