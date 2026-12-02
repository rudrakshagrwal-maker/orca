// RA: Preserve left Ctrl+Arrow for shell word navigation.
let rightCtrlHeld = false

export function isRightCtrlHeld(): boolean {
  return rightCtrlHeld
}

if (typeof window !== 'undefined') {
  const track = (event: KeyboardEvent): void => {
    if (event.code === 'ControlRight') {
      rightCtrlHeld = event.type === 'keydown'
    } else if (!event.ctrlKey) {
      rightCtrlHeld = false
    }
  }
  window.addEventListener('keydown', track, true)
  window.addEventListener('keyup', track, true)
  window.addEventListener('blur', () => {
    rightCtrlHeld = false
  })
}
