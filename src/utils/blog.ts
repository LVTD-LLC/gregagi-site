import { getCollection } from 'astro:content';

export interface BlogPost {
  id: string;
  body?: string;
  collection: 'blog';
  data: {
    title: string;
    description: string;
    pubDate: Date;
    updatedDate?: Date;
    draft: boolean;
    tags: string[];
    author: string;
    image?: string;
  };
}

export const sortPostsNewestFirst = (a: BlogPost, b: BlogPost) =>
  b.data.pubDate.getTime() - a.data.pubDate.getTime();

export const getPublishedBlogPosts = async (): Promise<BlogPost[]> => {
  const posts = await getCollection('blog', ({ data }) => !data.draft);

  return (posts as BlogPost[]).sort(sortPostsNewestFirst);
};
