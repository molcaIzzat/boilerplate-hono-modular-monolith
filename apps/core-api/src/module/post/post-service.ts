import { HTTPException } from "hono/http-exception";

import { withLog } from "../../shared/util/logger.js";
import { buildPageMeta } from "../../shared/network/response.js";
import { baseLogger } from "../../shared/observability/logger.js";
import { getRequestContext } from "../../shared/observability/context.js";
import { getPostsCreatedCounter } from "../../shared/observability/metrics.js";

import type { CreatePost, Post, PostFilter, PostList, UpdatePost } from "./post.js";
import type { PostReader, PostWriter } from "./post-repository.js";
import type { Logger } from "../../shared/util/logger.js";
import type { PagedResult } from "../../shared/network/page.js";

type PagedPostResult = PagedResult<PostList>;

type TPostService = {
  getPagedPost: (page: number, size: number, filter: PostFilter) => Promise<PagedPostResult>;
  getPost: (id: string) => Promise<Post>;
  createPost: (post: CreatePost) => Promise<{ id: string }>;
  updatePost: (id: string, patch: UpdatePost) => Promise<{ id: string }>;
  deletePost: (id: string) => Promise<string>;
};

type PostServiceDeps = {
  postReaderRepository: PostReader;
  postWriterRepository: PostWriter;
  logger?: Logger;
};

class PostService implements TPostService {
  private postReaderRepository: PostReader;
  private postWriterRepository: PostWriter;
  private fallbackLogger: Logger;

  constructor({ postReaderRepository, postWriterRepository, logger }: PostServiceDeps) {
    this.postReaderRepository = postReaderRepository;
    this.postWriterRepository = postWriterRepository;
    this.fallbackLogger = logger ?? baseLogger;
  }

  // Resolve the request-scoped logger (carrying x_trace_id + OTel trace ids)
  // from AsyncLocalStorage; fall back to the base logger outside a request.
  private get logger(): Logger {
    return getRequestContext()?.logger ?? this.fallbackLogger;
  }

  async getPagedPost(page: number, size: number, filter: PostFilter): Promise<PagedPostResult> {
    const limit = size;
    const offset = (page - 1) * limit;

    const { items, totalElements } = await this.postReaderRepository.paginatePost({
      limit,
      offset,
      filter,
    });
    return { items, meta: buildPageMeta(page, size, totalElements) };
  }

  async getPost(id: string): Promise<Post> {
    const post = await this.postReaderRepository.getPost(id);
    if (!post) throw new HTTPException(404, { message: "post not found" });
    return post;
  }

  async createPost(post: CreatePost): Promise<{ id: string }> {
    const result = await withLog(
      this.logger,
      "post_create",
      {
        post,
      },
      () => this.postWriterRepository.createPost(post),
    );
    getPostsCreatedCounter().add(1);
    return result;
  }

  async updatePost(id: string, patch: UpdatePost): Promise<{ id: string }> {
    return withLog(
      this.logger,
      "post_update",
      {
        postId: id,
        post: patch,
      },
      () => this.postWriterRepository.updatePost(id, patch),
    );
  }

  async deletePost(id: string): Promise<string> {
    await withLog(
      this.logger,
      "post_delete",
      {
        postId: id,
      },
      () => this.postWriterRepository.deletePost(id),
    );

    return "ok";
  }
}

export { PostService };
export type { TPostService, PostServiceDeps };
