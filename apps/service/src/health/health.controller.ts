import { Controller, Get, Inject } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ADMIN_CLIENT } from '../supabase/supabase.module';

@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(SUPABASE_ADMIN_CLIENT)
    private readonly supabaseAdmin: SupabaseClient
  ) {}

  @Get()
  async check() {
    let dbStatus = 'down';
    let supabaseStatus = 'down';

    try {
      await this.dataSource.query('SELECT 1');
      dbStatus = 'up';
    } catch {
      dbStatus = 'down';
    }

    try {
      const { error } = await this.supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 1,
      });
      supabaseStatus = error ? 'down' : 'up';
    } catch {
      supabaseStatus = 'down';
    }

    return {
      status: dbStatus === 'up' && supabaseStatus === 'up' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        postgres: dbStatus,
        supabaseAuth: supabaseStatus,
      },
    };
  }
}
