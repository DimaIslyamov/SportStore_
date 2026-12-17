import { useEffect } from 'react'

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | SportStore`
    return () => {
      document.title = 'SportStore'
    }
  }, [title])
}
