import { Controller, Get, Injectable, MessageEvent, Module, Param, Req, Sse, UseGuards } from '@nestjs/common';
import { Observable, Subject, defer, filter, from, interval, map, merge } from 'rxjs';
import { DataSource } from 'typeorm';
import { ApiError } from '../common/errors';
import { AdminGuard, AuthUser } from '../auth/auth.module';
import { Choix, Session } from '../database/entities';

export interface ResultsPayload {
  labels: string[];
  votes: number[];
  history: number[][];
  participants: number;
  statut: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

/** Agrégation des bulletins et diffusion temps réel. */
@Injectable()
export class ResultsService {
  private history = new Map<string, number[][]>();
  private bus = new Subject<{ id: string; data: ResultsPayload }>();

  constructor(private ds: DataSource) {}

  async counts(ids: string[]) {
    const out = new Map<string, Map<string, number>>();
    if (!ids.length) return out;

    const rows: { session_id: string; choix_id: string; n: number }[] =
      await this.ds.query(
        'SELECT session_id, choix_id, COUNT(*)::int AS n FROM bulletin WHERE session_id = ANY($1) GROUP BY 1, 2',
        [ids],
      );

    for (const r of rows) {
      if (!out.has(r.session_id)) out.set(r.session_id, new Map());
      out.get(r.session_id)!.set(r.choix_id, r.n);
    }

    return out;
  }

  votesOf(choix: Choix[], c?: Map<string, number>) {
    return choix.map(x => c?.get(x.id) ?? 0);
  }

  historyOf(id: string, votes: number[]) {
    return this.history.get(id) ?? [votes];
  }

  // Vérifie que la session appartient bien à l'administrateur connecté.
  async assertOwned(id: string, actor: string): Promise<void> {
    const session = isUuid(id)
      ? await this.ds.getRepository(Session).findOne({
          where: { id, organisateurNuiHash: actor },
          select: { id: true },
        })
      : null;

    if (!session) throw new ApiError('SESSION_NOT_FOUND', 404);
  }

  // Cette méthode reste accessible aux traitements internes des votes.
  async payload(id: string): Promise<ResultsPayload> {
    const s = isUuid(id)
      ? await this.ds.getRepository(Session).findOne({
          where: { id },
          relations: { choix: true },
        })
      : null;

    if (!s) throw new ApiError('SESSION_NOT_FOUND', 404);

    const choix = [...s.choix].sort((a, b) => a.ordre - b.ordre);
    const votes = this.votesOf(choix, (await this.counts([id])).get(id));

    return {
      labels: choix.map(c => c.libelle),
      votes,
      history: this.historyOf(id, votes),
      participants: s.participants,
      statut: s.statut,
    };
  }

  /** Enregistre un point d'historique et notifie les abonnés SSE. */
  async snapshot(id: string) {
    const p = await this.payload(id);
    const h = [...(this.history.get(id) ?? []), p.votes].slice(-8);
    this.history.set(id, h);
    p.history = h;
    this.bus.next({ id, data: p });
  }

  stream(id: string): Observable<MessageEvent> {
    return merge(
      defer(() => from(this.payload(id))).pipe(
        map(data => ({ type: 'results', data })),
      ),
      this.bus.pipe(
        filter(e => e.id === id),
        map(e => ({ type: 'results', data: e.data })),
      ),
      interval(25_000).pipe(
        map(() => ({ type: 'ping', data: {} })),
      ),
    );
  }
}

@Controller('sessions')
@UseGuards(AdminGuard)
export class ResultsController {
  constructor(private r: ResultsService) {}

  @Get(':id/results')
  async results(
    @Param('id') id: string,
    @Req() req: { user: AuthUser },
  ) {
    await this.r.assertOwned(id, req.user.sub);
    return this.r.payload(id);
  }

  @Sse(':id/stream')
  async stream(
    @Param('id') id: string,
    @Req() req: { user: AuthUser },
  ): Promise<Observable<MessageEvent>> {
    await this.r.assertOwned(id, req.user.sub);
    await this.r.payload(id);
    return this.r.stream(id);
  }
}

@Module({
  providers: [ResultsService],
  controllers: [ResultsController],
  exports: [ResultsService],
})
export class ResultsModule {}
