import { BadRequestException } from '@nestjs/common';

const MAX_ROLE_CODE_LENGTH = 100;

/**
 * Converts a Vietnamese role display name into an ASCII lowercase snake_case role code.
 * Throws BadRequestException if the resulting slug is empty.
 */
export function slugifyVietnameseRoleCode(displayName: string): string {
  const slug = displayName
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_ROLE_CODE_LENGTH)
    .replace(/^_+|_+$/g, '');

  if (!slug) {
    throw new BadRequestException('Tên vai trò không hợp lệ');
  }

  return slug;
}
