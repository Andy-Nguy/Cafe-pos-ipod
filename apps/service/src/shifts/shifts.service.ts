import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IShiftInfo, ShiftStatusEnum } from '@ipos/shared';
import { DataSource, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ShiftEntity } from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { CloseShiftDto } from './dto/close-shift.dto';
import { OpenShiftDto } from './dto/open-shift.dto';

/**
 * Manages POS shift lifecycle (UC-05 Precondition & Exception E5).
 */
@Injectable()
export class ShiftsService {
  constructor(
    @InjectRepository(ShiftEntity)
    private readonly shiftRepo: Repository<ShiftEntity>,
    private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService
  ) {}

  async getCurrentShift(): Promise<IShiftInfo | null> {
    const shift = await this.shiftRepo.findOne({
      where: { status: ShiftStatusEnum.OPEN },
      relations: { openedByProfile: true },
      order: { openedAt: 'DESC' },
    });
    return shift ? this.mapShift(shift) : null;
  }

  async openShift(
    currentUser: IRequestUser,
    dto: OpenShiftDto,
    ipAddress?: string | null
  ): Promise<IShiftInfo> {
    const existing = await this.shiftRepo.findOne({
      where: { status: ShiftStatusEnum.OPEN },
    });
    if (existing) {
      throw new ConflictException('Hiện đã có ca làm việc đang mở');
    }

    let createdId = 0;
    try {
      await this.dataSource.transaction(async (manager) => {
        const txRepo = manager.getRepository(ShiftEntity);
        const saved = await txRepo.save(
          txRepo.create({
            openedBy: currentUser.userId,
            status: ShiftStatusEnum.OPEN,
            openingCash: dto.openingCash,
            note: dto.note?.trim() || null,
          })
        );
        createdId = saved.id;

        await this.auditLogsService.record({
          actorUserId: currentUser.userId,
          action: 'SHIFT_OPEN',
          summary: `Mở ca làm việc #${saved.id} (quỹ đầu ca: ${dto.openingCash.toLocaleString('vi-VN')}đ)`,
          entityType: 'shift',
          entityId: String(saved.id),
          beforeJson: null,
          afterJson: {
            id: saved.id,
            openingCash: saved.openingCash,
            note: saved.note,
          },
          ipAddress: ipAddress ?? null,
          manager,
        });
      });
    } catch (error) {
      const code = (error as { code?: string; driverError?: { code?: string } })
        ?.code ??
        (error as { driverError?: { code?: string } })?.driverError?.code;
      if (code === '23505') {
        throw new ConflictException('Hiện đã có ca làm việc đang mở');
      }
      throw error;
    }

    const loaded = await this.shiftRepo.findOne({
      where: { id: createdId },
      relations: { openedByProfile: true },
    });
    return this.mapShift(loaded!);
  }

  async closeShift(
    currentUser: IRequestUser,
    shiftId: number,
    dto: CloseShiftDto,
    ipAddress?: string | null
  ): Promise<IShiftInfo> {
    const shift = await this.shiftRepo.findOne({
      where: { id: shiftId },
      relations: { openedByProfile: true },
    });
    if (!shift) {
      throw new NotFoundException('Không tìm thấy ca làm việc');
    }
    if (shift.status !== ShiftStatusEnum.OPEN) {
      throw new ConflictException('Ca làm việc này đã được đóng trước đó');
    }

    const closedAt = new Date();
    const nextNote = dto.note?.trim() || shift.note;

    await this.dataSource.transaction(async (manager) => {
      const txRepo = manager.getRepository(ShiftEntity);
      await txRepo.update(
        { id: shiftId },
        {
          status: ShiftStatusEnum.CLOSED,
          closedBy: currentUser.userId,
          closingCash: dto.closingCash,
          note: nextNote,
          closedAt,
        }
      );

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'SHIFT_CLOSE',
        summary: `Đóng ca làm việc #${shiftId} (tiền cuối ca: ${dto.closingCash.toLocaleString('vi-VN')}đ)`,
        entityType: 'shift',
        entityId: String(shiftId),
        beforeJson: { status: ShiftStatusEnum.OPEN },
        afterJson: {
          status: ShiftStatusEnum.CLOSED,
          closingCash: dto.closingCash,
          note: nextNote,
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    const updated = await this.shiftRepo.findOne({
      where: { id: shiftId },
      relations: { openedByProfile: true },
    });
    return this.mapShift(updated!);
  }

  private mapShift(shift: ShiftEntity): IShiftInfo {
    return {
      id: shift.id,
      openedBy: shift.openedBy,
      openedByName: shift.openedByProfile?.fullName,
      closedBy: shift.closedBy ?? null,
      status: shift.status,
      openingCash: shift.openingCash,
      closingCash: shift.closingCash ?? null,
      note: shift.note ?? null,
      openedAt:
        shift.openedAt instanceof Date
          ? shift.openedAt.toISOString()
          : String(shift.openedAt),
      closedAt:
        shift.closedAt instanceof Date
          ? shift.closedAt.toISOString()
          : shift.closedAt
            ? String(shift.closedAt)
            : null,
    };
  }
}
