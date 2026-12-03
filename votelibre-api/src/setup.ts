import { INestApplication, ValidationError, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { config } from './config';
import { AllExceptionsFilter, ApiError } from './common/errors';

const flatten = (errs: ValidationError[]): string[] => errs.flatMap(e => [...Object.values(e.constraints ?? {}), ...flatten(e.children ?? [])]);

/** Configuration commune à main.ts et aux tests. */
export function configure(app: INestApplication) {
  (app.getHttpAdapter().getInstance() as any).set('trust proxy', 1); // IP réelle derrière Caddy/Nginx (limitation de débit)
  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.use(cookieParser());
  if (config.corsOrigin.length) app.enableCors({ origin: config.corsOrigin, credentials: true });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: errs => new ApiError('VALIDATION_ERROR', 422, flatten(errs).join('; ')) }));
  if (!config.prod) SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('VoteLibre MEN API').setVersion('1.0').addBearerAuth().build()));
}
