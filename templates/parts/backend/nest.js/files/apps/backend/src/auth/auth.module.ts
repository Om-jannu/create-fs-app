import { Module } from '@nestjs/common';

// No authentication by default. `--auth jwt` replaces this file with the JWT module.
@Module({})
export class AuthModule {}
