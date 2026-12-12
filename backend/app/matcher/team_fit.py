"""Choose one distinct volunteer per vacancy, globally maximizing team fit."""
from app.matcher.slm_engine import coverage, features, roles


def shortlist(goals, current, candidates, seats, common):
    needs = [role for role in goals if role not in current]
    if not seats or not needs:
        return []
    # Each mask marks filled roles. Processing all posts of an author together
    # prevents a multi-skilled person from being counted twice. At most 2^6 masks.
    authors = {}
    for post in candidates:
        offered = roles(post.offer_tags)
        fit = coverage(features(post.seek_tags), features(current), {})
        time = None if not common or not post.free_slots else bool(common.intersection(post.free_slots))
        score = 60 + round(25 * fit) + (8 if time is None else 15 if time else 0)
        for i, role in enumerate(needs):
            if role not in offered:
                continue
            edges = authors.setdefault(post.avatar_seed, {})
            if i not in edges or score > edges[i]['score']:
                edges[i] = dict(post=post.id, member=post.avatar_seed, alias=post.alias, role=role,
                                headline=post.headline, score=score, time=time,
                                reciprocal=round(fit * 100) if post.seek_tags else None)
    best = {0: (0, [])}
    for edges in authors.values():
        for mask, (score, picks) in list(best.items()):
            if len(picks) >= seats:
                continue
            for i, edge in edges.items():
                new = mask | (1 << i)
                value = score + edge['score']
                if new != mask and (new not in best or value > best[new][0]):
                    best[new] = (value, picks + [edge])
    return max(best.values(), key=lambda pair: (len(pair[1]), pair[0]))[1]
