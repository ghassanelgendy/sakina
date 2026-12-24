import { Sheet } from './Sheet';

const LINKS = [
  { label: 'الكود المصدري', detail: 'GitHub', url: 'https://github.com/ghassanelgendy/sakina' },
  { label: 'المطوّر', detail: 'ghassanelgendy', url: 'https://github.com/ghassanelgendy' },
  { label: 'نص القرآن والتفسير الميسر', detail: 'alquran.cloud', url: 'https://alquran.cloud' },
  { label: 'التلاوات', detail: 'everyayah.com', url: 'https://everyayah.com' },
  { label: 'متابعة التلاوة', detail: 'Tilawa (CC BY 4.0)', url: 'https://tilawa.dev' },
  { label: 'صوت الأذان (CC0)', detail: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3' },
];

export function About({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="عن التطبيق" onClose={onClose}>
      <p className="text-sm leading-7 text-muted-foreground">
        حسن مآب تطبيق مجاني للقرآن والأذكار ومواقيت الصلاة، بلا إعلانات. نصوص الأذكار من حصن المسلم.
      </p>
      <ul className="mt-3 divide-y divide-[var(--md-sys-color-outline-variant)]/40">
        {LINKS.map(({ label, detail, url }) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-between gap-4">
              <span className="text-sm font-bold">{label}</span>
              <span dir="ltr" className="truncate text-sm text-primary">
                {detail}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
