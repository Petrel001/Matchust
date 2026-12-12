"""Bounded, process-local ONNX inference. No prompts or vectors written to disk."""
from collections import OrderedDict
from functools import lru_cache
from hashlib import sha256
import logging
import os
from pathlib import Path
from threading import Lock

import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'models'
ENCODER = 'bge-small-zh-v1.5'
RERANKER = 'bge-reranker-base'
log = logging.getLogger(__name__)
_loading = Lock()


class LocalModel:
    def __init__(self, name):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        path = ROOT / name
        self.rerank = name == RERANKER
        self.tokenizer = Tokenizer.from_file(str(path / 'tokenizer.json'))
        pad = '<pad>' if self.rerank else '[PAD]'
        self.tokenizer.enable_padding(pad_id=self.tokenizer.token_to_id(pad), pad_token=pad)
        self.tokenizer.enable_truncation(max_length=128 if self.rerank else 96)
        options = ort.SessionOptions()
        options.intra_op_num_threads = min(4, os.cpu_count() or 1)
        options.inter_op_num_threads = 1
        options.add_session_config_entry('session.intra_op.allow_spinning', '0')
        self.session = ort.InferenceSession(str(path / 'onnx/model_int8.onnx'), options,
                                            providers=['CPUExecutionProvider'])
        self.lock = Lock()
        self.cache = OrderedDict()
        self.limit = 4096 if self.rerank else 16384

    def _batch(self, inputs):
        encoded = self.tokenizer.encode_batch(inputs)
        feed = {'input_ids': np.asarray([x.ids for x in encoded], dtype=np.int64),
                'attention_mask': np.asarray([x.attention_mask for x in encoded], dtype=np.int64)}
        if not self.rerank:
            feed['token_type_ids'] = np.zeros_like(feed['input_ids'])
        output = self.session.run(None, feed)[0]
        if self.rerank:
            return output[:, 0].copy()
        vectors = output[:, 0, :].copy()
        return vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-9)

    def predict(self, items):
        keys = [sha256(repr(x).encode()).digest() for x in items]
        unique = dict(zip(keys, items))
        values = {}
        # Serialize each model's small batches to avoid exhausting CPU threads.
        with self.lock:
            missing = []
            for key in unique:
                if key in self.cache:
                    values[key] = self.cache[key]
                    self.cache.move_to_end(key)
                else:
                    missing.append(key)
            for start in range(0, len(missing), 16):
                batch = missing[start:start + 16]
                outputs = self._batch([unique[k] for k in batch])
                for key, value in zip(batch, outputs):
                    self.cache[key] = values[key] = value
                    if len(self.cache) > self.limit:
                        self.cache.popitem(last=False)
        return np.asarray([values[k] for k in keys])


@lru_cache(maxsize=2)
def _load(name):
    if not (ROOT / name / 'onnx/model_int8.onnx').is_file():
        return None
    try:
        return LocalModel(name)
    except Exception as error:
        log.warning('Cannot load %s (%s)', name, type(error).__name__)
        return None


def model(name):
    if os.getenv('MATCHUST_SEMANTIC') == '0':
        return None
    with _loading:
        return _load(name)
