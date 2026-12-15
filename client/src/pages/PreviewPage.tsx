import { useState } from 'react';
import { CheckCircle2, Image as ImageIcon, XCircle } from 'lucide-react';
import { Card } from '../components/Card';
import { getCardAsset } from '../config/cardAssets';

const TEST_CARD_IDS = ['AS', '10H', '2C', 'JOKER_RED', 'BACK', 'EMPTY'] as const;

interface LoadInfo {
  status: 'loading' | 'loaded' | 'error';
  width?: number;
  height?: number;
}

export function PreviewPage() {
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [loadMap, setLoadMap] = useState<Record<string, LoadInfo>>({});

  const loadedCount = TEST_CARD_IDS.filter(
    (id) => !getCardAsset(id) || loadMap[id]?.status === 'loaded'
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-[-0.015em] text-[#efe9de]">
            Card deck asset check
          </h1>
          <p className="mt-2 text-sm text-[#aaa398]">
            Verifies PNG resolution through <code className="font-mono text-[#efe9de]">getCardAsset</code>
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[#efe9de]/8 bg-[#1c1a18] px-3.5 py-2 font-mono text-xs tabular-nums text-[#aaa398]">
          <ImageIcon className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
          <span>
            Ready: <strong className="font-medium text-[#efe9de]">{loadedCount}</strong> /{' '}
            {TEST_CARD_IDS.length}
          </span>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {TEST_CARD_IDS.map((cardId) => {
          const assetPath = getCardAsset(cardId);
          const info = loadMap[cardId] ?? { status: 'loading' };

          return (
            <div
              key={cardId}
              className="flex items-center gap-5 rounded-2xl border border-[#efe9de]/8 bg-[#1c1a18] p-5"
            >
              <Card
                cardId={cardId}
                size="lg"
                className={
                  selectedCard === cardId
                    ? '-translate-y-1.5 transition-transform duration-150'
                    : 'transition-transform duration-150'
                }
                onClick={() => setSelectedCard((prev) => (prev === cardId ? null : cardId))}
                onLoadSuccess={({ width, height }) =>
                  setLoadMap((prev) => ({
                    ...prev,
                    [cardId]: { status: 'loaded', width, height },
                  }))
                }
                onLoadError={() =>
                  setLoadMap((prev) => ({
                    ...prev,
                    [cardId]: { status: 'error' },
                  }))
                }
              />

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-[#efe9de]/8 bg-[#262421] px-2 py-0.5 font-mono text-xs font-medium text-[#e2b668]">
                    {cardId}
                  </span>
                  {selectedCard === cardId && (
                    <span className="text-xs text-[#aaa398]">Lifted</span>
                  )}
                </div>

                <p className="break-all font-mono text-xs text-[#8a847a]">
                  {assetPath || 'Slot placeholder (rgba 0,0,0,0.22)'}
                </p>

                <div className="pt-1">
                  {!assetPath ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#4cc38a]">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                      Slot ready
                    </span>
                  ) : info.status === 'loaded' ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-[#4cc38a]">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                      Loaded ({info.width}×{info.height}px)
                    </span>
                  ) : info.status === 'error' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#e5484d]">
                      <XCircle className="h-4 w-4" strokeWidth={1.5} />
                      Failed to load PNG
                    </span>
                  ) : (
                    <span className="text-xs text-[#8a847a]">Loading image</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
