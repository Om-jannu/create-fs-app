import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { prepareDatabase } from './data';
import { trustProxy } from './rate-limit';
async function bootstrap() {
  await prepareDatabase();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // The throttler keys on req.ip; see TRUST_PROXY in .env.example
  app.set('trust proxy', trustProxy());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableCors({
    origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    credentials: true,
  });
  const config = new DocumentBuilder()
    .setTitle('{{PROJECT_NAME}} API')
    .setDescription('REST API documentation')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);
  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  console.log(`🚀  Server listening on http://localhost:${port}`);
  console.log(`📚  Swagger docs at  http://localhost:${port}/api`);
}
bootstrap().catch((err: unknown) => {
  console.error('❌  Could not start the backend:', err);
  process.exit(1);
});
