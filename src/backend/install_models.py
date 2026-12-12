"""Install pinned local inference files. No requests are made during inference."""
import argparse
import hashlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx

FILES = {
    'bge-small-zh-v1.5': {
        'onnx/model_int8.onnx': 'b9837c19ce154ff0726d398ee77abbc03a7faf0476c6f93016c84e531be7ebb5',
        'tokenizer.json': '48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26',
    },
    'bge-reranker-base': {
        'onnx/model_int8.onnx': '2059d8ef0b6e935b4845e11b38c9af9e9e2e7b91f69fc99efe03254e0a7da8d3',
        'tokenizer.json': '48564c5c7d3fa64d85d95e65414a542385f88b0f128fd8d4163fd7a57f2be05c',
    },
}
ROOT = Path(__file__).resolve().parent / 'models'


def valid(path, digest):
    if not path.is_file():
        return False
    with path.open('rb') as file:
        return hashlib.file_digest(file, 'sha256').hexdigest() == digest


def install(item):
    name, filename, digest = item
    path = ROOT / name / filename
    path.parent.mkdir(exist_ok=True, parents=True)
    if valid(path, digest):
        return
    for base in ['https://modelscope.cn/models', 'https://huggingface.co', 'https://hf-mirror.com']:
        with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
            temp = Path(tmp.name)
        try:
            url = f'{base}/Xenova/{name}/resolve/main/{filename}'
            with httpx.stream('GET', url, timeout=45, follow_redirects=True) as response:
                response.raise_for_status()
                with temp.open('wb') as file:
                    for chunk in response.iter_bytes():
                        file.write(chunk)
            if valid(temp, digest):
                temp.replace(path)
                print('Verified', name, filename, path.stat().st_size, flush=True)
                return
        except httpx.HTTPError as exc:
            print(name, filename, base, type(exc).__name__, flush=True)
        finally:
            temp.unlink(missing_ok=True)
    raise RuntimeError(f'Failed to fetch verified {name}/{filename}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--reranker', action='store_true')
    args = parser.parse_args()
    jobs = [(name, file, digest) for name, files in FILES.items()
            if args.reranker or 'reranker' not in name for file, digest in files.items()]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(install, jobs))
