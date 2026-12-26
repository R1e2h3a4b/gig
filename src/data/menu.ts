import type { MenuItem } from '../types/menu';

export const menuItems: MenuItem[] = [
  {
    id: 'nshima-chicken', name: 'Nshima & grilled chicken', category: 'Mains', price: 85,
    description: 'Grilled chicken served with a generous portion of nshima.', note: 'Made for a proper lunch', availability: 'Popular',
    image: 'https://images.unsplash.com/photo-1532634896-26909d0d4b8c?auto=format&fit=crop&w=1000&q=85',
  },
  {
    id: 'beef-stew-rice', name: 'Beef stew with rice', category: 'Mains', price: 95,
    description: 'Slow-simmered beef stew paired with fluffy rice.', note: 'Comfort in every spoonful', availability: 'Available',
    image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=1000&q=85',
  },
  {
    id: 'chibwabwa-nshima', name: 'Chibwabwa with nshima', category: 'Sides', price: 35,
    description: 'A much-loved pumpkin-leaf side, served with nshima.', note: 'A taste of home', availability: 'Available',
    image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=85',
  },
  {
    id: 'maheu-original', name: 'Maheu, original', category: 'Drinks', price: 15,
    description: 'A cool, classic sip to go with your meal.', note: 'Chilled and refreshing', availability: 'Available',
    image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=1000&q=85',
  },
];
