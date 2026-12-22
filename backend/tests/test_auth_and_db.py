"""Authentication and Database persistence tests for Pactora."""

from __future__ import annotations

import os
import sys

from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import auth
import db as db_module
import main


def test_register_login_guest_and_history_crud(tmp_path, monkeypatch):
    test_db = db_module.DatabaseManager(uri="", local_path=tmp_path / "test_local_db.json")
    monkeypatch.setattr(db_module, "db", test_db)
    monkeypatch.setattr(auth, "db", test_db)
    monkeypatch.setattr(main, "db", test_db)

    client = TestClient(main.app)

    # 1. Status reports database mode
    st = client.get("/status")
    assert st.status_code == 200
    assert st.json() == {"status": "ok", "database": "local_fallback"}

    # 2. Register new user
    reg = client.post(
        "/auth/register",
        json={"name": "Alice", "email": "alice@example.com", "password": "secret123"},
    )
    assert reg.status_code == 200
    reg_data = reg.json()
    assert reg_data["user"]["email"] == "alice@example.com"
    token = reg_data["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Duplicate registration -> 409
    dup = client.post(
        "/auth/register",
        json={"name": "Alice", "email": "alice@example.com", "password": "secret123"},
    )
    assert dup.status_code == 409

    # 3. Wrong password -> 401; valid login -> 200
    bad_login = client.post("/auth/login", json={"email": "alice@example.com", "password": "wrong"})
    assert bad_login.status_code == 401

    good_login = client.post("/auth/login", json={"email": "alice@example.com", "password": "secret123"})
    assert good_login.status_code == 200
    assert good_login.json()["user"]["name"] == "Alice"

    # 4. /auth/me requires valid token
    assert client.get("/auth/me").status_code == 401
    me_res = client.get("/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "alice@example.com"

    # 5. Guest demo login
    guest = client.post("/auth/guest")
    assert guest.status_code == 200
    assert guest.json()["user"]["is_guest"] is True

    # 6. Scoped history save/list/delete
    save_res = client.post(
        "/history",
        headers=headers,
        json={"id": "run-1", "scenario": "Vendor Pricing Negotiation", "outcome": "Agreement reached", "finalOffer": 54000},
    )
    assert save_res.status_code == 200

    list_res = client.get("/history", headers=headers)
    assert list_res.status_code == 200
    assert len(list_res.json()["items"]) == 1
    assert list_res.json()["items"][0]["id"] == "run-1"

    del_res = client.delete("/history/run-1", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
    assert client.get("/history", headers=headers).json()["items"] == []

    # 7. Agents and scenarios CRUD
    ag = client.post("/user-agents", headers=headers, json={"id": "ag-1", "name": "Custom Buyer"})
    assert ag.status_code == 200
    assert len(client.get("/user-agents", headers=headers).json()["items"]) == 1

    sc = client.post("/user-scenarios", headers=headers, json={"id": "sc-1", "title": "SaaS Renewal"})
    assert sc.status_code == 200
    assert len(client.get("/user-scenarios", headers=headers).json()["items"]) == 1
