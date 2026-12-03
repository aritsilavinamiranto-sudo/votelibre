import { Body, Controller, Get, HttpCode, Injectable, Module, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsInt, IsString, Length, Min } from 'class-validator';
import { DataSource } from 'typeorm';
import { config } from '../config';
import { ApiError } from '../common/errors';
import { newReceipt, nuiHash, normalizeNui } from '../common/crypto';
import { Bulletin, Choix, Emargement, Fonctionnaire, Session, VoteNominatif } from '../database/entities';
import { ResultsModule, ResultsService } from '../results/results.module';

export class VoteInput {
  @IsString() @Length(3, 40) nui: string;
  @IsInt() @Min(0) choice: number;
}
const NUI_FORMAT = /^[A-Z0-9][A-Z0-9-]{2,39}$/;

@Injectable()
export class VotesService {
  constructor(private ds: DataSource, private results: ResultsService) {}

  /** Infos publiques pour le votant : jamais les résultats. */
  async lookup(codeRaw: string) {
    const s = await this.ds.getRepository(Session).findOne({ where: { code: String(codeRaw).toUpperCase() }, relations: { choix: true } });
    if (!s) throw new ApiError('SESSION_NOT_FOUND', 404);
    if (s.statut !== 'active') throw new ApiError('SESSION_CLOSED', 409);
    return { id: s.id, code: s.code, nom: s.nom, question: s.question, labels: [...s.choix].sort((a, b) => a.ordre - b.ordre).map(c => c.libelle), confid: s.confid };
  }

  /**
   * Vote en UNE transaction :
   *  1) verrou partagé sur la session (une clôture concurrente attend la fin du vote),
   *  2) émargement (clé primaire composite → 23505 si le NUI a déjà voté),
   *  3) bulletin anonyme (aucun NUI), 4) vote nominatif seulement si la session l'exige.
   */
  async vote(codeRaw: string, nuiRaw: string, choice: number) {
    const nui = normalizeNui(nuiRaw);
    if (!NUI_FORMAT.test(nui)) throw new ApiError('NUI_INVALID', 422);
    const hash = nuiHash(nui);
    if (config.eligibility === 'strict' && !(await this.ds.getRepository(Fonctionnaire).findOne({ where: { nuiHash: hash } }))) throw new ApiError('NOT_ELIGIBLE', 403);

    const sessionId = await this.ds.transaction(async m => {
      const s = await m.getRepository(Session).createQueryBuilder('s').setLock('pessimistic_read').where('s.code = :c', { c: String(codeRaw).toUpperCase() }).getOne();
      if (!s) throw new ApiError('SESSION_NOT_FOUND', 404);
      if (s.statut !== 'active') throw new ApiError('SESSION_CLOSED', 409);
      const choix = await m.getRepository(Choix).find({ where: { sessionId: s.id }, order: { ordre: 'ASC' } });
      if (choice >= choix.length) throw new ApiError('VALIDATION_ERROR', 422, 'choice hors limites');
      try { await m.insert(Emargement, { sessionId: s.id, nuiHash: hash }); }
      catch (e: any) { if ((e?.code ?? e?.driverError?.code) === '23505') throw new ApiError('ALREADY_VOTED', 409); throw e; }
      await m.insert(Bulletin, { sessionId: s.id, choixId: choix[choice].id });
      if (s.confid === 'nominatif') await m.insert(VoteNominatif, { sessionId: s.id, nuiHash: hash, choixId: choix[choice].id });
      return s.id;
    });
    await this.results.snapshot(sessionId);
    return { receipt: newReceipt() };
  }
}

@Controller('public/sessions')
export class VotesController {
  constructor(private v: VotesService) {}
  @Get(':code') @Throttle({ default: { limit: 30, ttl: 60_000 } }) lookup(@Param('code') code: string) { return this.v.lookup(code); }
  @Post(':code/votes') @HttpCode(201) @Throttle({ default: { limit: 20, ttl: 60_000 } }) vote(@Param('code') code: string, @Body() dto: VoteInput) { return this.v.vote(code, dto.nui, dto.choice); }
}

@Module({ imports: [ResultsModule], providers: [VotesService], controllers: [VotesController] })
export class VotesModule {}
