"""Small in-process wake-up bus. SQLite remains the source of truth."""
import asyncio
import threading
import time
from contextlib import contextmanager

_lock = threading.Lock()
_subscribers = set()


@contextmanager
def subscription(member):
    listener = (asyncio.get_running_loop(), asyncio.Event(), member)
    with _lock:
        _subscribers.add(listener)
    try:
        yield listener[1]
    finally:
        with _lock:
            _subscribers.discard(listener)


def wake(members):
    with _lock:
        for loop, event, member in _subscribers:
            if member in members and not loop.is_closed():
                loop.call_soon_threadsafe(event.set)


def notify(conn, member, kind, target, title, unread=True):
    conn.changed_members.add(member)
    conn.execute('INSERT INTO notices(member,kind,target,title,created,unread) VALUES(?,?,?,?,?,?)',
                 (member, kind, target, title, int(time.time()), unread))


def contract_event(conn, ticket, title, recipient=True):
    row = conn.execute('SELECT sender_id,recipient_id FROM contract_parties WHERE contract_id=?', (ticket,)).fetchone()
    if row and row['recipient_id']:
        notify(conn, row['recipient_id'], 'contract', ticket, title if recipient else '', recipient)
        notify(conn, row['sender_id'], 'contract', ticket, '' if recipient else title, not recipient)
