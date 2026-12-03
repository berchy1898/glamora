export type SponsorCreative = {
  kicker?: string;
  headline?: string;
  description?: string;
  ctaLabel?: string;
  bannerImage?: string;
  theme?: 'dark' | 'ivory';
  format?: 'feature' | 'strip';
};

export const SPONSOR_PLACEMENTS = [
  { value: 'Homepage', label: 'Portada principal (Homepage)' },
  { value: 'Article', label: 'Dentro de artículos (Article)' },
  { value: 'Social', label: 'Glamora Social' },
  { value: 'Ediciones', label: 'The Issues / Ediciones' },
  { value: 'Publicidad', label: 'Página de Publicidad' },
] as const;

export const LE_GARAGE_PRESET = {
  name: 'LE GARAGE',
  placement: 'Homepage',
  target_url: 'https://www.instagram.com/',
  creative: {
    kicker: 'PATROCINIO EDITORIAL · PRESENTADO POR',
    headline: 'Ingeniería, estética y detalle en cada vehículo.',
    description:
      'El punto de encuentro en Cochabamba para los amantes del diseño automotriz, la precisión mecánica y el estilo sobre ruedas.',
    ctaLabel: 'DESCUBRIR LE GARAGE',
    theme: 'dark' as const,
    format: 'feature' as const,
  },
};
