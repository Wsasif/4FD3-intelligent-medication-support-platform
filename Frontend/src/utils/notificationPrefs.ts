// Saves the user's notification choices in the browser, separately for each user.
// Nothing is sent to the backend. Missing or invalid values default to "on".

export interface NotificationPrefs {
  doseReminders: boolean;
  refillAlerts: boolean;
  interactionAlerts: boolean;
}

export const defaultNotificationPrefs: NotificationPrefs = {
  doseReminders: true,
  refillAlerts: true,
  interactionAlerts: true,
};

function storageKey(userId?: string): string {
  return `medtrack-notification-prefs-${userId ?? 'guest'}`;
}

// Reads the saved choices for this user, or returns all-on if nothing is saved.
export function getNotificationPrefs(userId?: string): NotificationPrefs {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (raw) {
      const saved = JSON.parse(raw) as Partial<NotificationPrefs>;
      return {
        doseReminders: saved.doseReminders !== false,
        refillAlerts: saved.refillAlerts !== false,
        interactionAlerts: saved.interactionAlerts !== false,
      };
    }
  } catch {
    // storage unavailable or unreadable, fall through to the defaults
  }
  return { ...defaultNotificationPrefs };
}

// Saves the choices for this user.
export function saveNotificationPrefs(userId: string | undefined, prefs: NotificationPrefs) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
  } catch {
    // ignore, the choices still apply until the page is closed
  }
}