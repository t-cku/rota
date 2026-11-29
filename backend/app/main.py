"""The API. Each endpoint: load from the database -> call the engine -> save."""
from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import tables  # noqa: F401  (registers the tables with Base)
from .db import Base, engine


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)  # no migrations: create tables on startup
    yield


app = FastAPI(title="Rota", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok"}
