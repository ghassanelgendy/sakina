import { useState } from 'react';
import { isNativeAndroid } from '../../lib/native';
import { Athan, enableAthan } from '../../services/athanNotifications';
import { getActiveLocation } from '../../services/athanEngine';
import { useAthanStore } from '../../stores/useAthanStore';
import { Sheet } from '../Sheet';

const OFFERED_KEY = 'sakina_athan_offered_v1';

export const shouldOfferAthan = () =>
  isNativeAndroid() && !useAthanStore.getState().notificationsEnabled && !localStorage.getItem(OFFERED_KEY);

/** Offered once on Android: without it nobody finds out that the athan has to be turned on. */
export function AthanSetup({ onClose, onChooseCity }: { onClose: () => void; onChooseCity: () => void }) {
  const city = useAthanStore((s) => getActiveLocation(s).label);
  const [step, setStep] = useState<'offer' | 'blocked' | 'exact'>('offer');

  const close = () => {
    localStorage.setItem(OFFERED_KEY, '1');
    onClose();
  };
  const enable = async () => {
    const { notifications, exact } = await enableAthan();
    if (!notifications) setStep('blocked');
    else if (!exact) setStep('exact');
    else close();
  };
  const openSettings = async () => {
    await Athan.openNotificationSettings();
    await enable();
  };
  const allowExact = async () => {
    await Athan.openExactAlarmSettings();
    close();
  };

  if (step === 'exact') {
    return (
      <Sheet title="الأذان في وقته" onClose={close}>
        <p className="text-base leading-8 text-muted-foreground">
          الأذان مفعّل، لكن أندرويد قد يؤخره بضع دقائق. اسمح بالمنبهات الدقيقة ليصلك عند دخول الوقت.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void allowExact()}
            className="min-h-12 flex-1 rounded-full bg-primary px-5 text-base font-bold text-primary-foreground cursor-pointer"
          >
            السماح
          </button>
          <button
            type="button"
            onClick={close}
            className="min-h-12 rounded-full bg-secondary px-5 text-base font-bold cursor-pointer"
          >
            ليس الآن
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="تنبيه الأذان" onClose={close}>
      <p className="text-base leading-8 text-muted-foreground">
        يصلك الأذان عند دخول وقت كل صلاة بتوقيت {city}، حتى والتطبيق مغلق ودون إنترنت.
      </p>
      {step === 'blocked' && (
        <p role="alert" className="mt-3 text-sm leading-7 text-destructive">
          لم يُسمح بالإشعارات. افتح الإعدادات واسمح بها ليصلك الأذان.
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={() => void (step === 'blocked' ? openSettings() : enable())}
          className="min-h-12 flex-1 rounded-full bg-primary px-5 text-base font-bold text-primary-foreground cursor-pointer"
        >
          {step === 'blocked' ? 'فتح الإعدادات' : 'تفعيل الأذان'}
        </button>
        <button
          type="button"
          onClick={() => {
            // Not marked as answered: the athan is still off, so the offer comes back next time.
            onClose();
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
