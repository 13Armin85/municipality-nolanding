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

export function withQueryParameters(endpoint: string, query: URLSearchParams) {
  const hashIndex = endpoint.indexOf("#");
  const address = hashIndex === -1 ? endpoint : endpoint.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : endpoint.slice(hashIndex);
  const queryIndex = address.indexOf("?");
  const path = queryIndex === -1 ? address : address.slice(0, queryIndex);
  const parameters = new URLSearchParams(queryIndex === -1 ? "" : address.slice(queryIndex + 1));
  query.forEach((value, key) => parameters.set(key, value));
  return `${path}?${parameters}${hash}`;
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

  const metadata = [payload?.pagination, payload?.Pagination, payload, envelope?.pagination, envelope?.Pagination, envelope];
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
  const positiveInteger = (value: unknown, fallback: number) =>
    Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
  const pageNumber = positiveInteger(field("pageNumber", "PageNumber", "currentPage", "CurrentPage"), request.pageNumber);
  const pageSize = positiveInteger(field("pageSize", "PageSize"), request.pageSize);
  const totalCount = count !== undefined && Number.isFinite(Number(count)) && Number(count) >= 0
    ? Number(count) : null;
  const totalPages = pages !== undefined && Number.isFinite(Number(pages)) && Number(pages) >= 0
    ? Number(pages)
    : totalCount === null ? null : Math.ceil(totalCount / pageSize);
  const next = field("hasNextPage", "HasNextPage", "hasNext", "HasNext");

  return {
    pageNumber,
    pageSize,
    items,
    totalCount,
    totalPages,
    hasNextPage: typeof next === "boolean" ? next
      : totalPages !== null ? pageNumber < totalPages
        : items.length >= pageSize,
  };
}
