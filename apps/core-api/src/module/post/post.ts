import type { Paged } from "../../shared/network/page.js";

type Post = {
  id: string;
  content: string | null;
  mediaUrl: string | null;
  name: string | null;
  userId: string;
  region: string;
  createdAt: Date;
  updatedAt: Date;
};

type PostList = Omit<Post, "updatedAt" | "region">;

type PostFilter = {
  q?: string;
};

type ListPostInput = {
  limit: number;
  offset: number;
  filter: PostFilter;
};

type PagedPost = Paged<PostList>;

type CreatePost = {
  content: string;
  mediaUrl: string | null;
  userId: string;
  name: string | null;
};

type UpdatePost = Partial<Omit<CreatePost, "userId">>;

export type { Post, PostList, PostFilter, ListPostInput, PagedPost, CreatePost, UpdatePost };
