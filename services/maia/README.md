# Maia inference service

This optional local service exposes official Maia-2 rating-aware human move probabilities. The model warms up in the background and may download released weights. Set `MAIA_WARMUP=0` for lazy first use. Concurrent requests share the same initial load.

Maia-2 requires Python 3.10 through 3.12. Python 3.13+ is not supported.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8000
```

Endpoints:

- `GET /health`
- `POST /predict`

Inference is serialized to protect memory on laptops. The service admits at most eight active or queued predictions by default, retries one transient model failure, and returns `429` with `Retry-After` instead of building an unbounded queue. Configure these controls with `MAIA_MAX_PENDING` and `MAIA_INFERENCE_RETRIES`.

`GET /health` reports model-load state, active capacity, completed predictions, overload rejections, and model failures. The browser retries one transient `429`, `502`, `503`, or `504`. If Maia remains unavailable, coaching continues with Stockfish and forcing replies and displays an explicit degraded-mode notice.

Production deployments should still use one process per model/device and place authentication, global rate limiting, and external monitoring in front of this local service.

## Intel macOS compatibility

Official Maia-2 0.11 requests PyTorch 2.8+, but PyPI does not publish that version for Intel macOS. The service was acceptance-tested on Intel macOS with Python 3.12, PyTorch 2.2.2, NumPy 1.26.4, and Maia-2 installed without dependency resolution:

```bash
pip install 'torch==2.2.2' 'numpy<2' fastapi==0.116.1 'uvicorn[standard]==0.35.0' \
  'chess>=1.10,<2' 'einops>=0.8,<1' 'gdown>=5.2.2,<6' 'pandas>=2.2.3,<3' \
  'pyyaml>=6.0.2,<7' 'pyzstd>=0.19.1,<0.20' 'requests>=2.33,<3' 'tqdm>=4.66.3,<5'
pip install maia2==0.11.0 --no-deps
```

Run `npm run test:maia-service` for overload and recovery regressions. Run `npm run test:e2e:maia` from the project root while this service is running to exercise real model inference through the browser UI.
