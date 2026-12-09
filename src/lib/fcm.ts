import { getFirebaseApp, getFirebaseDb } from './firebase';
import { buildReminderDocId, computeMytReminderEpochMs } from '../utils/reminderTime';

const DEFAULT_VAPID_KEY =
  'BEIv33hI-t1vweR5qsWuRlxgSkpG8_PD33n1aY4Zh-2cYeVOLRKEon0dLDFj4vSzE1ZMRaUMX1VxH4CilWW3Xe8';
const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY || DEFAULT_VAPID_KEY).trim();

export interface WebPushEnvStatus {
  supported: boolean;
  isIosNeedsInstall: boolean;
  permission: NotificationPermission | 'unsupported';
  hasVapidKey: boolean;
}

export function isIosNeedsHomeScreenInstall(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function getWebPushEnvStatus(): WebPushEnvStatus {
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;
  return {
    supported,
    isIosNeedsInstall: isIosNeedsHomeScreenInstall(),
    permission: typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
    hasVapidKey: Boolean(VAPID_KEY)
  };
}

export type ScheduleReminderResult =
  | { status: 'scheduled'; reminderId: string }
  | { status: 'ios_install_required' }
  | { status: 'unsupported' }
  | { status: 'denied' }
  | { status: 'missing_vapid' }
  | { status: 'error' };

export async function scheduleNoteDrawPushReminder(params: {
  noteId: string;
  noteNum: string;
  noteMemo: string;
  drawDates: string[];
  remindTime: string;
  lang: 'en' | 'zh';
}): Promise<ScheduleReminderResult> {
  const env = getWebPushEnvStatus();
  if (env.isIosNeedsInstall) return { status: 'ios_install_required' };
  if (!env.supported) return { status: 'unsupported' };
  if (!VAPID_KEY) return { status: 'missing_vapid' };

  const validPairs = params.drawDates
    .map((drawDate) => ({ drawDate, remindAtMs: computeMytReminderEpochMs(drawDate, params.remindTime) }))
    .filter((p): p is { drawDate: string; remindAtMs: number } => p.remindAtMs !== null);
  if (validPairs.length === 0) return { status: 'error' };

  try {
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') return { status: 'denied' };

    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/'
    });
    await navigator.serviceWorker.ready;

    const { getMessaging, getToken } = await import('firebase/messaging');
    const messaging = getMessaging(getFirebaseApp());
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: reg
    });
    if (!token) return { status: 'error' };

    const { doc, setDoc } = await import('firebase/firestore');
    const db = getFirebaseDb();
    let firstId = '';

    await Promise.all(
      validPairs.map(async ({ drawDate, remindAtMs }, idx) => {
        const reminderId = buildReminderDocId(params.noteId, token, drawDate);
        if (idx === 0) firstId = reminderId;
        await setDoc(doc(db, 'draw_reminders', reminderId), {
          token,
          noteId: params.noteId.slice(0, 80),
          noteNum: params.noteNum.slice(0, 4),
          noteMemo: params.noteMemo.slice(0, 100),
          drawDate,
          remindTime: params.remindTime,
          remindAtMs,
          lang: params.lang,
          sent: false,
          createdAt: Date.now()
        });
      })
    );

    return { status: 'scheduled', reminderId: firstId };
  } catch {
    return { status: 'error' };
  }
}
