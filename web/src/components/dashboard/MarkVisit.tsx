'use client';

import { useEffect } from 'react';
import { markVisit } from '@/app/dashboard/visit';

/** Hält nach dem Laden der Stellen-Seite den Besuch fest (für "Neu seit deinem letzten Besuch"). */
export default function MarkVisit() {
  useEffect(() => {
    markVisit().catch(() => {});
  }, []);
  return null;
}
