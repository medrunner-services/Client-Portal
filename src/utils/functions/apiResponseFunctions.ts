import type { HttpModels } from "@medrunner/api-sdk";

/** Converts the API's nullable pagination token to the portal's optional-token convention. */
export function normalizePaginationToken(token: HttpModels.PagedResultOfEmergency["paginationToken"]): string | undefined {
    return token ?? undefined;
}

/** Converts a valid API total count to the numeric value expected by pagination state. */
export function normalizeTotalCount(totalCount: unknown): number {
    if (typeof totalCount === "string" && totalCount.trim().length === 0)
        throw new TypeError("API total count must be a finite non-negative integer");

    const normalizedTotalCount = Number(totalCount);

    if (!Number.isFinite(normalizedTotalCount) || !Number.isInteger(normalizedTotalCount) || normalizedTotalCount < 0)
        throw new TypeError("API total count must be a finite non-negative integer");

    return normalizedTotalCount;
}

/** Require a body from operations whose contract declares one. */
export function requireBody<T>(body: T | null | undefined): T {
    if (body === undefined || body === null)
        throw new TypeError("API response body is missing");
    return body;
}

/** A pagination projection for UI state; model values remain SDK decoded instances. */
export function normalizePage<T>(page: Omit<HttpModels.PagedResultOfEmergency, "data"> & { data?: T[] | null } | undefined) {
    const body = requireBody(page);
    return { data: body.data ?? [], totalCount: normalizeTotalCount(body.totalCount), paginationToken: normalizePaginationToken(body.paginationToken) };
}
export type Page<T> = ReturnType<typeof normalizePage<T>>;
