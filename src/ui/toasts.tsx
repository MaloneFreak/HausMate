import { toast } from '../state'
import { Button } from './bits'

export function Toasts() {
  const current = toast.value
  const run = () => {
    toast.value = null
    return current?.action?.run()
  }
  return (
    <div class="toasts" role="status">
      {current && (
        <p class="toast">
          {current.text}
          {current.action && <Button look="plain" onClick={run}>{current.action.label}</Button>}
        </p>
      )}
    </div>
  )
}
