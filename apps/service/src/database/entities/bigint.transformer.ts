import { ValueTransformer } from 'typeorm';

/**
 * Converts PostgreSQL `bigint` values (returned as strings by `pg`) to `number`
 * so TypeORM entities align with shared numeric ID interfaces (`IRoleSummary.id`).
 */
export const bigintNumberTransformer: ValueTransformer = {
  to: (value?: number | null): number | null | undefined => value,
  from: (value?: string | number | null): number | null | undefined => {
    if (value === null || value === undefined) {
      return value;
    }
    return Number(value);
  },
};
