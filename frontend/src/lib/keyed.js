let nextKey = 1
/** Editable rows need a stable React key while they are added, removed and typed into. */
export const withKey = (row) => ({ ...row, _key: nextKey++ })
