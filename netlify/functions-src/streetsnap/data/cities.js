// Curated city dataset. Each entry has:
//   - lat/lng for the city center (used for distance scoring)
//   - query: Unsplash search term used by the new-round serverless function
//     when an UNSPLASH_ACCESS_KEY is configured
//   - fallback: a stable direct image URL used when no API key is configured.
//     Falling back to a generic-but-evocative shot is fine — the game
//     experience is the same.

export const CITIES = [
  {
    id: 'paris',
    city: 'Paris',
    country: 'France',
    lat: 48.8566,
    lng: 2.3522,
    query: 'paris haussmann street',
    fallback: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'tokyo',
    city: 'Tokyo',
    country: 'Japan',
    lat: 35.6762,
    lng: 139.6503,
    query: 'tokyo shinjuku neon street night',
    fallback: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'newyork',
    city: 'New York',
    country: 'United States',
    lat: 40.7128,
    lng: -74.006,
    query: 'new york yellow cab manhattan',
    fallback: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'london',
    city: 'London',
    country: 'United Kingdom',
    lat: 51.5074,
    lng: -0.1278,
    query: 'london black cab red phone box',
    fallback: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'marrakech',
    city: 'Marrakech',
    country: 'Morocco',
    lat: 31.6295,
    lng: -7.9811,
    query: 'marrakech medina souk',
    fallback: 'https://images.unsplash.com/photo-1597212618440-806262de4f6b?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'istanbul',
    city: 'Istanbul',
    country: 'Türkiye',
    lat: 41.0082,
    lng: 28.9784,
    query: 'istanbul mosque bosphorus',
    fallback: 'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'rio',
    city: 'Rio de Janeiro',
    country: 'Brazil',
    lat: -22.9068,
    lng: -43.1729,
    query: 'rio de janeiro favela copacabana',
    fallback: 'https://images.unsplash.com/photo-1483729558449-99ef09a8c325?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'capetown',
    city: 'Cape Town',
    country: 'South Africa',
    lat: -33.9249,
    lng: 18.4241,
    query: 'cape town bo-kaap colourful houses',
    fallback: 'https://images.unsplash.com/photo-1591395676634-2536f0eea0a9?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'sydney',
    city: 'Sydney',
    country: 'Australia',
    lat: -33.8688,
    lng: 151.2093,
    query: 'sydney harbour opera house',
    fallback: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'reykjavik',
    city: 'Reykjavík',
    country: 'Iceland',
    lat: 64.1466,
    lng: -21.9426,
    query: 'reykjavik colourful houses',
    fallback: 'https://images.unsplash.com/photo-1504829857797-ddff29c27927?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'bangkok',
    city: 'Bangkok',
    country: 'Thailand',
    lat: 13.7563,
    lng: 100.5018,
    query: 'bangkok tuk tuk night market',
    fallback: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'venice',
    city: 'Venice',
    country: 'Italy',
    lat: 45.4408,
    lng: 12.3155,
    query: 'venice canal gondola',
    fallback: 'https://images.unsplash.com/photo-1514890547357-a9ee288728e0?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'mumbai',
    city: 'Mumbai',
    country: 'India',
    lat: 19.076,
    lng: 72.8777,
    query: 'mumbai gateway india street',
    fallback: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'mexicocity',
    city: 'Mexico City',
    country: 'Mexico',
    lat: 19.4326,
    lng: -99.1332,
    query: 'mexico city colourful colonial street',
    fallback: 'https://images.unsplash.com/photo-1518105779142-d975f22f1b0a?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'berlin',
    city: 'Berlin',
    country: 'Germany',
    lat: 52.52,
    lng: 13.405,
    query: 'berlin tv tower brandenburg',
    fallback: 'https://images.unsplash.com/photo-1560969184-10fe8719e047?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'singapore',
    city: 'Singapore',
    country: 'Singapore',
    lat: 1.3521,
    lng: 103.8198,
    query: 'singapore marina bay sands skyline',
    fallback: 'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'lisbon',
    city: 'Lisbon',
    country: 'Portugal',
    lat: 38.7223,
    lng: -9.1393,
    query: 'lisbon tram alfama tile',
    fallback: 'https://images.unsplash.com/photo-1513735492246-483525079686?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'hanoi',
    city: 'Hanoi',
    country: 'Vietnam',
    lat: 21.0285,
    lng: 105.8542,
    query: 'hanoi old quarter street motorbike',
    fallback: 'https://images.unsplash.com/photo-1509030450996-dd1a26dda07a?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'havana',
    city: 'Havana',
    country: 'Cuba',
    lat: 23.1136,
    lng: -82.3666,
    query: 'havana classic car colonial',
    fallback: 'https://images.unsplash.com/photo-1500759285222-a95626b934cb?w=1400&q=80&auto=format&fit=crop',
  },
  {
    id: 'buenosaires',
    city: 'Buenos Aires',
    country: 'Argentina',
    lat: -34.6037,
    lng: -58.3816,
    query: 'buenos aires la boca colourful',
    fallback: 'https://images.unsplash.com/photo-1589909202802-8f4aadce1849?w=1400&q=80&auto=format&fit=crop',
  },
];

export function getCityById(id) {
  return CITIES.find((c) => c.id === id);
}

export function pickRandomCities(count, exclude = []) {
  const pool = CITIES.filter((c) => !exclude.includes(c.id));
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}
