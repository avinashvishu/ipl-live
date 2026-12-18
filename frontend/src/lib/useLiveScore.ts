'use client';

import { useState } from 'react';
import { WS_URL } from './api';
import { useSocket } from './useSocket';
import type { Scorecard } from './types';

/** Subscribes to the public live-score WebSocket (/ws/live). */
export function useLiveScore(enabled = true) {
  const [match, setMatch] = useState<Scorecard | null>(null);
  const status = useSocket<{ type: 'score'; match: Scorecard | null }>(enabled ? `${WS_URL}/ws/live` : null, (msg) => {
    if (msg.type === 'score') setMatch(msg.match);
  });
  return { match, status };
}
