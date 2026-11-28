import { useLocation } from 'react-router'
import { OverviewFilters } from '@/features/overview/OverviewFilters'
import { PATHS } from '@/lib/paths'
import { MD_UP, useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { GlobalSearch } from './global-search'
import { MobileNav } from './sidebar'

/**
 * The 64px bar over every console page. Search finds bookings, artists and customers (GlobalSearch);
 * the city and date-range filters belong to the Overview, so they show there (on phones, in the page itself).
 */
export function TopBar({ elevated = false }: { elevated?: boolean }) {
  const { pathname } = useLocation()
  const roomy = useMediaQuery(MD_UP)

  return (
    <header className={cn('relative z-10 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-card px-3 transition-shadow md:gap-3.5 md:px-7 duration-(--motion-base) ease-snappy', elevated && 'shadow-[0_8px_20px_-14px_var(--palette-cherry600)]')}>
      <MobileNav />
      <GlobalSearch />
      <div className="hidden flex-1 md:block" />
      {roomy && pathname === PATHS.overview && <OverviewFilters />}
    </header>
  )
}
