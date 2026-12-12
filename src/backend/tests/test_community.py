import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from secrets import token_hex
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import db, main
from app.integrations.bingyan_client import BingyanClient


class CommunityTests(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(db, 'DB_PATH', Path(tmp) / 'community.sqlite'))
        self.client = self.enterContext(TestClient(main.app))
        self.users = [{'X-Matchust-Profile': token_hex(32)} for _ in range(4)]
        self.ids = [self.post('/profile', i, nickname=f'Member {i}').raise_for_status().json()['avatar']['seed']
                    for i in range(4)]

    def post(self, endpoint, user, **body):
        return self.client.post('/api' + endpoint, headers=self.users[user], json=body)

    def read(self, endpoint, user):
        return self.client.get('/api' + endpoint, headers=self.users[user]).raise_for_status().json()

    def test_introduction_scope_update_and_clear(self):
        endpoint = '/api/profile/introduction'
        private = dict(bio='Editor', seeking='Private goal', boundaries='Private limit', mbti='INTP',
                       answers='11221122', use_intro=True, use_style=True)
        def save(data):
            return self.client.put(endpoint, headers=self.users[0], json=data)
        self.assertEqual(self.client.put(endpoint, json=private).status_code, 401)
        self.assertEqual(save(dict(private, mbti='ABCD')).status_code, 422)
        self.assertEqual(save(dict(private, answers='111')).status_code, 422)
        self.assertEqual(save(dict(private, bio='a'*361)).status_code, 422)
        post = self.post('/plaza', 0, headline='Looking for a team').json()['post']
        def public():
            return next(p for p in self.client.get('/api/plaza').json() if p['id'] == post['id'])
        save(private).raise_for_status()
        self.assertEqual(public()['public_bio'], '')
        self.assertEqual(self.read('/profile', 0)['introduction']['mbti'], 'INTP')
        self.assertEqual(self.read('/profile', 1)['introduction']['bio'], '')
        save(dict(private, share_intro=True)).raise_for_status()
        self.assertEqual(public()['public_bio'], private['bio'])
        data = self.post('/match/recommend', 1, raw_query='Video').json()
        for value in ('INTP', 'Private goal', 'Private limit', '11221122', 'style_axes'):
            self.assertNotIn(value, str(public()))
            self.assertNotIn(value, str(data))
        save({}).raise_for_status()
        self.assertEqual(public()['public_bio'], '')
        with db._conn() as conn:
            self.assertIsNone(conn.execute('SELECT post FROM post_vectors WHERE post=?', (post['id'],)).fetchone())
        self.assertEqual(self.read('/profile', 0)['introduction']['answers'], '--------')

    def test_reciprocal_ranking_and_missing_time(self):
        def post(user, text, slots):
            return self.post('/plaza', user, headline=text, free_slots=slots).raise_for_status().json()['post']
        empty = post(0, '一起参加比赛', [])
        self.assertEqual((empty['offer_tags'], empty['seek_tags']), ([], []))
        post(1, '我会后端，找前端', ['mon_am'])
        post(2, '找 Python，我会 Vue', ['tue_pm'])
        post(3, '我会 React，缺后端', [])
        def rank():
            data = self.post('/match/recommend', 0, offer_tags=['FastAPI'], seek_tags=['前端'],
                             free_slots=['mon_am']).raise_for_status().json()
            return [r for r in data['recommendations'] if not r['candidate']['is_sandbox']]
        ranked = rank()
        self.assertEqual([r['candidate']['avatar_seed'] for r in ranked], [self.ids[3], self.ids[2], self.ids[1]])
        self.assertEqual(ranked[0]['score_a_to_b'], 1)
        self.assertEqual(ranked[0]['score_b_to_a'], 1)
        self.assertEqual(ranked[-1]['overall_score'], 0)
        self.assertFalse(ranked[0]['common_slots'])
        better = post(2, '我会 JavaScript，找 Python', ['mon_am', 'mon_am'])
        ranked = rank()
        self.assertEqual(len(ranked), 3)
        self.assertEqual(ranked[0]['candidate']['id'], better['id'])
        self.assertEqual(len(ranked[0]['common_slots']), 1)

    def test_idf_by_author_and_load_from_real_invites(self):
        def publish(i, skill):
            return self.post('/plaza', i, headline='Map', offer_tags=[skill], seek_tags=['Python']).json()['post']
        publish(1, 'Vue')
        publish(2, 'React')
        designer = publish(3, 'Figma')
        def rank():
            items = self.post('/match/recommend', 0, offer_tags=['后端'], seek_tags=['UI', 'React']).json()['recommendations']
            return [item for item in items if item['candidate']['avatar'] and not item['candidate']['is_sandbox']]
        first = rank()[0]
        self.assertEqual(first['candidate']['id'], designer['id'])
        self.assertGreater(first['score_a_to_b'], 0.5)
        publish(1, 'Vue')
        self.assertEqual(first['score_a_to_b'], rank()[0]['score_a_to_b'])
        ticket = self.post('/contracts', 2, candidate_id=designer['id'], user_intent={}, slot_label='Friday',
                           midpoint_location='Library', overall_score=0, relation_type='', initial_message='Hi').raise_for_status().json()
        loaded = rank()
        self.assertNotEqual(loaded[0]['candidate']['id'], designer['id'])
        self.assertEqual(loaded[-1]['overall_score'], first['overall_score'])
        self.post('/contracts/' + ticket['id'] + '/decision', 3, action='decline').raise_for_status()
        self.assertEqual(rank()[0]['candidate']['id'], designer['id'])

    def test_global_assignment_invite_and_votes(self):
        team = self.post('/teams', 0, title='Map', capacity=3, role='设计', description='缺前端和后端').json()['id']
        root = '/teams/' + team
        def plan(i=0):
            return self.read(root + '/plan', i)
        def vote(i, slots):
            return self.post(root + '/votes', i, slots=slots).raise_for_status()
        def meeting(i, slot):
            return self.post(root + '/meeting', i, slot=slot)
        self.assertEqual(plan()['picks'], [])
        for user, offer in [(1, '全栈'), (1, 'React'), (2, 'Vue')]:
            self.post('/plaza', user, headline='找设计', offer_tags=[offer]).raise_for_status()
        picks = plan()['picks']
        self.assertEqual({p['member']: p['role'] for p in picks},
                         {self.ids[1]: '后端开发', self.ids[2]: '前端开发'})
        self.assertEqual(self.post(root + '/goals', 3, goals=[]).status_code, 403)
        for pick in picks:
            self.post(root + '/invite/' + pick['post'], 0, role=pick['role']).raise_for_status()
        self.assertEqual(len(self.read('/teams', 3)[0]['roster']), 1)
        self.assertEqual(self.read('/teams', 1)[0]['mine'], 'invited')
        self.assertEqual(self.client.get('/api' + root + '/plan', headers=self.users[1]).status_code, 403)
        self.assertEqual(self.post(root + '/accept', 3).status_code, 409)
        for i in (1, 2):
            self.post(root + '/accept', i).raise_for_status()
        self.assertNotIn('goals', plan(1))
        self.assertEqual(self.post(root + '/votes', 3, slots=[]).status_code, 403)
        self.assertEqual(self.post(root + '/votes', 1, slots=['invalid']).status_code, 422)
        vote(0, ['mon_am', 'tue_pm'])
        vote(1, ['mon_am', 'mon_am'])
        self.assertIsNone(plan(2)['mine'])
        self.assertEqual(plan()['common'], [])
        self.assertEqual(meeting(0, 'mon_am').status_code, 409)
        vote(2, [])
        self.assertEqual(plan()['submitted'], 3)
        self.assertEqual(plan()['common'], [])
        vote(2, ['mon_am', 'tue_pm'])
        self.assertEqual(plan()['common'], ['mon_am'])
        self.assertEqual(meeting(1, 'mon_am').status_code, 403)
        meeting(0, 'mon_am').raise_for_status()
        self.assertEqual(plan(2)['meeting'], 'mon_am')
        vote(1, None)
        self.assertEqual(plan()['common'], [])
        self.post(root + '/leave', 1).raise_for_status()
        meeting(0, 'tue_pm').raise_for_status()
        meeting(0, None).raise_for_status()
        self.assertIsNone(plan()['meeting'])
        self.post(root + '/leave', 2).raise_for_status()
        self.assertEqual(plan()['submitted'], 1)

    def test_invite_races_for_one_seat(self):
        team = self.post('/teams', 0, title='Test', capacity=2, role='后端', description='招前端').json()['id']
        root = '/teams/' + team
        for user in (1, 2):
            post = self.post('/plaza', user, headline='我会 React').json()['post']
            self.post(root + '/invite/' + post['id'], 0, role='前端开发').raise_for_status()
        with ThreadPoolExecutor(2) as pool:
            attempts = list(pool.map(lambda i: self.post(root + '/accept', i), (1, 2)))
        self.assertEqual(sorted(r.status_code for r in attempts), [200, 409])
        self.assertEqual(len(self.read('/teams', 3)[0]['roster']), 2)

    def test_existing_profile_upgrade(self):
        original = self.read('/profile', 0)
        with db._conn() as conn:
            conn.execute('DROP TABLE devices')
        db.init_db()
        self.assertEqual(self.read('/profile', 0), original)
        self.assertEqual(self.read('/devices', 0)['count'], 1)

    def test_pairing_replay_expiry_and_revocation(self):
        code = self.post('/devices/code', 0).json()['code']
        with patch('app.profiles.time.time', return_value=9_000_000_000):
            self.assertEqual(self.client.post('/api/devices/login', json={'code': code}).status_code, 400)
        code = self.post('/devices/code', 0).json()['code']
        with ThreadPoolExecutor(2) as pool:
            attempts = list(pool.map(lambda _: self.client.post('/api/devices/login', json={'code': code}), range(2)))
        self.assertEqual(sorted(r.status_code for r in attempts), [200, 400])
        token = next(r.json()['token'] for r in attempts if r.status_code == 200)
        self.users.append({'X-Matchust-Profile': token})
        self.assertEqual(self.read('/profile', 4), self.read('/profile', 0))
        self.assertEqual(self.read('/devices', 0)['count'], 2)
        self.post('/devices/revoke-others', 4).raise_for_status()
        db.init_db()
        self.assertEqual(self.client.get('/api/profile', headers=self.users[0]).status_code, 401)
        self.assertEqual(self.read('/profile', 4)['avatar']['seed'], self.ids[0])
        self.assertEqual(self.post('/devices/logout', 4).status_code, 409)

    def test_capacity_and_channel_privacy(self):
        team = self.post('/teams', 0, title='Team', capacity=3, role='Captain', description='Map').json()['id']
        root = '/teams/' + team
        def approve(i, actor=0):
            return self.post(root + '/applications/' + self.ids[i] + '/approve', actor)
        for i in [1, 2, 3]:
            self.post(root + '/apply', i, role='Developer').raise_for_status()
        self.assertEqual(self.post(root + '/apply', 1, role='Developer').status_code, 409)
        self.assertEqual(len(self.read('/teams', 1)[0]['roster']), 2)
        self.assertEqual(len(self.client.get('/api/teams').json()[0]['roster']), 1)
        self.assertEqual(approve(1, 2).status_code, 403)
        self.assertEqual(self.post(root + '/messages', 1, content='early').status_code, 403)
        self.post(root + '/recruiting/pause', 0).raise_for_status()
        self.assertEqual(approve(1).status_code, 409)
        self.post(root + '/recruiting/open', 0).raise_for_status()
        approve(1).raise_for_status()
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(approve, [2, 3]))
        self.assertEqual(sorted(r.status_code for r in results), [200, 409])
        outsider = 2 if results[0].status_code == 409 else 3
        self.assertEqual(len([r for r in self.read('/teams', 0)[0]['roster'] if r['status'] == 'joined']), 3)
        self.post(root + '/messages', 1, content='Private discussion').raise_for_status()
        self.assertEqual(self.read(root + '/messages', 0)[0]['content'], 'Private discussion')
        self.assertEqual(self.client.get('/api' + root + '/messages', headers=self.users[outsider]).status_code, 403)
        self.assertEqual(self.read('/notices', outsider)['unread'], 0)
        inbox = self.read('/notices', 0)
        self.assertNotIn('Private discussion', str(inbox))
        self.post(root + '/messages', 1, content='Later').raise_for_status()
        self.post('/notices/read?through=' + str(inbox['revision']), 0).raise_for_status()
        self.assertEqual(self.read('/notices', 0)['unread'], 1)
        self.post(root + '/leave', 1).raise_for_status()
        self.assertEqual(self.post(root + '/messages', 1, content='late').status_code, 403)
        approve(outsider).raise_for_status()


class BingyanContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_notification_lifecycle(self):
        service = BingyanClient()
        service.api_key = token_hex(12)
        sent = []
        def respond(request):
            sent.append(request)
            if request.method == 'POST':
                return httpx.Response(201, json={'message_id': 42, 'delivery': 'push', 'at': '12:00'})
            return httpx.Response(204)
        client = httpx.AsyncClient
        with patch('app.integrations.bingyan_client.httpx.AsyncClient',
                   side_effect=lambda **kw: client(transport=httpx.MockTransport(respond), **kw)):
            ok, nid, _ = await service.schedule_push_notification('Title', 'Reminder')
            self.assertTrue(ok)
            self.assertEqual(nid, '42')
            self.assertTrue(await service.cancel_push_notification(nid))
        create, cancel = sent
        self.assertIn('Idempotency-Key', create.headers)
        self.assertEqual(json.loads(create.content)['body'], 'Reminder')
        self.assertEqual(cancel.method, 'DELETE')
        self.assertEqual(json.loads(cancel.content), {'message_ids': [42]})
