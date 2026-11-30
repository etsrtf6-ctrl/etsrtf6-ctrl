export const MIDAD_PWA_INCLUDE_ASSETS = [
  "favicon.ico",
  "apple-touch-icon.png",
  "icon.svg",
  "pwa-192x192.png",
  "pwa-512x512.png",
  "pwa-maskable-512x512.png",
  "screenshots/screenshot_home.jpg",
  "screenshots/screenshot_chat.jpg",
];

export const MIDAD_PWA_MANIFEST = {
  id: "/",
  name: "مداد الرحمن - القرآن الكريم والذكاء الاصطناعي",
  short_name: "مداد الرحمن",
  description:
    "تطبيق إسلامي قرآني شامل مع تلاوة صوتية بالذكاء الاصطناعي، التفسير، ومساعد ذكي.",
  theme_color: "#d97706",
  background_color: "#fdf8ee",
  display: "standalone" as const,
  start_url: "/",
  scope: "/",
  dir: "rtl" as const,
  lang: "ar",
  icons: [
    {
      src: "/pwa-192x192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/pwa-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/pwa-maskable-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  screenshots: [
    {
      src: "/screenshots/screenshot_home.jpg",
      sizes: "768x1376",
      type: "image/jpeg",
      form_factor: "narrow" as const,
      label: "الواجهة الرئيسية والمصحف ومواقيت الصلاة",
    },
    {
      src: "/screenshots/screenshot_chat.jpg",
      sizes: "768x1376",
      type: "image/jpeg",
      form_factor: "narrow" as const,
      label: "المساعد الذكي مداد الرحمن",
    },
  ],
};
