// RA: Preview the inline task composer at desktop and narrow widths.
import { defineFixture } from '@/component-fixtures/component-fixture'
import { RaTaskQuickAdd } from './RaTaskQuickAdd'

export const activeProject = defineFixture({
  width: 720,
  render: () => (
    <RaTaskQuickAdd
      activeCompany="EV"
      inputRef={null}
      pending={false}
      disabled={false}
      onAdd={async () => true}
    />
  )
})

export const narrow = defineFixture({
  width: 340,
  render: () => (
    <RaTaskQuickAdd
      activeCompany="SIDE"
      inputRef={null}
      pending={false}
      disabled={false}
      onAdd={async () => true}
    />
  )
})
