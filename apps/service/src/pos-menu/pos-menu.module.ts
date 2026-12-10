import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CategoryEntity,
  ProductEntity,
  ProductSizeEntity,
  ProductToppingEntity,
  ToppingEntity,
} from '../database/entities';
import { PosMenuController } from './pos-menu.controller';
import { PosMenuService } from './pos-menu.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CategoryEntity,
      ProductEntity,
      ProductSizeEntity,
      ToppingEntity,
      ProductToppingEntity,
    ]),
  ],
  controllers: [PosMenuController],
  providers: [PosMenuService],
  exports: [PosMenuService],
})
export class PosMenuModule {}
