'use client';

import VeloxaServiceStatusScreen from '@/components/VeloxaServiceStatusScreen';

export default function VeloxaGlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body
        style={{ backgroundColor: '#F6F7F9', color: '#171717', margin: 0 }}
        className="veloxa-app-ui min-h-dvh bg-[#F6F7F9] text-[#171717] antialiased"
      >
        <VeloxaServiceStatusScreen kind="global-error" onReset={reset} />
      </body>
    </html>
  );
}
