import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { logoFileSummary, readLogoFileFacts } from '@/lib/logoFileDetails';

/** One shared file-facts row for cards, carousels and the administrator editor. */
export function LogoFileDetails({ url }: { url: string }) {
  const container = useRef<HTMLParagraphElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: '150px' });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const facts = useQuery({ queryKey: ['logo-file-details', url], enabled: visible,
    queryFn: ({ signal }) => readLogoFileFacts(url, signal), staleTime: 5 * 60 * 1000, retry: 1,
  });
  return <p ref={container} data-logo-file-details className="mt-2 break-words text-[15px] font-semibold leading-snug text-slate-950" title="Format and dimensions read from the original download file.">
    {facts.data ? logoFileSummary(facts.data) : facts.isError
      ? <button onClick={() => facts.refetch()} className="cursor-pointer underline hover:text-slate-700">Retry file details</button>
      : <span>Checking file details…</span>}
  </p>;
}
