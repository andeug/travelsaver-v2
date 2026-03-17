import React from 'react'
import { clsx } from 'clsx'

type SkeletonVariant = 'text' | 'card' | 'image' | 'avatar' | 'table-row'

interface LoadingSkeletonProps {
  variant?: SkeletonVariant
  width?: string | number
  height?: string | number
  count?: number
  className?: string
}

function SkeletonBase({
  className,
  style,
}: {
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <div
      className={clsx(
        'animate-pulse rounded bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 bg-[length:200%_100%]',
        className
      )}
      style={{
        animationName: 'shimmer',
        animationDuration: '1.5s',
        animationIterationCount: 'infinite',
        animationTimingFunction: 'ease-in-out',
        ...style,
      }}
    />
  )
}

function TextSkeleton({ width, height }: Pick<LoadingSkeletonProps, 'width' | 'height'>) {
  return (
    <SkeletonBase
      className="h-4 rounded"
      style={{
        width: width ?? '100%',
        height: height ?? undefined,
      }}
    />
  )
}

function CardSkeleton({ width, height }: Pick<LoadingSkeletonProps, 'width' | 'height'>) {
  return (
    <div
      className="rounded-xl border border-gray-100 p-4 space-y-3"
      style={{ width: width ?? '100%', height: height ?? undefined }}
    >
      <SkeletonBase className="h-40 w-full rounded-lg" />
      <SkeletonBase className="h-4 w-3/4" />
      <SkeletonBase className="h-4 w-1/2" />
      <div className="flex gap-2 pt-2">
        <SkeletonBase className="h-8 w-20 rounded-full" />
        <SkeletonBase className="h-8 w-20 rounded-full" />
      </div>
    </div>
  )
}

function ImageSkeleton({ width, height }: Pick<LoadingSkeletonProps, 'width' | 'height'>) {
  return (
    <SkeletonBase
      className="rounded-lg"
      style={{
        width: width ?? '100%',
        height: height ?? '200px',
      }}
    />
  )
}

function AvatarSkeleton({ width, height }: Pick<LoadingSkeletonProps, 'width' | 'height'>) {
  const size = width ?? height ?? 40
  return (
    <SkeletonBase
      className="rounded-full"
      style={{
        width: size,
        height: size,
      }}
    />
  )
}

function TableRowSkeleton({ width }: Pick<LoadingSkeletonProps, 'width'>) {
  return (
    <div
      className="flex items-center gap-4 py-3 border-b border-gray-100"
      style={{ width: width ?? '100%' }}
    >
      <SkeletonBase className="h-4 w-12" />
      <SkeletonBase className="h-4 flex-1" />
      <SkeletonBase className="h-4 w-24" />
      <SkeletonBase className="h-4 w-20" />
      <SkeletonBase className="h-4 w-16" />
    </div>
  )
}

const variantMap: Record<SkeletonVariant, React.FC<Pick<LoadingSkeletonProps, 'width' | 'height'>>> = {
  text: TextSkeleton,
  card: CardSkeleton,
  image: ImageSkeleton,
  avatar: AvatarSkeleton,
  'table-row': TableRowSkeleton,
}

export function LoadingSkeleton({
  variant = 'text',
  width,
  height,
  count = 1,
  className,
}: LoadingSkeletonProps) {
  const Component = variantMap[variant]

  return (
    <div className={clsx('space-y-3', className)}>
      {Array.from({ length: count }, (_, i) => (
        <Component key={i} width={width} height={height} />
      ))}
    </div>
  )
}

export default LoadingSkeleton
