## Add a resource (example: posts)

Follow the `users` resource end to end, in this order:

1. Contract: create `apps/backend/src/posts/post.repository.ts` modelled on `user.repository.ts` (the `Post` type, a `PostRepository` interface, and reuse `NotFoundError` and `ConflictError`).
