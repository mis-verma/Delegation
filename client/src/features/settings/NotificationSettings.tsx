import { BellRing, MoonStar, Sunrise } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SettingsCard } from './SettingsCard';
import { AlarmToneSettings } from './AlarmToneSettings';
import { PopupChimeSettings } from './PopupChimeSettings';
import { Switch } from '../../components/switch';
import { TimePicker } from '../../components/timePicker';
import { InlineError } from '../../components/inlineError';
import { Skeleton } from '../../components/skeleton';
import { notificationApi, type NotificationPrefs } from '../../api/notifications';
import { usePushDevice } from '../notifications/usePushDevice';
import { handleQueryRetry, notifyError } from '../../lib/queryHelpers';

const PREFS_KEY = ['notifications', 'preferences'] as const;

export const NotificationSettings = () => {
  const queryClient = useQueryClient();
  const { status, onDevice, busy, supported, configured: serverReady, toggle } = usePushDevice();
  const prefs = useQuery({ queryKey: PREFS_KEY, queryFn: () => notificationApi.getPreferences().then((r) => r.data), retry: handleQueryRetry });

  const save = useMutation({
    mutationFn: (next: NotificationPrefs) => notificationApi.savePreferences(next).then((r) => r.data),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: PREFS_KEY });
      const previous = queryClient.getQueryData<NotificationPrefs>(PREFS_KEY);
      queryClient.setQueryData(PREFS_KEY, next);
      return { previous };
    },
    onError: (err, _next, context) => {
      if (context?.previous) queryClient.setQueryData(PREFS_KEY, context.previous);
      notifyError(err, "Couldn't save that. Try again.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PREFS_KEY }),
  });

  const p = prefs.data;
  const update = (patch: Partial<NotificationPrefs>) => { if (p) save.mutate({ ...p, ...patch }); };
  const quietOn = !!p?.quietStart && !!p?.quietEnd;
  const pushDisabled = busy || !supported || status.isPending || !serverReady;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full">
      <SettingsCard
        icon={BellRing}
        title="Phone notifications"
        hint={
          !supported
            ? "This browser can't receive push notifications. On an iPhone, add KaryaOS to the Home Screen first, then open it from there."
            : !serverReady && !status.isPending
              ? 'Push is not switched on for this server yet. An admin needs to finish the setup.'
              : 'A message on your lock screen when something needs you, and a count on the app icon. Your other devices are not affected.'
        }
      >
        {status.isError ? (
          <InlineError message="Couldn't check notification settings." onRetry={() => void status.refetch()} />
        ) : (
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="push-switch" className="t-card font-display font-semibold text-text">
              Notify me on this device
            </label>
            <Switch id="push-switch" checked={onDevice ?? false} disabled={pushDisabled} onChange={(on) => void toggle(on)} />
          </div>
        )}
      </SettingsCard>

      <AlarmToneSettings />

      <PopupChimeSettings />

      <SettingsCard
        icon={MoonStar}
        title="Quiet hours"
        hint="No lock-screen messages in this window. Overdue and escalation alerts still come through, and everything still shows inside the app."
      >
        {prefs.isPending ? (
          <Skeleton className="h-11 w-full rounded-xl" />
        ) : prefs.isError ? (
          <InlineError message="Couldn't load your preferences." onRetry={() => void prefs.refetch()} />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="quiet-switch" className="t-card font-display font-semibold text-text">Mute at night</label>
              <Switch
                id="quiet-switch"
                checked={quietOn}
                onChange={(on) => update(on ? { quietStart: '21:00', quietEnd: '08:00' } : { quietStart: null, quietEnd: null })}
              />
            </div>
            {quietOn && (
              <div className="grid grid-cols-2 gap-3">
                <TimePicker prefix="From" value={p?.quietStart ?? ''} onChange={(v) => update({ quietStart: v })} />
                <TimePicker prefix="Until" value={p?.quietEnd ?? ''} onChange={(v) => update({ quietEnd: v })} />
              </div>
            )}
          </div>
        )}
      </SettingsCard>

      <SettingsCard
        icon={Sunrise}
        title="Morning summary"
        hint="One message at 9 AM saying how many updates are waiting, only on days you have some."
      >
        {prefs.isPending ? (
          <Skeleton className="h-11 w-full rounded-xl" />
        ) : prefs.isError ? (
          <InlineError message="Couldn't load your preferences." onRetry={() => void prefs.refetch()} />
        ) : (
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="digest-switch" className="t-card font-display font-semibold text-text">Send me a morning summary</label>
            <Switch id="digest-switch" checked={p?.morningDigest ?? false} disabled={!p || !serverReady} onChange={(on) => update({ morningDigest: on })} />
          </div>
        )}
      </SettingsCard>
    </div>
  );
};
