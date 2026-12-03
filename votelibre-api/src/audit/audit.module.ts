import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JournalAudit } from '../database/entities';

@Injectable()
export class AuditService {
  private log = new Logger('Audit');
  constructor(private ds: DataSource) {}
  /** Journal d'audit : ne doit jamais faire échouer la requête métier. */
  async record(action: string, o: { actor?: string | null; sessionId?: string | null; detail?: string } = {}) {
    try { await this.ds.getRepository(JournalAudit).insert({ action, acteurNuiHash: o.actor ?? null, sessionId: o.sessionId ?? null, detail: o.detail ?? null }); }
    catch (e) { this.log.warn(`audit non enregistré (${action}) : ${(e as Error).message}`); }
  }
}
@Global() @Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
