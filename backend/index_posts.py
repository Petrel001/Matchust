"""Build the public post index before accepting traffic, e.g. after an import."""
from dotenv import load_dotenv

from app import db
from app.matcher.local_models import ENCODER, model
from app.matcher.post_cache import post_vectors
from app.matcher.semantic import public_pair
from app.schemas import SceneType


def build():
    load_dotenv()
    db.init_db()
    encoder = model(ENCODER)
    if encoder is None:
        raise RuntimeError('Install BGE and enable MATCHUST_SEMANTIC before indexing')
    for scene in SceneType:
        posts = db.list_candidates(scene)
        for start in range(0, len(posts), 256):
            batch = posts[start:start + 256]
            post_vectors(encoder, batch, [public_pair(p) for p in batch], strict=True)
        print(scene.value, len(posts))


if __name__ == '__main__':
    build()
