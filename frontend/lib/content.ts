/** Editorial hero content. Slides reference product photography by SKU; edit freely. */
export interface HeroSlide { id: string; eyebrow: string; title: string; body: string; cta: { label: string; href: string }; sku: string; from: string; to: string }
export const HERO_SLIDES: HeroSlide[] = [
  { id: 'night', eyebrow: 'New season', title: 'Wear the night', body: 'Neon-lit outerwear with built-in LED piping, made for after dark.', cta: { label: 'Shop apparel', href: '/products?category=Apparel' }, sku: 'NEON-JKT', from: '#FFE3EC', to: '#FFC4D6' },
  { id: 'retro', eyebrow: 'Retro revival', title: 'Tech from the golden age', body: 'Arcade cabinets, cassette players and CRTs - refurbished and ready to play.', cta: { label: 'Shop gaming', href: '/products?category=Gaming' }, sku: 'RETRO-ARC', from: '#FFF0D4', to: '#FFD9A0' },
  { id: 'glow', eyebrow: 'Step up', title: 'Sneakers that glow', body: 'Customisable neon soles, air cushioning and a lock-lace system.', cta: { label: 'Shop footwear', href: '/products?category=Footwear' }, sku: 'NEON-SNK', from: '#D9F6EF', to: '#B8E8F4' },
];
