const PAGE_SIZE = 500

// Reads every row of a set-returning rpc by requesting it a page at a time (the API caps one
// response at its row limit). The rpc must have a fully deterministic order for this to be exact.
//   readAll<Row>((from, to) => supabase.rpc('read_students', args).range(from, to))
export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const rowsOnPage = (data ?? []) as T[]
    rows.push(...rowsOnPage)
    if (rowsOnPage.length < PAGE_SIZE) return rows
  }
}
