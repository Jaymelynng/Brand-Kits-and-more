import { Check, ChevronRight } from 'lucide-react';

export function KitShortcut({ label, name, count, samples, onOpen, kind, current, across }: {
  across?: boolean;
  label: string;
  name: string;
  count: number;
  samples: { src?: string; color?: string }[];
  onOpen: () => void;
  current: boolean;
  kind: 'logos' | 'colors' | 'assets' | 'examples';
}) {
  return (
    <button type="button" data-collection={kind} id={!across && kind === 'assets' ? 'kit-assets-link' : undefined}
      aria-label={name} aria-current={current ? 'page' : undefined} onClick={onOpen} disabled={!count}>
      <span className="kit-samples" aria-hidden="true">
        {samples.map(({ src, color }, i) => (
          <span key={`${src ?? color}-${i}`} style={{ backgroundColor: color }}>
            {src && <img src={src} loading="lazy" alt="" onError={e => { e.currentTarget.hidden = true; }} />}
          </span>
        ))}
      </span>
      <span className="kit-shortcut-text"><strong>{count}</strong>{label}</span>
      {current ? <Check aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
    </button>
  );
}
