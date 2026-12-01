export interface PageRequest {
  pageNumber: number;
  pageSize: number;
}

export interface PageResult<T> extends PageRequest {
  items: T[];
  totalCount: number | null;
  totalPages: number | null;
  hasNextPage: boolean;
}

export function pageQuery({ pageNumber, pageSize }: PageRequest) {
  return new URLSearchParams({
    pageNumber: String(pageNumber),
    pageSize: String(pageSize),
  });
}

// Some endpoints return only an array; others include paging metadata in value.
export function readPage<T>(response: unknown, request: PageRequest): PageResult<T> {
  const envelope = response as Record<string, any> | null;
  const payload = envelope?.value ?? envelope?.Value ?? response;
  const items = Array.isArray(payload)
    ? payload
    : payload?.items ?? payload?.Items ?? payload?.data ?? payload?.Data ??
      payload?.results ?? payload?.Results ?? payload?.records ?? payload?.Records;

  if (!Array.isArray(items)) throw new Error("فهرست دریافتی از سرور معتبر نیست.");

  const metadata = [payload, envelope];
  const field = (...names: string[]) => {
    for (const source of metadata) {
      for (const name of names) {
        if (source?.[name] !== undefined && source[name] !== null) return source[name];
      }
    }
    return undefined;
  };
  const count = field("totalCount", "TotalCount", "totalRecords", "TotalRecords");
  const pages = field("totalPages", "TotalPages", "pageCount", "PageCount");
  const totalCount = count !== undefined && Number.isFinite(Number(count)) && Number(count) >= 0
    ? Number(count) : null;
  const totalPages = pages !== undefined && Number.isFinite(Number(pages)) && Number(pages) >= 0
    ? Number(pages)
    : totalCount === null ? null : Math.ceil(totalCount / request.pageSize);
  const next = field("hasNextPage", "HasNextPage", "hasNext", "HasNext");

  return {
    pageNumber: request.pageNumber,
    pageSize: request.pageSize,
    items,
    totalCount,
    totalPages,
    hasNextPage: typeof next === "boolean" ? next
      : totalPages !== null ? request.pageNumber < totalPages
        : items.length >= request.pageSize,
  };
}
