const SOUND_STORAGE_KEY = 'Lowwhiskey_sound_enabled_v1';

const SOUND_FILES = {
  place: [
    '/assets/Sounds/cardPlace1.ogg',
    '/assets/Sounds/cardPlace2.ogg',
    '/assets/Sounds/cardPlace3.ogg',
  ],
  slide: [
    '/assets/Sounds/cardSlide1.ogg',
    '/assets/Sounds/cardSlide2.ogg',
    '/assets/Sounds/cardSlide3.ogg',
  ],
  shuffle: ['/assets/Sounds/dieShuffle1.ogg'],
  win: [
    '/assets/Sounds/chipsCollide1.ogg',
    '/assets/Sounds/chipsCollide2.ogg',
    '/assets/Sounds/chipsCollide3.ogg',
  ],
} as const;

type SoundCategory = keyof typeof SOUND_FILES;

const templateCache = new Map<string, HTMLAudioElement>();

export function loadSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

export function preloadCardSounds(): void {
  if (typeof Audio === 'undefined') return;
  for (const paths of Object.values(SOUND_FILES)) {
    for (const path of paths) {
      if (!templateCache.has(path)) {
        const audio = new Audio(path);
        audio.preload = 'auto';
        templateCache.set(path, audio);
      }
    }
  }
}

function playSoundFromCategory(category: SoundCategory, volume = 0.55): void {
  if (typeof Audio === 'undefined' || !loadSoundEnabled()) return;

  const variants = SOUND_FILES[category];
  const path = variants[Math.floor(Math.random() * variants.length)];

  try {
    let template = templateCache.get(path);
    if (!template) {
      template = new Audio(path);
      template.preload = 'auto';
      templateCache.set(path, template);
    }

    // Clone node so rapid consecutive plays (e.g. auto-complete or 3-card draw) overlap cleanly
    const instance = template.cloneNode(true) as HTMLAudioElement;
    instance.volume = volume;
    void instance.play().catch(() => {
      // Ignore autoplay blocks
    });
  } catch {
    // Ignore unsupported audio errors
  }
}

export function playCardPlace(): void {
  playSoundFromCategory('place', 0.6);
}

export function playCardSlide(): void {
  playSoundFromCategory('slide', 0.5);
}

export function playCardShuffle(): void {
  playSoundFromCategory('shuffle', 0.5);
}

export function playWinSound(): void {
  playSoundFromCategory('win', 0.6);
}
