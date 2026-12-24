import { Sheet } from './Sheet';

const TOPICS = [
  {
    title: 'تقليب الصفحات',
    text: 'اسحب الصفحة يميناً أو يساراً. وللقراءة بالتمرير من أعلى إلى أسفل، اختر «عمودي» من خيارات المصحف.',
  },
  {
    title: 'الآيات',
    text: 'اضغط مطولاً على أي آية لتقرأ تفسيرها أو تنسخها أو تضع عندها علامة.',
  },
  {
    title: 'الأذان',
    text: 'اختر مدينتك ثم فعّل التنبيهات من تبويب الأذان. اضغط على الجرس بجانب كل صلاة لتختار الأذان الكامل أو تنبيهاً قصيراً أو الصمت.',
  },
  {
    title: 'الاستماع دون إنترنت',
    text: 'نزّل السور بصوت قارئك من «التنزيلات» في المصحف، ونزّل حلقات البودكاست بزر التنزيل بجانب كل حلقة.',
  },
];

export function Guide({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="دليل الاستخدام" onClose={onClose}>
      <dl className="space-y-5 pb-2">
        {TOPICS.map(({ title, text }) => (
          <div key={title}>
            <dt className="text-base font-bold">{title}</dt>
            <dd className="mt-1 text-sm leading-7 text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
