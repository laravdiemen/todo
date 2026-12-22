/**
 * notifications.js — De dagelijkse melding om 7:00 aan- en uitzetten.
 *
 * Hoe het geheel werkt:
 * 1. Hier vraagt de app toestemming voor meldingen en maakt hij een
 *    "push-abonnement" aan: een adres waarop Apple (of een andere browser)
 *    meldingen voor dit apparaat aanneemt.
 * 2. Dat abonnement wordt bewaard in push/subscriptions.json in todo-data.
 * 3. Elke ochtend leest een GitHub Action in todo-data je data, telt wat er
 *    vandaag moet en stuurt naar elk abonnement een melding.
 * 4. sw.js (de service worker) ontvangt die melding en laat hem zien.
 *
 * Voor het versturen is een sleutelpaar nodig (VAPID). De publieke sleutel
 * staat in push/vapid-public-key.json, de geheime als "secret" in todo-data.
 *
 * Op iPhone/iPad werken meldingen alleen in de app op je beginscherm (iOS 16.4+).
 */
import { deviceName, readJsonFile, runWorkflow, updateJsonFile, userError } from './github.js';
import { updateBadge } from './badge.js';

const PUBLIC_KEY_FILE = 'push/vapid-public-key.json';
const SUBSCRIPTIONS_FILE = 'push/subscriptions.json';
const WORKFLOW_FILE = 'daily-reminder.yml';
const DEVICE_ID_KEY = 'todo-device-id';

/**
 * Hoe staat het met meldingen op dit apparaat?
 * - 'needs-install': iPhone/iPad, maar de app is niet vanaf het beginscherm geopend
 * - 'unsupported':   deze browser kan geen pushmeldingen
 * - 'denied':        je hebt meldingen voor deze app geweigerd (aan te passen in Instellingen)
 * - 'on' / 'off'
 */
export async function getNotificationState() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return isAppleMobile() && !isStandalone() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  return subscription && Notification.permission === 'granted' ? 'on' : 'off';
}

/**
 * Meldingen aanzetten. Moet direct vanuit een tik op een knop worden
 * aangeroepen, anders mag de app op iOS geen toestemming vragen.
 */
export async function enableNotifications() {
  // Eerst toestemming vragen, vóór iets anders (zie hierboven).
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw userError('Je hebt geen toestemming gegeven voor meldingen. Je kunt dit aanpassen in de Instellingen van je iPhone of iPad, bij Meldingen → Todo.');
  }

  const keyFile = await readJsonFile(PUBLIC_KEY_FILE);
  if (!keyFile?.data?.publicKey) {
    throw userError('Er is nog geen sleutel voor meldingen. Maak die eerst aan met het sleutelscript in todo-data (zie de README daar).');
  }

  const registration = await navigator.serviceWorker.ready;
  // Een oud abonnement (misschien met een andere sleutel) eerst opzeggen.
  const old = await registration.pushManager.getSubscription();
  if (old) await old.unsubscribe();

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true, // verplicht: elke push toont een melding
    applicationServerKey: base64UrlToBytes(keyFile.data.publicKey),
  });

  const { endpoint, keys } = subscription.toJSON();
  await updateJsonFile(SUBSCRIPTIONS_FILE, (current) => {
    const others = (current?.subscriptions || []).filter((entry) => entry.id !== deviceId());
    return {
      subscriptions: [
        ...others,
        { id: deviceId(), device: deviceName(), endpoint, keys, createdAt: new Date().toISOString() },
      ],
    };
  }, 'Meldingen aangezet');

  updateBadge();
}

/** Meldingen op dit apparaat uitzetten. */
export async function disableNotifications() {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) await subscription.unsubscribe();

  await updateJsonFile(SUBSCRIPTIONS_FILE, (current) => ({
    subscriptions: (current?.subscriptions || []).filter((entry) => entry.id !== deviceId()),
  }), 'Meldingen uitgezet');
}

/**
 * Vraag de GitHub Action om nu meteen een melding te sturen, ook als er
 * niets te doen is. Handig om te testen of alles werkt.
 */
export async function sendTestNotification() {
  await runWorkflow(WORKFLOW_FILE, { test: 'true' });
}

/* ------------------------------------------------------------------ */
/* Hulpjes                                                            */
/* ------------------------------------------------------------------ */

/** Een vaste, willekeurige naam voor dit apparaat, zodat we zijn abonnement terugvinden. */
function deviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function isAppleMobile() {
  return /iPhone|iPad/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

/** De publieke sleutel staat als base64url-tekst; de browser wil bytes. */
function base64UrlToBytes(text) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}
