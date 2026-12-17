export function loginPath(next: string) {
  return `/login?${new URLSearchParams({ next })}`
}

export function accountReturnTo(value: string | null) {
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/account'
  let url: URL
  try {
    url = new URL(value, window.location.origin)
  } catch {
    return '/account'
  }
  if (url.origin !== window.location.origin || url.pathname.startsWith('//') ||
      /^\/(login|register)\/?$/i.test(url.pathname)) return '/account'
  return url.pathname + url.search + url.hash
}
