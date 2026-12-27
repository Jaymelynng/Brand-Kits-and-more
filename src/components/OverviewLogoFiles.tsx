import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { GymLogo, GymWithColors } from '@/hooks/useGyms';
import { isActiveLogo } from '@/lib/logoOrder';
import { BrandKitDownload } from './BrandKitDownload';
import { LogoMedia } from './LogoMedia';

const HOLD_MS = 12_000;
const movingImage = /\.(?:gif|apng|mp4|webm|mov|m4v)(?:[?#]|$)/i;

/** The overview cycles independently of the film and the interactive gallery. */
export function OverviewLogoFiles({ gym, primaries, ink }: {
  gym: GymWithColors;
  primaries: GymLogo[];
  ink: string;
}) {
  const well = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [slide, setSlide] = useState<{ current?: string; previous?: string }>({});
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [dark, setDark] = useState<Record<string, boolean>>({});

  // Preserve saved order, with the featured primary as the opening frame.
  const seen = new Set<string>(failed);
  const logos = primaries.filter(({ file_url: url }) => {
    if (!url || movingImage.test(url) || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
  const featured = gym.logos.find(l => l.is_main_logo && isActiveLogo(l) && !failed.includes(l.file_url));
  const current = logos.find(l => l.id === slide.current) ?? logos.find(l => l.is_main_logo) ?? logos[0] ?? featured;
  const next = current && logos.length > 1 ? logos[(logos.indexOf(current) + 1) % logos.length] : undefined;
  const previous = logos.find(l => l.id === slide.previous);
  const hasNext = !!next;
  const canRotate = hasNext && !reduced;
  const running = canRotate && visible && !paused && !hovered && !focused;

  useEffect(() => {
    const node = well.current;
    if (!node || !hasNext) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let inView = false;
    const update = () => {
      setVisible(inView && !document.hidden);
      setReduced(preference.matches);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      update();
    }, { threshold: [0, 0.5] });
    observer.observe(node);
    document.addEventListener('visibilitychange', update);
    preference.addEventListener('change', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      preference.removeEventListener('change', update);
    };
  }, [hasNext]);

  useEffect(() => {
    if (!running || !current || !next || !loaded[next.file_url] || !loaded[current.file_url]) return;
    const timer = window.setTimeout(() => {
      setSlide({ current: next.id, previous: current.id });
    }, HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [running, current, next, loaded]);

  // Only the outgoing layer fades. A fully loaded image is always underneath.
  const layers = [current, previous, canRotate ? next : undefined]
    .filter((logo, index, list): logo is GymLogo => !!logo && list.indexOf(logo) === index);
  const control = paused ? 'Resume primary logos' : 'Pause primary logos';
  return (
    <div className="contents"
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={e => setFocused(e.target.matches(':focus-visible') && !well.current?.contains(e.target))}
      onBlur={() => setFocused(false)}>
      {current && <div className="kit-logo-well" ref={well}>
        <div className="kit-display-logo kit-rotation" aria-live="off">
          {layers.map(logo => (
            <div key={logo.id} className="kit-mark" aria-hidden={logo !== current}
              data-state={logo === current ? 'current' : logo === previous ? 'outgoing' : 'next'}>
              <LogoMedia url={logo.file_url} alt={logo === current ? `${gym.name} · ${logo.filename}` : ''}
                className={dark[logo.file_url] || /\bdark backgrounds\b/i.test(logo.filename) ? 'on-ink' : ''}
                onContrast={needsInk => { if (needsInk) setDark(old => ({ ...old, [logo.file_url]: true })); }}
                onReady={() => setLoaded(old => old[logo.file_url] ? old : { ...old, [logo.file_url]: true })}
                onUnavailable={() => setFailed(old => [...old, logo.file_url])} />
            </div>
          ))}
          {canRotate && <button type="button" className="kit-rotation-control" style={{ backgroundColor: ink }}
            onClick={() => {
              setPaused(value => !value);
              setHovered(false);
            }} aria-label={control} title={control}>
            {paused ? <Play aria-hidden="true"/> : <Pause aria-hidden="true"/>}
          </button>}
        </div>
      </div>}
      <BrandKitDownload gym={gym} overview displayedLogo={current} />
    </div>
  );
}
