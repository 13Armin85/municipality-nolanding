interface PaginationControlsProps {
  pageNumber: number;
  pageSize: number;
  totalCount: number | null;
  totalPages: number | null;
  hasNextPage: boolean;
  isLoading: boolean;
  onPageChange: (pageNumber: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function PaginationControls({
  pageNumber, pageSize, totalCount, totalPages, hasNextPage, isLoading,
  onPageChange, onPageSizeChange,
}: PaginationControlsProps) {
  const buttonClass = "min-h-10 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <nav aria-label="صفحه‌بندی" className="flex flex-wrap items-center justify-between gap-3 p-4" dir="rtl">
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        تعداد در صفحه
        <select value={pageSize} disabled={isLoading} onChange={event => onPageSizeChange(Number(event.target.value))} className="min-h-10 rounded-lg border border-border bg-card px-3 text-foreground">
          {[...new Set([10, 20, 50, pageSize])].sort((a, b) => a - b).map(size => <option key={size} value={size}>{size.toLocaleString("fa-IR")}</option>)}
        </select>
      </label>
      <span role="status" className="text-sm text-muted-foreground">
        صفحه {pageNumber.toLocaleString("fa-IR")}
        {totalPages !== null && ` از ${Math.max(1, totalPages).toLocaleString("fa-IR")}`}
        {totalCount !== null && ` · ${totalCount.toLocaleString("fa-IR")} مورد`}
      </span>
      <div className="flex items-center gap-2">
        <button type="button" className={buttonClass} disabled={isLoading || pageNumber <= 1} onClick={() => onPageChange(pageNumber - 1)}>قبلی</button>
        <button type="button" className={buttonClass} disabled={isLoading || !hasNextPage} onClick={() => onPageChange(pageNumber + 1)}>بعدی</button>
      </div>
    </nav>
  );
}
