import { Body, Controller, Get, HttpCode, Injectable, Module, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { DataSource } from 'typeorm';
import { ApiError } from '../common/errors';
import { newSessionCode } from '../common/crypto';
import { AuditService } from '../audit/audit.module';
import { AdminGuard, AuthUser } from '../auth/auth.module';
import { Choix, Session } from '../database/entities';
import { ResultsModule, ResultsService, isUuid } from '../results/results.module';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class SessionInput {
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  nom: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  question?: string;

  @IsIn(['yes_no', 'qcm', 'election', 'rating', 'decision', 'other'])
  type: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(8)
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v: unknown) => trim({ value: v })) : value,
  )
  @IsString({ each: true })
  @Length(1, 80, { each: true })
  labels: string[];

  @IsInt()
  @Min(1)
  @Max(100000)
  participants: number;

  @IsIn(['anonyme', 'nominatif'])
  confid: 'anonyme' | 'nominatif';
}

export interface SessionView {
  id: string;
  code: string;
  nom: string;
  question: string;
  type: string;
  labels: string[];
  votes: number[];
  history: number[][];
  participants: number;
  statut: string;
  confid: string;
  date: string;
}

@Injectable()
export class SessionsService {
  constructor(
    private ds: DataSource,
    private results: ResultsService,
    private audit: AuditService,
  ) {}

  private async views(list: Session[]): Promise<SessionView[]> {
    const counts = await this.results.counts(list.map(s => s.id));

    return list.map(s => {
      const choix = [...(s.choix ?? [])].sort((a, b) => a.ordre - b.ordre);
      const votes = this.results.votesOf(choix, counts.get(s.id));

      return {
        id: s.id,
        code: s.code,
        nom: s.nom,
        question: s.question,
        type: s.type,
        labels: choix.map(c => c.libelle),
        votes,
        history: this.results.historyOf(s.id, votes),
        participants: s.participants,
        statut: s.statut,
        confid: s.confid,
        date: s.createdAt.toISOString().slice(0, 10),
      };
    });
  }

  // Une session n'est accessible qu'à son organisateur.
  private async loadOwned(id: string, actor: string) {
    const s = isUuid(id)
      ? await this.ds.getRepository(Session).findOne({
          where: { id, organisateurNuiHash: actor },
          relations: { choix: true },
        })
      : null;

    if (!s) throw new ApiError('SESSION_NOT_FOUND', 404);
    return s;
  }

  async list(actor: string) {
    const sessions = await this.ds.getRepository(Session).find({
      where: { organisateurNuiHash: actor },
      relations: { choix: true },
      order: { createdAt: 'DESC' },
    });

    return this.views(sessions);
  }

  async get(id: string, actor: string) {
    return (await this.views([await this.loadOwned(id, actor)]))[0];
  }

  async create(dto: SessionInput, actor: string) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const id = await this.ds.transaction(async m => {
          const s = await m.getRepository(Session).save(
            m.getRepository(Session).create({
              code: newSessionCode(),
              nom: dto.nom,
              question: dto.question ?? '',
              type: dto.type,
              confid: dto.confid,
              participants: dto.participants,
              statut: 'active',
              organisateurNuiHash: actor,
            }),
          );

          await m.getRepository(Choix).insert(
            dto.labels.map((libelle, ordre) => ({
              sessionId: s.id,
              libelle,
              ordre,
            })),
          );

          return s.id;
        });

        await this.audit.record('SESSION_CREATE', { actor, sessionId: id });
        return this.get(id, actor);
      } catch (e: any) {
        if (e?.code !== '23505') throw e;
      }
    }

    throw new ApiError('UNKNOWN', 500);
  }

  async update(id: string, dto: SessionInput, actor: string) {
    const s = await this.loadOwned(id, actor);

    if (s.statut !== 'active') {
      throw new ApiError('SESSION_CLOSED', 409);
    }

    await this.ds.transaction(async m => {
      // Verrou pour empêcher un vote concurrent pendant la modification.
      const locked = await m.getRepository(Session)
        .createQueryBuilder('s')
        .setLock('pessimistic_write')
        .where('s.id = :id AND s.organisateurNuiHash = :actor', { id, actor })
        .getOne();

      if (!locked) throw new ApiError('SESSION_NOT_FOUND', 404);

      const [{ n }] = await m.query(
        'SELECT COUNT(*)::int AS n FROM emargement WHERE session_id = $1',
        [id],
      );

      if (n > 0) {
        throw new ApiError('SESSION_LOCKED', 409, 'Des votes ont déjà été enregistrés.');
      }

      await m.getRepository(Session).update(
        { id, organisateurNuiHash: actor },
        {
          nom: dto.nom,
          question: dto.question ?? '',
          type: dto.type,
          confid: dto.confid,
          participants: dto.participants,
        },
      );

      await m.getRepository(Choix).delete({ sessionId: id });
      await m.getRepository(Choix).insert(
        dto.labels.map((libelle, ordre) => ({
          sessionId: id,
          libelle,
          ordre,
        })),
      );
    });

    await this.audit.record('SESSION_UPDATE', { actor, sessionId: id });
    return this.get(id, actor);
  }

  async close(id: string, actor: string) {
    const s = await this.loadOwned(id, actor);

    if (s.statut === 'active') {
      await this.ds.getRepository(Session).update(
        { id, organisateurNuiHash: actor },
        { statut: 'closed', closedAt: new Date() },
      );

      await this.audit.record('SESSION_CLOSE', { actor, sessionId: id });
      await this.results.snapshot(id);
    }

    return this.get(id, actor);
  }
}

@Controller('sessions')
@UseGuards(AdminGuard)
export class SessionsController {
  constructor(private s: SessionsService) {}

  @Get()
  list(@Req() r: { user: AuthUser }) {
    return this.s.list(r.user.sub);
  }

  @Post()
  create(@Body() dto: SessionInput, @Req() r: { user: AuthUser }) {
    return this.s.create(dto, r.user.sub);
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() r: { user: AuthUser }) {
    return this.s.get(id, r.user.sub);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: SessionInput,
    @Req() r: { user: AuthUser },
  ) {
    return this.s.update(id, dto, r.user.sub);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(@Param('id') id: string, @Req() r: { user: AuthUser }) {
    return this.s.close(id, r.user.sub);
  }
}

@Module({
  imports: [ResultsModule],
  providers: [SessionsService],
  controllers: [SessionsController],
  exports: [SessionsService],
})
export class SessionsModule {}

