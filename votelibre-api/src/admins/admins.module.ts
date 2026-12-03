import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Body,
  Req,
  UseGuards,
  Module,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JournalAudit } from '../database/entities';
import * as argon2 from 'argon2';
import { IsBoolean, IsEmail, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { SuperAdminGuard } from '../auth/auth.module';
import { AuthUser } from '../auth/auth.module';
import { AuditService } from '../audit/audit.module';
import { Fonctionnaire } from '../database/entities';
import { nuiHash, normalizeNui } from '../common/crypto';

class CreateAdminDto {
  @IsString()
  @Length(1, 80)
  nui: string;

  @IsString()
  @Length(1, 120)
  nom: string;

  @IsString()
  @Length(1, 60)
  username: string;

  @IsString()
  @MinLength(12)
  @MaxLength(200)
  password: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  poste?: string;
}

class UpdateAdminDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  nom?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  username?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  poste?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class ResetPasswordDto {
  @IsString()
  @MinLength(12)
  @MaxLength(200)
  password: string;
}

@Injectable()
export class AdminsService {
  constructor(
    private ds: DataSource,
    private audit: AuditService,
  ) {}

  private publicAdmin(admin: Fonctionnaire) {
    return {
      nom: admin.nom,
      username: admin.username,
      email: admin.email,
      poste: admin.poste,
      isActive: admin.isActive,
      role: admin.role,
    };
  }

  private validateText(value: unknown, field: string, max: number) {
    if (
      typeof value !== 'string' ||
      value.trim().length === 0 ||
      value.trim().length > max
    ) {
      throw new BadRequestException(`${field} invalide.`);
    }
    return value.trim();
  }

  private async findAdmin(username: string) {
    const admin = await this.ds.getRepository(Fonctionnaire).findOne({
      where: { username, role: 'admin' },
    });

    if (!admin) {
      throw new NotFoundException('Administrateur introuvable.');
    }

    return admin;
  }

  async list() {
    const admins = await this.ds.getRepository(Fonctionnaire).find({
      where: { role: 'admin' },
      order: { username: 'ASC' },
    });

    return admins.map(admin => this.publicAdmin(admin));
  }

  async create(dto: CreateAdminDto, actor: string) {
    const nui = this.validateText(dto.nui, 'NUI', 80);
    const nom = this.validateText(dto.nom, 'Nom', 120);
    const username = this.validateText(dto.username, 'Identifiant', 60);
    const password = this.validateText(dto.password, 'Mot de passe', 200);

    if (password.length < 12) {
      throw new BadRequestException(
        'Le mot de passe doit contenir au moins 12 caractères.',
      );
    }

    const email = dto.email?.trim() || null;
    const poste = dto.poste?.trim() || null;

    if (email && (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      throw new BadRequestException('Adresse email invalide.');
    }

    const repository = this.ds.getRepository(Fonctionnaire);
    const hash = nuiHash(normalizeNui(nui));

    const existing = await repository.findOne({
      where: [{ nuiHash: hash }, { username }],
    });

    if (existing) {
      throw new ConflictException(
        'Ce NUI ou cet identifiant est déjà associé à un compte.',
      );
    }

    const admin = repository.create({
      nuiHash: hash,
      nom,
      poste,
      email,
      username,
      role: 'admin',
      isActive: true,
      passwordHash: await argon2.hash(password, {
        type: argon2.argon2id,
      }),
    });

    try {
      const saved = await repository.save(admin);
      await this.audit.record('ADMIN_CREATED', {
        actor,
        detail: `username=${username}`,
      });
      return this.publicAdmin(saved);
    } catch (error: any) {
      if (error?.driverError?.code === '23505') {
        throw new ConflictException('NUI ou identifiant déjà utilisé.');
      }
      throw error;
    }
  }

  async update(
    username: string,
    dto: UpdateAdminDto,
    actor: string,
  ) {
    const admin = await this.findAdmin(username);

    if (
      dto.nom === undefined &&
      dto.username === undefined &&
      dto.email === undefined &&
      dto.poste === undefined &&
      dto.isActive === undefined
    ) {
      throw new BadRequestException('Aucune modification fournie.');
    }

    if (dto.nom !== undefined) {
      admin.nom = this.validateText(dto.nom, 'Nom', 120);
    }

    if (dto.username !== undefined) {
      const newUsername = this.validateText(
        dto.username,
        'Identifiant',
        60,
      );

      const conflict = await this.ds.getRepository(Fonctionnaire).findOne({
        where: { username: newUsername },
      });

      if (conflict && conflict.nuiHash !== admin.nuiHash) {
        throw new ConflictException('Identifiant déjà utilisé.');
      }

      admin.username = newUsername;
    }

    if (dto.email !== undefined) {
      const email = dto.email?.trim() || null;

      if (
        email &&
        (email.length > 160 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      ) {
        throw new BadRequestException('Adresse email invalide.');
      }

      admin.email = email;
    }

    if (dto.poste !== undefined) {
      admin.poste = dto.poste?.trim() || null;
    }

    if (dto.isActive !== undefined) {
      if (typeof dto.isActive !== 'boolean') {
        throw new BadRequestException('Statut invalide.');
      }
      admin.isActive = dto.isActive;
    }

    try {
      const saved = await this.ds.getRepository(Fonctionnaire).save(admin);
      await this.audit.record('ADMIN_UPDATED', {
        actor,
        detail: `username=${saved.username}`,
      });
      return this.publicAdmin(saved);
    } catch (error: any) {
      if (error?.driverError?.code === '23505') {
        throw new ConflictException('Identifiant déjà utilisé.');
      }
      throw error;
    }
  }

  async resetPassword(
    username: string,
    dto: ResetPasswordDto,
    actor: string,
  ) {
    const admin = await this.findAdmin(username);
    const password = this.validateText(dto.password, 'Mot de passe', 200);

    if (password.length < 12) {
      throw new BadRequestException(
        'Le mot de passe doit contenir au moins 12 caractères.',
      );
    }

    admin.passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    await this.ds.getRepository(Fonctionnaire).save(admin);

    await this.audit.record('ADMIN_PASSWORD_RESET', {
      actor,
      detail: `username=${username}`,
    });

    return { success: true };
  }
}

@Controller('admins')
@UseGuards(SuperAdminGuard)
export class AdminsController {
  constructor(private admins: AdminsService) {}

  @Get()
  list() {
    return this.admins.list();
  }

  @Post()
  create(@Body() dto: CreateAdminDto, @Req() req: any) {
    return this.admins.create(dto, (req.user as AuthUser).sub);
  }

  @Patch(':username')
  update(
    @Param('username') username: string,
    @Body() dto: UpdateAdminDto,
    @Req() req: any,
  ) {
    return this.admins.update(
      username,
      dto,
      (req.user as AuthUser).sub,
    );
  }

  @Patch(':username/password')
  resetPassword(
    @Param('username') username: string,
    @Body() dto: ResetPasswordDto,
    @Req() req: any,
  ) {
    return this.admins.resetPassword(
      username,
      dto,
      (req.user as AuthUser).sub,
    );
  }
}

@Controller('audit')
@UseGuards(SuperAdminGuard)
export class AuditController {
  constructor(private ds: DataSource) {}

  @Get()
  async list() {
    return this.ds.getRepository(JournalAudit).find({
      select: ['id', 'action', 'sessionId', 'detail', 'createdAt'],
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }
}

@Module({
  controllers: [AdminsController, AuditController],
  providers: [AdminsService],
})
export class AdminsModule {}

