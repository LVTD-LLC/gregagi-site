import { getCollection, type CollectionEntry } from 'astro:content';

export type BlogPost = CollectionEntry<'blog'>;

export const sortPostsNewestFirst = (a: BlogPost, b: BlogPost) =>
  b.data.pubDate.getTime() - a.data.pubDate.getTime();

export const getPublishedBlogPosts = async (): Promise<BlogPost[]> => {
  const posts = await getCollection('blog', ({ data }) => !data.draft);

  return posts.sort(sortPostsNewestFirst);
};
