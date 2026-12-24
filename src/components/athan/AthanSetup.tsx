import { useState } from 'react';
import { isNativeAndroid } from '../../lib/native';
import { enableAthan } from '../../services/athanNotifications';
import { getActiveLocation } from '../../services/athanEngine';
import { useAthanStore } from '../../stores/useAthanStore';
import { Sheet } from '../Sheet';

const OFFERED_KEY = 'sakina_athan_offered_v1';

export const shouldOfferAthan = () =>
  isNativeAndroid() && !useAthanStore.getState().notificationsEnabled && !localStorage.getItem(OFFERED_KEY);

/** Offered once on Android: without it nobody finds out that the athan has to be turned on. */
export function AthanSetup({ onClose, onChooseCity }: { onClose: () => void; onChooseCity: () => void }) {
  const city = useAthanStore((s) => getActiveLocation(s).label);
  const [blocked, setBlocked] = useState(false);

  const close = () => {
    localStorage.setItem(OFFERED_KEY, '1');
    onClose();
  };
  const enable = async () => {
    const { notifications } = await enableAthan();
    if (notifications) close();
    else setBlocked(true);
  };

  return (
    <Sheet title="تنبيه الأذان" onClose={close}>
      <p className="text-base leading-8 text-muted-foreground">
        يصلك الأذان عند دخول وقت كل صلاة بتوقيت {city}، حتى والتطبيق مغلق ودون إنترنت.
      </p>
      {blocked && (
        <p role="alert" className="mt-3 text-sm leading-7 text-destructive">
          لم يُسمح بالإشعارات. يمكنك السماح بها لاحقاً من تبويب الأذان.
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={() => void enable()}
          className="min-h-12 flex-1 rounded-full bg-primary px-5 text-base font-bold text-primary-foreground cursor-pointer"
        >
          تفعيل الأذان
        </button>
        <button
          type="button"
          onClick={() => {
            close();
            onChooseCity();
          }}
          className="min-h-12 rounded-full bg-secondary px-5 text-base font-bold cursor-pointer"
        >
          تغيير المدينة
        </button>
      </div>
    </Sheet>
  );
}
