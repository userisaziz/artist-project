import { Link, useLocation } from 'react-router'
import { Panel } from '@/components/console/panel'
import { Button } from '@/components/ui/button'
import { HOME_PATH } from '@/lib/paths'

/** A console URL that matches no page: say so (a mistyped or stale link), rather than silently landing on Overview. */
export function NotFoundPage() {
  const { pathname } = useLocation()
  return (
    <Panel className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Page not found</h1>
      <p className="max-w-md text-[13px] text-muted-foreground">
        Nothing lives at <code className="break-all">{pathname}</code>. The link may be mistyped or out of date.
      </p>
      <Button className="mt-3" render={<Link to={HOME_PATH} />}>Go to Overview</Button>
    </Panel>
  )
}
