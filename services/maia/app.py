import math
import os
from functools import lru_cache
from threading import BoundedSemaphore, Lock, Thread
from contextlib import asynccontextmanager

import chess
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

@asynccontextmanager
async def lifespan(_app):
    if os.getenv("MAIA_WARMUP", "1") == "1":
        Thread(target=warmup, daemon=True).start()
    yield


app = FastAPI(title="Brilliance Lab Maia Service", version="0.1.0", lifespan=lifespan)
_load_lock = Lock()
_runtime_status = "cold"
_inference_lock = Lock()
_state_lock = Lock()
_max_pending = max(1, int(os.getenv("MAIA_MAX_PENDING", "8")))
_inference_retries = max(0, int(os.getenv("MAIA_INFERENCE_RETRIES", "1")))
_capacity = BoundedSemaphore(_max_pending)
_state = {"active": 0, "completed": 0, "rejected": 0, "failures": 0}


class PredictionRequest(BaseModel):
    fen: str = Field(min_length=10, max_length=120)
    active_elo: int = Field(ge=800, le=2800)
    opponent_elo: int = Field(ge=800, le=2800)
    top_k: int = Field(default=8, ge=1, le=20)


@lru_cache(maxsize=1)
def load_runtime():
    from maia2 import inference, model

    return model.from_pretrained(type="rapid", device="auto"), inference.prepare(), inference


def runtime():
    global _runtime_status
    # lru_cache alone can invoke the constructor twice on concurrent misses.
    with _load_lock:
        _runtime_status = "warming"
        try:
            loaded = load_runtime()
        except Exception:
            _runtime_status = "failed"
            raise
        _runtime_status = "ready"
        return loaded


def warmup():
    try:
        runtime()
    except Exception:
        # Keep /health available and retry on the next prediction.
        with _state_lock:
            _state["failures"] += 1


@app.get("/health")
def health():
    with _state_lock:
        metrics = dict(_state)
    return {
        "status": "ok",
        "runtime": _runtime_status,
        "model_loaded": load_runtime.cache_info().currsize > 0,
        "capacity": {"active": metrics.pop("active"), "maximum": _max_pending},
        "requests": metrics,
    }


@app.post("/predict")
def predict(request: PredictionRequest):
    try:
        board = chess.Board(request.fen)
        if not board.is_valid() or board.is_game_over():
            raise ValueError("Invalid or finished position")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid FEN position.") from exc

    if not _capacity.acquire(blocking=False):
        with _state_lock:
            _state["rejected"] += 1
        raise HTTPException(
            status_code=429,
            detail="Maia is busy. Objective Stockfish analysis remains available.",
            headers={"Retry-After": "1"},
        )

    with _state_lock:
        _state["active"] += 1
    last_error = None
    try:
        maia_model, prepared, inference = runtime()
        with _inference_lock:
            for attempt in range(_inference_retries + 1):
                try:
                    probabilities, white_expected_score = inference.inference_each(
                        maia_model,
                        prepared,
                        request.fen,
                        request.active_elo,
                        request.opponent_elo,
                    )
                    if (not probabilities or not math.isfinite(white_expected_score)
                            or not 0 <= white_expected_score <= 1
                            or sum(probabilities.values()) > 1.01
                            or any(not 0 <= p <= 1 or chess.Move.from_uci(m) not in board.legal_moves
                                   for m, p in probabilities.items())):
                        raise ValueError("Invalid model output")
                    break
                except Exception as exc:
                    last_error = exc
                    if attempt == _inference_retries:
                        raise
        with _state_lock:
            _state["completed"] += 1
    except Exception as exc:
        with _state_lock:
            _state["failures"] += 1
        raise HTTPException(
            status_code=503,
            detail="Maia human-response modeling is temporarily unavailable. Objective Stockfish analysis remains available.",
            headers={"Retry-After": "1"},
        ) from (last_error or exc)
    finally:
        with _state_lock:
            _state["active"] -= 1
        _capacity.release()

    moves = sorted(probabilities.items(), key=lambda item: item[1], reverse=True)[: request.top_k]
    return {
        "moves": [{"move": move, "probability": float(probability)} for move, probability in moves],
        "whiteExpectedScore": float(white_expected_score),
        "model": "maia2-rapid",
    }
