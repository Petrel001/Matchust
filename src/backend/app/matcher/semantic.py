"""Directional text retrieval. Explicit constraints stay with the structured scorer."""
import logging
import re
from dataclasses import dataclass

import numpy as np

from app.matcher.post_cache import post_vectors
from app.matcher.local_models import ENCODER, RERANKER, model

log = logging.getLogger(__name__)
OFFER = r'我(?:会|能|做|负责|擅长|可以|主要|熟悉|只想)|只想负责|只会|擅长|提供|已有|负责过|做过|熟悉'
SEEK = r'希望(?:有人|对方|队友)|最好有人|有没有(?:人|会|懂)|希望能找|寻找|想找|想请|招募|需要|还缺|想搭|找|缺|求|招|来个|求助'
NEG = re.compile(r'不会|不懂|不想|不做|不接|不需要|别找|不找|不熟|不擅长|没做过|不负责|写不明白|搞不定|不太会|不太懂|没学过|没学会|不了解|没有经验')
SPLIT = re.compile(rf'({NEG.pattern}|{SEEK}|{OFFER})')
GENERIC = re.compile(r'^(?:我|想|一起|参加|这次|冰岩|黑客松|比赛|队友|组队|捞|同学|个|一位|人|随便看看|有没有|搭子|来|找|要|一|本人|希望|有|大家|的|吗|啊|下|请|求|们|可以|帮忙|参赛|兴趣)+$')


def split_team(text):
    """Keep unknown vocabulary, but never copy a request into an offer."""
    offered, wanted, denied = [], [], []
    destination = offered
    for clause in re.split(r'[，,。；;！!？?\n]|但是|不过|而且', text[:1200]):
        if not clause.strip():
            continue
        if re.search(r'写不明白|搞不定|没有经验|学过一点|只学过|只会一点', clause):
            denied.append(clause)
            continue
        parts = SPLIT.split(clause)
        for i in range(0, len(parts), 2):
            if i:
                marker = parts[i - 1]
                if NEG.fullmatch(marker):
                    destination = denied
                elif re.fullmatch(SEEK, marker):
                    destination = wanted
                else:
                    destination = offered
            value = parts[i].strip(' ：:~～')
            if value and not GENERIC.fullmatch(value):
                destination.append(value)
    return '，'.join(offered), '，'.join(wanted), '，'.join(denied)


def channels(profile, text):
    if profile.scene == 'team':
        offer, seek, _ = split_team(text)
    else:
        offer = seek = text.strip()

    def combine(tags, value):
        return ' '.join([*tags, value]).strip()[:384]

    return combine(profile.offer_tags, offer), combine(profile.seek_tags, seek)


@dataclass(frozen=True)
class Evidence:
    similarity: float
    directions: int
    relevance: float | None = None

    def blend(self, base, incomplete):
        # Similarity and logit transforms are heuristics, not acceptance probabilities.
        dense = max(0., min(1., (self.similarity - .25) / .60))
        if self.relevance is not None:
            dense = .65 * dense + .35 * self.relevance
        weight = (.64 if incomplete else .22) * self.directions / 2
        return base * (1 - weight) + dense * weight


def public_pair(candidate):
    offer, seek = channels(candidate, candidate.headline)
    if not offer and candidate.scene == 'team' and candidate.public_bio:
        offer = split_team(candidate.public_bio)[0]
    return offer, seek


def retrieve(intent, pool, *, rerank=False, persist=False, intro=None):
    if not pool:
        return {}
    offer, seek = channels(intent, intent.raw_query)
    if intro and intro.use_intro and intent.scene == 'team':
        if not offer:
            offer = split_team(intro.bio)[0]
        if not seek:
            seek = intro.seeking
    if not (offer or seek):
        return {}
    encoder = model(ENCODER)
    if not encoder:
        return {}
    pairs = [public_pair(c) for c in pool]
    try:
        # Keep private queries out of persistent storage and out of the public batch.
        query = encoder.predict([seek, offer])
        if persist:
            vectors = post_vectors(encoder, pool, pairs)
        else:
            vectors = encoder.predict([value for pair in pairs for value in pair]).reshape(len(pool), 2, -1)
        # Row i is (my need vs their offer, their need vs my offer).
        cos = np.einsum('nkd,kd->nk', vectors, query)
        mask = np.asarray([[bool(seek and x), bool(offer and y)] for x, y in pairs])
        counts = mask.sum(axis=1)
        scores = (cos * mask).sum(axis=1) / counts.clip(min=1)
    except Exception as error:
        log.warning('Embedding failed (%s)', type(error).__name__)
        return {}
    evidence = {c.id: Evidence(float(scores[i]), int(counts[i])) for i, c in enumerate(pool) if counts[i]}
    if not rerank or not evidence:
        return evidence
    cross = model(RERANKER)
    if not cross:
        return evidence
    # Bound CPU work and prevent demo cards or repeated posts crowding out real authors.
    order = sorted(np.flatnonzero(counts), key=lambda i: (pool[i].is_sandbox, -scores[i]))
    selected, seen, inputs = [], set(), []
    for i in order:
        person = pool[i].avatar_seed if pool[i].avatar else pool[i].id
        if person in seen:
            continue
        seen.add(person)
        selected.append(i)
        x, y = pairs[i]
        if mask[i, 0]:
            inputs.append((seek, x))
        if mask[i, 1]:
            inputs.append((y, offer))
        if len(selected) == 8:
            break
    try:
        logits = cross.predict(inputs)
        relevance = 1 / (1 + np.exp(-np.clip(logits / 3, -20, 20)))
        offset = 0
        for i in selected:
            end = offset + counts[i]
            evidence[pool[i].id] = Evidence(float(scores[i]), int(counts[i]), float(relevance[offset:end].mean()))
            offset = end
    except Exception as error:
        log.warning('Reranking failed (%s)', type(error).__name__)
    return evidence
