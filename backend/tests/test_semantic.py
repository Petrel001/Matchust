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
