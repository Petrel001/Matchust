import os
import unittest
from unittest.mock import patch

from app.matcher.local_models import ENCODER, ROOT, model
from app.matcher.semantic import split_team
from app.matcher.slm_engine import parse_natural_intent, recommend_candidates
from app.schemas import CandidateProfile, SceneType, UserIntent


def post(name, text):
    return CandidateProfile(id=name, avatar_seed=name, alias=name, avatar_color='#156A54',
                            headline=text, scene='team', campus='沁苑公寓（中校区）', major_group='',
                            grade='', is_sandbox=False, offer_tags=[], seek_tags=[], boundary_tags=[],
                            free_slots=[], commitment_level='认真投入', social_style='适度交流')


class SemanticTests(unittest.TestCase):
    def setUp(self):
        self.intent = UserIntent(raw_query='我能给视频录旁白配音，想找人剪片子加字幕', social_style='适度交流')
        self.pool = [post('b', '我能为短片配音，想找剪片子的朋友'), post('a', '我会给短视频剪辑加字幕，希望有人能录旁白')]

    def test_directions_negation_and_empty_prompt(self):
        text = '虽然学过一点 Python，但我完全不会后端，这次只想负责产品和答辩，想找前端'
        parsed = parse_natural_intent(text, SceneType.team)
        self.assertEqual(parsed.offer_tags, ['产品与路演'])
        self.assertEqual(parsed.seek_tags, ['前端开发'])
        self.assertNotIn('后端', split_team(text)[0])
        self.assertEqual(split_team('黑客松求捞')[:2], ('', ''))
        self.assertEqual(parse_natural_intent('新手想找陪练', SceneType.badminton).seek_tags, ['陪练'])

    def test_style_is_opt_in_bounded_and_independent_of_mbti(self):
        from app.schemas import Introduction
        from app.matcher.slm_engine import style_adjustment
        intro = Introduction(answers='11111111', mbti='ENTP', use_style=True)
        axes = intro.preferences()
        self.assertEqual(axes, intro.model_copy(update=dict(mbti='ISFJ')).preferences())
        self.assertEqual(style_adjustment(axes, axes), .04)
        self.assertEqual(style_adjustment(axes, (-2,)*4), -.04)
        for answers in ('--------', '12121212', '00000000', '1-1-1-1-'):
            self.assertEqual(style_adjustment(axes, Introduction(answers=answers, use_style=True).preferences()), 0)
        self.assertEqual(style_adjustment(axes, Introduction(answers='11111111').preferences()), 0)
        self.pool[0].style_axes = axes
        self.pool[1].style_axes = (-2,)*4
        _, results = recommend_candidates(self.intent, self.pool, intro=intro, semantic=False)
        self.assertGreater(results[0].overall_score, results[1].overall_score)

    @unittest.skipUnless((ROOT / ENCODER / 'onnx/model_int8.onnx').is_file(), 'optional local encoder missing')
    def test_index_lifecycle_and_private_query(self):
        import tempfile
        from pathlib import Path
        from app import db
        from app.schemas import Introduction
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(db, 'DB_PATH', Path(folder) / 'isolated.db'))
        self.enterContext(patch.dict(os.environ, MATCHUST_SEMANTIC='1', MATCHUST_RERANK='0'))
        db.init_db()
        for item in self.pool:
            db.insert_candidate(item)
        encoder = model(ENCODER)
        intro = Introduction(bio='我能给视频录旁白配音', seeking='剪片子加字幕', use_intro=True)
        stats, first = recommend_candidates(UserIntent(), self.pool, intro=intro, persist=True)
        self.assertEqual(stats['semantic_pairs'], 2)
        self.assertEqual(first[0].candidate.id, 'a')
        with db._conn() as conn:
            rows = conn.execute('SELECT post, length(vectors) FROM post_vectors').fetchall()
            self.assertEqual(dict(rows), {'a': 4096, 'b': 4096})
        encoder.cache.clear()
        with patch.object(encoder, '_batch', wraps=encoder._batch) as infer:
            _, warm = recommend_candidates(UserIntent(), self.pool, intro=intro, persist=True, limit=1)
            self.assertEqual([r.overall_score for r in warm], [first[0].overall_score])
            self.assertEqual(infer.call_count, 1)
            self.assertEqual(len(infer.call_args.args[0]), 2)
        with db._conn() as conn:
            conn.execute("UPDATE post_vectors SET signature=x'00' WHERE post='b'")
        self.pool[1].headline = '我会给短视频剪辑做特效，希望有人能录旁白'
        with patch.object(encoder, '_batch', wraps=encoder._batch) as infer:
            stats, _ = recommend_candidates(UserIntent(), self.pool, intro=intro, persist=True)
            self.assertEqual(stats['semantic_pairs'], 2)
            self.assertEqual(len(infer.call_args.args[0]), 4)
        with db._conn() as conn:
            conn.execute("DELETE FROM candidates WHERE id='a'")
            self.assertEqual(conn.execute('SELECT count(*) FROM post_vectors').fetchone()[0], 1)
        intro.use_intro = False
        stats, _ = recommend_candidates(UserIntent(), self.pool, intro=intro, persist=True)
        self.assertEqual(stats['semantic_pairs'], 0)

    def test_disabled_or_missing_encoder(self):
        with patch.dict(os.environ, MATCHUST_SEMANTIC='0'):
            stats, fallback = recommend_candidates(self.intent, self.pool)
        self.assertEqual(stats['semantic_pairs'], 0)
        with patch('app.matcher.semantic.model', return_value=None):
            _, missing = recommend_candidates(self.intent, self.pool)
        self.assertEqual([r.overall_score for r in fallback], [r.overall_score for r in missing])
        self.assertFalse(any('BGE' in line for r in missing for line in r.why_match))

    @unittest.skipUnless((ROOT / ENCODER / 'onnx/model_int8.onnx').is_file(), 'optional local encoder missing')
    def test_untagged_reciprocity_and_cache(self):
        with patch.dict(os.environ, MATCHUST_SEMANTIC='1', MATCHUST_RERANK='0'):
            stats, ranked = recommend_candidates(self.intent, self.pool)
            self.assertEqual(stats['semantic_pairs'], 2)
            self.assertEqual(ranked[0].candidate.id, 'a')
            self.assertGreater(ranked[0].overall_score, ranked[1].overall_score)
            with patch.object(model(ENCODER), '_batch', side_effect=AssertionError('cache miss')):
                again, cached = recommend_candidates(self.intent, self.pool)
            self.assertEqual(again['semantic_pairs'], 2)
            self.assertEqual(cached[0].overall_score, ranked[0].overall_score)
            self.assertNotIn(self.intent.raw_query, ranked[0].model_dump_json())
