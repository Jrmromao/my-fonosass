// Date helpers shared by server code (sitemap, metadata) and client components
// (BlogPostClient). No fs/Prisma imports so this stays client-safe.

export interface PostDates {
  date: string;
  updated?: string;
}

/**
 * Date to expose as last modification: `updated` when it is later than the
 * publish date, otherwise the publish date itself.
 */
export function postLastModified(post: PostDates): string {
  if (post.updated && post.updated > post.date) return post.updated;
  return post.date;
}

/** Latest lastModified date across posts, or null when the list is empty. */
export function latestPostModified(
  posts: ReadonlyArray<PostDates>
): string | null {
  return posts.reduce<string | null>((latest, post) => {
    const date = postLastModified(post);
    return latest === null || date > latest ? date : latest;
  }, null);
}
