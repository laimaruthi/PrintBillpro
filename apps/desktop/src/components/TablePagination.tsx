import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

/** 0 means "All" records on one scrollable sticky-header table. */
export const PAGE_SIZE_OPTIONS = [25, 50, 100, 200, 500, 0] as const;
const PAGE_SIZE_STORAGE_KEY = "pbp_table_page_size";

export function loadSavedPageSize(fallback = 50): number {
  try {
    const raw = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if (PAGE_SIZE_OPTIONS.includes(raw as (typeof PAGE_SIZE_OPTIONS)[number])) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function savePageSize(size: number): void {
  try {
    window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size));
  } catch {
    // ignore storage errors
  }
}

/**
 * Automatically calculates page count (adding pages dynamically for 200+, 1,000+, etc.)
 * and returns the safe current page slice.
 */
export function getPageSlice<T>(items: T[], page: number, pageSize: number): {
  totalPages: number;
  safePage: number;
  pageItems: T[];
} {
  if (pageSize <= 0) {
    return { totalPages: 1, safePage: 1, pageItems: items };
  }
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    totalPages,
    safePage,
    pageItems: items.slice(start, start + pageSize),
  };
}

interface TablePaginationProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  itemLabel?: string;
}

function buildPageNumbers(current: number, total: number): (number | "dots")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "dots")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push("dots");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push("dots");
  pages.push(total);
  return pages;
}

export function TablePagination({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = "records",
}: TablePaginationProps) {
  const [jumpInput, setJumpInput] = useState("");

  if (totalItems === 0) return null;

  const isAll = pageSize <= 0;
  const totalPages = isAll ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = isAll ? 1 : (safePage - 1) * pageSize + 1;
  const end = isAll ? totalItems : Math.min(totalItems, safePage * pageSize);
  const pageNumbers = buildPageNumbers(safePage, totalPages);

  const handleJump = () => {
    const num = Math.floor(Number(jumpInput));
    if (!Number.isFinite(num) || num < 1) return;
    onPageChange(Math.min(totalPages, num));
    setJumpInput("");
  };

  return (
    <div className="pagination-bar" role="navigation" aria-label="Pagination">
      <div className="pagination-info">
        <span>
          Showing <strong>{start}–{end}</strong> of <strong>{totalItems}</strong> {itemLabel}
        </span>
        <span className="pagination-page-badge">
          Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
        </span>
        <label className="pagination-size-wrap">
          <span>Show</span>
          <select
            className="select pagination-size-select"
            aria-label="Records per page"
            value={pageSize}
            onChange={(e) => {
              const next = Number(e.target.value);
              savePageSize(next);
              onPageSizeChange(next);
            }}
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 0 ? "All" : opt}
              </option>
            ))}
          </select>
          <span>/ page</span>
        </label>
      </div>

      {totalPages > 1 && (
        <div className="pagination-controls">
          <button
            type="button"
            className="pagination-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            title="First page"
            aria-label="First page"
          >
            <ChevronsLeft size={14} />
          </button>
          <button
            type="button"
            className="pagination-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            title="Previous page"
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
          </button>

          {pageNumbers.map((token, idx) =>
            token === "dots" ? (
              <span key={`dots-${idx}`} className="pagination-dots">
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                className={`pagination-btn ${token === safePage ? "active" : ""}`}
                aria-current={token === safePage ? "page" : undefined}
                onClick={() => onPageChange(token)}
              >
                {token}
              </button>
            ),
          )}

          <button
            type="button"
            className="pagination-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            title="Next page"
            aria-label="Next page"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            className="pagination-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            title="Last page"
            aria-label="Last page"
          >
            <ChevronsRight size={14} />
          </button>

          {totalPages >= 6 && (
            <form
              className="pagination-jump"
              onSubmit={(e) => {
                e.preventDefault();
                handleJump();
              }}
            >
              <span>Go</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                className="input pagination-jump-input"
                placeholder={`1–${totalPages}`}
                aria-label="Go to page number"
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
              />
            </form>
          )}
        </div>
      )}
    </div>
  );
}
