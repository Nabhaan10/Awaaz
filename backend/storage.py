"""Lightweight JSON + NumPy (.npy) persistence with zero database setup."""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

from config import settings


class LocalStorage:
    """Thread-safe file persistence for complaints, clusters, embeddings, and call logs."""

    def __init__(self, data_dir: Path | None = None) -> None:
        self.data_dir = Path(data_dir or settings.data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()

        self.complaints_path = self.data_dir / "complaints.json"
        self.clusters_path = self.data_dir / "clusters.json"
        self.departments_path = self.data_dir / "departments.json"
        self.model_calls_path = self.data_dir / "model_calls.json"
        self.users_path = self.data_dir / "users.json"
        self.sessions_path = self.data_dir / "sessions.json"
        self.embeddings_path = self.data_dir / "embeddings.npy"
        self.centroids_path = self.data_dir / "centroids.npy"
        self.cluster_centroids_path = self.data_dir / "cluster_centroids.npy"

    def _read_json(self, path: Path, default: Any) -> Any:
        with self._lock:
            if not path.exists():
                return default
            with path.open("r", encoding="utf-8") as f:
                return json.load(f)

    def _replace_with_retry(self, tmp_path: Path, target_path: Path) -> None:
        for attempt in range(4):
            try:
                tmp_path.replace(target_path)
                return
            except PermissionError:
                if attempt == 3:
                    raise
                time.sleep(0.015 * (attempt + 1))

    def _write_json(self, path: Path, payload: Any) -> None:
        with self._lock:
            tmp_path = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
            with tmp_path.open("w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
            self._replace_with_retry(tmp_path, path)

    def _read_npy(self, path: Path) -> np.ndarray | None:
        with self._lock:
            if not path.exists():
                return None
            return np.load(path, allow_pickle=False).astype(np.float32)

    def _write_npy(self, path: Path, array: np.ndarray) -> None:
        with self._lock:
            tmp_path = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp.npy")
            with tmp_path.open("wb") as f:
                np.save(f, np.asarray(array, dtype=np.float32), allow_pickle=False)
            self._replace_with_retry(tmp_path, path)

    def is_initialized(self) -> bool:
        """Return True when seeded complaints and embeddings exist on disk."""
        return (
            self.complaints_path.exists()
            and self.clusters_path.exists()
            and self.embeddings_path.exists()
            and self.centroids_path.exists()
        )

    def load_departments(self) -> list[dict[str, Any]]:
        return self._read_json(self.departments_path, [])

    def save_departments(self, departments: list[dict[str, Any]]) -> None:
        self._write_json(self.departments_path, departments)

    def load_users(self) -> list[dict[str, Any]]:
        return self._read_json(self.users_path, [])

    def save_users(self, users: list[dict[str, Any]]) -> None:
        self._write_json(self.users_path, users)

    def load_sessions(self) -> list[dict[str, Any]]:
        return self._read_json(self.sessions_path, [])

    def save_sessions(self, sessions: list[dict[str, Any]]) -> None:
        self._write_json(self.sessions_path, sessions)

    def load_complaints(self) -> list[dict[str, Any]]:
        return self._read_json(self.complaints_path, [])

    def save_complaints(self, complaints: list[dict[str, Any]]) -> None:
        self._write_json(self.complaints_path, complaints)

    def load_clusters(self) -> list[dict[str, Any]]:
        return self._read_json(self.clusters_path, [])

    def save_clusters(self, clusters: list[dict[str, Any]]) -> None:
        self._write_json(self.clusters_path, clusters)

    def load_embeddings(self) -> np.ndarray | None:
        return self._read_npy(self.embeddings_path)

    def save_embeddings(self, embeddings: np.ndarray) -> None:
        self._write_npy(self.embeddings_path, embeddings)

    def load_centroids(self) -> np.ndarray | None:
        return self._read_npy(self.centroids_path)

    def save_centroids(self, centroids: np.ndarray) -> None:
        self._write_npy(self.centroids_path, centroids)

    def load_cluster_centroids(self) -> np.ndarray | None:
        return self._read_npy(self.cluster_centroids_path)

    def save_cluster_centroids(self, cluster_centroids: np.ndarray) -> None:
        self._write_npy(self.cluster_centroids_path, cluster_centroids)

    def load_model_calls(self) -> list[dict[str, Any]]:
        return self._read_json(self.model_calls_path, [])

    def save_model_calls(self, calls: list[dict[str, Any]]) -> None:
        self._write_json(self.model_calls_path, calls)

    def clear_all(self) -> None:
        """Delete persisted artifacts prior to a clean re-seed."""
        with self._lock:
            for path in [
                self.complaints_path,
                self.clusters_path,
                self.departments_path,
                self.model_calls_path,
                self.embeddings_path,
                self.centroids_path,
                self.cluster_centroids_path,
            ]:
                if path.exists():
                    path.unlink()


storage = LocalStorage()
