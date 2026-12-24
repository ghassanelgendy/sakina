import { useEffect, useState } from 'react';
import { Sheet } from './Sheet';

/** Shows public/privacy.html, the same page Google Play links to, so there is one text to keep true. */
export function Privacy({ onClose }: { onClose: () => void }) {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch('/privacy.html')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error(String(res.status)))))
      .then((text) => {
        const page = new DOMParser().parseFromString(text, 'text/html');
        const main = page.querySelector('main');
        if (!main) throw new Error('No policy text');
        // The sheet already carries the title
        main.querySelector('h1')?.remove();
        main.querySelectorAll('a').forEach((a) => a.setAttribute('target', '_blank'));
        setHtml(main.innerHTML);
      })
      .catch(() => setFailed(true));
  }, []);

  return (
    <Sheet title="سياسة الخصوصية" onClose={onClose}>
      {failed ? (
        <p role="alert" className="py-6 text-sm leading-7 text-muted-foreground">
          تعذّر فتح السياسة. أغلق هذه النافذة وحاول مرة أخرى.
        </p>
      ) : (
        <div className="policy min-h-40" dangerouslySetInnerHTML={{ __html: html ?? '' }} />
      )}
    </Sheet>
  );
}
