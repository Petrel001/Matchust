"""Optional SQLite cache for public post embeddings only."""
import logging
import sqlite3
from hashlib import sha256

import numpy as np

from app import db

log = logging.getLogger(__name__)


def fingerprint(encoder, pair):
    return sha256(encoder.version + repr(pair).encode()).digest()


def read_posts(keys):
    found = {}
    ids = list(keys)
    with db._conn() as conn:
        for offset in range(0, len(ids), 400):
            batch = ids[offset:offset + 400]
            params = ','.join('?' for _ in batch)
            for post, signature, blob in conn.execute(
                    f'SELECT post,signature,vectors FROM post_vectors WHERE post IN ({params})', batch):
                if keys[post] != signature or len(blob) != 4096:
                    continue
                pair = np.frombuffer(blob, dtype='<f4').reshape(2, 512)
                if np.isfinite(pair).all():
                    found[post] = pair
    return found


def write_posts(rows):
    # Never hold a database lock during inference. A deleted post must stay deleted.
    with db._conn() as conn:
        conn.executemany('''INSERT OR REPLACE INTO post_vectors(post,signature,vectors)
            SELECT c.id,?,? FROM candidates c LEFT JOIN introductions i ON i.member=c.avatar_seed
            WHERE c.id=? AND COALESCE(CASE WHEN json_extract(i.details,'$.share_intro')
                THEN json_extract(i.details,'$.bio') END, '')=?''', rows)


def post_vectors(encoder, pool, pairs, *, strict=False):
    keys = {c.id: fingerprint(encoder, pair) for c, pair in zip(pool, pairs)}
    try:
        cached = read_posts(keys)
    except sqlite3.Error:
        if strict:
            raise
        log.warning('Post cache unavailable, encoding in memory')
        cached = {}
    missing = [i for i, c in enumerate(pool) if c.id not in cached]
    if missing:
        # Limit transient allocations when preparing a large, newly imported database.
        for start in range(0, len(missing), 128):
            batch = missing[start:start + 128]
            fresh = encoder.predict([value for i in batch for value in pairs[i]]).reshape(-1, 2, 512)
            rows = []
            for i, pair in zip(batch, fresh):
                post = pool[i].id
                cached[post] = pair
                rows.append((keys[post], pair.astype('<f4', copy=False).tobytes(), post, pool[i].public_bio))
            try:
                write_posts(rows)
            except sqlite3.Error:
                if strict:
                    raise
                log.warning('Skipping post cache write')
    return np.asarray([cached[c.id] for c in pool])
