import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Photo } from '@/lib/types'
import type { Viewing } from './viewing'

interface PortfolioGridProps {
  photos: Photo[]
  onView: (image: Viewing) => void
  /** Moderation: take a photo down. */
  onRemove: (photo: Photo) => void
}

/** Portfolio thumbnails; the first is the cover. Each opens full size and can be removed. */
export function PortfolioGrid({ photos, onView, onRemove }: PortfolioGridProps) {
  if (photos.length === 0) return <p className="py-10 text-center text-[13px] text-muted-foreground">No portfolio photos yet.</p>
  return (
    <ul className="grid grid-cols-3 gap-3">
      {photos.map((p, i) => (
        <li key={p.id} className="group relative overflow-hidden rounded-xl bg-halo">
          <button type="button" onClick={() => onView({ title: 'Portfolio photo', url: p.full_url })} className="block w-full" aria-label={`Open photo ${i + 1}`}>
            <img src={p.card_url} alt="" className="aspect-[4/5] w-full object-cover transition-transform group-hover:scale-[1.03]" loading="lazy" />
          </button>
          {i === 0 && <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-semibold">Cover</span>}
          <Button
            variant="outline"
            size="icon-sm"
            className="absolute top-2 right-2 bg-card/90"
            aria-label={`Remove photo ${i + 1}`}
            onClick={() => onRemove(p)}
          >
            <Trash2 aria-hidden className="text-destructive" />
          </Button>
        </li>
      ))}
    </ul>
  )
}
