import { useEffect, useState } from 'react';
import { community } from '../api';
import type { Inbox } from '../types';

const empty: Inbox = { unread: 0, items: [], revision: 0 };

export function useInbox(member?: string) {
  const [inbox, setInbox] = useState<Inbox>(empty);
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!member) return;
    let previous: number | undefined;
    let dismiss: number | undefined;
    let retry: number | undefined;
    const controller = new AbortController();
    const receive = (data: Inbox) => {
      if (controller.signal.aborted) return;
      const latest = data.items[0];
      if (previous !== undefined && latest?.unread && latest.id > previous) {
        setToast(latest.title);
        window.clearTimeout(dismiss);
        dismiss = window.setTimeout(() => setToast(''), 4200);
      }
      previous = data.revision;
      setInbox(data);
    };
    async function connect() {
      const { signal } = controller;
      try {
        await community.stream(signal, data => { setConnected(true); receive(data); });
      } catch { /* Fetch the durable inbox while reconnecting. */ }
      if (signal.aborted) return;
      setConnected(false);
      try { receive(await community.inbox(signal)); } catch { /* Retry below. */ }
      if (!signal.aborted) retry = window.setTimeout(connect, 4000);
    }
    void connect();
    return () => {
      controller.abort();
      window.clearTimeout(retry);
      window.clearTimeout(dismiss);
    };
  }, [member]);
  return { inbox, connected, toast };
}
