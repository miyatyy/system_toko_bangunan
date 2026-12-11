import {
  BrickWall,
  Cylinder,
  Grid2x2,
  Hammer,
  PaintBucket,
  Wrench,
} from 'lucide-react';
import type { ProductCategory } from '../types/pos';

interface ProductThumbnailProps {
  imageUrl?: string;
  name: string;
  category: ProductCategory;
  size?: 'md' | 'lg' | 'card';
}

const CATEGORY_VISUALS: Record<
  ProductCategory,
  { bg: string; fg: string; icon: typeof BrickWall }
> = {
  'Semen & Pasir': { bg: 'bg-amber-100 border-amber-300', fg: 'text-amber-800', icon: BrickWall },
  'Besi & Baja': { bg: 'bg-slate-200 border-slate-300', fg: 'text-slate-800', icon: Wrench },
  'Cat & Pelapis': { bg: 'bg-sky-100 border-sky-300', fg: 'text-sky-800', icon: PaintBucket },
  'Pipa & Sanitasi': { bg: 'bg-cyan-100 border-cyan-300', fg: 'text-cyan-800', icon: Cylinder },
  'Keramik & Granit': { bg: 'bg-emerald-100 border-emerald-300', fg: 'text-emerald-800', icon: Grid2x2 },
  'Alat & Paku': { bg: 'bg-rose-100 border-rose-300', fg: 'text-rose-800', icon: Hammer },
};

export function ProductThumbnail({
  imageUrl,
  name,
  category,
  size = 'md',
}: ProductThumbnailProps) {
  const isCard = size === 'card';
  const sizeClass = isCard
    ? 'aspect-square w-full'
    : size === 'lg'
      ? 'h-20 w-20'
      : 'h-12 w-12';
  const iconClass = isCard ? 'h-12 w-12' : size === 'lg' ? 'h-9 w-9' : 'h-6 w-6';

  if (imageUrl) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden ${
          isCard
            ? 'rounded-lg border border-slate-200 bg-slate-50'
            : 'rounded-lg border border-slate-300 bg-white'
        }`}
      >
        <img
          src={imageUrl}
          alt={name}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const visual = CATEGORY_VISUALS[category] ?? CATEGORY_VISUALS['Alat & Paku'];
  const Icon = visual.icon;

  return (
    <div
      className={`${sizeClass} ${visual.bg} ${visual.fg} flex shrink-0 items-center justify-center rounded-lg border`}
      title={category}
    >
      <Icon className={iconClass} />
    </div>
  );
}
