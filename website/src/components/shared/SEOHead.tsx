import { useEffect } from 'react'

interface SEOHeadProps {
  title: string
  description: string
  suffix?: boolean
}

export function SEOHead({ title, description, suffix = true }: SEOHeadProps) {
  useEffect(() => {
    document.title = suffix ? `${title} | TravelSaver` : title

    let metaDescription = document.querySelector('meta[name="description"]')
    if (!metaDescription) {
      metaDescription = document.createElement('meta')
      metaDescription.setAttribute('name', 'description')
      document.head.appendChild(metaDescription)
    }
    metaDescription.setAttribute('content', description)

    return () => {
      document.title = 'TravelSaver'
    }
  }, [title, description, suffix])

  return null
}
