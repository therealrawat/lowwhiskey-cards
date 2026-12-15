import { Link } from 'react-router-dom';
import { ArrowRight, Laptop, Users } from 'lucide-react';
import { Card } from '../components/Card';

const HERO_HAND = [
  { id: 'AS', rotate: '-10deg', offsetY: '12px' },
  { id: '10H', rotate: '-4deg', offsetY: '4px' },
  { id: 'KD', rotate: '2deg', offsetY: '0px' },
  { id: '2C', rotate: '8deg', offsetY: '6px' },
  { id: 'BACK', rotate: '14deg', offsetY: '16px' },
] as const;

export function LandingPage() {
  return (
    <div className="space-y-12">
      {/* Asymmetric Split Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6 space-y-5">
          <h1 className="text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-[#efe9de] sm:text-5xl">
            Four classic card games on one quiet table
          </h1>
          <p className="max-w-lg text-base leading-relaxed text-[#aaa398]">
            Play offline Klondike Solitaire directly in your browser, or open a real-time room for
            Court Piece, Rummy, and Bluff across devices.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/single-player/klondike"
              className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#d4a24c] px-5 text-sm font-medium text-[#161513] transition-colors duration-150 hover:bg-[#dfb363]"
            >
              Play Klondike Solitaire
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
            <Link
              to="/multiplayer"
              className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#efe9de]/10 bg-[#262421] px-5 text-sm font-medium text-[#efe9de] transition-colors duration-150 hover:bg-[#2f2c28]"
            >
              Open multiplayer setup
            </Link>
          </div>
        </div>

        {/* Tactile Felt Moment */}
        <div className="lg:col-span-6">
          <div
            style={{
              backgroundColor: '#234f32',
              backgroundImage:
                'radial-gradient(ellipse at center, rgba(46, 108, 67, 0.45) 0%, rgba(35, 79, 50, 0.92) 64%, rgba(21, 52, 32, 1) 100%)',
            }}
            className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-[#efe9de]/10 px-6 py-8 sm:min-h-[280px]"
          >
            <div className="flex items-center justify-center -space-x-6 sm:-space-x-5">
              {HERO_HAND.map((item) => (
                <div
                  key={item.id}
                  style={{
                    transform: `translateY(${item.offsetY}) rotate(${item.rotate})`,
                    boxShadow: '0 8px 20px rgba(0, 0, 0, 0.32)',
                  }}
                  className="rounded-lg"
                >
                  <Card cardId={item.id} size="md" />
                </div>
              ))}
            </div>
            <span className="mt-6 font-mono text-xs tabular-nums text-[#efe9de]/70">
              52-card baize deck • local PNG assets
            </span>
          </div>
        </div>
      </section>

      {/* Primary Mode Cards */}
      <section className="grid gap-6 md:grid-cols-2">
        <Link
          to="/single-player"
          className="group flex flex-col justify-between rounded-2xl border border-[#efe9de]/8 bg-[#1c1a18] p-6 transition-colors duration-150 hover:border-[#efe9de]/16 hover:bg-[#22201d]"
        >
          <div>
            <div className="mb-4 flex items-center justify-between">
              <Laptop className="h-5 w-5 text-[#8a847a]" strokeWidth={1.5} />
              <span className="font-mono text-xs text-[#8a847a]">Offline • 1 player</span>
            </div>

            <h2 className="text-xl font-medium text-[#efe9de]">Single player</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#aaa398]">
              Runs completely client-side with zero server wait. Deal Klondike Solitaire with 1-card
              or 3-card draw, multi-step undo, hints, and auto-complete.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#efe9de]/8 pt-4 text-sm font-medium text-[#e2b668]">
            <span>Browse solo games</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              strokeWidth={1.5}
            />
          </div>
        </Link>

        <Link
          to="/multiplayer"
          className="group flex flex-col justify-between rounded-2xl border border-[#efe9de]/8 bg-[#1c1a18] p-6 transition-colors duration-150 hover:border-[#efe9de]/16 hover:bg-[#22201d]"
        >
          <div>
            <div className="mb-4 flex items-center justify-between">
              <Users className="h-5 w-5 text-[#8a847a]" strokeWidth={1.5} />
              <span className="font-mono text-xs text-[#8a847a]">Online • 2–6 players</span>
            </div>

            <h2 className="text-xl font-medium text-[#efe9de]">Multiplayer</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#aaa398]">
              Pick your group size to see tailored recommendations for Court Piece (Rung), Rummy,
              and Bluff (Cheat) on an authoritative real-time table.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#efe9de]/8 pt-4 text-sm font-medium text-[#e2b668]">
            <span>Choose player count</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              strokeWidth={1.5}
            />
          </div>
        </Link>
      </section>
    </div>
  );
}
