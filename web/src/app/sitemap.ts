import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { publishedPages } from '@/lib/landing';

// Mit den Landingpages neu: alle 6 Stunden
export const revalidate = 21600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const { entries, updatedAt } = await publishedPages();
  const fresh = new Date(updatedAt);
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/registrieren`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/preise`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/faq`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/jobs`, lastModified: fresh, changeFrequency: 'daily', priority: 0.7 },
    ...entries.map((e) => ({ url: `${SITE_URL}/jobs/${e.topic}/${e.place}`, lastModified: fresh, changeFrequency: 'daily' as const, priority: 0.6 })),
    { url: `${SITE_URL}/impressum`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/datenschutz`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/agb`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/kontakt`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/kuendigen`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/widerrufen`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];
}
