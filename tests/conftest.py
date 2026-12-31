"""Keep every test process away from the developer's local database."""

import os

os.environ["APP_ENV"] = "development"
os.environ["DATABASE_URL"] = "sqlite:////tmp/english-jatu-test.db"
