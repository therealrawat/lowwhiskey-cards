import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SINGLE_PLAYER_GAMES } from '../config/gameRegistry';
import { Card } from '../components/Card';

export function SinglePlayerPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-medium tracking-[-0.015em] text-[#efe9de]">Single player</h1>
        <p className="mt-2 text-sm text-[#aaa398]">
          Runs offline in your browser with local deck assets and audio
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {SINGLE_PLAYER_GAMES.map((game) => (
          <article
            key={game.id}
            className="flex flex-col justify-between rounded-2xl border border-[#efe9de]/8 bg-[#1c1a18] p-6"
          >
            <div>
              <div className="mb-5 flex items-start justify-between gap-4">
                <div
                  style={{ backgroundColor: '#234f32' }}
                  className="inline-flex -space-x-5 rounded-xl border border-[#efe9de]/10 px-4 py-3"
                >
                  <Card cardId="AS" size="sm" className="-rotate-6" />
                  <Card cardId="KH" size="sm" className="rotate-6" />
                </div>
                <span className="font-mono text-xs text-[#8a847a]">Offline</span>
              </div>

              <h2 className="text-xl font-medium text-[#efe9de]">{game.title}</h2>
              <p className="mt-1 text-xs text-[#8a847a]">{game.subtitle}</p>
              <p className="mt-3 text-sm leading-relaxed text-[#aaa398]">{game.description}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {game.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-[#efe9de]/8 bg-[#262421] px-2.5 py-1 text-xs text-[#aaa398]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-6 border-t border-[#efe9de]/8 pt-4">
              <Link
                to={game.route}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-[#d4a24c] px-4 text-sm font-medium text-[#161513] transition-colors duration-150 hover:bg-[#dfb363]"
              >
                Play {game.title}
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
