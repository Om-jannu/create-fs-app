/**
 * The contract between a backend (HTTP routes) and a database part.
 *
 * Every backend talks to `userRepository` from ../data and nothing else about the
 * database; every database part implements this interface in src/data/index.ts.
 * Errors are the two classes below, so the routes never see Prisma, Mongoose or
 * Drizzle errors.
 */
export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewUser {
  name: string;
  email: string;
}

export type UserChanges = Partial<NewUser>;

/** No user has this id (a malformed id counts as not found). */
export class NotFoundError extends Error {
  constructor(message = 'Record not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** The email is already used by another user. */
export class ConflictError extends Error {
  constructor(message = 'Record already exists') {
    super(message);
    this.name = 'ConflictError';
  }
}

export interface UserRepository {
  /** Newest first. */
  list(): Promise<User[]>;
  /** @throws NotFoundError */
  get(id: string): Promise<User>;
  /** @throws ConflictError */
  create(data: NewUser): Promise<User>;
  /** @throws NotFoundError, ConflictError */
  update(id: string, changes: UserChanges): Promise<User>;
  /** @throws NotFoundError */
  remove(id: string): Promise<void>;
}
