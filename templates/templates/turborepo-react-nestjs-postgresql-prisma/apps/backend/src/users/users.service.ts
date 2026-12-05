import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import type { User } from '../../generated/prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<User[]> {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: number): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException(`User #${id} not found`);
    return user;
  }

  async create(dto: CreateUserDto): Promise<User> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException(`Email ${dto.email} already in use`);
    return this.prisma.user.create({ data: dto });
  }

  async update(id: number, dto: UpdateUserDto): Promise<User> {
    await this.findOne(id);
    if (dto.email !== undefined) {
      const taken = await this.prisma.user.findFirst({
        where: { email: dto.email, id: { not: id } },
      });
      if (taken) throw new ConflictException(`Email ${dto.email} already in use`);
    }
    return this.prisma.user.update({
      where: { id },
      data: { name: dto.name, email: dto.email },
    });
  }
  async remove(id: number): Promise<User> {
    await this.findOne(id);
    return this.prisma.user.delete({ where: { id } });
  }
}
