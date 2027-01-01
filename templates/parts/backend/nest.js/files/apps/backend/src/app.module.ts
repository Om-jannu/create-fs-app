import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { rateLimitOptions } from './rate-limit';
import { UsersModule } from './users/users.module';
@Module({
  imports: [ThrottlerModule.forRoot(rateLimitOptions()), AuthModule, UsersModule],
  controllers: [AppController],
  // Rate limit every route by default (GET /health opts out with @SkipThrottle())
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
