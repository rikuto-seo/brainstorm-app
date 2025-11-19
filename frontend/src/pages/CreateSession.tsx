// src/pages/CreateSession.tsx
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Button } from "../components/ui/button";

const BACKEND_URL = "http://localhost:8000";

export const CreateSession: React.FC = () => {
  const navigate = useNavigate();
  const [theme, setTheme] = useState("");
  const [timeLimit, setTimeLimit] = useState<number | "">("");

  const handleCreate = async () => {
    if (!theme) return alert("テーマを入力してください");

    const payload = {
      theme,
      time_limit: timeLimit === "" ? undefined : timeLimit,
    };

    try {
      const res = await axios.post(`${BACKEND_URL}/sessions`, payload);
      const sessionId = res.data.id;
      // 参加者募集画面に遷移
      navigate(`/session/${sessionId}/lobby`, { state: { theme, timeLimit } });
    } catch (err) {
      console.error(err);
      alert("セッション作成に失敗しました");
    }
  };

  return (
    <div className="p-8">
      <h2 className="text-2xl font-bold mb-4">セッション作成</h2>
      <div className="mb-4">
        <label className="block mb-1">テーマ</label>
        <input
          type="text"
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
          className="border rounded px-2 py-1 w-full"
        />
      </div>
      <div className="mb-4">
        <label className="block mb-1">制限時間（分）</label>
        <input
          type="number"
          value={timeLimit}
          onChange={(e) => setTimeLimit(e.target.valueAsNumber)}
          className="border rounded px-2 py-1 w-full"
        />
      </div>
      <Button onClick={handleCreate}>セッション作成</Button>
    </div>
  );
};
