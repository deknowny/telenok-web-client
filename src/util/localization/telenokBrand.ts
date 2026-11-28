// Телёнок's names where Web A's strings name the app itself (the sign-in screen). The rest of
// Telegram's strings stay: Телёнок is a Telegram client, «Telegram» there is the network.

const BRAND: Record<string, Record<string, string>> = {
  ru: {
    AuthTitle: 'Телёнок',
    LoginQRTitle: 'Вход в Телёнок по QR-коду',
  },
  en: {
    AuthTitle: 'Telenok',
    LoginQRTitle: 'Log in to Telenok by QR Code',
  },
};

export function brandString(langCode: string | undefined, key: string) {
  const base = (langCode || 'en').split('-')[0];
  return (BRAND[base] || BRAND.en)[key];
}
