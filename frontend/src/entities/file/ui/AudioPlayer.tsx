import { useRef, useState } from 'react';
import { ChevronDown, FileText, Headphones, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useUi } from '@/shared/i18n';

const speeds = [0.75, 1, 1.25, 1.5, 2];
const displayTime = (time: number) => Number.isFinite(time) ? `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}` : '0:00';
type Props = { src: string; title?: string; level?: string; category?: string; instruction?: string; transcript?: string; caption?: string; vocabulary?: { word: string; translation: string }[]; onRetry?: () => void };

export function AudioPlayer({ src, title, level, instruction, transcript, caption, vocabulary, onRetry }: Props) {
  const t = useUi();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [savedVolume, setSavedVolume] = useState(1);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const seek = (next: number) => { if (audio.current && Number.isFinite(audio.current.duration)) audio.current.currentTime = Math.max(0, Math.min(audio.current.duration, next)); };
  const changeVolume = (value: number) => { setVolume(value); if (value > 0) setSavedVolume(value); if (audio.current) audio.current.volume = value; };
  const toggle = () => { if (!audio.current) return; if (playing) audio.current.pause(); else void audio.current.play().catch(() => { setError(true); setLoading(false); }); };
  return <article className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 text-stone-900 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-5">
    {/* biome-ignore lint/a11y/useMediaCaption: the lesson supplies a separately disclosed transcript when available. */}
    <audio ref={audio} src={src} preload="metadata" onLoadedMetadata={(event) => { setDuration(event.currentTarget.duration); setLoading(false); }} onDurationChange={(event) => setDuration(event.currentTarget.duration)} onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} onEnded={() => setPlaying(false)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => { setError(true); setLoading(false); }} onWaiting={() => setLoading(true)} onCanPlay={() => setLoading(false)} />
    <div className="flex items-start gap-2.5">
      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Headphones size={19}/></div>
      <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold sm:text-base">{title || t('Аудиозапись')}</h2><p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">{[level, t('Аудио')].filter(Boolean).join(' · ')}</p></div>
      {level && <span className="rounded-full bg-stone-100 px-2 py-1 text-[11px] font-medium text-stone-700 dark:bg-slate-800 dark:text-slate-300">{level}</span>}
    </div>
    {instruction && <p className="mt-3 whitespace-pre-wrap text-sm text-stone-600 dark:text-slate-300">{instruction}</p>}
    <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-2 sm:flex-nowrap">
      <button type="button" aria-label={t('Назад на 10 секунд')} onClick={() => seek(time - 10)} disabled={error} className="grid size-7 shrink-0 place-items-center rounded text-stone-600 hover:bg-stone-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"><SkipBack size={15}/></button>
      <button type="button" aria-label={t(playing ? 'Пауза' : 'Воспроизвести')} onClick={toggle} disabled={(loading && !playing) || error} className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-800 text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-600">{playing ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}</button>
      <button type="button" aria-label={t('Вперёд на 10 секунд')} onClick={() => seek(time + 10)} disabled={error} className="grid size-7 shrink-0 place-items-center rounded text-stone-600 hover:bg-stone-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"><SkipForward size={15}/></button>
      <span className="w-9 shrink-0 text-xs tabular-nums text-stone-500 dark:text-slate-400">{displayTime(time)}</span>
      <input type="range" min={0} max={Math.max(1, duration)} step={0.1} value={Math.min(time, Math.max(1, duration))} onChange={(event) => seek(Number(event.target.value))} aria-label={t('Позиция воспроизведения')} className="audio-player-progress order-last w-full min-w-16 flex-1 sm:order-none" style={{ '--audio-progress': `${duration ? time / duration * 100 : 0}%` } as React.CSSProperties}/>
      <span className="w-9 shrink-0 text-right text-xs tabular-nums text-stone-500 dark:text-slate-400">{displayTime(duration)}</span>
      <select aria-label={t('Скорость воспроизведения')} value={speed} onChange={(event) => { const value = Number(event.target.value); setSpeed(value); if (audio.current) audio.current.playbackRate = value; }} className="h-7 shrink-0 rounded border border-stone-200 bg-white px-1 text-xs dark:border-slate-700 dark:bg-slate-900">{speeds.map((value) => <option key={value} value={value}>{value}×</option>)}</select>
      <div className="relative shrink-0"><button type="button" aria-label={t('Громкость')} aria-expanded={volumeOpen} onClick={() => setVolumeOpen(!volumeOpen)} className="grid size-7 place-items-center rounded text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800">{volume === 0 ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button>{volumeOpen && <div className="absolute right-0 top-9 z-10 flex items-center gap-2 rounded-lg border border-stone-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-800"><button type="button" aria-label={t(volume === 0 ? 'Включить звук' : 'Выключить звук')} onClick={() => changeVolume(volume === 0 ? savedVolume : 0)}>{volume === 0 ? <VolumeX size={16}/> : <Volume2 size={16}/>}</button><input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => changeVolume(Number(event.target.value))} aria-label={t('Громкость')} className="w-24 accent-emerald-700"/></div>}</div>
    </div>
    {loading && !error && <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">{t('Загрузка аудио…')}</p>}
    {error && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{t('Не удалось воспроизвести аудио.')} {onRetry && <button type="button" className="underline" onClick={onRetry}>{t('Повторить')}</button>}</p>}
    {(transcript || vocabulary?.length || caption) && <div className="mt-4 border-t border-stone-200 pt-3 dark:border-slate-700">
      {transcript && <><button type="button" aria-expanded={transcriptOpen} onClick={() => setTranscriptOpen(!transcriptOpen)} className="flex w-full items-center gap-2 py-1 text-left text-sm font-medium text-emerald-800 dark:text-emerald-300"><FileText size={14}/><span className="flex-1">{t(transcriptOpen ? 'Скрыть транскрипцию' : 'Показать транскрипцию')}</span><ChevronDown size={15} className={transcriptOpen ? 'rotate-180' : ''}/></button>{transcriptOpen && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-stone-700 dark:text-slate-200">{transcript}</p>}</>}
      {!!vocabulary?.length && <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium text-emerald-800 dark:text-emerald-300">{t('Словарь')}</summary><ul className="mt-2 grid gap-1 sm:grid-cols-2">{vocabulary.map((entry) => <li key={entry.word} className="flex justify-between gap-2"><span>{entry.word}</span><span className="text-stone-500 dark:text-slate-400">{entry.translation}</span></li>)}</ul></details>}
      {caption && <p className="mt-2 text-xs text-stone-500 dark:text-slate-400">{caption}</p>}
    </div>}
  </article>;
}
