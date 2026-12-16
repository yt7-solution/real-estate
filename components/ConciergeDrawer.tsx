'use client';

import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Sparkles, ArrowUpRight, Compass } from 'lucide-react';

export type ConciergeMode =
  | 'viewing'
  | 'floorplans'
  | 'search'
  | 'account'
  | 'menu'
  | null;

interface ConciergeDrawerProps {
  mode: ConciergeMode;
  currentTime: number;
  currentLevelLabel: string;
  onClose: () => void;
  onJumpToTime: (t: number) => void;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS: Record<Exclude<ConciergeMode, null>, string[]> = {
  viewing: [
    'Arrange a twilight private viewing of Level 32 and Level 48.',
    'Compare the 245 m² Level 32 residence with the Level 48 Sunset Penthouse.',
    'What private arrival and ski-valet privileges are included?',
  ],
  floorplans: [
    'Break down the spatial layout and sun exposure of the 245 m² Level 32 floor plan.',
    'How does the Level 48 penthouse terrace frame the western alpine ridge?',
    'Describe the acoustic and thermal glazing specifications.',
  ],
  search: [
    'Which residence level has direct sunset orientation at 17:30?',
    'Tell me about the double-height lobby, fireside bar, and residents’ lounge.',
    'What wellness amenities sit on the rooftop infinity pool deck?',
  ],
  account: [
    'Review private owner ski-valet and helipad transfer concierge protocols.',
    'How do residents reserve the rooftop private dining pavilion?',
  ],
  menu: [
    'Give me an architectural overview of Halden Peaks from Valley to Summit.',
    'Schedule a private architectural walkthrough.',
  ],
};

const ELEVATOR_STOPS = [
  { label: '00 · Upper Valley Dusk', time: 0.0 },
  { label: '01 · Private Arrival Canopy', time: 2.35 },
  { label: '02 · Double-Height Lobby', time: 3.95 },
  { label: '32 · Three-Bedroom Residence', time: 6.05 },
  { label: '48 · Sunset Penthouse', time: 7.75 },
  { label: '49 · Rooftop Infinity Pool', time: 8.85 },
  { label: '50 · Night Summit Finale', time: 9.85 },
];

export default function ConciergeDrawer({
  mode,
  currentTime,
  currentLevelLabel,
  onClose,
  onJumpToTime,
}: ConciergeDrawerProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewingDate, setViewingDate] = useState('2026-12-22');
  const [viewingParty, setViewingParty] = useState('2 Guests · Private Helicopter');
  const [viewingConfirmed, setViewingConfirmed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  if (!mode) return null;

  const titleMap: Record<Exclude<ConciergeMode, null>, string> = {
    viewing: 'Book a Private Viewing',
    floorplans: 'Residences & Floor Plans',
    search: 'Alpine Residence Intelligence',
    account: 'Resident & Guest Portal',
    menu: 'Halden Peaks Directory',
  };

  async function askConcierge(question: string) {
    const q = question.trim();
    if (!q || loading) return;
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          context: `Timeline ${currentTime.toFixed(1)}s / 10s (${currentLevelLabel})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Concierge request failed.');
      }
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.reply },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach concierge.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0f1a36]/65 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={titleMap[mode]}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-full w-full max-w-[520px] flex-col border-l border-white/15 bg-[#1b2b52]/95 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 px-7 py-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#b9acd8]">
              Halden Peaks · {currentLevelLabel}
            </p>
            <h2
              className="mt-1 text-2xl font-normal text-white"
              style={{ fontFamily: 'var(--serif)' }}
            >
              {titleMap[mode]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="flex h-10 w-10 items-center justify-center border border-white/25 text-white/80 transition hover:border-white hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div ref={scrollRef} className="flex-1 space-y-6 overflow-y-auto px-7 py-6">
          {/* Elevator Stop Navigator */}
          <div>
            <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/70">
              <Compass className="h-3.5 w-3.5 text-[#b9acd8]" />
              <span>Direct Elevator Stops</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ELEVATOR_STOPS.map((stop) => (
                <button
                  key={stop.label}
                  type="button"
                  onClick={() => {
                    onJumpToTime(stop.time);
                    if (mode === 'menu') onClose();
                  }}
                  className="flex items-center justify-between border border-white/15 bg-white/5 px-3.5 py-2.5 text-left text-xs font-medium tracking-wide text-white/90 transition hover:border-[#b9acd8] hover:bg-white/10"
                >
                  <span className="truncate">{stop.label}</span>
                  <ArrowUpRight className="ml-2 h-3.5 w-3.5 shrink-0 text-[#b9acd8]" />
                </button>
              ))}
            </div>
          </div>

          {/* Viewing Scheduler when in viewing mode */}
          {mode === 'viewing' && (
            <div className="border border-white/15 bg-[#24396b]/60 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#b9acd8]">
                Private Viewing Request
              </p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-white/65">
                    Preferred Date
                  </span>
                  <input
                    type="date"
                    value={viewingDate}
                    onChange={(e) => {
                      setViewingDate(e.target.value);
                      setViewingConfirmed(false);
                    }}
                    className="mt-1.5 w-full border border-white/25 bg-[#162344] px-3 py-2 text-xs text-white outline-none focus:border-[#b9acd8]"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-white/65">
                    Arrival Preference
                  </span>
                  <select
                    value={viewingParty}
                    onChange={(e) => {
                      setViewingParty(e.target.value);
                      setViewingConfirmed(false);
                    }}
                    className="mt-1.5 w-full border border-white/25 bg-[#162344] px-3 py-2 text-xs text-white outline-none focus:border-[#b9acd8]"
                  >
                    <option>2 Guests · Private Helicopter</option>
                    <option>2 Guests · Chauffeur Canopy Arrival</option>
                    <option>4 Guests · Architectural Tour</option>
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingConfirmed(true);
                  askConcierge(
                    `Prepare a bespoke private viewing itinerary for ${viewingDate} (${viewingParty}) covering Level 32 (245 m² residence) and Level 48 Summit Penthouse.`
                  );
                }}
                className="mt-4 flex h-11 w-full items-center justify-center bg-[#b9acd8] text-xs font-semibold uppercase tracking-[0.22em] text-[#1f2f5c] transition hover:bg-white"
              >
                {viewingConfirmed
                  ? 'Itinerary Requested · See Below'
                  : 'Request Private Viewing'}
              </button>
            </div>
          )}

          {/* Floor plan highlights when in floorplans mode */}
          {mode === 'floorplans' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-white/15 bg-white/5 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#b9acd8]">
                  Level 32
                </p>
                <p
                  className="mt-1 text-xl text-white"
                  style={{ fontFamily: 'var(--serif)' }}
                >
                  245 m²
                </p>
                <p className="mt-1 text-[11px] text-white/70">
                  3 Bedrooms · Wrap-around Timber Balcony · Stone Fireplace
                </p>
              </div>
              <div className="border border-white/15 bg-white/5 p-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#b9acd8]">
                  Level 48
                </p>
                <p
                  className="mt-1 text-xl text-white"
                  style={{ fontFamily: 'var(--serif)' }}
                >
                  410 m²
                </p>
                <p className="mt-1 text-[11px] text-white/70">
                  Sunset Penthouse · Western Ridge Aspect · Private Lift
                </p>
              </div>
            </div>
          )}

          {/* Concierge AI Advisor */}
          <div>
            <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#b9acd8]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Private Alpine Concierge</span>
            </div>

            {messages.length === 0 && (
              <div className="space-y-2">
                {QUICK_PROMPTS[mode].map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => askConcierge(qp)}
                    className="block w-full border border-white/15 bg-white/5 px-4 py-3 text-left text-xs leading-relaxed text-white/85 transition hover:border-[#b9acd8] hover:bg-white/10"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 space-y-3">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={
                    m.role === 'user'
                      ? 'ml-8 border border-[#b9acd8]/35 bg-[#b9acd8]/15 px-4 py-3 text-xs leading-relaxed text-white'
                      : 'mr-4 border border-white/12 bg-[#162344]/85 px-4 py-3.5 text-xs leading-relaxed whitespace-pre-wrap text-white/90'
                  }
                >
                  {m.text}
                </div>
              ))}
              {loading && (
                <div className="mr-4 border border-white/12 bg-[#162344]/85 px-4 py-3.5 text-xs tracking-wide text-[#b9acd8]">
                  Consulting architectural dossier...
                </div>
              )}
              {error && (
                <div className="border border-rose-300/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-100">
                  {error}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askConcierge(input);
          }}
          className="border-t border-white/12 bg-[#162344]/90 px-7 py-4"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about residences, glazing, ski valet, or viewings..."
              className="h-11 flex-1 border border-white/25 bg-[#1b2b52] px-4 text-xs text-white placeholder:text-white/45 outline-none focus:border-[#b9acd8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send inquiry"
              className="flex h-11 w-11 items-center justify-center bg-[#b9acd8] text-[#1f2f5c] transition hover:bg-white disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
