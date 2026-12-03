import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as argon2 from 'argon2';
import { config } from '../config';
import { nuiHash } from '../common/crypto';
import { Choix, Fonctionnaire, Session } from './entities';

/** Initialise le Super Admin sans écraser les comptes existants. */
@Injectable()
export class SeedService implements OnModuleInit {
  private log = new Logger('Seed');

  constructor(private ds: DataSource) {}

  async onModuleInit() {
    const users = this.ds.getRepository(Fonctionnaire);
    const superAdminHash = nuiHash(config.superAdminNui);

    const existingSuperAdmin = await users.findOne({
      where: { role: 'super_admin' },
    });

    if (existingSuperAdmin) {
      if (
        existingSuperAdmin.username !== config.superAdminUser ||
        existingSuperAdmin.nuiHash !== superAdminHash
      ) {
        throw new Error(
          'Un compte Super Admin existe déjà avec une identité différente. Aucune modification automatique effectuée.',
        );
      }

      this.log.log('Compte Super Admin déjà présent : identifiants conservés.');
    } else {
      const usernameConflict = await users.findOne({
        where: { username: config.superAdminUser },
      });

      const nuiConflict = await users.findOne({
        where: { nuiHash: superAdminHash },
      });

      if (usernameConflict || nuiConflict) {
        throw new Error(
          'Conflit avec un compte existant : création du Super Admin refusée.',
        );
      }

      const password = config.superAdminPassword;

      if (!password) {
        this.log.warn(
          'SUPER_ADMIN_PASSWORD absent : aucun compte Super Admin créé.',
        );
      } else {
        await users.insert({
          nuiHash: superAdminHash,
          nom: config.superAdminName,
          poste: 'Gestion des administrateurs',
          role: 'super_admin',
          isActive: true,
          username: config.superAdminUser,
          passwordHash: await argon2.hash(password, {
            type: argon2.argon2id,
          }),
        });

        this.log.log('Compte Super Admin créé.');
      }
    }

    if (config.seedDemo) {
      const sessions = this.ds.getRepository(Session);

      if ((await sessions.count()) === 0) {
        const admin = await users.findOne({
          where: { role: 'admin', isActive: true },
          order: { username: 'ASC' },
        });

        if (!admin) {
          this.log.warn(
            'Aucun administrateur actif : session de démonstration non créée.',
          );
        } else {
          const session = await sessions.save({
            code: 'MEN-8X72A',
            nom: 'Comité Budgétaire Q3 2026',
            question:
              'Validation du budget alloué aux formations des enseignants pour le semestre 2',
            type: 'yes_no',
            confid: 'anonyme',
            participants: 45,
            statut: 'active',
            organisateurNuiHash: admin.nuiHash,
          } as Session);

          await this.ds.getRepository(Choix).insert(
            ["Oui, j'approuve", 'Non, je refuse', 'Abstention'].map(
              (libelle, ordre) => ({
                sessionId: session.id,
                libelle,
                ordre,
              }),
            ),
          );

          this.log.log('Session de démonstration MEN-8X72A créée.');
        }
      }
    }
  }
}