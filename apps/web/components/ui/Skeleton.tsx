"use client";

export interface SkeletonProps {
  width?: string;
  height?: string;
  rounded?: string;
  className?: string;
}

export function Skeleton({
  width = "100%",
  height = "16px",
  rounded = "8px",
  className = "",
}: SkeletonProps) {
  return (
    <span
      className={`ui-skeleton ${className}`.trim()}
      style={{ width, height, borderRadius: rounded }}
      aria-hidden="true"
    />
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Loading workspace">
      <Skeleton height="180px" rounded="18px" />
      <div className="metric-grid">
        <Skeleton height="140px" rounded="12px" />
        <Skeleton height="140px" rounded="12px" />
        <Skeleton height="140px" rounded="12px" />
        <Skeleton height="140px" rounded="12px" />
      </div>
      <div className="dashboard-grid">
        <Skeleton height="240px" rounded="12px" />
        <Skeleton height="240px" rounded="12px" />
      </div>
    </div>
  );
}
