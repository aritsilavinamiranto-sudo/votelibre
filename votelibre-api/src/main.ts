import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { config } from './config';
import { configure } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configure(app);
  app.enableShutdownHooks();
  await app.listen(config.port, '0.0.0.0');
  new Logger('VoteLibre').log(`API prête sur http://localhost:${config.port}/api/v1${config.prod ? '' : '  (docs : /api/docs)'}`);
}
bootstrap();
