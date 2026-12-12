import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { ContractTicket } from '../types';

export function useContracts(identity: string, watching: boolean, revision: number, connected: boolean) {
  const [inbox, setInbox] = useState<{ identity: string; tickets: ContractTicket[] }>();
  const [error, setError] = useState(false);
  const current = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (document.hidden || !identity) return;
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    try {
      const tickets = await api.getContracts(controller.signal);
      if (controller.signal.aborted) return;
      setInbox({ identity, tickets });
      setError(false);
    } catch {
      if (!controller.signal.aborted) setError(true);
    }
  }, [identity]);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, connected ? 60000 : watching ? 5000 : 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(initial);
      current.current?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refresh, watching, revision, connected]);

  function upsert(ticket: ContractTicket) {
    current.current?.abort();
    setInbox((prev) => {
      const tickets = prev?.identity === identity ? prev.tickets : [];
      return { identity, tickets: tickets.some(t => t.id === ticket.id)
        ? tickets.map(t => t.id === ticket.id ? ticket : t) : [ticket, ...tickets] };
    });
  }
  return { contracts: inbox?.identity === identity ? inbox.tickets : [], loading: inbox?.identity !== identity, error, refresh, upsert };
}
