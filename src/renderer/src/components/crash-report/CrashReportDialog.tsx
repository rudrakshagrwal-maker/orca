import { Suspense, useCallback, useEffect, useState } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useMountedRef } from '@/hooks/useMountedRef'
import type { CrashReportRecord } from '../../../../shared/crash-reporting/crash-reporting'

const CrashReportDialogSurface = lazy(() =>
  import('./CrashReportDialogSurface').then((module) => ({
    default: module.CrashReportDialogSurface
  }))
)

export function CrashReportDialog(): React.JSX.Element | null {
  const mountedRef = useMountedRef()
  const [open, setOpen] = useState(false)
  const [report, setReport] = useState<CrashReportRecord | null>(null)
  const [loading, setLoading] = useState(false)

  // RA: Crash diagnostics open through Help. Upload still requires explicit submission.
  const loadCrashReport = useCallback(
    async (): Promise<void> => {
      setLoading(true)
      try {
        const nextReport = await window.api.crashReports.getLatestReport()
        if (mountedRef.current) {
          setReport(nextReport)
        }
      } catch (error) {
        console.error('Failed to load crash report:', error)
      } finally {
        if (mountedRef.current) {
          setLoading(false)
        }
      }
    },
    [mountedRef]
  )

  useEffect(() => {
    return window.api.ui.onOpenCrashReport(() => {
      setReport(null)
      setOpen(true)
      void loadCrashReport()
    })
  }, [loadCrashReport])

  if (!open) {
    return null
  }

  return (
    <Suspense fallback={null}>
      <CrashReportDialogSurface
        open={open}
        report={report}
        loading={loading}
        onOpenChange={setOpen}
        onReportChange={setReport}
      />
    </Suspense>
  )
}
