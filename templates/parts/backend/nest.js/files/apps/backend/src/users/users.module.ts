import { Module } from '@nestjs/common';
import { userRepository } from '../data';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { USER_REPOSITORY } from './users.tokens';
@Module({
  controllers: [UsersController],
  providers: [UsersService, { provide: USER_REPOSITORY, useValue: userRepository }],
})
export class UsersModule {}
