import React, { useState, useEffect } from "react";
import { updateProfile } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "../firebase";
import { useAuth } from "../context/AuthContext";
import "../styles/settings.css";

const Settings: React.FC = () => {
    const { user } = useAuth();
    const [name, setName] = useState("");
    const [photoURL, setPhotoURL] = useState("");
    const [preview, setPreview] = useState<string | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);

    // ユーザー情報のロード
    useEffect(() => {
        if (!user) return;
        const loadProfile = async () => {
            const docRef = doc(db, "users", user.uid);
            const snap = await getDoc(docRef);
            if (snap.exists()) {
                const data = snap.data();
                setName(data.name || user.displayName || "");
                setPhotoURL(data.photoURL || user.photoURL || "");
            } else {
                setName(user.displayName || "");
                setPhotoURL(user.photoURL || "");
            }
        };
        loadProfile();
    }, [user]);

    // 画像選択時
    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0];
        if (selected) {
            setFile(selected);
            const reader = new FileReader();
            reader.onloadend = () => setPreview(reader.result as string);
            reader.readAsDataURL(selected);
        }
    };

    // 保存処理
    const handleSave = async () => {
        if (!user) return;
        setSaving(true);
        try {
            let newPhotoURL = photoURL;

            // Firebase Storage にアップロード
            if (file) {
                const fileRef = ref(storage, `profile_images/${user.uid}`);
                await uploadBytes(fileRef, file);
                newPhotoURL = await getDownloadURL(fileRef);
            }

            // Auth 更新
            await updateProfile(user, {
                displayName: name,
                photoURL: newPhotoURL,
            });

            // Firestore 更新
            const userRef = doc(db, "users", user.uid);
            await updateDoc(userRef, {
                name,
                photoURL: newPhotoURL,
            });

            setPhotoURL(newPhotoURL);
            setPreview(null);
            alert("プロフィールを更新しました！");
        } catch (err) {
            console.error("Error updating profile:", err);
            alert("更新に失敗しました。");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="settings-page">
            <div className="settings-header">
                <h1>プロフィール設定</h1>
                <p>ユーザー情報を編集できます</p>
            </div>

            <div className="settings-card">
                <label>名前</label>
                <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />

                <label>プロフィール画像</label>
                <input type="file" accept="image/*" onChange={handleImageChange} />

                {(preview || photoURL) && (
                    <div className="mt-3 flex items-center gap-3">
                        <img
                            src={preview || photoURL}
                            alt="preview"
                            style={{
                                width: "64px",
                                height: "64px",
                                borderRadius: "50%",
                                objectFit: "cover",
                                border: "1px solid #ccc",
                            }}
                        />
                        <span className="text-sm text-gray-500">プレビュー</span>
                    </div>
                )}

            </div>

            <div className="settings-footer">
                <button
                    disabled={saving}
                    onClick={handleSave}
                    className="btn-save"
                >
                    {saving ? "保存中..." : "保存する"}
                </button>
            </div>
        </div>
    );
};

export default Settings;
