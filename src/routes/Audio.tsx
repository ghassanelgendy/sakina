import { useDeferredValue, useMemo, useState } from 'react';
import { ArrowDownToLine, Check, Heart, Loader2, Pause, Play, Search, X } from 'lucide-react';
import { Sheet } from '../components/Sheet';
import { MINSHAWI_TOPICS, PODCAST_TOPICS, TELEGRAM_COMMUNITY_GROUPS, useFullAudioCatalog } from '../data/audioCatalog';
import { cn } from '../lib/utils';
import { stripTashkeel } from '../hooks/useAzkar';
import { useAudioStore } from '../stores/useAudioStore';
import type { AudioTrack, TrackPlaybackProgress } from '../types/audio';

const PAGE_SIZE = 30;

const SECTIONS = [
  { id: 'podcasts', label: 'البودكاست' },
  { id: 'minshawi', label: 'المنشاوي' },
  { id: 'favorites', label: 'المفضلة' },
  { id: 'saved', label: 'المحفوظة' },
] as const;
type Section = (typeof SECTIONS)[number]['id'];

const EMPTY_TEXT: Record<Section, string> = {
  podcasts: 'لا توجد نتائج.',
  minshawi: 'لا توجد نتائج.',
  favorites: 'اضغط على القلب بجانب أي تسجيل ليظهر هنا.',
  saved: 'التسجيلات التي تنزّلها تظهر هنا، وتعمل دون إنترنت.',
};

const canResume = (p?: TrackPlaybackProgress) => Boolean(p && p.position > 15 && p.position < p.duration - 20);
const minutesLeft = (p: TrackPlaybackProgress) => Math.max(1, Math.round((p.duration - p.position) / 60));

function TrackRow({ track, onPlay }: { track: AudioTrack; onPlay: (track: AudioTrack) => void }) {
  const isCurrent = useAudioStore((s) => s.currentTrack?.id === track.id);
  const isPlaying = useAudioStore((s) => s.isPlaying && s.currentTrack?.id === track.id);
  const isLoading = useAudioStore((s) => s.isBuffering && s.isPlaying && s.currentTrack?.id === track.id);
  const isFavorite = useAudioStore((s) => s.favoriteTrackIds.includes(track.id));
  const isSaved = useAudioStore((s) => s.offlineTrackIds.includes(track.id));
  const percent = useAudioStore((s) => s.downloads[track.id]);
  // Rounded to minutes so a playing row does not render on every tick.
  const left = useAudioStore((s) => {
    const progress = s.playbackProgress[track.id];
    return canResume(progress) ? minutesLeft(progress) : null;
  });
  const { toggleFavorite, downloadTrack, removeDownload } = useAudioStore.getState();
  const [failed, setFailed] = useState(false);

  const toggleSaved = async () => {
    setFailed(false);
    try {
      await (isSaved ? removeDownload(track) : downloadTrack(track));
    } catch {
      setFailed(true);
    }
  };

  return (
    <li className="flex items-center gap-1 py-1">
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={`${isPlaying ? 'إيقاف' : 'تشغيل'} ${track.title}`}
        className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 text-right cursor-pointer"
      >
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            isCurrent ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground',
          )}
        >
          {isLoading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : isPlaying ? (
            <Pause size={18} className="fill-current" />
          ) : (
            <Play size={18} className="fill-current" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('line-clamp-2 text-base font-bold leading-6', isCurrent && 'text-primary')}>{track.title}</span>
          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
            {failed ? (
              <span className="text-destructive">تعذّر التنزيل. تحقق من الإنترنت.</span>
            ) : percent !== undefined ? (
              `جارٍ التنزيل ${percent}%`
            ) : (
              <>
                {track.reciterOrSpeaker} · {left ? `بقي ${left} د` : <span dir="ltr">{track.durationFormatted}</span>}
              </>
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => toggleFavorite(track.id)}
        aria-pressed={isFavorite}
        aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-full cursor-pointer',
          isFavorite ? 'text-primary' : 'text-muted-foreground',
        )}
      >
        <Heart size={19} className={cn(isFavorite && 'fill-current')} />
      </button>
      <button
        type="button"
        onClick={() => void toggleSaved()}
        disabled={percent !== undefined}
        aria-label={isSaved ? 'حذف التنزيل' : 'تنزيل'}
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-full cursor-pointer',
          isSaved ? 'text-primary' : 'text-muted-foreground',
        )}
      >
        {percent !== undefined ? (
          <Loader2 size={19} className="animate-spin" />
        ) : isSaved ? (
          <Check size={19} />
        ) : (
          <ArrowDownToLine size={19} />
        )}
      </button>
    </li>
  );
}

export default function AudioRoute() {
  const catalog = useFullAudioCatalog();
  const [query, setQuery] = useState('');
  const search = useDeferredValue(stripTashkeel(query.trim()));
  const [section, setSection] = useState<Section>('podcasts');
  const [topic, setTopic] = useState('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showTopics, setShowTopics] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const favoriteTrackIds = useAudioStore((s) => s.favoriteTrackIds);
  const offlineTrackIds = useAudioStore((s) => s.offlineTrackIds);
  // The last unfinished recording from an earlier session; read once so it does not jump around.
  const [resumeId, setResumeId] = useState(() => {
    const { playbackProgress, currentTrack } = useAudioStore.getState();
    if (currentTrack) return null;
    const unfinished = Object.entries(playbackProgress).filter(([, progress]) => canResume(progress));
    return unfinished.sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0]?.[0] ?? null;
  });

  const topics = (section === 'podcasts' ? PODCAST_TOPICS : section === 'minshawi' ? MINSHAWI_TOPICS : []).filter(
    (t) => t.id === 'all' || catalog.some((track) => track.topicId === t.id),
  );
  const resumeTrack = resumeId ? catalog.find((track) => track.id === resumeId) : undefined;

  const tracks = useMemo(
    () =>
      catalog.filter((track) => {
        // Searching looks everywhere, not only in the open section.
        if (search) {
          return stripTashkeel(`${track.title} ${track.reciterOrSpeaker} ${track.topicLabel}`).includes(search);
        }
        if (section === 'favorites') return favoriteTrackIds.includes(track.id);
        if (section === 'saved') return offlineTrackIds.includes(track.id);
        return track.category === section && (topic === 'all' || track.topicId === topic);
      }),
    [catalog, search, section, topic, favoriteTrackIds, offlineTrackIds],
  );

  const play = (track: AudioTrack) => {
    const store = useAudioStore.getState();
    setResumeId(null);
    if (store.currentTrack?.id === track.id) store.togglePlay();
    else if (canResume(store.playbackProgress[track.id])) store.resumeTrack(track, tracks);
    else store.playTrack(track, tracks);
  };

  const openSection = (id: Section) => {
    setSection(id);
    setTopic('all');
    setQuery('');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div dir="rtl" className="mx-auto max-w-2xl px-4 pb-32 pt-1 sm:px-6">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder="ابحث عن حلقة أو قارئ"
          aria-label="البحث في الصوتيات"
          className="h-12 w-full rounded-full bg-[var(--md-sys-color-surface-container-high)] pl-12 pr-12 text-base placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="مسح البحث"
            className="absolute left-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center text-muted-foreground cursor-pointer"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {!search && (
        <div role="tablist" aria-label="أقسام الصوتيات" className="mt-2 flex border-b border-[var(--md-sys-color-outline-variant)]/40">
          {SECTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={section === id}
              onClick={() => openSection(id)}
              className={cn(
                '-mb-px min-h-12 flex-1 border-b-2 text-sm font-bold cursor-pointer',
                section === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {!search && topics.length > 1 && (
        <button
          type="button"
          onClick={() => setShowTopics(true)}
          className="flex min-h-14 w-full items-center justify-between gap-4 text-right text-sm cursor-pointer"
        >
          <span className="text-muted-foreground">السلسلة</span>
          <span className="truncate font-bold text-primary">{topics.find((t) => t.id === topic)?.label}</span>
        </button>
      )}

      {!search && section === 'podcasts' && resumeTrack && (
        <section aria-label="متابعة الاستماع" className="mb-2 rounded-[20px] bg-[var(--md-sys-color-surface-container)] px-3">
          <ul>
            <TrackRow track={resumeTrack} onPlay={play} />
          </ul>
        </section>
      )}

      {tracks.length > 0 ? (
        <ul className="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
          {tracks.slice(0, visibleCount).map((track) => (
            <TrackRow key={track.id} track={track} onPlay={play} />
          ))}
        </ul>
      ) : (
        <p className="py-16 text-center text-base leading-8 text-muted-foreground">
          {search ? 'لا توجد نتائج لهذا البحث.' : EMPTY_TEXT[section]}
        </p>
      )}

      {visibleCount < tracks.length && (
        <button
          type="button"
          onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          className="mt-4 min-h-12 w-full rounded-full bg-secondary text-sm font-bold cursor-pointer"
        >
          عرض المزيد
        </button>
      )}

      <button
        type="button"
        onClick={() => setShowSources(true)}
        className="mt-6 min-h-11 text-sm text-muted-foreground underline underline-offset-4 cursor-pointer"
      >
        مصادر التسجيلات
      </button>

      {showTopics && (
        <Sheet title="السلسلة" onClose={() => setShowTopics(false)}>
          <ul className="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {topics.map(({ id, label }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={topic === id}
                  onClick={() => {
                    setTopic(id);
                    setVisibleCount(PAGE_SIZE);
                    setShowTopics(false);
                  }}
                  className={cn(
                    'flex min-h-14 w-full items-center justify-between gap-4 text-right text-base cursor-pointer',
                    topic === id && 'font-bold text-primary',
                  )}
                >
                  <span>{label}</span>
                  {topic === id && <Check size={18} className="shrink-0" />}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {showSources && (
        <Sheet title="مصادر التسجيلات" onClose={() => setShowSources(false)}>
          <ul className="divide-y divide-[var(--md-sys-color-outline-variant)]/30">
            {TELEGRAM_COMMUNITY_GROUPS.map(({ name, url }) => (
              <li key={url}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-14 items-center text-base font-semibold text-primary"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
