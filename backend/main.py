from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import json
import uuid
import time
from sentence_transformers import SentenceTransformer
from sklearn.manifold import TSNE
import numpy as np
from clustering import cluster_words

# =========================
# FastAPI 初期設定
# =========================
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# モデル定義
# =========================
class SessionCreate(BaseModel):
    theme: str
    time_limit: Optional[int] = None


class WordCreate(BaseModel):
    text: str
    timestamp: int


# =========================
# メモリ内データ
# =========================
sessions: Dict[int, Dict[str, Any]] = {}
connections: Dict[int, List[WebSocket]] = {}
# conn_meta: session_id -> { conn_key(str(id(ws))) : participant_id }
conn_meta: Dict[int, Dict[str, str]] = {}
_session_counter = 1


# =========================
# REST エンドポイント
# =========================
@app.get("/")
def root():
    return {"message": "Brainstorm backend running!"}


@app.get("/sessions", response_model=List[Dict[str, Any]])
def get_sessions():
    return [
        {
            "id": s["id"],
            "theme": s["theme"],
            "time_limit": s["time_limit"],
            "status": s["status"],
            "word_count": len(s["words"]),
        }
        for s in sessions.values()
    ]


@app.post("/sessions", response_model=Dict[str, Any])
def create_session(payload: SessionCreate):
    global _session_counter
    session_id = _session_counter
    _session_counter += 1

    sessions[session_id] = {
        "id": session_id,
        "theme": payload.theme,
        "time_limit": payload.time_limit,
        "words": [],
        "participants": [],  # list of participant dicts: { id, uid?, name }
        "participant_counts": {},  # pid -> count of active connections
        "status": "waiting",
        "analysis_result": None,
        "start_time": None,  # 🕒 追加
    }
    connections[session_id] = []
    conn_meta[session_id] = {}
    return sessions[session_id]


@app.get("/sessions/{session_id}", response_model=Dict[str, Any])
def get_session(session_id: int):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="session not found")
    return sessions[session_id]


@app.get("/sessions/{session_id}/words", response_model=List[Dict[str, Any]])
def get_words(session_id: int):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="session not found")
    return sessions[session_id]["words"]


@app.get("/sessions/{session_id}/clusters")
def get_clusters(session_id: int):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    words = [w["text"] for w in sessions[session_id]["words"]]
    if not words:
        return []
    return cluster_words(words)


@app.get("/sessions/{session_id}/analysis")
def analyze_session(session_id: int):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="session not found")

    session = sessions[session_id]
    words = session["words"]

    if not words:
        return {"words": []}

    # 🔁 キャッシュがある場合は再利用
    if session.get("analysis_result"):
        return session["analysis_result"]

    try:
        model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")
        texts = [w["text"] for w in words]
        timestamps = [w.get("timestamp", 0) for w in words]
        embeddings = model.encode(texts)

        if len(embeddings) > 1:
            tsne = TSNE(
                n_components=2,
                random_state=42,
                perplexity=min(5, len(embeddings) - 1),
            )
            coords = tsne.fit_transform(embeddings)
        else:
            coords = np.array([[0, 0]])

        center_x, center_y = float(np.mean(coords[:, 0])), float(np.mean(coords[:, 1]))

        word_points = []
        for i, text in enumerate(texts):
            x, y = float(coords[i][0]), float(coords[i][1])
            distance = float(np.sqrt((x - center_x) ** 2 + (y - center_y) ** 2))
            word_points.append(
                {
                    "text": text,
                    "timestamp": timestamps[i],
                    "x": x,
                    "y": y,
                    "distance_from_center": distance,
                }
            )

        word_points.sort(key=lambda w: w["timestamp"])
        result = {"words": word_points}
        session["analysis_result"] = result
        session["status"] = "analyzed"
        return result

    except Exception as e:
        print("SentenceTransformer or TSNE error:", e)
        return {"words": []}


# =========================
# WebSocket 部分
# =========================
@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: int):
    await websocket.accept()

    # セッション初期化（存在しなければ作る）
    if session_id not in sessions:
        sessions[session_id] = {
            "id": session_id,
            "theme": f"session-{session_id}",
            "time_limit": None,
            "words": [],
            "participants": [],
            "participant_counts": {},
            "status": "waiting",
            "analysis_result": None,
            "start_time": None,
        }
        connections[session_id] = []
        conn_meta[session_id] = {}

    # 登録
    connections[session_id].append(websocket)
    conn_key = str(id(websocket))
    my_id = str(uuid.uuid4())  # fallback id for anonymous connections
    my_name = None

    async def broadcast(session_id: int, message: dict):
        """全員にメッセージを送信"""
        dead = []
        for conn in connections.get(session_id, []):
            try:
                await conn.send_text(json.dumps(message))
            except Exception:
                dead.append(conn)
        # 死んだ接続の掃除
        for d in dead:
            if d in connections[session_id]:
                connections[session_id].remove(d)
                k = str(id(d))
                # もしメタ情報があれば切断処理相当を実行（簡易）
                if k in conn_meta.get(session_id, {}):
                    pid = conn_meta[session_id].pop(k)
                    # デクリメント
                    counts = sessions[session_id].get("participant_counts", {})
                    if pid in counts:
                        counts[pid] = counts.get(pid, 1) - 1
                        if counts[pid] <= 0:
                            # 削除
                            sessions[session_id]["participant_counts"].pop(pid, None)
                            sessions[session_id]["participants"] = [
                                p for p in sessions[session_id]["participants"] if p["id"] != pid
                            ]
                            # broadcast participants update (best-effort)
                            try:
                                await broadcast(session_id, {
                                    "type": "participants",
                                    "list": sessions[session_id]["participants"],
                                })
                            except Exception:
                                pass

    try:
        while True:
            data = await websocket.receive_text()
            try:
                payload = json.loads(data)
            except Exception:
                payload = {"type": "word", "text": data}

            msg_type = payload.get("type")

            # -------------------------
            # 👥 join（uidまたは匿名で参加）
            # -------------------------
            if msg_type == "join":
                my_name = payload.get("name", f"Guest-{my_id[:4]}")
                uid = payload.get("uid")  # Firebase UID があれば入る

                # participant id: uid を優先、それがなければ接続固有 id を使う
                pid = uid if uid else my_id

                # 接続メタに紐付け
                conn_meta[session_id][conn_key] = pid

                # participant_counts を使って同一 pid の複数接続を管理
                counts = sessions[session_id].setdefault("participant_counts", {})
                counts[pid] = counts.get(pid, 0) + 1

                # 既存参加者がいれば名前更新、なければ追加
                existing = [p for p in sessions[session_id]["participants"] if p["id"] == pid]
                if existing:
                    existing[0]["name"] = my_name
                    existing[0]["uid"] = uid if uid else existing[0].get("uid")
                else:
                    participant = {"id": pid, "uid": uid if uid else None, "name": my_name}
                    sessions[session_id]["participants"].append(participant)

                # 全員へ参加者リストを通知
                await broadcast(session_id, {
                    "type": "participants",
                    "list": sessions[session_id]["participants"],
                })

                # 自分に現状のセッション情報を返す（start_time 等を含む）
                await websocket.send_text(json.dumps({
                    "type": "session_info",
                    "status": sessions[session_id]["status"],
                    "theme": sessions[session_id]["theme"],
                    "time_limit": sessions[session_id].get("time_limit"),
                    "start_time": sessions[session_id].get("start_time"),
                }))

            # -------------------------
            # ▶️ start（開始） - サーバー時刻で start_time を確定して broadcast
            # -------------------------
            elif msg_type == "start":
                sessions[session_id]["status"] = "running"
                # クライアントが start_time を提案していればそれを使う（ms）。なければサーバー時刻を使用。
                start_time = payload.get("start_time") or int(time.time() * 1000)
                sessions[session_id]["start_time"] = start_time

                await broadcast(session_id, {
                    "type": "status",
                    "status": "running",
                    "start_time": start_time,
                    "time_limit": sessions[session_id].get("time_limit"),
                    "theme": sessions[session_id].get("theme"),
                })

            # -------------------------
            # 🕒 update_session（例：time_limit） - 全員に session_update を送る
            # -------------------------
            elif msg_type == "update_session":
                field = payload.get("field")
                value = payload.get("value")
                if field:
                    sessions[session_id][field] = value
                    await broadcast(session_id, {
                        "type": "session_update",
                        "session": sessions[session_id],
                    })

            # -------------------------
            # 💬 word（単語投稿）
            # -------------------------
            elif msg_type == "word":
                if sessions[session_id]["status"] != "running":
                    # まだ開始していないなら無視
                    continue
                text = payload.get("text")
                timestamp = payload.get("timestamp", int(time.time() * 1000))
                if text:
                    w = {"text": text, "timestamp": timestamp}
                    sessions[session_id]["words"].append(w)
                    await broadcast(session_id, {"type": "word", "data": w})

            # -------------------------
            # ⏹ finish（終了）
            # -------------------------
            elif msg_type == "finish":
                sessions[session_id]["status"] = "finished"
                await broadcast(session_id, {"type": "status", "status": "finished"})

            # -------------------------
            # 🧠 start_analysis
            # -------------------------
            elif msg_type == "start_analysis":
                print(f"Analysis started for session {session_id}")
                await broadcast(session_id, {"type": "status", "status": "analysis_started"})

    except WebSocketDisconnect:
        # 切断処理（接続ごとの pid を参照してカウントをデクリメント）
        try:
            k = conn_key
            pid = conn_meta.get(session_id, {}).pop(k, None)
            if pid:
                counts = sessions[session_id].get("participant_counts", {})
                if pid in counts:
                    counts[pid] = counts.get(pid, 1) - 1
                    if counts[pid] <= 0:
                        # カウントが 0 になったら participants list から削除
                        sessions[session_id]["participant_counts"].pop(pid, None)
                        sessions[session_id]["participants"] = [
                            p for p in sessions[session_id]["participants"] if p["id"] != pid
                        ]
                        # broadcast 更新
                        await broadcast(session_id, {
                            "type": "participants",
                            "list": sessions[session_id]["participants"],
                        })
        except Exception:
            pass

        # connections から削除
        if websocket in connections.get(session_id, []):
            connections[session_id].remove(websocket)
