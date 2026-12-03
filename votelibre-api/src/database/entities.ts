import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';

@Entity('fonctionnaire')
export class Fonctionnaire {
  @PrimaryColumn({ name: 'nui_hash', type: 'char', length: 64 }) nuiHash: string;
  @Column({ type: 'varchar', length: 120 }) nom: string;
  @Column({ type: 'varchar', length: 120, nullable: true }) poste: string | null;
  @Column({ type: 'varchar', length: 20, default: 'votant' }) role: 'super_admin' | 'admin' | 'votant';
  @Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean;
  @Column({ type: 'varchar', length: 160, nullable: true }) email: string | null;
  @Column({ type: 'varchar', length: 60, nullable: true, unique: true }) username: string | null;
  @Column({ name: 'password_hash', type: 'text', nullable: true }) passwordHash: string | null;
}

@Entity('session')
export class Session {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 10, unique: true }) code: string;
  @Column({ type: 'varchar', length: 200 }) nom: string;
  @Column({ type: 'text', default: '' }) question: string;
  @Column({ type: 'varchar', length: 20 }) type: string;
  @Column({ type: 'varchar', length: 12 }) confid: 'anonyme' | 'nominatif';
  @Column({ type: 'int' }) participants: number;
  @Column({ type: 'varchar', length: 10, default: 'active' }) statut: 'active' | 'closed';
  @Column({ name: 'organisateur_nui_hash', type: 'char', length: 64, nullable: true }) organisateurNuiHash: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true }) closedAt: Date | null;
  @OneToMany(() => Choix, c => c.session) choix: Choix[];
}

@Entity('choix')
export class Choix {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'session_id', type: 'uuid' }) sessionId: string;
  @Column({ type: 'varchar', length: 80 }) libelle: string;
  @Column({ type: 'int' }) ordre: number;
  @ManyToOne(() => Session, s => s.choix, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'session_id' }) session: Session;
}

/** Émargement : QUI a voté (sans le choix). La clé primaire composite interdit le double vote. */
@Entity('emargement')
export class Emargement {
  @PrimaryColumn({ name: 'session_id', type: 'uuid' }) sessionId: string;
  @PrimaryColumn({ name: 'nui_hash', type: 'char', length: 64 }) nuiHash: string;
  @Column({ name: 'a_vote_le', type: 'date', default: () => 'CURRENT_DATE' }) aVoteLe: string;
}

/** Urne : CE QUI a été voté (sans l'identité, sans horodatage, identifiant aléatoire). */
@Entity('bulletin')
export class Bulletin {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'session_id', type: 'uuid' }) sessionId: string;
  @Column({ name: 'choix_id', type: 'uuid' }) choixId: string;
}

/** Uniquement pour les sessions en mode nominatif (accès restreint). */
@Entity('vote_nominatif')
export class VoteNominatif {
  @PrimaryColumn({ name: 'session_id', type: 'uuid' }) sessionId: string;
  @PrimaryColumn({ name: 'nui_hash', type: 'char', length: 64 }) nuiHash: string;
  @Column({ name: 'choix_id', type: 'uuid' }) choixId: string;
}

@Entity('journal_audit')
export class JournalAudit {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' }) id: string;
  @Column({ name: 'acteur_nui_hash', type: 'char', length: 64, nullable: true }) acteurNuiHash: string | null;
  @Column({ type: 'varchar', length: 40 }) action: string;
  @Column({ name: 'session_id', type: 'uuid', nullable: true }) sessionId: string | null;
  @Column({ type: 'text', nullable: true }) detail: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}
export const ENTITIES = [Fonctionnaire, Session, Choix, Emargement, Bulletin, VoteNominatif, JournalAudit];
