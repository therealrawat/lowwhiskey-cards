import { useState } from 'react';
import { getCardAsset, type CardBackId } from '../config/cardAssets';

export type CardSize = 'sm' | 'md' | 'lg' | 'fluid';

export interface CardProps {
  cardId: string;
  faceDown?: boolean;
  empty?: boolean;
  size?: CardSize;
  cardBack?: CardBackId;
  disabled?: boolean;
  onClick?: () => void;
  onLoadSuccess?: (dimensions: { width: number; height: number }) => void;
  onLoadError?: () => void;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<CardSize, string> = {
  sm: 'w-14 sm:w-16',
  md: 'w-20 sm:w-24',
  lg: 'w-24 sm:w-28',
  fluid: 'w-full',
};

function formatCardLabel(cardId: string, faceDown?: boolean, empty?: boolean): string {
  if (empty || cardId === 'EMPTY') return 'Empty card slot';
  if (faceDown || cardId === 'BACK') return 'Card back';
  if (cardId === 'JOKER_RED') return 'Red Joker';
  if (cardId === 'JOKER_BLACK') return 'Black Joker';
  if (cardId === 'JOKER') return 'Joker';
  return `Playing card ${cardId}`;
}

export function Card({
  cardId,
  faceDown = false,
  empty = false,
  size = 'md',
  cardBack,
  disabled = false,
  onClick,
  onLoadSuccess,
  onLoadError,
  className = '',
  alt,
}: CardProps) {
  const [hasError, setHasError] = useState(false);

  const resolvedId = empty ? 'EMPTY' : faceDown ? 'BACK' : cardId;
  const src = getCardAsset(resolvedId, cardBack);
  const label = alt ?? formatCardLabel(cardId, faceDown, empty);

  const stateClasses = disabled ? 'opacity-50 cursor-not-allowed' : '';

  const content = (
    <div
      style={resolvedId === 'EMPTY' || !src ? { backgroundColor: 'rgba(0, 0, 0, 0.22)' } : undefined}
      className={`relative block aspect-[5/7] select-none rounded-lg overflow-hidden ${SIZE_CLASSES[size]} ${stateClasses} ${className}`}
    >
      {resolvedId === 'EMPTY' || !src ? null : hasError ? (
        <div className="flex h-full w-full flex-col items-center justify-center rounded-lg bg-black/30 p-2 text-center text-xs text-stone-200">
          <span className="font-semibold">{resolvedId}</span>
          <span className="mt-1 text-[10px] opacity-80">Missing PNG</span>
        </div>
      ) : (
        <img
          src={src}
          alt={label}
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            onLoadSuccess?.({ width: img.naturalWidth, height: img.naturalHeight });
          }}
          onError={() => {
            setHasError(true);
            onLoadError?.();
          }}
          className="h-full w-full object-contain pointer-events-none select-none"
        />
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className="inline-flex rounded-lg focus:outline-none cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
}
