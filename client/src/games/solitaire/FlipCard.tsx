import { useEffect, useState } from 'react';
import { Card } from '../../components/Card';
import type { CardBackId } from '../../config/cardAssets';

interface FlipCardProps {
  cardId: string;
  cardBack?: CardBackId;
  durationMs?: number;
  className?: string;
}

export function FlipCard({ cardId, cardBack, durationMs = 200, className = '' }: FlipCardProps) {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setFlipped(true);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [cardId]);

  return (
    <div style={{ perspective: '800px' }} className={`aspect-[5/7] w-full ${className}`}>
      <div
        style={{
          transformStyle: 'preserve-3d',
          transition: `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
        className="relative h-full w-full"
      >
        <div
          style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          className="absolute inset-0"
        >
          <Card cardId="BACK" size="fluid" cardBack={cardBack} />
        </div>
        <div
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
          className="absolute inset-0"
        >
          <Card cardId={cardId} size="fluid" />
        </div>
      </div>
    </div>
  );
}
