import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { rateLimitOptions } from './rate-limit';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ThrottlerModule.forRoot(rateLimitOptions()),
    MongooseModule.forRoot(
      process.env.MONGODB_URI ?? 'mongodb://localhost:27017/placeholder',
    ),
    UsersModule,
  ],
  controllers: [AppController],
  // Rate limit every route by default (GET /health opts out with @SkipThrottle())
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
