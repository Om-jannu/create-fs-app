import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async findAll(): Promise<UserDocument[]> {
    return this.userModel.find().sort({ createdAt: -1 }).exec();
  }

  async findOne(id: Types.ObjectId): Promise<UserDocument> {
    const user = await this.userModel.findById(id).exec();
    if (!user) throw new NotFoundException(`User #${id} not found`);
    return user;
  }

  async create(dto: CreateUserDto): Promise<UserDocument> {
    // $eq: the value is always compared as a literal, never read as a query operator
    const existing = await this.userModel
      .findOne({ email: { $eq: dto.email } })
      .exec();
    if (existing) throw new ConflictException(`Email ${dto.email} already in use`);
    return this.userModel.create(dto);
  }

  async update(id: Types.ObjectId, dto: UpdateUserDto): Promise<UserDocument> {
    if (dto.email !== undefined) {
      const taken = await this.userModel
        .findOne({ email: { $eq: dto.email }, _id: { $ne: id } })
        .exec();
      if (taken) throw new ConflictException(`Email ${dto.email} already in use`);
    }
    // Explicit $set of known fields: the request body never becomes the update document
    const user = await this.userModel
      .findByIdAndUpdate(
        id,
        { $set: { name: dto.name, email: dto.email } },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!user) throw new NotFoundException(`User #${id} not found`);
    return user;
  }
  async remove(id: Types.ObjectId): Promise<UserDocument> {
    const deleted = await this.userModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException(`User #${id} not found`);
    return deleted;
  }
}
