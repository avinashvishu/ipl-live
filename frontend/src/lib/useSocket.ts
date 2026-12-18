'use client';

import { useEffect, useRef, useState } from 'react';

export type SocketStatus = 'connecting' | 'open' | 'closed';

/**
 * Opens a WebSocket and keeps it open: reconnects with exponential backoff (1s → 15s)
 * whenever the connection drops. Pass url = null to stay disconnected.
 */
export function useSocket<T>(url: string | null, onMessage: (msg: T) => void) {
  const [status, setStatus] = useState<SocketStatus>('closed');
  const handler = useRef(onMessage);
  useEffect(() => {
    handler.current = onMessage;
  });

  useEffect(() => {
    if (!url) return;
    let ws: WebSocket | null = null;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const connect = () => {
      setStatus('connecting');
      ws = new WebSocket(url);
      ws.onopen = () => {
        retry = 0;
        setStatus('open');
      };
      ws.onmessage = (e) => {
        try {
          handler.current(JSON.parse(e.data));
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onclose = (e) => {
        setStatus('closed');
        if (disposed || e.code === 4401) return; // 4401 = token rejected, don't retry
        const delay = Math.min(15000, 1000 * 2 ** retry++);
        timer = setTimeout(connect, delay);
      };
    };
    connect();

    return () => {
      disposed = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, [url]);

  return status;
}
