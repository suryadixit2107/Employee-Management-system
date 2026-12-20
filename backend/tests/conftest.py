"""Test setup: every test gets a fresh SQLite database with the seed data.

SQLite keeps the tests fast and lets them run without the postgres container:
    docker compose run --rm backend pytest
"""
import os
import tempfile

# must be set before the app is imported (settings are read once)
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["SEED_PASSWORD"] = "Password@123"
os.environ["SMTP_HOST"] = ""  # tests never talk to a mail server: emails stay in app.mailer.outbox

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import (
    models,  # noqa: E402,F401
    seed,  # noqa: E402
)
from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "Password@123"


@pytest.fixture()
def outbox():
    from app.mailer import outbox as box

    box.clear()
    return box


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    seed.run()
    with TestClient(app) as c:
        yield c


def login(client: TestClient, email: str, password: str = PASSWORD) -> dict:
    """Log in and return the Authorization header."""
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture()
def admin(client):
    return login(client, "admin@employee.stpl")


@pytest.fixture()
def hr(client):
    return login(client, "hr@employee.stpl")


@pytest.fixture()
def employee(client):
    return login(client, "rahul.verma@employee.stpl")
