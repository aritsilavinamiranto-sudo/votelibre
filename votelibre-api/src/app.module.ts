import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { config } from './config';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { AdminsModule } from './admins/admins.module';
import { ENTITIES } from './database/entities';
import { InitSchema1700000000000, AddSuperAdminRoleAndActiveStatus1795000000000 } from './database/migrations';
import { SeedService } from './database/seed.service';
import { ResultsModule } from './results/results.module';
import { SessionsModule } from './sessions/sessions.module';
import { VotesModule } from './votes/votes.module';

@Controller('health')
export class HealthController {
  constructor(private ds: DataSource) {}
  @Get() async health() { const db = await this.ds.query('SELECT 1').then(() => true, () => false); return { status: db ? 'ok' : 'degraded', db }; }
}

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => ({ type: 'postgres' as const, url: config.databaseUrl, entities: ENTITIES, migrations: [InitSchema1700000000000, AddSuperAdminRoleAndActiveStatus1795000000000], migrationsRun: true, synchronize: false }) }),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 120 }], skipIf: () => config.rateLimitOff }),
    AuditModule, AuthModule, AdminsModule, ResultsModule, SessionsModule, VotesModule,
  ],
  controllers: [HealthController],
  providers: [SeedService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

