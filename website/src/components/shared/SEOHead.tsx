import { useEffect } from 'react'

interface SEOHeadProps {
  title: string
  description: string
  suffix?: boolean
  image?: string
  url?: string
  type?: string
}

function setMetaTag(property: string, content: string, isOg = false) {
  const attr = isOg ? 'property' : 'name'
  let el = document.querySelector(`meta[${attr}="${property}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, property)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

export function SEOHead({ title, description, suffix = true, image, url, type = 'website' }: SEOHeadProps) {
  useEffect(() => {
    const fullTitle = suffix ? `${title} | TravelSaver` : title
    document.title = fullTitle

    // Standard meta
    setMetaTag('description', description)

    // Open Graph (Facebook, LinkedIn)
    setMetaTag('og:title', fullTitle, true)
    setMetaTag('og:description', description, true)
    setMetaTag('og:type', type, true)
    setMetaTag('og:site_name', 'TravelSaver', true)
    if (url) setMetaTag('og:url', url, true)
    if (image) setMetaTag('og:image', image, true)

    // Twitter Card
    setMetaTag('twitter:card', image ? 'summary_large_image' : 'summary')
    setMetaTag('twitter:title', fullTitle)
    setMetaTag('twitter:description', description)
    if (image) setMetaTag('twitter:image', image)

    return () => {
      document.title = 'TravelSaver — Save Smart. Travel Far.'
    }
  }, [title, description, suffix, image, url, type])

  return null
}
