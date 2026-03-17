import React, { useState } from 'react'
import { Star } from 'lucide-react'
import { clsx } from 'clsx'

type StarSize = 'sm' | 'md' | 'lg'

interface StarRatingProps {
  value: number
  onChange?: (value: number) => void
  maxStars?: number
  halfStars?: boolean
  size?: StarSize
  className?: string
  readOnly?: boolean
}

const sizeClasses: Record<StarSize, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
}

function StarIcon({
  fill,
  size,
  className,
}: {
  fill: 'full' | 'half' | 'empty'
  size: StarSize
  className?: string
}) {
  const sizeClass = sizeClasses[size]

  if (fill === 'full') {
    return <Star className={clsx(sizeClass, 'fill-amber-400 text-amber-400', className)} />
  }

  if (fill === 'half') {
    return (
      <span className={clsx('relative inline-block', className)}>
        <Star className={clsx(sizeClass, 'text-gray-300')} />
        <span className="absolute inset-0 overflow-hidden" style={{ width: '50%' }}>
          <Star className={clsx(sizeClass, 'fill-amber-400 text-amber-400')} />
        </span>
      </span>
    )
  }

  return <Star className={clsx(sizeClass, 'text-gray-300', className)} />
}

export function StarRating({
  value,
  onChange,
  maxStars = 5,
  halfStars = false,
  size = 'md',
  className,
  readOnly = false,
}: StarRatingProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null)
  const isInteractive = !readOnly && !!onChange

  const displayValue = hoverValue ?? value

  const handleClick = (starIndex: number, isHalf: boolean) => {
    if (!isInteractive) return
    const newValue = isHalf && halfStars ? starIndex + 0.5 : starIndex + 1
    onChange(newValue)
  }

  const handleMouseMove = (starIndex: number, e: React.MouseEvent<HTMLSpanElement>) => {
    if (!isInteractive) return
    const rect = e.currentTarget.getBoundingClientRect()
    const isLeftHalf = e.clientX - rect.left < rect.width / 2
    setHoverValue(isLeftHalf && halfStars ? starIndex + 0.5 : starIndex + 1)
  }

  const handleMouseLeave = () => {
    if (!isInteractive) return
    setHoverValue(null)
  }

  return (
    <div
      className={clsx('inline-flex items-center gap-0.5', className)}
      onMouseLeave={handleMouseLeave}
      role={isInteractive ? 'radiogroup' : undefined}
      aria-label={`Rating: ${value} out of ${maxStars}`}
    >
      {Array.from({ length: maxStars }, (_, i) => {
        const starNumber = i + 1
        let fill: 'full' | 'half' | 'empty' = 'empty'
        if (displayValue >= starNumber) {
          fill = 'full'
        } else if (halfStars && displayValue >= starNumber - 0.5) {
          fill = 'half'
        }

        return (
          <span
            key={i}
            className={clsx(isInteractive && 'cursor-pointer')}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              const isLeftHalf = e.clientX - rect.left < rect.width / 2
              handleClick(i, isLeftHalf)
            }}
            onMouseMove={(e) => handleMouseMove(i, e)}
            role={isInteractive ? 'radio' : undefined}
            aria-checked={isInteractive ? Math.ceil(displayValue) === starNumber : undefined}
            aria-label={isInteractive ? `${starNumber} star${starNumber !== 1 ? 's' : ''}` : undefined}
          >
            <StarIcon fill={fill} size={size} />
          </span>
        )
      })}
    </div>
  )
}

export default StarRating
