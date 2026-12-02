import { useCallback, useEffect, useMemo, useState } from 'react'
import { onOnboardingReopened } from '../../components/onboarding/show-onboarding-event'
import { shouldShowOnboarding } from '../../components/onboarding/should-show-onboarding'
import { useAppStore } from '../../store/index'
import type { OnboardingState } from '../../../../shared/onboarding/onboarding-state-types'

export type OnboardingGate = ReturnType<typeof useOnboardingAndFeatureTips>

export function useOnboardingAndFeatureTips() {
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null)
  const [openedManually, setOpenedManually] = useState(false)
  const [chatUiHereCornerCardOpen, setChatUiHereCornerCardOpen] = useState(false)

  const applyStartupOnboardingState = useCallback((state: OnboardingState): void => {
    setOnboarding(state)
  }, [])

  useEffect(() => {
    // RA: Automatic tours and feature tips stay off. Help can still open onboarding.
    useAppStore.getState().setContextualToursOnboardingVisible(false)
    useAppStore.getState().setContextualToursAutoEligible(false)
    return onOnboardingReopened((state) => {
      setOnboarding(state)
      setOpenedManually(true)
    })
  }, [])

  const shouldRender = openedManually && onboarding !== null && shouldShowOnboarding(onboarding)
  return useMemo(
    () => ({
      applyStartupOnboardingState,
      onboarding,
      setOnboarding,
      shouldRender,
      chatUiHereCornerCardOpen,
      setChatUiHereCornerCardOpen
    }),
    [applyStartupOnboardingState, onboarding, shouldRender, chatUiHereCornerCardOpen]
  )
}
