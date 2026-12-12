// The categories as a row of open shells (the home page's category design), for the jewellery pages.
import { get } from '@/lib/server-api';
import { CategoryTiles } from './home-store';

export async function CategoryShellRow({ current }: { current?: string }) {
  const cats = (await get<Array<{ name: string; slug: string; imageUrl: string | null }>>('/catalogue/categories', { revalidate: 300 })) ?? [];
  const tiles = cats.filter((c) => c.slug !== current).map((c) => ({ label: c.name, href: `/jewellery/${c.slug}`, image: c.imageUrl }));
  if (tiles.length < 2) return null;
  return (
    <nav aria-label="Categories" className="mb-10 lg:mb-14">
      <CategoryTiles tiles={tiles} compact />
    </nav>
  );
}
