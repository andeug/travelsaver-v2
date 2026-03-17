import React from 'react'
import { clsx } from 'clsx'

type SkeletonVariant = 'text' | 'card' | 'list' | 'profile' | 'image' | 'avatar' | 'table-row' | 'table'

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
        'rounded bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-700 dark:via-gray-600 dark:to-gray-700 bg-[length:200%_100%] animate-shimmer',
        className
      )}
      style={style}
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
      className="rounded-xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-3"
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

function ListSkeleton({ width }: Pick<LoadingSkeletonProps, 'width'>) {
  return (
    <div
      className="flex items-center gap-4 p-4 rounded-lg border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800"
      style={{ width: width ?? '100%' }}
    >
      <SkeletonBase className="w-16 h-16 rounded-lg flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <SkeletonBase className="h-4 w-3/4" />
        <SkeletonBase className="h-3 w-1/2" />
        <SkeletonBase className="h-3 w-1/3" />
      </div>
      <SkeletonBase className="h-8 w-20 rounded-lg flex-shrink-0" />
    </div>
  )
}

function ProfileSkeleton({ width }: Pick<LoadingSkeletonProps, 'width'>) {
  return (
    <div
      className="flex flex-col items-center gap-4 p-6 rounded-xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800"
      style={{ width: width ?? '100%' }}
    >
      <SkeletonBase className="w-20 h-20 rounded-full" />
      <div className="w-full space-y-2 text-center">
        <SkeletonBase className="h-5 w-1/2 mx-auto" />
        <SkeletonBase className="h-3 w-2/3 mx-auto" />
      </div>
      <div className="w-full grid grid-cols-3 gap-3 pt-2">
        <div className="text-center space-y-1">
          <SkeletonBase className="h-6 w-12 mx-auto" />
          <SkeletonBase className="h-3 w-full" />
        </div>
        <div className="text-center space-y-1">
          <SkeletonBase className="h-6 w-12 mx-auto" />
          <SkeletonBase className="h-3 w-full" />
        </div>
        <div className="text-center space-y-1">
          <SkeletonBase className="h-6 w-12 mx-auto" />
          <SkeletonBase className="h-3 w-full" />
        </div>
      </div>
      <SkeletonBase className="h-10 w-full rounded-lg" />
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
      className="flex items-center gap-4 py-3 border-b border-gray-100 dark:border-gray-700"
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

function TableSkeleton({ width }: Pick<LoadingSkeletonProps, 'width'>) {
  return (
    <div
      className="rounded-xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden"
      style={{ width: width ?? '100%' }}
    >
      {/* Header */}
      <div className="flex items-center gap-4 px-4 py-3 bg-gray-50 dark:bg-gray-700/50 border-b border-gray-100 dark:border-gray-700">
        <SkeletonBase className="h-4 w-16" />
        <SkeletonBase className="h-4 flex-1" />
        <SkeletonBase className="h-4 w-24" />
        <SkeletonBase className="h-4 w-20" />
        <SkeletonBase className="h-4 w-16" />
      </div>
      {/* Rows */}
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3 border-b border-gray-100 dark:border-gray-700 last:border-b-0">
          <SkeletonBase className="h-4 w-12" />
          <SkeletonBase className="h-4 flex-1" />
          <SkeletonBase className="h-4 w-24" />
          <SkeletonBase className="h-4 w-20" />
          <SkeletonBase className="h-4 w-16" />
        </div>
      ))}
    </div>
  )
}

const variantMap: Record<SkeletonVariant, React.FC<Pick<LoadingSkeletonProps, 'width' | 'height'>>> = {
  text: TextSkeleton,
  card: CardSkeleton,
  list: ListSkeleton,
  profile: ProfileSkeleton,
  image: ImageSkeleton,
  avatar: AvatarSkeleton,
  'table-row': TableRowSkeleton,
  table: TableSkeleton,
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
