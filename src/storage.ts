// Small conveniences for this device. Private browsing may refuse them, and that is fine.
export const stored = {
  get(key: string) {
    try {
      return localStorage.getItem('hausmate.' + key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem('hausmate.' + key, value)
    } catch {
      // Nothing depends on it.
    }
  },
}
