/** Shown only when a page takes a while: a flash of it would be worse than nothing. */
export function PageLoading() {
  return (
    <p className="page-loading muted" role="status">
      Loading
    </p>
  );
}
