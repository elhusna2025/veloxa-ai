'use client';

import { useEffect } from 'react';
import VeloxaServiceStatusScreen from '@/components/VeloxaServiceStatusScreen';

export default function VeloxaRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('veloxa_route_error', { digest: error.digest || null });
  }, [error]);

  return <VeloxaServiceStatusScreen kind="route-error" onReset={reset} />;
}
