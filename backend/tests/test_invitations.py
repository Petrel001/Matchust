import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from secrets import token_hex
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import db, main


class InvitationTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        database = patch.object(db, 'DB_PATH', Path(tmp.name) / 'test.db')
        database.start()
        self.addCleanup(database.stop)
        env = patch.dict(os.environ, MATCHUST_REMOTE_DEMO_CHAT='0', LLM_API_KEY='')
        env.start()
        self.addCleanup(env.stop)
        self.client = self.enterContext(TestClient(main.app))
        self.a, self.b, self.other = [self.register(name) for name in ('Alice', 'Ben', 'Chris')]
        post = self.client.post('/api/plaza', headers=self.b, json={
            'alias': 'Ben', 'headline': 'Study together', 'scene': 'study',
        }).raise_for_status().json()['post']
        self.invite = dict(candidate_id=post['id'], user_intent={}, slot_label='Friday',
                           midpoint_location='Library', overall_score=0, relation_type='', initial_message='Hi')
        self.path = '/api/contracts'

    def register(self, nickname):
        headers = {'X-Matchust-Profile': token_hex(32)}
        self.client.post('/api/profile', headers=headers, json={'nickname': nickname}).raise_for_status()
        return headers

    def send(self):
        return self.client.post(self.path, headers=self.a, json=self.invite)

    def tickets(self, headers):
        return self.client.get(self.path, headers=headers).raise_for_status().json()

    def decide(self, path, user, action):
        return self.client.post(path + '/decision', headers=user, json={'action': action})

    def test_privacy_and_chat(self):
        self.assertEqual(self.client.post(self.path, json=self.invite).status_code, 401)
        self.assertEqual(self.client.post(self.path, headers=self.b, json=self.invite).status_code, 409)
        ticket = self.send().raise_for_status().json()
        path = self.path + '/' + ticket['id']
        self.assertEqual((ticket['direction'], ticket['ticket_code'], ticket['status']), ('outgoing', '', 'pending'))
        self.assertEqual(self.send().status_code, 409)
        for user in ({}, self.other):
            self.assertEqual(self.tickets(user), [])
            self.assertEqual(self.client.delete(path, headers=user).status_code, 404)
            self.assertEqual(self.decide(path, user, 'accept').status_code, 404)
        self.assertEqual(self.decide(path, self.a, 'accept').status_code, 403)
        self.assertEqual(self.decide(path, self.b, 'withdraw').status_code, 403)
        for suffix, data in [('messages', {'content': 'early'}), ('checkin', {'pass_pin': '1234'}), ('push', {})]:
            self.assertEqual(self.client.post(path + '/' + suffix, headers=self.a, json=data).status_code, 409)
        incoming, = self.tickets(self.b)
        def inbox(headers):
            return self.client.get('/api/notices', headers=headers).raise_for_status().json()
        self.assertEqual(inbox(self.b)['items'][0]['target'], ticket['id'])
        self.assertEqual(inbox(self.a)['unread'], 0)
        self.assertEqual(incoming['post_headline'], 'Study together')
        self.assertEqual((incoming['direction'], incoming['partner_alias']), ('incoming', 'Alice'))
        accepted = self.decide(path, self.b, 'accept').raise_for_status().json()
        self.assertTrue(accepted['ticket_code'])
        self.assertEqual(self.tickets(self.a)[0]['ticket_code'], accepted['ticket_code'])
        self.client.post(path + '/messages', headers=self.b, json={'content': 'See you'}).raise_for_status()
        self.assertEqual(inbox(self.a)['unread'], 2)
        self.assertNotIn('See you', str(inbox(self.a)))
        self.assertEqual(inbox(self.other)['items'], [])
        for user, senders in [(self.a, ['me', 'partner']), (self.b, ['partner', 'me'])]:
            messages = self.tickets(user)[0]['messages']
            self.assertEqual([m['sender'] for m in messages], senders)
            self.assertEqual([m['content'] for m in messages], ['Hi', 'See you'])
        self.client.post(path + '/checkin', headers=self.b, json={'pass_pin': accepted['ticket_code'][-4:]}).raise_for_status()
        self.assertTrue(self.tickets(self.a)[0]['checked_in'])
        self.client.post(path + '/feedback', headers=self.a, json={'rating': 5, 'tags': []}).raise_for_status()
        self.assertEqual(self.tickets(self.b)[0]['status'], 'archived')

    def test_exclusive_decisions(self):
        for user, action, expected in [(self.b, 'decline', 'declined'), (self.a, 'withdraw', 'withdrawn')]:
            path = self.path + '/' + self.send().raise_for_status().json()['id']
            self.assertEqual(self.decide(path, user, action).json()['status'], expected)
            self.assertEqual(self.decide(path, self.b, 'accept').status_code, 409)
        with ThreadPoolExecutor(2) as pool:
            sends = [pool.submit(self.send) for _ in range(2)]
            self.assertEqual(sorted(f.result().status_code for f in sends), [200, 409])
            path = self.path + '/' + self.tickets(self.a)[0]['id']
            decisions = [pool.submit(self.decide, path, self.a, 'withdraw'), pool.submit(self.decide, path, self.b, 'accept')]
            self.assertEqual(sorted(f.result().status_code for f in decisions), [200, 409])
        self.assertEqual(self.tickets(self.a)[0]['status'], self.tickets(self.b)[0]['status'])

    def test_private_schedule_and_public_slots(self):
        import httpx

        def upstream(request):
            if request.url.path == '/v1/me':
                return httpx.Response(200, json={'avatar': 'https://example.org/portrait', 'private_id': 'hidden'})
            if request.url.path == '/v1/me/courses/completed':
                return httpx.Response(200, json=[{'name': 'Private course'}])
            return httpx.Response(200, json=[])

        http_client = httpx.AsyncClient
        def mock_client(*args, **kwargs):
            return http_client(*args, transport=httpx.MockTransport(upstream), **kwargs)

        url = '/api/bingyan'
        with patch('app.integrations.bingyan_client.httpx.AsyncClient', side_effect=mock_client), \
             patch('app.integrations.bingyan_client.BingyanClient._extract_zk_free_slots', return_value=['mon_am']):
            payload = {'api_key': token_hex(16)}
            self.assertEqual(self.client.post(url + '/connect', json=payload).status_code, 401)
            res = self.client.post(url + '/connect', headers=self.a, json=payload).raise_for_status()
            self.assertNotIn(payload['api_key'], res.text)
            self.assertNotIn('hidden', res.text)
            self.assertNotIn('Private course', res.text)
            self.assertEqual(res.json()['free_slots'], ['mon_am'])
            self.assertTrue(res.json()['connected'])
            for visitor in ({}, self.b):
                status = self.client.get(url + '/status', headers=visitor).json()
                self.assertFalse(status['connected'])
                self.assertIsNone(status['profile'])
                self.assertNotEqual(self.client.get('/api/slots', headers=visitor).json()['default_free_slots'], ['mon_am'])
            self.client.post(url + '/disconnect', headers=self.b).raise_for_status()
            self.assertTrue(self.client.get(url + '/status', headers=self.a).json()['connected'])
            for fields, expected in [({}, []), ({'free_slots': ['fri_pm']}, ['fri_pm'])]:
                post = self.client.post('/api/plaza', headers=self.a, json={'headline': 'Team', **fields}).raise_for_status()
                self.assertEqual(post.json()['post']['free_slots'], expected)
            self.client.post(url + '/disconnect', headers=self.a).raise_for_status()
            self.assertFalse(self.client.get(url + '/status', headers=self.a).json()['connected'])
