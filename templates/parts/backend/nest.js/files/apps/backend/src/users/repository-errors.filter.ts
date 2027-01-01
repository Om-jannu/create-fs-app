import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ConflictError, NotFoundError } from './user.repository';
/** Maps the repository errors to HTTP: NotFoundError to 404 and ConflictError to 409, both as { message }. */
@Catch(NotFoundError, ConflictError)
export class RepositoryErrorsFilter implements ExceptionFilter {
  catch(error: NotFoundError | ConflictError, host: ArgumentsHost): void {
    const status = error instanceof NotFoundError ? 404 : 409;
    host.switchToHttp().getResponse<Response>().status(status).json({ message: error.message });
  }
}
