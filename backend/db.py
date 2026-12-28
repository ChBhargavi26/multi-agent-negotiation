"""Database layer for Pactora: MongoDB via PyMongo with automatic local JSON fallback."""

from __future__ import annotations

import copy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import threading
import uuid
from typing import Any, Dict, List, Optional

import config

try:
    import certifi
except ImportError:  # pragma: no cover
    certifi = None

try:
    from pymongo import DESCENDING, MongoClient
    from pymongo.errors import PyMongoError
except ImportError:  # pragma: no cover
    DESCENDING = -1
    MongoClient = None
    PyMongoError = Exception


DEFAULT_LOCAL_DB_PATH = Path(__file__).resolve().parent / "data" / "local_db.json"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class LocalJsonStore:
    """Thread-safe local JSON persistence fallback when MongoDB is not configured/running."""

    def __init__(self, path: Path = DEFAULT_LOCAL_DB_PATH) -> None:
        self.path = Path(path)
        self._lock = threading.Lock()
        self._data: Dict[str, List[Dict[str, Any]]] = {
            "users": [],
            "negotiations": [],
            "agents": [],
            "scenarios": [],
        }
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                for key in ("users", "negotiations", "agents", "scenarios"):
                    if isinstance(raw.get(key), list):
                        self._data[key] = raw[key]
        except (OSError, json.JSONDecodeError):
            pass

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self._data, indent=2), encoding="utf-8")

    def find_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        norm = email.strip().lower()
        with self._lock:
            for user in self._data["users"]:
                if user.get("email", "").lower() == norm:
                    return copy.deepcopy(user)
        return None

    def find_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            for user in self._data["users"]:
                if user.get("id") == user_id:
                    return copy.deepcopy(user)
        return None

    def insert_user(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            item = copy.deepcopy(doc)
            item.setdefault("id", str(uuid.uuid4()))
            item.setdefault("created_at", _utc_now())
            self._data["users"].append(item)
            self._save()
            return copy.deepcopy(item)

    def list_items(self, collection: str, user_id: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
        with self._lock:
            rows = list(self._data.get(collection, []))
        if user_id is not None:
            rows = [r for r in rows if r.get("user_id") in (user_id, None)]
        rows.sort(key=lambda r: r.get("created_at") or r.get("completed_at") or "", reverse=True)
        return copy.deepcopy(rows[:limit])

    def insert_item(self, collection: str, doc: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            item = copy.deepcopy(doc)
            item.setdefault("id", str(uuid.uuid4()))
            item.setdefault("created_at", _utc_now())
            items = self._data.setdefault(collection, [])
            # Replace if same id exists
            items[:] = [x for x in items if x.get("id") != item["id"]]
            items.insert(0, item)
            self._save()
            return copy.deepcopy(item)

    def delete_item(self, collection: str, item_id: str, user_id: Optional[str] = None) -> bool:
        with self._lock:
            items = self._data.get(collection, [])
            before = len(items)
            items[:] = [
                x
                for x in items
                if not (
                    x.get("id") == item_id
                    and (user_id is None or x.get("user_id") in (user_id, None))
                )
            ]
            changed = len(items) < before
            if changed:
                self._save()
            return changed


class DatabaseManager:
    """Unified repository API backed by MongoDB when available, else LocalJsonStore."""

    def __init__(self, uri: Optional[str] = None, db_name: Optional[str] = None, local_path: Path = DEFAULT_LOCAL_DB_PATH) -> None:
        self.uri = config.MONGODB_URI if uri is None else uri.strip()
        self.db_name = db_name or config.MONGODB_DB_NAME
        self._local = LocalJsonStore(local_path)
        self._client = None
        self._mongo_db = None
        self._backend_mode = "local_fallback"
        self._connect()

    def _connect(self) -> None:
        if not self.uri or MongoClient is None:
            self._backend_mode = "local_fallback"
            self._mongo_db = None
            return
        try:
            client_kwargs: Dict[str, Any] = {"serverSelectionTimeoutMS": 5000}
            if certifi is not None and (
                self.uri.startswith("mongodb+srv://") or "tls=true" in self.uri.lower()
            ):
                client_kwargs["tlsCAFile"] = certifi.where()
            client = MongoClient(self.uri, **client_kwargs)
            client.admin.command("ping")
            db = client[self.db_name]
            db["users"].create_index("email", unique=True)
            db["negotiations"].create_index([("user_id", 1), ("created_at", DESCENDING)])
            self._client = client
            self._mongo_db = db
            self._backend_mode = "mongodb"
        except PyMongoError:
            self._client = None
            self._mongo_db = None
            self._backend_mode = "local_fallback"

    @property
    def mode(self) -> str:
        return self._backend_mode

    @staticmethod
    def _clean_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        if doc is None:
            return None
        cleaned = dict(doc)
        cleaned.pop("_id", None)
        return cleaned

    def find_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        if self._mongo_db is not None:
            try:
                doc = self._mongo_db["users"].find_one({"email": email.strip().lower()})
                return self._clean_doc(doc)
            except PyMongoError:
                pass
        return self._local.find_user_by_email(email)

    def find_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        if self._mongo_db is not None:
            try:
                doc = self._mongo_db["users"].find_one({"id": user_id})
                return self._clean_doc(doc)
            except PyMongoError:
                pass
        return self._local.find_user_by_id(user_id)

    def create_user(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        payload = {
            **doc,
            "id": doc.get("id") or str(uuid.uuid4()),
            "email": doc["email"].strip().lower(),
            "created_at": doc.get("created_at") or _utc_now(),
        }
        if self._mongo_db is not None:
            try:
                self._mongo_db["users"].insert_one(dict(payload))
                return payload
            except PyMongoError:
                pass
        return self._local.insert_user(payload)

    def list_items(self, collection: str, user_id: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
        if self._mongo_db is not None:
            try:
                query: Dict[str, Any] = {}
                if user_id is not None:
                    query["user_id"] = {"$in": [user_id, None]}
                cursor = (
                    self._mongo_db[collection]
                    .find(query)
                    .sort("created_at", DESCENDING)
                    .limit(limit)
                )
                return [self._clean_doc(d) for d in cursor if d is not None]
            except PyMongoError:
                pass
        return self._local.list_items(collection, user_id=user_id, limit=limit)

    def save_item(self, collection: str, doc: Dict[str, Any]) -> Dict[str, Any]:
        payload = {
            **doc,
            "id": doc.get("id") or str(uuid.uuid4()),
            "created_at": doc.get("created_at") or _utc_now(),
        }
        if self._mongo_db is not None:
            try:
                self._mongo_db[collection].replace_one({"id": payload["id"]}, dict(payload), upsert=True)
                return payload
            except PyMongoError:
                pass
        return self._local.insert_item(collection, payload)

    def delete_item(self, collection: str, item_id: str, user_id: Optional[str] = None) -> bool:
        if self._mongo_db is not None:
            try:
                query: Dict[str, Any] = {"id": item_id}
                if user_id is not None:
                    query["user_id"] = {"$in": [user_id, None]}
                res = self._mongo_db[collection].delete_one(query)
                return res.deleted_count > 0
            except PyMongoError:
                pass
        return self._local.delete_item(collection, item_id, user_id=user_id)


db = DatabaseManager()
