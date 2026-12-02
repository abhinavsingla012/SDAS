const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export function parseListOptions(query, allowedSortFields, defaultSort = '-createdAt') {
  const page = Math.max(Number(query.page) || DEFAULT_PAGE, 1);
  const limit = Math.min(Math.max(Number(query.limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const skip = (page - 1) * limit;

  let sort = defaultSort;
  if (query.sort) {
    const fields = String(query.sort)
      .split(',')
      .map((field) => field.trim())
      .filter(Boolean);

    if (fields.length) {
      const safeFields = fields.filter((field) => allowedSortFields.has(field.replace(/^-/, '')));
      if (safeFields.length) {
        sort = safeFields.join(' ');
      }
    }
  }

  // _id breaks ties, so records with equal sort values keep one order across pages.
  return { page, limit, skip, sort: `${sort} _id` };
}

export function buildPaginationMeta(total, { page, limit }) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(Math.ceil(total / limit), 1),
    hasNextPage: page * limit < total,
    hasPreviousPage: page > 1,
  };
}

// User input must never be used as a raw regex: characters like ( * + would
// change the pattern, and nested quantifiers can make MongoDB backtrack for
// a very long time (ReDoS).
export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
