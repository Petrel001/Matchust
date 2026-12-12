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
