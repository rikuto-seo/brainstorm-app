# backend/clustering.py

from sentence_transformers import SentenceTransformer
from sklearn.cluster import KMeans
import numpy as np

# SentenceTransformerの軽量日本語モデルをロード
model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")

def cluster_words(words: list[str], n_clusters: int | None = None):
    """単語リストを意味ベクトル化してクラスタリング"""
    if not words:
        return []

    # 埋め込みベクトル生成
    vectors = model.encode(words)

    # 島の数を自動で決める（5以下 or 単語数未満）
    if n_clusters is None:
        n_clusters = min(5, len(words))

    kmeans = KMeans(n_clusters=n_clusters, random_state=0, n_init=10)
    labels = kmeans.fit_predict(vectors)

    # ラベルごとにグループ化
    clusters = []
    for label in sorted(set(labels)):
        group = [words[i] for i, l in enumerate(labels) if l == label]
        clusters.append({
            "cluster_id": int(label),
            "words": group,
        })
    return clusters
