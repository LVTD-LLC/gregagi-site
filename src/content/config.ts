import { z } from 'astro:content';

export const collections = {
  blog: {
    type: 'content',
    schema: z.object({
      title: z.string(),
      description: z.string(),
      seoTitle: z.string().optional(),
      seoDescription: z.string().optional(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
      author: z.string().default('GregAGI'),
      image: z.string().optional(),
    }),
  },
};
