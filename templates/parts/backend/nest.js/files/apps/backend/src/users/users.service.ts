import { Inject, Injectable } from '@nestjs/common';
import type { User, UserRepository } from './user.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { USER_REPOSITORY } from './users.tokens';
@Injectable()
export class UsersService {
  constructor(@Inject(USER_REPOSITORY) private readonly users: UserRepository) {}
  findAll(): Promise<User[]> {
    return this.users.list();
  }
  findOne(id: string): Promise<User> {
    return this.users.get(id);
  }
  create(dto: CreateUserDto): Promise<User> {
    return this.users.create(dto);
  }
  update(id: string, dto: UpdateUserDto): Promise<User> {
    return this.users.update(id, dto);
  }
  remove(id: string): Promise<void> {
    return this.users.remove(id);
  }
}
